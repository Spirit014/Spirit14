const canvas = document.getElementById("gameCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;

// Виртуальная логика кадра, чтобы перспектива и размер платформ не "приближались" на iPhone
const LOGICAL_WIDTH = 390;
let logicalHeight = 844;
let scaleX = 1;
let scaleY = 1;

function resizeCanvas() {
  if (!canvas || !ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssWidth = window.innerWidth;
  const cssHeight = window.innerHeight;

  canvas.style.width = cssWidth + "px";
  canvas.style.height = cssHeight + "px";
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);

  logicalHeight = Math.max(600, (cssHeight / Math.max(cssWidth, 1)) * LOGICAL_WIDTH);
  scaleX = canvas.width / LOGICAL_WIDTH;
  scaleY = canvas.height / logicalHeight;
}

resizeCanvas();
window.addEventListener("resize", resizeCanvas);

// Загрузка ассетов с безопасным фоллбэком по путям
function loadImageWithFallback(paths) {
  const img = new Image();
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
  return img;
}

const assets = {
  background: loadImageWithFallback([
    "assets/background.png",
    "assets/pg.png",
    "pg.png"
  ]),
  platform: loadImageWithFallback(["assets/platform.png", "platform.png"]),
  playerRight: loadImageWithFallback(["assets/player_right.png", "player_right.png"]),
  playerLeft: loadImageWithFallback(["assets/player_left.png", "player_left.png"]),
  spring: loadImageWithFallback(["assets/spring.png", "spring.png"]),
  monster: loadImageWithFallback(["assets/monster.png", "monster.png"])
};

let score = 0;
let highScore = Number(localStorage.getItem("doodleHighScore") || 0);
let cameraY = 0;
let gameStarted = false;
let isGameOver = false;

const player = {
  x: LOGICAL_WIDTH / 2 - 26,
  y: logicalHeight - 180,
  width: 52,
  height: 52,
  vx: 0,
  vy: 0,
  gravity: 0.35,
  jumpStrength: -11.5,
  facing: "right"
};

let platforms = [];
const platformWidth = 78;
const platformHeight = 20;

function initPlatforms() {
  platforms = [];
  platforms.push({
    x: LOGICAL_WIDTH / 2 - platformWidth / 2,
    y: logicalHeight - 90,
    width: platformWidth,
    height: platformHeight
  });

  let y = logicalHeight - 165;
  while (y > -10000) {
    platforms.push({
      x: Math.random() * (LOGICAL_WIDTH - platformWidth),
      y,
      width: platformWidth,
      height: platformHeight
    });
    y -= Math.random() * 55 + 50;
  }
}

initPlatforms();

function setMenuVisible(visible) {
  const overlays = document.querySelectorAll(
    "#startScreen, #menu, .start-screen, .menu-overlay, [data-menu]"
  );
  overlays.forEach((el) => {
    el.style.display = visible ? "" : "none";
  });
}

function startGame() {
  gameStarted = true;
  isGameOver = false;
  score = 0;
  cameraY = 0;
  player.x = LOGICAL_WIDTH / 2 - player.width / 2;
  player.y = logicalHeight - 180;
  player.vx = 0;
  player.vy = player.jumpStrength;
  initPlatforms();
  setMenuVisible(false);
}

// Привязка к кнопке "Играть" (если она есть в HTML)
function bindStartButtons() {
  const candidates = [
    document.getElementById("startBtn"),
    document.getElementById("playBtn"),
    ...document.querySelectorAll("button")
  ].filter(Boolean);

  candidates.forEach((btn) => {
    const text = (btn.textContent || "").trim().toLowerCase();
    if (
      btn.id === "startBtn" ||
      btn.id === "playBtn" ||
      text.includes("играть") ||
      text.includes("старт") ||
      text.includes("restart")
    ) {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        startGame();
      });
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bindStartButtons);
} else {
  bindStartButtons();
}

// Управление
const keys = {};
window.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (!gameStarted && (e.code === "Space" || e.code === "Enter")) {
    startGame();
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

window.addEventListener(
  "touchmove",
  (e) => {
    if (!gameStarted || !e.touches.length) return;
    const rect = canvas ? canvas.getBoundingClientRect() : { left: 0, width: window.innerWidth };
    const touchX = ((e.touches[0].clientX - rect.left) / Math.max(rect.width, 1)) * LOGICAL_WIDTH;
    player.vx = (touchX - LOGICAL_WIDTH / 2) * 0.08;
    if (player.vx > 0.3) player.facing = "right";
    else if (player.vx < -0.3) player.facing = "left";
  },
  { passive: true }
);

window.addEventListener(
  "deviceorientation",
  (e) => {
    if (!gameStarted || e.gamma === null) return;
    player.vx = e.gamma * 0.42;
    if (player.vx > 0.3) player.facing = "right";
    else if (player.vx < -0.3) player.facing = "left";
  },
  true
);

canvas?.addEventListener("click", () => {
  if (!gameStarted || isGameOver) {
    startGame();
  }
});

function update() {
  if (!gameStarted || isGameOver) return;

  if (keys["ArrowLeft"] || keys["KeyA"]) {
    player.vx = -6.5;
    player.facing = "left";
  } else if (keys["ArrowRight"] || keys["KeyD"]) {
    player.vx = 6.5;
    player.facing = "right";
  }

  player.x += player.vx;
  player.vy += player.gravity;
  player.y += player.vy;

  if (player.x > LOGICAL_WIDTH) player.x = -player.width;
  if (player.x + player.width < 0) player.x = LOGICAL_WIDTH;

  const targetCameraY = player.y - logicalHeight * 0.42;
  if (targetCameraY < cameraY) {
    cameraY -= (cameraY - targetCameraY) * 0.12;
  }

  const currentScore = Math.max(0, Math.floor((logicalHeight - 180 - player.y) / 10));
  if (currentScore > score) {
    score = currentScore;
    if (score > highScore) {
      highScore = score;
      localStorage.setItem("doodleHighScore", String(highScore));
    }
  }

  if (player.vy > 0) {
    const footY = player.y + player.height;
    const nextFootY = footY + player.vy;
    platforms.forEach((p) => {
      const withinX =
        player.x + player.width * 0.78 > p.x && player.x + player.width * 0.22 < p.x + p.width;
      if (withinX && footY <= p.y + p.height && nextFootY >= p.y) {
        player.vy = player.jumpStrength;
      }
    });
  }

  let highest = platforms[platforms.length - 1];
  while (highest && highest.y > cameraY - 250) {
    const nextY = highest.y - (Math.random() * 55 + 50);
    highest = {
      x: Math.random() * (LOGICAL_WIDTH - platformWidth),
      y: nextY,
      width: platformWidth,
      height: platformHeight
    };
    platforms.push(highest);
  }

  platforms = platforms.filter((p) => p.y - cameraY < logicalHeight + 120);

  if (player.y - cameraY > logicalHeight + 120) {
    isGameOver = true;
    setMenuVisible(true);
  }
}

function drawBackground() {
  const bg = assets.background;
  if (bg.complete && bg.naturalWidth > 0 && bg.naturalHeight > 0) {
    const tileHeight = LOGICAL_WIDTH * (bg.naturalHeight / bg.naturalWidth);
    let offsetY = (-(cameraY * 0.35)) % tileHeight;
    if (offsetY > 0) offsetY -= tileHeight;

    for (let y = offsetY; y < logicalHeight; y += tileHeight) {
      ctx.drawImage(bg, 0, y, LOGICAL_WIDTH, tileHeight);
    }
  } else {
    ctx.fillStyle = "#eef3f7";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, logicalHeight);
  }
}

function draw() {
  if (!canvas || !ctx) return;

  ctx.save();
  ctx.scale(scaleX, scaleY);
  ctx.clearRect(0, 0, LOGICAL_WIDTH, logicalHeight);

  drawBackground();

  ctx.save();
  ctx.translate(0, -cameraY);

  platforms.forEach((p) => {
    if (assets.platform.complete && assets.platform.naturalWidth > 0) {
      ctx.drawImage(assets.platform, p.x, p.y, p.width, p.height);
    } else {
      ctx.fillStyle = "#76b82a";
      ctx.fillRect(p.x, p.y, p.width, p.height);
    }
  });

  const sprite = player.facing === "left" ? assets.playerLeft : assets.playerRight;
  if (sprite.complete && sprite.naturalWidth > 0) {
    ctx.drawImage(sprite, player.x, player.y, player.width, player.height);
  } else {
    ctx.fillStyle = "#ff6b35";
    ctx.fillRect(player.x, player.y, player.width, player.height);
  }

  ctx.restore();

  if (gameStarted) {
    ctx.fillStyle = "#1f2937";
    ctx.font = "bold 20px Arial";
    ctx.fillText("Счет: " + score, 16, 36);
    ctx.fillText("Рекорд: " + highScore, 16, 62);
  }

  if (gameStarted && isGameOver) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, logicalHeight);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "bold 30px Arial";
    ctx.fillText("ИГРА ОКОНЧЕНА", LOGICAL_WIDTH / 2, logicalHeight / 2 - 20);
    ctx.font = "20px Arial";
    ctx.fillText("Счет: " + score, LOGICAL_WIDTH / 2, logicalHeight / 2 + 20);
    ctx.fillText("Нажми, чтобы начать заново", LOGICAL_WIDTH / 2, logicalHeight / 2 + 56);
    ctx.textAlign = "left";
  }

  ctx.restore();
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
