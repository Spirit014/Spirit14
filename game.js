// Doodle Jump - game.js с поддержкой гироскопа и всех 6 ассетов
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Установка размеров холста под экран мобильного
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

// Загрузка ассетов
const assets = {
    background: new Image(),
    platform: new Image(),
    playerRight: new Image(),
    playerLeft: new Image(),
    spring: new Image(),
    monster: new Image()
};

assets.background.src = 'assets/background.png';
assets.platform.src = 'assets/platform.png';
assets.playerRight.src = 'assets/player_right.png';
assets.playerLeft.src = 'assets/player_left.png';
assets.spring.src = 'assets/spring.png';
assets.monster.src = 'assets/monster.png';

let assetsLoaded = 0;
const totalAssets = 6;
let gameStarted = false;

function onAssetLoad() {
    assetsLoaded++;
    if (assetsLoaded === totalAssets) {
        // Все ассеты загружены
    }
}

Object.values(assets).forEach(img => {
    img.onload = onAssetLoad;
    img.onerror = () => {
        console.warn("Не удалось загрузить ассет, но игра продолжит работу с фоллбэками");
        onAssetLoad();
    };
});

// Состояние игры
let score = 0;
let highScore = localStorage.getItem('doodleHighScore') || 0;
let cameraY = 0;
let isGameOver = false;

// Игрок (Doodler)
const player = {
    x: canvas.width / 2 - 30,
    y: canvas.height - 200,
    width: 60,
    height: 60,
    vx: 0,
    vy: 0,
    gravity: 0.35,
    jumpStrength: -11.5,
    facing: 'right'
};

// Платформы
let platforms = [];
const platformWidth = 85;
const platformHeight = 22;

// Создание начальных платформ
function initPlatforms() {
    platforms = [];
    // Стартовая платформа под игроком
    platforms.push({
        x: canvas.width / 2 - platformWidth / 2,
        y: canvas.height - 100,
        width: platformWidth,
        height: platformHeight,
        type: 'normal'
    });

    let y = canvas.height - 180;
    while (y > -10000) {
        let x = Math.random() * (canvas.width - platformWidth);
        platforms.push({
            x: x,
            y: y,
            width: platformWidth,
            height: platformHeight,
            type: 'normal'
        });
        y -= Math.random() * 60 + 50;
    }
}

initPlatforms();

// Управление с клавиатуры и тача
let keys = {};
window.addEventListener('keydown', e => keys[e.code] = true);
window.addEventListener('keyup', e => keys[e.code] = false);

window.addEventListener('touchmove', e => {
    if (!gameStarted) gameStarted = true;
    let touch = e.touches[0];
    let relX = touch.clientX - canvas.width / 2;
    player.vx = relX * 0.08;
    if (player.vx > 0) player.facing = 'right';
    else if (player.vx < 0) player.facing = 'left';
}, { passive: true });

// Гироскоп (DeviceOrientation)
window.addEventListener('deviceorientation', e => {
    if (e.gamma !== null) {
        if (!gameStarted) gameStarted = true;
        // gamma: от -90 до 90 (наклон влево/вправо)
        player.vx = e.gamma * 0.45;
        if (player.vx > 0) player.facing = 'right';
        else if (player.vx < 0) player.facing = 'left';
    }
}, true);

// Клик для старта/перезапуска
window.addEventListener('click', () => {
    if (!gameStarted) gameStarted = true;
    if (isGameOver) {
        restartGame();
    }
});

function restartGame() {
    isGameOver = false;
    score = 0;
    cameraY = 0;
    player.x = canvas.width / 2 - 30;
    player.y = canvas.height - 200;
    player.vx = 0;
    player.vy = 0;
    initPlatforms();
}

