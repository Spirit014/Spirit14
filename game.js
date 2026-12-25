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

// Gyroscope-only control state
let currentTilt = 0;
let gyroBound = false;

// Textures loaded from assets/ (mapped onto existing shapes/forms)
const textures = {
  bg: new Image(),
  platformNormal: new Image(),
  platformMoving: new Image(),
  platformBroken: new Image(),
  player: new Image(),
  spring: new Image()
};

function loadTexture(img, paths) {
  let idx = 0;
  img.onload = () => {
    img._ready = true;
  };
  img.onerror = () => {
    idx += 1;
    if (idx < paths.length) {
      img.src = paths[idx];
    } else {
      img._failed = true;
    }
  };
  img.src = paths[0];
}

loadTexture(textures.bg, ["assets/pg.png", "./assets/pg.png", "assets/background.png"]);
loadTexture(textures.platformNormal, ["assets/platform_normal.png", "./assets/platform_normal.png"]);
loadTexture(textures.platformMoving, ["assets/platform_moving.png", "./assets/platform_moving.png"]);
loadTexture(textures.platformBroken, ["assets/platform_broken.png", "./assets/platform_broken.png"]);
loadTexture(textures.player, ["assets/player.png", "./assets/player.png"]);
loadTexture(textures.spring, ["assets/spring.png", "./assets/spring.png"]);

let bgScrollY = 0;
let lastFacing = 1; // 1 = right, -1 = left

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

const platforms = [];
const platformWidth = 80;
const platformHeight = 15;
const minGapY = 65;
const maxGapY = 125;

// Spring / trampoline on normal platforms (~4 platforms jump boost)
const springChance = 0.18;
const springJumpForce = 24.5;

// Rare broken platform scheduling (every 10-15 tiers)
const minBrokenTierGap = 10;
const maxBrokenTierGap = 15;
let tiersSinceBroken = 0;
let nextBrokenTierInterval = getRandomBrokenInterval();

function getRandomBrokenInterval() {
  return (
    Math.floor(Math.random() * (maxBrokenTierGap - minBrokenTierGap + 1)) +
    minBrokenTierGap
  );
}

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
  if (touchZones) touchZones.classList.add("hidden");
}

function pickSafeX(excludeX = null) {
  const maxX = Math.max(0, canvas.width - platformWidth);
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = Math.random() * maxX;
    if (excludeX === null || Math.abs(candidate - excludeX) >= platformWidth + 28) {
      return candidate;
    }
  }
  if (excludeX === null) return maxX / 2;
  return excludeX > maxX / 2 ? 0 : maxX;
}

function spawnTier(y, prevSafeX = null) {
  tiersSinceBroken += 1;
  const safeType = Math.random() > 0.65 ? "moving" : "normal";
  let safeX = pickSafeX(prevSafeX);

  if (prevSafeX !== null) {
    const maxStep = 220;
    const minReach = Math.max(0, prevSafeX - maxStep);
    const maxReach = Math.min(canvas.width - platformWidth, prevSafeX + maxStep);
    safeX = minReach + Math.random() * Math.max(1, maxReach - minReach);
  }

  const hasSpring = safeType === "normal" && Math.random() < springChance;
  const springOffsetX = hasSpring
    ? Math.floor(14 + Math.random() * (platformWidth - 42))
    : 0;

  platforms.push({
    x: safeX,
    y,
    width: platformWidth,
    height: platformHeight,
    type: safeType,
    vx: safeType === "moving" ? (Math.random() > 0.5 ? 1.8 : -1.8) : 0,
    broken: false,
    spring: hasSpring
      ? {
          offsetX: springOffsetX,
          width: 18,
          height: 12,
          triggered: false
        }
      : null
  });

  if (tiersSinceBroken >= nextBrokenTierInterval && safeType === "normal") {
    const brokenX = pickSafeX(safeX);
    platforms.push({
      x: brokenX,
      y,
      width: platformWidth,
      height: platformHeight,
      type: "broken",
      vx: 0,
      broken: false
    });
    tiersSinceBroken = 0;
    nextBrokenTierInterval = getRandomBrokenInterval();
  }

  return safeX;
}

