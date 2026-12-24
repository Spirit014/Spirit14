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

  // Версия кэша для принудительного обновления картинок на GitHub Pages
  const ASSET_VER = "?v=" + Date.now().toString().slice(-6);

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

  function loadImg(candidates) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    let idx = 0;
    img._loaded = false;
    img._failed = false;

    const tryNext = () => {
      if (idx >= candidates.length) {
        img._failed = true;
        return;
      }
      const url = candidates[idx++];
      img.src = url + (url.includes("?") ? "&" : "?") + "t=" + Math.floor(Date.now() / 60000);
    };

    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        img._loaded = true;
      } else {
        tryNext();
      }
    };
    img.onerror = tryNext;
    tryNext();
    return img;
  }

  // Пробуем разные возможные пути (вдруг репозитории/папки отличаются на Pages)
  const assets = {
    background: loadImg([
      "assets/pg.png",
      "./assets/pg.png",
      "/assets/pg.png",
      "Spirit14/assets/pg.png",
      "assets/background.png"
    ]),
    platformNormal: loadImg([
      "assets/platform_normal.png",
      "./assets/platform_normal.png",
      "assets/platform.png"
    ]),
    platformMoving: loadImg([
      "assets/platform_moving.png",
      "./assets/platform_moving.png"
    ]),
    platformBroken: loadImg([
      "assets/platform_broken.png",
      "./assets/platform_broken.png"
    ]),
    player: loadImg([
      "assets/player.png",
      "./assets/player.png"
    ]),
    playerSheet: loadImg([
      "assets/player_sheet.png",
      "./assets/player_sheet.png"
    ])
  };

  let score = 0;
  let highScore = Number(localStorage.getItem("doodleHighScore") || 0);
  let cameraY = 0;
  let startY = logicalHeight - 180;

  const player = {
    x: LOGICAL_WIDTH / 2 - 28,
    y: startY,
    width: 56,
    height: 56,
    vx: 0,
    vy: 0,
    gravity: 0.35,
    jumpStrength: -11.5,
    facing: "right"
  };

  const platformWidth = 80;
  const platformHeight = 22;
  let platforms = [];

  function createPlatform(y, forceNormal = false) {
    let type = "normal";
    if (!forceNormal) {
      const r = Math.random();
      if (r < 0.16) type = "broken";
      else if (r < 0.38) type = "moving";
    }
    return {
      x: Math.random() * (LOGICAL_WIDTH - platformWidth),
      y,
      width: platformWidth,
      height: platformHeight,
      type,
      vx: type === "moving" ? (Math.random() < 0.5 ? -1.8 : 1.8) : 0,
      broken: false,
      fallVy: 0
    };
  }

  function initPlatforms() {
    platforms = [
      {
        x: LOGICAL_WIDTH / 2 - platformWidth / 2,
        y: logicalHeight - 95,
        width: platformWidth,
        height: platformHeight,
        type: "normal",
        vx: 0,
        broken: false,
        fallVy: 0
      }
    ];
    let y = logicalHeight - 170;
    while (y > -12000) {
      platforms.push(createPlatform(y));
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

    for (const p of platforms) {
      if (p.type === "moving") {
        p.x += p.vx;
        if (p.x <= 0) {
          p.x = 0;
          p.vx = Math.abs(p.vx);
        } else if (p.x + p.width >= LOGICAL_WIDTH) {
          p.x = LOGICAL_WIDTH - p.width;
          p.vx = -Math.abs(p.vx);
        }
      }
      if (p.broken) {
        p.fallVy += 0.45;
        p.y += p.fallVy;
      }
    }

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
        if (p.broken) continue;
        const withinX =
          player.x + player.width * 0.78 > p.x && player.x + player.width * 0.22 < p.x + p.width;
        if (withinX && foot <= p.y + p.height && nextFoot >= p.y) {
          if (p.type === "broken") {
            p.broken = true;
            p.fallVy = 2;
          } else {
            player.vy = player.jumpStrength;
            break;
          }
        }
      }
    }

    let top = platforms[platforms.length - 1];
    while (top && top.y > cameraY - 260) {
      const nextY = top.y - (Math.random() * 55 + 50);
      top = createPlatform(nextY);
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

  function drawPlatform(p) {
    let img = assets.platformNormal;
    let fallbackColor = "#76b82a";
    if (p.type === "moving") {
      img = assets.platformMoving;
      fallbackColor = "#2196f3";
    } else if (p.type === "broken") {
      img = assets.platformBroken;
      fallbackColor = "#8d6e63";
    }

    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, p.x, p.y, p.width, p.height);
    } else {
      ctx.fillStyle = fallbackColor;
      ctx.fillRect(p.x, p.y, p.width, p.height);
    }
  }

  function drawPlayer() {
    const img =
      assets.player.complete && assets.player.naturalWidth > 0
        ? assets.player
        : assets.playerSheet.complete && assets.playerSheet.naturalWidth > 0
          ? assets.playerSheet
          : null;

    if (img) {
      ctx.save();
      // Если используется спрайт-лист player_sheet.png, берём первый кадр по ширине
      const isSheet = img === assets.playerSheet && img.naturalWidth > img.naturalHeight * 1.3;
      const sx = 0;
      const sy = 0;
      const sw = isSheet ? Math.floor(img.naturalWidth / 2) : img.naturalWidth;
      const sh = img.naturalHeight;

      if (player.facing === "left") {
        ctx.translate(player.x + player.width / 2, player.y + player.height / 2);
        ctx.scale(-1, 1);
        ctx.drawImage(img, sx, sy, sw, sh, -player.width / 2, -player.height / 2, player.width, player.height);
      } else {
        ctx.drawImage(img, sx, sy, sw, sh, player.x, player.y, player.width, player.height);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = "#ff6b35";
      ctx.fillRect(player.x, player.y, player.width, player.height);
    }
  }

  function drawAssetDebugBadge() {
    const missing = [];
    if (!(assets.platformNormal.complete && assets.platformNormal.naturalWidth > 0)) missing.push("normal");
    if (!(assets.platformMoving.complete && assets.platformMoving.naturalWidth > 0)) missing.push("moving");
    if (!(assets.platformBroken.complete && assets.platformBroken.naturalWidth > 0)) missing.push("broken");
    if (
      !(assets.player.complete && assets.player.naturalWidth > 0) &&
      !(assets.playerSheet.complete && assets.playerSheet.naturalWidth > 0)
    ) {
      missing.push("player");
    }

    if (missing.length > 0) {
      ctx.fillStyle = "rgba(17, 24, 39, 0.72)";
      ctx.fillRect(12, logicalHeight - 36, LOGICAL_WIDTH - 24, 24);
      ctx.fillStyle = "#fde047";
      ctx.font = "bold 12px monospace";
      ctx.fillText("404 assets: " + missing.join(", "), 20, logicalHeight - 20);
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
        drawPlatform(p);
      }
      drawPlayer();

      ctx.restore();

      ctx.fillStyle = "#1f2937";
      ctx.font = "bold 20px Arial";
      ctx.fillText("Счет: " + score, 16, 36);
      ctx.fillText("Рекорд: " + highScore, 16, 62);
    }

    drawAssetDebugBadge();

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
