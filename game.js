const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const hud = document.getElementById("hud");
const hudScore = document.getElementById("hudScore");
const hudBest = document.getElementById("hudBest");
const pauseBtn = document.getElementById("pauseBtn");
const touchZones = document.getElementById("touchZones");

const menuOverlay = document.getElementById("menuOverlay");
const menuBest = document.getElementById("menuBest");
const startBtn = document.getElementById("startBtn");

const pauseOverlay = document.getElementById("pauseOverlay");
const resumeBtn = document.getElementById("resumeBtn");
const restartPauseBtn = document.getElementById("restartPauseBtn");
const menuPauseBtn = document.getElementById("menuPauseBtn");

const gameOverOverlay = document.getElementById("gameOverOverlay");
const gameOverScore = document.getElementById("gameOverScore");
const retryBtn = document.getElementById("retryBtn");
const menuOverBtn = document.getElementById("menuOverBtn");

const BEST_KEY = "doodle_jump_best_score";
let bestScore = Number(localStorage.getItem(BEST_KEY)) || 0;
let score = 0;
let gameStarted = false;
let gamePaused = false;
let gameOver = false;

// Текущее значение наклона с гироскопа (gamma в градусах)
let currentTilt = 0;
let gyroBound = false;

// Игрок
const player = {
  x: canvas.width / 2 - 20,
  y: canvas.height - 150,
  width: 40,
  height: 40,
  vx: 0,
  vy: 0,
  maxSpeed: 8,
  jumpForce: 13,
  color: "#ffcc00"
};

// Платформы
const platforms = [];
const platformWidth = 80;
const platformHeight = 15;

function updateBestUI() {
  if (menuBest) menuBest.textContent = "Рекорд: " + bestScore;
  if (hudBest) hudBest.textContent = "РЕКОРД: " + bestScore;
}

function updateScoreUI() {
  if (hudScore) hudScore.textContent = String(score);
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem(BEST_KEY, String(bestScore));
    updateBestUI();
  }
}

function showOverlay(overlay) {
  [menuOverlay, pauseOverlay, gameOverOverlay].forEach(el => {
    if (el) el.classList.add("hidden");
  });
  if (overlay) overlay.classList.remove("hidden");
}

function setPlayingUI(active) {
  if (hud) hud.classList.toggle("hidden", !active);
  // Сенсорные зоны управления отключены — управление только гироскопом
  if (touchZones) touchZones.classList.add("hidden");
}

function createPlatforms() {
  platforms.length = 0;
  platforms.push({
    x: canvas.width / 2 - platformWidth / 2,
    y: canvas.height - 100,
    width: platformWidth,
    height: platformHeight,
    type: "normal",
    vx: 0,
    broken: false
  });

  let currentY = canvas.height - 160;
  while (currentY > -canvas.height) {
    spawnPlatform(currentY);
    currentY -= Math.floor(Math.random() * 75) + 65;
  }
}

function spawnPlatform(y) {
  let type = "normal";
  const rand = Math.random();
  if (rand > 0.78) type = "broken";
  else if (rand > 0.55) type = "moving";

  const x = Math.random() * (canvas.width - platformWidth);
  platforms.push({
    x,
    y,
    width: platformWidth,
    height: platformHeight,
    type,
    vx: type === "moving" ? (Math.random() > 0.5 ? 2 : -2) : 0,
    broken: false
  });
}

function resetPlayer() {
  player.x = canvas.width / 2 - player.width / 2;
  player.y = canvas.height - 150;
  player.vx = 0;
  player.vy = -player.jumpForce;
  currentTilt = 0;
}

// Управление исключительно через гироскоп (deviceorientation)
function handleDeviceOrientation(event) {
  if (event.gamma !== null && event.gamma !== undefined) {
    const clampedGamma = Math.max(-45, Math.min(45, event.gamma));
    currentTilt = clampedGamma / 45;
  }
}

function enableGyroscope() {
  if (gyroBound) return;
  if (
    typeof DeviceOrientationEvent !== "undefined" &&
    typeof DeviceOrientationEvent.requestPermission === "function"
  ) {
    DeviceOrientationEvent.requestPermission()
      .then(state => {
        if (state === "granted") {
          window.addEventListener("deviceorientation", handleDeviceOrientation, true);
          gyroBound = true;
        }
      })
      .catch(() => {});
  } else {
    window.addEventListener("deviceorientation", handleDeviceOrientation, true);
    gyroBound = true;
  }
}

