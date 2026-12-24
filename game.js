(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (!canvas || !ctx) return;

  const PHASE = { MENU: "menu", PLAYING: "playing", GAMEOVER: "gameover" };
  let phase = PHASE.MENU;

  const LOGICAL_WIDTH = 390;
  let logicalHeight = 844;
  let scaleX = 1;
  let scaleY = 1;

  function syncCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width || window.innerWidth));
    const cssH = Math.max(1, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    logicalHeight = Math.max(520, (cssH / cssW) * LOGICAL_WIDTH);
    scaleX = canvas.width / LOGICAL_WIDTH;
    scaleY = canvas.height / logicalHeight;
  }

  syncCanvasSize();
  window.addEventListener("resize", syncCanvasSize);

  function loadImg(paths) {
    const img = new Image();
    let i = 0;
    img.onerror = () => {
      i += 1;
      if (i < paths.length) img.src = paths[i];
    };
    img.src = paths[0];
    return img;
  }

  const assets = {
    background: loadImg(["assets/background.png", "assets/pg.png", "pg.png"]),
    platform: loadImg(["assets/platform.png", "platform.png"]),
    playerRight: loadImg(["assets/player_right.png", "player_right.png"]),
    playerLeft: loadImg(["assets/player_left.png", "player_left.png"])
  };

  let score = 0;
  let highScore = Number(localStorage.getItem("doodleHighScore") || 0);
  let cameraY = 0;
  let startY = logicalHeight - 180;

  const player = {
    x: LOGICAL_WIDTH / 2 - 26,
    y: startY,
    width: 52,
    height: 52,
    vx: 0,
    vy: 0,
    gravity: 0.35,
    jumpStrength: -11.5,
    facing: "right"
  };

  const platformWidth = 78;
  const platformHeight = 20;
  let platforms = [];

  function initPlatforms() {
    platforms = [
      {
        x: LOGICAL_WIDTH / 2 - platformWidth / 2,
        y: logicalHeight - 95,
        width: platformWidth,
        height: platformHeight
      }
    ];
    let y = logicalHeight - 170;
    while (y > -12000) {
      platforms.push({
        x: Math.random() * (LOGICAL_WIDTH - platformWidth),
        y,
        width: platformWidth,
        height: platformHeight
      });
      y -= Math.random() * 55 + 50;
    }
  }

  function findMenuOverlays() {
    const selectors = [
      "#startScreen",
      "#menu",
      "#gameOverScreen",
      ".start-screen",
      ".menu-overlay",
      ".overlay",
      "[data-menu]"
    ];
    const found = new Set();
    selectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        if (el !== canvas && !el.contains(canvas)) found.add(el);
      });
    });
    return [...found];
  }

  function setOverlaysHidden(hidden) {
    findMenuOverlays().forEach((el) => {
      el.style.display = hidden ? "none" : "";
      el.style.pointerEvents = hidden ? "none" : "";
    });
  }

  function startGame() {
    syncCanvasSize();
    score = 0;
    cameraY = 0;
    startY = logicalHeight - 180;
    player.x = LOGICAL_WIDTH / 2 - player.width / 2;
    player.y = startY;
    player.vx = 0;
    player.vy = player.jumpStrength;
    player.facing = "right";
    initPlatforms();
    phase = PHASE.PLAYING;
    setOverlaysHidden(true);
  }

  function bindStartButtons() {
    const buttons = [...document.querySelectorAll("button, [role='button'], .btn, .play-btn")];
    buttons.forEach((btn) => {
      if (btn.dataset.doodleBound) return;
      const label = (btn.textContent || "").trim().toLowerCase();
      const id = (btn.id || "").toLowerCase();
      if (
        id.includes("play") ||
        id.includes("start") ||
        label.includes("играть") ||
        label.includes("старт") ||
        label.includes("заново") ||
        label.includes("restart")
      ) {
        btn.dataset.doodleBound = "1";
        const handler = (e) => {
          e.preventDefault();
          e.stopPropagation();
          startGame();
        };
        btn.addEventListener("pointerup", handler, { capture: true });
        btn.addEventListener("click", handler, { capture: true });
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindStartButtons);
  } else {
    bindStartButtons();
  }

  const keys = {};
  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (phase !== PHASE.PLAYING && (e.code === "Space" || e.code === "Enter")) {
      startGame();
    }
  });
  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  window.addEventListener(
    "touchmove",
    (e) => {
      if (phase !== PHASE.PLAYING || !e.touches.length) return;
      const rect = canvas.getBoundingClientRect();
      const relX = ((e.touches[0].clientX - rect.left) / Math.max(rect.width, 1)) * LOGICAL_WIDTH;
      player.vx = (relX - LOGICAL_WIDTH / 2) * 0.08;
      if (player.vx > 0.35) player.facing = "right";
      else if (player.vx < -0.35) player.facing = "left";
    },
    { passive: true }
  );

  window.addEventListener(
    "deviceorientation",
    (e) => {
      if (phase !== PHASE.PLAYING || e.gamma === null) return;
      player.vx = e.gamma * 0.42;
      if (player.vx > 0.35) player.facing = "right";
      else if (player.vx < -0.35) player.facing = "left";
    },
    true
  );

  canvas.addEventListener("click", () => {
    if (phase === PHASE.GAMEOVER) startGame();
  });

  function update() {
    if (phase !== PHASE.PLAYING) return;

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

    const targetCam = player.y - logicalHeight * 0.42;
    if (targetCam < cameraY) cameraY -= (cameraY - targetCam) * 0.12;

    const currentScore = Math.max(0, Math.floor((startY - player.y) / 10));
    if (currentScore > score) {
      score = currentScore;
      if (score > highScore) {
        highScore = score;
        localStorage.setItem("doodleHighScore", String(highScore));
      }
    }

    if (player.vy > 0) {
      const foot = player.y + player.height;
      const nextFoot = foot + player.vy;
      for (const p of platforms) {
        const withinX =
          player.x + player.width * 0.78 > p.x && player.x + player.width * 0.22 < p.x + p.width;
        if (withinX && foot <= p.y + p.height && nextFoot >= p.y) {
          player.vy = player.jumpStrength;
          break;
        }
      }
    }

    let top = platforms[platforms.length - 1];
    while (top && top.y > cameraY - 260) {
      top = {
        x: Math.random() * (LOGICAL_WIDTH - platformWidth),
        y: top.y - (Math.random() * 55 + 50),
        width: platformWidth,
        height: platformHeight
      };
      platforms.push(top);
    }

    platforms = platforms.filter((p) => p.y - cameraY < logicalHeight + 120);

    if (player.y - cameraY > logicalHeight + 120) {
      phase = PHASE.GAMEOVER;
      setOverlaysHidden(false);
    }
  }

  function drawBackground() {
    const bg = assets.background;
    if (bg.complete && bg.naturalWidth > 0 && bg.naturalHeight > 0) {
      const tileH = LOGICAL_WIDTH * (bg.naturalHeight / bg.naturalWidth);
      let y0 = (-(cameraY * 0.35)) % tileH;
      if (y0 > 0) y0 -= tileH;
      for (let y = y0; y < logicalHeight; y += tileH) {
        ctx.drawImage(bg, 0, y, LOGICAL_WIDTH, tileH);
      }
    } else {
      ctx.fillStyle = "#f4f3ea";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, logicalHeight);
    }
  }

  function draw() {
    ctx.save();
    ctx.scale(scaleX, scaleY);
    ctx.clearRect(0, 0, LOGICAL_WIDTH, logicalHeight);

    drawBackground();

    if (phase !== PHASE.MENU) {
      ctx.save();
      ctx.translate(0, -cameraY);

      for (const p of platforms) {
        if (assets.platform.complete && assets.platform.naturalWidth > 0) {
          ctx.drawImage(assets.platform, p.x, p.y, p.width, p.height);
        } else {
          ctx.fillStyle = "#76b82a";
          ctx.fillRect(p.x, p.y, p.width, p.height);
        }
      }

      const sprite = player.facing === "left" ? assets.playerLeft : assets.playerRight;
      if (sprite.complete && sprite.naturalWidth > 0) {
        ctx.drawImage(sprite, player.x, player.y, player.width, player.height);
      } else {
        ctx.fillStyle = "#ff6b35";
        ctx.fillRect(player.x, player.y, player.width, player.height);
      }

      ctx.restore();

      ctx.fillStyle = "#1f2937";
      ctx.font = "bold 20px Arial";
      ctx.fillText("Счет: " + score, 16, 36);
      ctx.fillText("Рекорд: " + highScore, 16, 62);
    }

    if (phase === PHASE.GAMEOVER) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, logicalHeight);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.font = "bold 30px Arial";
      ctx.fillText("ИГРА ОКОНЧЕНА", LOGICAL_WIDTH / 2, logicalHeight / 2 - 24);
      ctx.font = "20px Arial";
      ctx.fillText("Счет: " + score, LOGICAL_WIDTH / 2, logicalHeight / 2 + 16);
      ctx.fillText("Нажми, чтобы начать заново", LOGICAL_WIDTH / 2, logicalHeight / 2 + 52);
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
})();
