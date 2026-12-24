// Doodle Jump — game.js с поддержкой гироскопа и всех 6 ассетов

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// UI элементы (совместимы с index.html)
const hud = document.getElementById("hud");
const hudScore = document.getElementById("hudScore");
const hudBest = document.getElementById("hudBest");
const pauseBtn = document.getElementById("pauseBtn");
const touchZones = document.getElementById("touchZones");
const zoneLeft = touchZones ? touchZones.querySelector(".zone-left") : null;
const zoneRight = touchZones ? touchZones.querySelector(".zone-right") : null;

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

// Загрузка всех 6 ассетов из папки assets/
const ASSET_PATHS = {
  bg: "assets/bg.png",
  player: "assets/player.png",
  playerSheet: "assets/player_sheet.png",
  platformNormal: "assets/platform_normal.png",
  platformMoving: "assets/platform_moving.png",
  platformBroken: "assets/platform_broken.png"
};

const assets = {};
const assetsLoaded = {};

function loadAssets() {
  Object.keys(ASSET_PATHS).forEach((key) => {
    const img = new Image();
    assetsLoaded[key] = false;
    img.onload = () => {
      assetsLoaded[key] = true;
    };
    img.onerror = () => {
      assetsLoaded[key] = false;
    };
    img.src = ASSET_PATHS[key];
    assets[key] = img;
  });
}

loadAssets();

// Состояние игры и рекорда
const BEST_KEY = "doodle_jump_best_score";
let bestScore = Number(localStorage.getItem(BEST_KEY)) || 0;
let score = 0;
let cameraY = 0;
let bgScrollY = 0;
let gameStarted = false;
let gamePaused = false;
let gameOver = false;
let rafId = null;
let lastTime = 0;

// Управление (гироскоп, клавиатура, тач)
let gyroBound = false;
let rawTilt = 0;
let smoothTilt = 0;
const keys = { left: false, right: false };
const touch = { left: false, right: false };

// Игрок
const player = {
  x: canvas.width / 2 - 28,
  y: canvas.height - 150,
  width: 56,
  height: 56,
  vx: 0,
  vy: 0,
  maxSpeed: 7.5,
  gravity: 0.42,
  jumpForce: 12.8,
  facing: 1,
  animTime: 0
};

// Платформы
const platforms = [];
const PLATFORM_W = 86;
const PLATFORM_H = 22;
const MIN_GAP_Y = 68;
const MAX_GAP_Y = 122;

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
  [menuOverlay, pauseOverlay, gameOverOverlay].forEach((el) => {
    if (el) el.classList.add("hidden");
  });
  if (overlay) overlay.classList.remove("hidden");
}

function setPlayingUI(active) {
  if (hud) hud.classList.toggle("hidden", !active);
  if (touchZones) touchZones.classList.toggle("hidden", !active);
}

// Гироскоп
function handleDeviceOrientation(event) {
  if (event.gamma === null || event.gamma === undefined) return;
  const gamma = event.gamma;
  const deadzone = 2.5;
  if (Math.abs(gamma) < deadzone) {
    rawTilt = 0;
    return;
  }
  const adjusted = gamma > 0 ? gamma - deadzone : gamma + deadzone;
  const maxTilt = 35;
  rawTilt = Math.max(-1, Math.min(1, adjusted / maxTilt));
}

function enableGyroscope() {
  if (gyroBound) return;
  if (
    typeof DeviceOrientationEvent !== "undefined" &&
    typeof DeviceOrientationEvent.requestPermission === "function"
  ) {
    DeviceOrientationEvent.requestPermission()
      .then((state) => {
        if (state === "granted") {
          window.addEventListener("deviceorientation", handleDeviceOrientation, true);
          gyroBound = true;
        }
      })
      .catch(() => {});
  } else if (typeof DeviceOrientationEvent !== "undefined") {
    window.addEventListener("deviceorientation", handleDeviceOrientation, true);
    gyroBound = true;
  }
}