function startGame() {
  enableGyroscope();
  score = 0;
  gameStarted = true;
  gamePaused = false;
  gameOver = false;
  updateScoreUI();
  createPlatforms();
  resetPlayer();
  showOverlay(null);
  setPlayingUI(true);
}

function pauseGame() {
  if (!gameStarted || gameOver || gamePaused) return;
  gamePaused = true;
  showOverlay(pauseOverlay);
}

function resumeGame() {
  if (!gameStarted || gameOver || !gamePaused) return;
  gamePaused = false;
  showOverlay(null);
}

function goToMenu() {
  gameStarted = false;
  gamePaused = false;
  gameOver = false;
  player.vx = 0;
  currentTilt = 0;
  setPlayingUI(false);
  updateBestUI();
  showOverlay(menuOverlay);
}

function triggerGameOver() {
  gameOver = true;
  gameStarted = false;
  gamePaused = false;
  player.vx = 0;
  currentTilt = 0;
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem(BEST_KEY, String(bestScore));
  }
  updateBestUI();
  if (gameOverScore) gameOverScore.textContent = "Счёт: " + score;
  setPlayingUI(false);
  showOverlay(gameOverOverlay);
}

// Обработчики кнопок интерфейса из index.html
if (startBtn) startBtn.addEventListener("click", startGame);
if (pauseBtn) pauseBtn.addEventListener("click", pauseGame);
if (resumeBtn) resumeBtn.addEventListener("click", resumeGame);
if (restartPauseBtn) restartPauseBtn.addEventListener("click", startGame);
if (menuPauseBtn) menuPauseBtn.addEventListener("click", goToMenu);
if (retryBtn) retryBtn.addEventListener("click", startGame);
if (menuOverBtn) menuOverBtn.addEventListener("click", goToMenu);

function update() {
  if (!gameStarted || gamePaused || gameOver) return;

  // Скорость игрока определяется исключительно наклоном устройства (гироскоп)
  player.vx = currentTilt * player.maxSpeed;

  // Движение игрока
  player.x += player.vx;
  player.vy += 0.4; // Гравитация
  player.y += player.vy;

  // Проход сквозь стены
  if (player.x + player.width < 0) player.x = canvas.width;
  if (player.x > canvas.width) player.x = -player.width;

  // Движение камеры следом за игроком
  if (player.y < canvas.height / 2 && player.vy < 0) {
    const diff = canvas.height / 2 - player.y;
    player.y = canvas.height / 2;
    score += Math.floor(diff);
    updateScoreUI();

    platforms.forEach(plat => {
      plat.y += diff;
    });

    while (platforms.length > 0 && platforms[0].y > canvas.height) {
      platforms.shift();
    }

    while (platforms.length > 0 && platforms[platforms.length - 1].y > -canvas.height) {
      const lastY = platforms[platforms.length - 1].y;
      spawnPlatform(lastY - (Math.floor(Math.random() * 75) + 65));
    }
  }

  // Логика движущихся платформ
  platforms.forEach(plat => {
    if (plat.type === "moving") {
      plat.x += plat.vx;
      if (plat.x <= 0 || plat.x + plat.width >= canvas.width) {
        plat.vx = -plat.vx;
      }
    }
  });

  // Автоматический прыжок при приземлении на платформу
  if (player.vy > 0) {
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (
        !plat.broken &&
        player.x < plat.x + plat.width &&
        player.x + player.width > plat.x &&
        player.y + player.height >= plat.y &&
        player.y + player.height <= plat.y + plat.height + player.vy
      ) {
        if (plat.type === "broken") {
          plat.broken = true;
        } else {
          player.vy = -player.jumpForce;
        }
        break;
      }
    }
  }

  // Падение вниз — конец игры
  if (player.y > canvas.height) {
    triggerGameOver();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Отрисовка платформ
  platforms.forEach(plat => {
    if (plat.broken) return;
    if (plat.type === "normal") ctx.fillStyle = "#2ecc71";
    else if (plat.type === "moving") ctx.fillStyle = "#3498db";
    else if (plat.type === "broken") ctx.fillStyle = "#e74c3c";
    ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
  });

  // Отрисовка игрока
  if (gameStarted || gamePaused) {
    ctx.fillStyle = player.color;
    ctx.fillRect(player.x, player.y, player.width, player.height);
  }
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

// Начальное состояние
updateBestUI();
createPlatforms();
resetPlayer();
showOverlay(menuOverlay);
setPlayingUI(false);
loop();
