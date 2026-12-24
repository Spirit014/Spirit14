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
  // Touch zones disabled — gyroscope-only controls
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

  // Constrain horizontal distance from previous safe platform so jumps stay reachable
  if (prevSafeX !== null) {
    const maxStep = 220;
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

  // Rare broken platform: every 10-15 tiers, never next to a moving platform,
  // and strictly at the exact same height (y) as the normal platform.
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
    broken: false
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
}

// Gyroscope-only controls via deviceorientation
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
  player.x += player.vx;
  player.vy += 0.4;
  player.y += player.vy;

  if (player.x + player.width < 0) player.x = canvas.width;
  if (player.x > canvas.width) player.x = -player.width;

  if (player.y < canvas.height / 2 && player.vy < 0) {
    const diff = canvas.height / 2 - player.y;
    player.y = canvas.height / 2;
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

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  platforms.forEach(plat => {
    if (plat.broken) return;
    if (plat.type === "normal") ctx.fillStyle = "#2ecc71";
    else if (plat.type === "moving") ctx.fillStyle = "#3498db";
    else if (plat.type === "broken") ctx.fillStyle = "#e74c3c";
    ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
  });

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

updateBestUI();
createPlatforms();
resetPlayer();
showOverlay(menuOverlay);
setPlayingUI(false);
loop();