function createPlatforms() {
  platforms.length = 0;
  tiersSinceBroken = 0;
  nextBrokenTierInterval = getRandomBrokenInterval();

  let lastSafeX = canvas.width / 2 - platformWidth / 2;
  platforms.push({
    x: lastSafeX,
    y: canvas.height - 100,
    width: platformWidth,
    height: platformHeight,
    type: "normal",
    vx: 0,
    broken: false,
    spring: null
  });

  let currentY = canvas.height - 165;
  while (currentY > -canvas.height) {
    lastSafeX = spawnTier(currentY, lastSafeX);
    currentY -= Math.floor(Math.random() * (maxGapY - minGapY + 1)) + minGapY;
  }
}

function resetPlayer() {
  player.x = canvas.width / 2 - player.width / 2;
  player.y = canvas.height - 150;
  player.vx = 0;
  player.vy = -player.jumpForce;
  currentTilt = 0;
  lastFacing = 1;
}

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
  bgScrollY = 0;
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

if (startBtn) startBtn.addEventListener("click", startGame);
if (pauseBtn) pauseBtn.addEventListener("click", pauseGame);
if (resumeBtn) resumeBtn.addEventListener("click", resumeGame);
if (restartPauseBtn) restartPauseBtn.addEventListener("click", startGame);
if (menuPauseBtn) menuPauseBtn.addEventListener("click", goToMenu);
if (retryBtn) retryBtn.addEventListener("click", startGame);
if (menuOverBtn) menuOverBtn.addEventListener("click", goToMenu);

function update() {
  if (!gameStarted || gamePaused || gameOver) return;

  player.vx = currentTilt * player.maxSpeed;
  if (player.vx > 0.35) lastFacing = 1;
  else if (player.vx < -0.35) lastFacing = -1;

  player.x += player.vx;
  player.vy += 0.4;
  player.y += player.vy;

  if (player.x + player.width < 0) player.x = canvas.width;
  if (player.x > canvas.width) player.x = -player.width;

  if (player.y < canvas.height / 2 && player.vy < 0) {
    const diff = canvas.height / 2 - player.y;
    player.y = canvas.height / 2;
    bgScrollY += diff * 0.35;
    score += Math.floor(diff);
    updateScoreUI();

    platforms.forEach(plat => {
      plat.y += diff;
    });

    while (platforms.length > 0 && platforms[0].y > canvas.height + 40) {
      platforms.shift();
    }

    let highestY = platforms.reduce((minY, p) => Math.min(minY, p.y), canvas.height);
    let lastSafe = platforms.find(p => p.type !== "broken" && p.y === highestY);
    let prevSafeX = lastSafe ? lastSafe.x : canvas.width / 2 - platformWidth / 2;

    while (highestY > -canvas.height) {
      highestY -= Math.floor(Math.random() * (maxGapY - minGapY + 1)) + minGapY;
      prevSafeX = spawnTier(highestY, prevSafeX);
    }
  }

  platforms.forEach(plat => {
    if (plat.type === "moving") {
      plat.x += plat.vx;
      if (plat.x <= 0 || plat.x + plat.width >= canvas.width) {
        plat.vx = -plat.vx;
      }
    }
  });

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
        } else if (plat.spring) {
          const sx = plat.x + plat.spring.offsetX;
          const sw = plat.spring.width;
          const sh = plat.spring.height;
          const sy = plat.y - sh;
          const hitSpring =
            player.x + player.width > sx - 4 &&
            player.x < sx + sw + 4 &&
            player.y + player.height >= sy;
          if (hitSpring) {
            plat.spring.triggered = true;
            player.vy = -springJumpForce;
          } else {
            player.vy = -player.jumpForce;
          }
        } else {
          player.vy = -player.jumpForce;
        }
        break;
      }
    }
  }

  if (player.y > canvas.height) {
    triggerGameOver();
  }
}