// Обновление физики
function update() {
    if (!gameStarted || isGameOver) return;

    // Клавиатурное управление
    if (keys['ArrowLeft'] || keys['KeyA']) {
        player.vx = -7;
        player.facing = 'left';
    } else if (keys['ArrowRight'] || keys['KeyD']) {
        player.vx = 7;
        player.facing = 'right';
    } else if (!window.DeviceOrientationEvent) {
        player.vx *= 0.8;
    }

    player.x += player.vx;
    player.vy += player.gravity;
    player.y += player.vy;

    // Эффект экрана-обманки (телепортация с левого края на правый и наоборот)
    if (player.x > canvas.width) player.x = -player.width;
    if (player.x + player.width < 0) player.x = canvas.width;

    // Камера следует за игроком вверх
    let targetCameraY = player.y - canvas.height * 0.4;
    if (targetCameraY < cameraY) {
        let diff = cameraY - targetCameraY;
        cameraY -= diff * 0.1;
    }

    // Подсчет счета по высоте
    let currentScore = Math.floor((canvas.height - player.y) / 10);
    if (currentScore > score) {
        score = currentScore;
        if (score > highScore) {
            highScore = score;
            localStorage.setItem('doodleHighScore', highScore);
        }
    }

    // Проверка столкновений с платформами (только при падении)
    if (player.vy > 0) {
        platforms.forEach(p => {
            let screenPlatformY = p.y - cameraY;
            if (
                player.x + player.width * 0.2 < p.x + p.width &&
                player.x + player.width * 0.8 > p.x &&
                player.y + player.height >= screenPlatformY &&
                player.y + player.height <= screenPlatformY + p.height + player.vy
            ) {
                player.vy = player.jumpStrength;
            }
        });
    }

    // Генерация новых платформ сверху при подъеме
    let highestPlatform = platforms[platforms.length - 1];
    if (highestPlatform.y > cameraY - 200) {
        let lastY = highestPlatform.y;
        for (let i = 0; i < 5; i++) {
            lastY -= Math.random() * 60 + 50;
            let x = Math.random() * (canvas.width - platformWidth);
            platforms.push({
                x: x,
                y: lastY,
                width: platformWidth,
                height: platformHeight,
                type: 'normal'
            });
        }
    }

    // Удаление ушедших вниз платформ
    platforms = platforms.filter(p => p.y - cameraY < canvas.height + 100);

    // Проверка падения (Game Over)
    if (player.y - cameraY > canvas.height + 100) {
        isGameOver = true;
    }
}

// Отрисовка
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Бесшовный фон (замощенный паттерн без сжатия и щелей)
    if (assets.background.complete && assets.background.naturalWidth !== 0) {
        let patWidth = canvas.width;
        let patHeight = patWidth * (assets.background.height / assets.background.width);
        let startY = -(cameraY * 0.5) % patHeight;
        if (startY > 0) startY -= patHeight;

        for (let y = startY; y < canvas.height; y += patHeight) {
            ctx.drawImage(assets.background, 0, y, patWidth, patHeight);
        }
    } else {
        // Фоллбэк цвет фона
        ctx.fillStyle = "#f8f9fa";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.save();
    ctx.translate(0, -cameraY);

    // 2. Отрисовка платформ (пропорциональные платформы с ассетом платформы)
    platforms.forEach(p => {
        if (assets.platform.complete && assets.platform.naturalWidth !== 0) {
            ctx.drawImage(assets.platform, p.x, p.y, p.width, p.height);
        } else {
            ctx.fillStyle = "#8BC34A";
            ctx.fillRect(p.x, p.y, p.width, p.height);
        }
    });

    // 3. Отрисовка игрока (один кадр без дублирования, четкий выбор направления)
    let playerImg = player.facing === 'left' ? assets.playerLeft : assets.playerRight;
    if (playerImg.complete && playerImg.naturalWidth !== 0) {
        ctx.drawImage(playerImg, player.x, player.y, player.width, player.height);
    } else {
        ctx.fillStyle = "#FF5722";
        ctx.fillRect(player.x, player.y, player.width, player.height);
    }

    ctx.restore();

    // 4. UI / Счёт (фиксированный на экране)
    ctx.fillStyle = "#333333";
    ctx.font = "bold 22px Arial";
    ctx.fillText("Счет: " + score, 20, 40);
    ctx.fillText("Рекорд: " + highScore, 20, 75);

    if (!gameStarted) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 28px Arial";
        ctx.textAlign = "center";
        ctx.fillText("Наклоняйте телефон или тапайте для игры", canvas.width / 2, canvas.height / 2 - 30);
        ctx.font = "20px Arial";
        ctx.fillText("Нажмите или коснитесь экрана, чтобы начать", canvas.width / 2, canvas.height / 2 + 20);
        ctx.textAlign = "left";
    }

    if (isGameOver) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 36px Arial";
        ctx.textAlign = "center";
        ctx.fillText("ИГРА ОКОНЧЕНА", canvas.width / 2, canvas.height / 2 - 40);
        ctx.font = "24px Arial";
        ctx.fillText("Ваш счет: " + score, canvas.width / 2, canvas.height / 2 + 10);
        ctx.fillText("Нажмите в любое место, чтобы начать заново", canvas.width / 2, canvas.height / 2 + 60);
        ctx.textAlign = "left";
    }
}

// Главный игровой цикл
function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