// Клавиатура
window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A" || e.key === "ф" || e.key === "Ф") {
    keys.left = true;
  }
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D" || e.key === "в" || e.key === "В") {
    keys.right = true;
  }
  if ((e.key === "Escape" || e.key === "p" || e.key === "P") && gameStarted && !gameOver) {
    togglePause();
  }
});

window.addEventListener("keyup", (e) => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A" || e.key === "ф" || e.key === "Ф") {
    keys.left = false;
  }
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D" || e.key === "в" || e.key === "В") {
    keys.right = false;
  }
});

// Тач-зоны
function bindTouchZone(el, side) {
  if (!el) return;
  const start = (e) => {
    e.preventDefault();
    touch[side] = true;
  };
  const end = (e) => {
    e.preventDefault();
    touch[side] = false;
  };
  el.addEventListener("touchstart", start, { passive: false });
  el.addEventListener("touchend", end, { passive: false });
  el.addEventListener("touchcancel", end, { passive: false });
  el.addEventListener("mousedown", start);
  el.addEventListener("mouseup", end);
  el.addEventListener("mouseleave", end);
}

bindTouchZone(zoneLeft, "left");
bindTouchZone(zoneRight, "right");

// Генерация платформ
function pickSafeX(excludeX = null) {
  const maxX = Math.max(0, canvas.width - PLATFORM_W);
  for (let i = 0; i < 12; i++) {
    const candidate = Math.random() * maxX;
    if (excludeX === null || Math.abs(candidate - excludeX) >= PLATFORM_W + 24) {
      return candidate;
    }
  }
  if (excludeX === null) return maxX / 2;
  return excludeX > maxX / 2 ? 0 : maxX;
}

function spawnTier(y, prevSafeX = null) {
  const movingChance = Math.min(0.45, 0.2 + score / 15000);
  const safeType = Math.random() < movingChance ? "moving" : "normal";
  let safeX = pickSafeX(prevSafeX);

  if (prevSafeX !== null) {
    const maxStep = 210;
    const minReach = Math.max(0, prevSafeX - maxStep);
    const maxReach = Math.min(canvas.width - PLATFORM_W, prevSafeX + maxStep);
    safeX = minReach + Math.random() * Math.max(1, maxReach - minReach);
  }

  platforms.push({
    x: safeX,
    y,
    width: PLATFORM_W,
    height: PLATFORM_H,
    type: safeType,
    vx: safeType === "moving" ? (Math.random() > 0.5 ? 2.1 : -2.1) : 0,
    broken: false,
    breakTimer: 0
  });

  if (Math.random() < 0.45) {
    const brokenX = pickSafeX(safeX);
    platforms.push({
      x: brokenX,
      y: y + (Math.random() * 14 - 7),
      width: PLATFORM_W,
      height: PLATFORM_H,
      type: "broken",
      vx: 0,
      broken: false,
      breakTimer: 0
    });
  }

  return safeX;
}

function createInitialPlatforms() {
  platforms.length = 0;
  let lastSafeX = canvas.width / 2 - PLATFORM_W / 2;

  platforms.push({
    x: lastSafeX,
    y: canvas.height - 95,
    width: PLATFORM_W,
    height: PLATFORM_H,
    type: "normal",
    vx: 0,
    broken: false,
    breakTimer: 0
  });

  let currentY = canvas.height - 165;
  while (currentY > -canvas.height) {
    lastSafeX = spawnTier(currentY, lastSafeX);
    currentY -= Math.floor(Math.random() * (MAX_GAP_Y - MIN_GAP_Y + 1)) + MIN_GAP_Y;
  }
}

function resetGame() {
  score = 0;
  cameraY = 0;
  bgScrollY = 0;
  gameOver = false;
  gamePaused = false;
  rawTilt = 0;
  smoothTilt = 0;
  keys.left = false;
  keys.right = false;
  touch.left = false;
  touch.right = false;

  player.x = canvas.width / 2 - player.width / 2;
  player.y = canvas.height - 160;
  player.vx = 0;
  player.vy = -player.jumpForce;
  player.facing = 1;
  player.animTime = 0;

  createInitialPlatforms();
  updateScoreUI();
  updateBestUI();
}

