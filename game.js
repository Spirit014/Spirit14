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
  player: new Image()
};

const patterns = {
  platformNormal: null,
  platformMoving: null,
  platformBroken: null
};

function loadTexture(img, paths, patternKey) {
  let idx = 0;
  img.onload = () => {
    img._ready = true;
    if (patternKey && img.naturalWidth > 0 && img.naturalHeight > 0) {
      try {
        patterns[patternKey] = ctx.createPattern(img, "repeat");
      } catch (_) {
        patterns[patternKey] = null;
      }
    }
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

loadTexture(textures.bg, ["assets/pg.png", "./assets/pg.png", "assets/background.png"], null);
loadTexture(textures.platformNormal, ["assets/platform_normal.png", "./assets/platform_normal.png"], "platformNormal");
loadTexture(textures.platformMoving, ["assets/platform_moving.png", "./assets/platform_moving.png"], "platformMoving");
loadTexture(textures.platformBroken, ["assets/platform_broken.png", "./assets/platform_broken.png"], "platformBroken");
loadTexture(textures.player, ["assets/player.png", "./assets/player.png"], null);

let bgScrollY = 0;
let lastFacing = 1; // 1 = right, -1 = left

// Scale sizes relative to the reference screenshot so platforms/UI feel spacious
// and the player is ~1.5x larger than on the reference screenshot.
const REF_WIDTH = 390;
function getScale() {
  return Math.max(1, Math.min(1.65, (canvas.width || REF_WIDTH) / REF_WIDTH * 1.18));
}

const BASE_PLAYER_SIZE = 40;
const PLAYER_SCALE = 1.5; // ~1.5x larger than on the reference screenshot

const player = {
  x: canvas.width / 2 - (BASE_PLAYER_SIZE * PLAYER_SCALE) / 2,
  y: canvas.height - 150,
  width: BASE_PLAYER_SIZE * PLAYER_SCALE,
  height: BASE_PLAYER_SIZE * PLAYER_SCALE,
  vx: 0,
  vy: 0,
  maxSpeed: 8.5,
  jumpForce: 13.5,
  color: "#ffcc00"
};

const platforms = [];
const platformWidth = 104;
const platformHeight = 24;
const minGapY = 72;
const maxGapY = 132;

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
    const maxStep = Math.min(220, canvas.width * 0.58);
    const minReach = Math.max(0, prevSafeX - maxStep);
    const maxReach = Math.min(canvas.width - platformWidth, prevSafeX + maxStep);
    safeX = minReach + Math.random() * Math.max(1, maxReach - minReach);
  }

  platforms.push({
    x: safeX,
    y,
    width: platformWidth,
    height: platformHeight,
    type: safeType,
    vx: safeType === "moving" ? (Math.random() > 0.5 ? 1.8 : -1.8) : 0,
    broken: false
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
    y: canvas.height - 110,
    width: platformWidth,
    height: platformHeight,
    type: "normal",
    vx: 0,
    broken: false
  });

  let currentY = canvas.height - 180;
  while (currentY > -canvas.height) {
    lastSafeX = spawnTier(currentY, lastSafeX);
    currentY -= Math.floor(Math.random() * (maxGapY - minGapY + 1)) + minGapY;
  }
}

function resetPlayer() {
  const s = getScale();
  player.width = BASE_PLAYER_SIZE * PLAYER_SCALE * Math.min(1.25, Math.max(1, s * 0.92));
  player.height = player.width;
  player.x = canvas.width / 2 - player.width / 2;
  player.y = canvas.height - 165;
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

    while (platforms.length > 0 && platforms[0].y > canvas.height + 50) {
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
  const s = getScale();
  const w = plat.width * Math.min(1.22, Math.max(1, s * 0.9));
  const h = plat.height * Math.min(1.25, Math.max(1, s * 0.92));
  const x = plat.x - (w - plat.width) / 2;
  const y = plat.y - (h - plat.height) / 2;

  let fallback = "#2ecc71";
  let border = "#1f9d55";
  let pattern = patterns.platformNormal;
  let img = textures.platformNormal;

  if (plat.type === "moving") {
    fallback = "#3498db";
    border = "#2176b5";
    pattern = patterns.platformMoving;
    img = textures.platformMoving;
  } else if (plat.type === "broken") {
    fallback = "#e74c3c";
    border = "#b83227";
    pattern = patterns.platformBroken;
    img = textures.platformBroken;
  }

  ctx.save();
  roundRectPath(x, y, w, h, 6);
  ctx.clip();

  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(x, y, w, h);
  } else if (img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, x, y, w, h);
  } else {
    ctx.fillStyle = fallback;
    ctx.fillRect(x, y, w, h);
  }

  ctx.fillStyle = plat.type === "moving"
    ? "rgba(52, 152, 219, 0.22)"
    : plat.type === "broken"
      ? "rgba(231, 76, 60, 0.26)"
      : "rgba(46, 204, 113, 0.16)";
  ctx.fillRect(x, y, w, h);

  ctx.restore();

  ctx.save();
  roundRectPath(x, y, w, h, 6);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawPlayerShape() {
  const img = textures.player;
  ctx.save();
  roundRectPath(player.x, player.y, player.width, player.height, 8);
  ctx.clip();

  if (img.complete && img.naturalWidth > 0) {
    ctx.save();
    if (lastFacing === -1) {
      ctx.translate(player.x + player.width / 2, player.y + player.height / 2);
      ctx.scale(-1, 1);
      ctx.drawImage(img, -player.width / 2, -player.height / 2, player.width, player.height);
    } else {
      ctx.drawImage(img, player.x, player.y, player.width, player.height);
    }
    ctx.restore();
  } else {
    ctx.fillStyle = player.color;
    ctx.fillRect(player.x, player.y, player.width, player.height);
  }

  ctx.restore();

  ctx.save();
  roundRectPath(player.x, player.y, player.width, player.height, 8);
  ctx.strokeStyle = "rgba(255, 204, 0, 0.85)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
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