function roundRectPath(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBackground() {
  const img = textures.bg;
  if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const tileH = canvas.width * (img.naturalHeight / img.naturalWidth);
    let offsetY = bgScrollY % tileH;
    if (offsetY > 0) offsetY -= tileH;
    for (let y = offsetY; y < canvas.height + tileH; y += tileH) {
      ctx.drawImage(img, 0, Math.floor(y), canvas.width, Math.ceil(tileH) + 1);
    }
  } else {
    ctx.fillStyle = "#f4f3ea";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function drawPlatformShape(plat) {
  let fallback = "#2ecc71";
  let img = textures.platformNormal;

  if (plat.type === "moving") {
    fallback = "#3498db";
    img = textures.platformMoving;
  } else if (plat.type === "broken") {
    fallback = "#e74c3c";
    img = textures.platformBroken;
  }

  // Визуально увеличиваем текстуру платформы под хитбокс (80x15), сохраняя хитбокс без изменений
  const visScaleX = 1.15;
  const visScaleY = 1.9;
  const drawW = plat.width * visScaleX;
  const drawH = plat.height * visScaleY;
  const drawX = plat.x - (drawW - plat.width) / 2;
  const drawY = plat.y - (drawH - plat.height) / 2;

  ctx.save();
  roundRectPath(drawX, drawY, drawW, drawH, 5);
  ctx.clip();

  if (img.complete && img.naturalWidth > 0) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  } else {
    ctx.fillStyle = fallback;
    ctx.fillRect(drawX, drawY, drawW, drawH);
  }

  ctx.restore();

  if (plat.spring) {
    const sx = plat.x + plat.spring.offsetX;
    const sw = plat.spring.width;
    const sh = plat.spring.triggered ? plat.spring.height + 6 : plat.spring.height;
    const sy = plat.y - sh + 2;

    ctx.save();
    if (textures.spring && textures.spring.complete && textures.spring.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(textures.spring, sx, sy, sw, sh);
    } else {
      const coils = 3;
      const stepY = sh / coils;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#e67e22";
      for (let c = 0; c < coils; c++) {
        const y0 = sy + c * stepY;
        ctx.beginPath();
        ctx.moveTo(sx + 2, y0 + stepY * 0.7);
        ctx.lineTo(sx + sw - 2, y0 + stepY * 0.2);
        ctx.stroke();
      }
      ctx.fillStyle = "#f1c40f";
      ctx.fillRect(sx, sy, sw, 4);
    }
    ctx.restore();
  }
}

function drawPlayerShape() {
  const img = textures.player;
  // Главный герой визуально в 1.5 раза больше хитбокса (40x40 -> 60x60), хитбокс не меняется
  const scale = 1.5;
  const drawW = player.width * scale;
  const drawH = player.height * scale;
  const drawX = player.x - (drawW - player.width) / 2;
  const drawY = player.y - (drawH - player.height) / 2;

  ctx.save();
  if (img.complete && img.naturalWidth > 0) {
    ctx.imageSmoothingEnabled = false;
    if (lastFacing === -1) {
      ctx.translate(drawX + drawW / 2, drawY + drawH / 2);
      ctx.scale(-1, 1);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    }
  } else {
    ctx.fillStyle = player.color;
    ctx.fillRect(drawX, drawY, drawW, drawH);
  }
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBackground();

  platforms.forEach(plat => {
    if (plat.broken) return;
    drawPlatformShape(plat);
  });

  if (gameStarted || gamePaused) {
    drawPlayerShape();
  }
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

updateBestUI();
createPlatforms();
resetPlayer();
showOverlay(menuOverlay);
setPlayingUI(false);
loop();