function startGame() {
  enableGyroscope();
  resetGame();
  gameStarted = true;
  showOverlay(null);
  setPlayingUI(true);
  lastTime = performance.now();
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(loop);
}

function togglePause() {
  if (!gameStarted || gameOver) return;
  gamePaused = !gamePaused;
  if (gamePaused) {
    showOverlay(pauseOverlay);
    setPlayingUI(false);
  } else {
    showOverlay(null);
    setPlayingUI(true);
    lastTime = performance.now();
  }
}

function returnToMenu() {
  gameStarted = false;
  gamePaused = false;
  gameOver = false;
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  resetGame();
  showOverlay(menuOverlay);
  setPlayingUI(false);
  draw();
}

function triggerGameOver() {
  gameOver = true;
  if (gameOverScore) gameOverScore.textContent = "Счёт: " + score;
  showOverlay(gameOverOverlay);
  setPlayingUI(false);
}

// Обновление физики
function update(dt) {
  if (!gameStarted || gamePaused || gameOver) return;
  const scale = dt * 60;

  // Ввод: приоритет клавиатуры/тача, иначе сглаженный гироскоп
  let inputX = 0;
  if (keys.left || touch.left) inputX -= 1;
  if (keys.right || touch.right) inputX += 1;

  if (inputX === 0 && gyroBound) {
    smoothTilt += (rawTilt - smoothTilt) * Math.min(1, 0.18 * scale);
    inputX = smoothTilt;
  } else {
    smoothTilt *= 0.8;
  }

  player.vx = inputX * player.maxSpeed;
  if (player.vx > 0.25) player.facing = 1;
  else if (player.vx < -0.25) player.facing = -1;

  player.x += player.vx * scale;
  const prevBottom = player.y + player.height;
  player.vy += player.gravity * scale;
  player.y += player.vy * scale;
  player.animTime += dt;

  // Проход сквозь боковые границы экрана
  if (player.x + player.width < 0) player.x = canvas.width;
  if (player.x > canvas.width) player.x = -player.width;

  // Движение платформ
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (p.type === "moving") {
      p.x += p.vx * scale;
      if (p.x <= 0) {
        p.x = 0;
        p.vx = Math.abs(p.vx);
      } else if (p.x + p.width >= canvas.width) {
        p.x = canvas.width - p.width;
        p.vx = -Math.abs(p.vx);
      }
    }
    if (p.broken) {
      p.breakTimer += dt;
      p.y += 180 * dt;
    }
  }

  // Коллизии с платформами только при падении
  if (player.vy > 0) {
    const currBottom = player.y + player.height;
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (p.broken) continue;

      const overlapsX =
        player.x + player.width * 0.82 > p.x &&
        player.x + player.width * 0.18 < p.x + p.width;
      const crossedTop = prevBottom <= p.y + 8 && currBottom >= p.y;

      if (overlapsX && crossedTop) {
        if (p.type === "broken") {
          p.broken = true;
        } else {
          player.y = p.y - player.height;
          player.vy = -player.jumpForce;
          break;
        }
      }
    }
  }

  // Прокрутка камеры вверх
  const thresholdY = canvas.height * 0.42;
  if (player.y < thresholdY) {
    const diff = thresholdY - player.y;
    player.y = thresholdY;
    cameraY += diff;
    bgScrollY = (bgScrollY + diff * 0.35) % canvas.height;
    for (let i = 0; i < platforms.length; i++) {
      platforms[i].y += diff;
    }
    score += Math.floor(diff);
    updateScoreUI();
  }

  // Удаление нижних платформ и генерация верхних
  let highestY = canvas.height;
  let lastSafeX = canvas.width / 2 - PLATFORM_W / 2;
  for (let i = platforms.length - 1; i >= 0; i--) {
    if (platforms[i].y > canvas.height + 60) {
      platforms.splice(i, 1);
    } else if (platforms[i].y < highestY && platforms[i].type !== "broken") {
      highestY = platforms[i].y;
      lastSafeX = platforms[i].x;
    }
  }

  while (highestY > -canvas.height * 0.5) {
    highestY -= Math.floor(Math.random() * (MAX_GAP_Y - MIN_GAP_Y + 1)) + MIN_GAP_Y;
    lastSafeX = spawnTier(highestY, lastSafeX);
  }

  // Падение ниже экрана
  if (player.y > canvas.height + 40) {
    triggerGameOver();
  }
}

