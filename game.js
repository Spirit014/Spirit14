// Полностью обновленный код игры
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d");
document.body.appendChild(canvas);
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

let score = 0;
let gameOver = false;
let gameStarted = false;

// Игрок
const player = {
    x: canvas.width / 2 - 20,
    y: canvas.height - 150,
    width: 40,
    height: 40,
    vx: 0,
    vy: 0,
    speed: 0.5,
    maxSpeed: 10,
    jumpForce: 13,
    color: "#ffcc00"
};

// Платформы
const platforms = [];
const platformWidth = 80;
const platformHeight = 15;
let cameraY = 0;

function createPlatforms() {
    platforms.splice(0, platforms.length);
    platforms.push({ x: canvas.width / 2 - 40, y: canvas.height - 100, width: platformWidth, height: platformHeight, type: "normal" });

    let currentY = canvas.height - 150;
    while (currentY > -1000) {
        let type = "normal";
        let rand = Math.random();
        if (rand > 0.7) type = "broken";
        else if (rand > 0.5 && currentY < canvas.height - 600) type = "moving";

        let x = Math.random() * (canvas.width - platformWidth);
        platforms.push({
            x: x,
            y: currentY,
            width: platformWidth,
            height: platformHeight,
            type: type,
            vx: type === "moving" ? (Math.random() > 0.5 ? 2 : -2) : 0,
            broken: false
        });

        // Гарантированный шаг по вертикали для обеспечения прыжка
        currentY -= Math.floor(Math.random() * 80) + 70;
    }
}

// Управление наклоном (гироскоп)
window.addEventListener("deviceorientation", (event) => {
    if (event.gamma !== null) {
        player.vx = (event.gamma / 45) * player.maxSpeed;
    }
});

// Клавиатурный запас для тестов
window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") player.vx = -player.maxSpeed;
    if (e.key === "ArrowRight") player.vx = player.maxSpeed;
});
window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") player.vx = 0;
});

function update() {
    if (!gameStarted || gameOver) return;

    // Движение игрока
    player.x += player.vx;
    player.vy += 0.4; // Гравитация
    player.y += player.vy;

    // Проход сквозь стены
    if (player.x + player.width < 0) player.x = canvas.width;
    if (player.x > canvas.width) player.x = -player.width;

    // Движение камеры следом за игроком
    if (player.y < canvas.height / 2 && player.vy < 0) {
        let diff = canvas.height / 2 - player.y;
        player.y = canvas.height / 2;
        cameraY += diff;
        score += Math.floor(diff);

        // Спавн новых платформ сверху при движении камеры
        while (platforms[platforms.length - 1].y > cameraY - canvas.height) {
            let lastY = platforms[platforms.length - 1].y;
            let type = "normal";
            let rand = Math.random();
            if (rand > 0.7) type = "broken";
            else if (rand > 0.5) type = "moving";

            let x = Math.random() * (canvas.width - platformWidth);
            platforms.push({
                x: x,
                y: lastY - (Math.floor(Math.random() * 80) + 70),
                width: platformWidth,
                height: platformHeight,
                type: type,
                vx: type === "moving" ? (Math.random() > 0.5 ? 2 : -2) : 0,
                broken: false
            });
        }
    }

    // Удаление платформ, вышедших за экран снизу
    if (platforms[0].y > cameraY + canvas.height) {
        platforms.shift();
    }

    // Логика платформ (движение)
    platforms.forEach(plat => {
        if (plat.type === "moving") {
            plat.x += plat.vx;
            if (plat.x <= 0 || plat.x + plat.width >= canvas.width) {
                plat.vx = -plat.vx;
            }
        }
    });

    // Столкновения
    if (player.vy > 0) {
        platforms.forEach(plat => {
            if (!plat.broken &&
                player.x < plat.x + plat.width &&
                player.x + player.width > plat.x &&
                player.y + player.height >= plat.y &&
                player.y + player.height <= plat.y + plat.height + player.vy) {
                
                if (plat.type === "broken") {
                    plat.broken = true; // Ломается под ногами
                } else {
                    player.vy = -player.jumpForce;
                }
            }
        });
    }

    // Проверка падения (геймовер)
    if (player.y > cameraY + canvas.height) {
        gameOver = true;
    }
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(0, cameraY);

    // Отрисовка платформ
    platforms.forEach(plat => {
        if (plat.broken) return;
        if (plat.type === "normal") ctx.fillStyle = "#2ecc71";
        if (plat.type === "moving") ctx.fillStyle = "#3498db";
        if (plat.type === "broken") ctx.fillStyle = "#e74c3c";
        ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
    });

    // Отрисовка игрока
    ctx.fillStyle = player.color;
    ctx.fillRect(player.x, player.y, player.width, player.height);

    ctx.restore();

    // Отрисовка интерфейса (очки)
    ctx.fillStyle = "#333";
    ctx.font = "20px Arial";
    ctx.fillText("Счет: " + score, 20, 30);

    if (!gameStarted) {
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "white";
        ctx.font = "30px Arial";
        ctx.textAlign = "center";
        ctx.fillText("ТАПНИТЕ ДЛЯ СТАРТА", canvas.width / 2, canvas.height / 2);
    } else if (gameOver) {
        ctx.fillStyle = "rgba(0,0,0,0.7)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "white";
        ctx.font = "30px Arial";
        ctx.textAlign = "center";
        ctx.fillText("ИГРА ОКОНЧЕНА", canvas.width / 2, canvas.height / 2);
    }
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

canvas.addEventListener("click", () => {
    if (!gameStarted) {
        gameStarted = true;
        createPlatforms();
    } else if (gameOver) {
        gameOver = false;
        score = 0;
        player.x = canvas.width / 2 - 20;
        player.y = canvas.height - 150;
        player.vy = 0;
        cameraY = 0;
        createPlatforms();
    }
});

loop();