// Отрисовка
function drawBackground() {
  if (assetsLoaded.bg) {
    const img = assets.bg;
    ctx.drawImage(img, 0, bgScrollY, canvas.width, canvas.height);
    ctx.drawImage(img, 0, bgScrollY - canvas.height, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#e0d8c8";
    ctx.lineWidth = 1;
    for (let y = (bgScrollY % 32); y < canvas.height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  }
}

function drawPlatforms() {
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    ctx.save();
    if (p.broken) {
      ctx.globalAlpha = Math.max(0, 1 - p.breakTimer * 2.2);
    }

    let img = null;
    if (p.type === "normal" && assetsLoaded.platformNormal) img = assets.platformNormal;
    else if (p.type === "moving" && assetsLoaded.platformMoving) img = assets.platformMoving;
    else if (p.type === "broken" && assetsLoaded.platformBroken) img = assets.platformBroken;

    if (img) {
      ctx.drawImage(img, p.x, p.y, p.width, p.height);
    } else {
      ctx.fillStyle =
        p.type === "normal" ? "#2ecc71" : p.type === "moving" ? "#3498db" : "#e74c3c";
      ctx.fillRect(p.x, p.y, p.width, p.height);
    }
    ctx.restore();
  }
}

function drawPlayer() {
  ctx.save();
  const cx = player.x + player.width / 2;
  const cy = player.y + player.height / 2;
  ctx.translate(cx, cy);
  if (player.facing < 0) ctx.scale(-1, 1);

  if (assetsLoaded.playerSheet) {
    const sheet = assets.playerSheet;
    const frames = 3; // ожидается горизонтальный спрайт-лист (прыжок, полёт, падение)
    const fw = sheet.naturalWidth / frames;
    const fh = sheet.naturalHeight;
    let frameIndex = 0;
    if (player.vy < -5) frameIndex = 0;
    else if (player.vy <= 3) frameIndex = 1;
    else frameIndex = 2;

    if (fw > 0 && fh > 0 && sheet.naturalWidth >= sheet.naturalHeight * 1.5) {
      ctx.drawImage(
        sheet,
        frameIndex * fw,
        0,
        fw,
        fh,
        -player.width / 2,
        -player.height / 2,
        player.width,
        player.height
      );
      ctx.restore();
      return;
    }
  }

  if (assetsLoaded.player) {
    ctx.drawImage(
      assets.player,
      -player.width / 2,
      -player.height / 2,
      player.width,
      player.height
    );
  } else {
    ctx.fillStyle = "#ffcc00";
    ctx.fillRect(-player.width / 2, -player.height / 2, player.width, player.height);
  }
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBackground();
  drawPlatforms();
  drawPlayer();
}

function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  update(dt);
  draw();
  if (gameStarted && !gameOver) {
    rafId = requestAnimationFrame(loop);
  }
}

// Кнопки интерфейса
if (startBtn) startBtn.addEventListener("click", startGame);
if (pauseBtn) pauseBtn.addEventListener("click", togglePause);
if (resumeBtn) resumeBtn.addEventListener("click", togglePause);
if (restartPauseBtn) restartPauseBtn.addEventListener("click", startGame);
if (menuPauseBtn) menuPauseBtn.addEventListener("click", returnToMenu);
if (retryBtn) retryBtn.addEventListener("click", startGame);
if (menuOverBtn) menuOverBtn.addEventListener("click", returnToMenu);

// Начальная отрисовка
resetGame();
updateBestUI();
showOverlay(menuOverlay);
setPlayingUI(false);
draw();
