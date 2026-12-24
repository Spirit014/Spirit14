// Полный бесконечный клон Doodle Jump (2D Canvas + Telegram WebApp + Web Audio)
(function () {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const CAMERA_ZOOM = 1.2;
  const W = canvas.width / CAMERA_ZOOM;
  const H = canvas.height / CAMERA_ZOOM;

  const hud = document.getElementById("hud");
  const hudScore = document.getElementById("hudScore");
  const hudBest = document.getElementById("hudBest");
  const menuBest = document.getElementById("menuBest");
  const touchZones = document.getElementById("touchZones");

  const menuOverlay = document.getElementById("menuOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const endOverlay = document.getElementById("endOverlay");
  const endTitle = document.getElementById("endTitle");
  const endStats = document.getElementById("endStats");

  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  if (tg) {
    tg.ready();
    tg.expand();
  }

  // Простой синтезатор звуков (Web Audio API, без внешних файлов)
  let audioCtx = null;
  let soundEnabled = true;
  function playTone(freq, endFreq, duration, type = "sine", vol = 0.08) {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (e) {}
  }

  const sfx = {
    jump: () => playTone(240, 520, 0.11, "triangle", 0.07),
    spring: () => playTone(320, 980, 0.22, "square", 0.06),
    propeller: () => playTone(420, 880, 0.35, "sawtooth", 0.04),
    jetpack: () => playTone(140, 260, 0.28, "sawtooth", 0.06),
    shoot: () => playTone(760, 220, 0.09, "square", 0.05),
    breakPlat: () => playTone(190, 75, 0.14, "sawtooth", 0.06),
    hit: () => playTone(520, 120, 0.16, "square", 0.07),
    gameOver: () => playTone(300, 70, 0.45, "sawtooth", 0.08)
  };

  function haptic(type, style) {
    if (!tg || !tg.HapticFeedback) return;
    if (type === "impact") tg.HapticFeedback.impactOccurred(style || "light");
    if (type === "notify") tg.HapticFeedback.notificationOccurred(style || "success");
  }

  let bestScore = 0;
  function loadBest() {
    try {
      bestScore = Math.max(bestScore, parseInt(localStorage.getItem("doodleBest") || "0", 10) || 0);
    } catch (e) {}
    if (tg && tg.CloudStorage) {
      tg.CloudStorage.getItem("doodleBest", (err, val) => {
        if (!err && val) {
          bestScore = Math.max(bestScore, parseInt(val, 10) || 0);
          syncBestLabels();
        }
      });
    }
    syncBestLabels();
  }

  function saveBest(val) {
    if (val <= bestScore) return;
    bestScore = val;
    try { localStorage.setItem("doodleBest", String(bestScore)); } catch (e) {}
    if (tg && tg.CloudStorage) {
      tg.CloudStorage.setItem("doodleBest", String(bestScore), () => {});
    }
    syncBestLabels();
  }

  function syncBestLabels() {
    hudBest.textContent = "РЕКОРД: " + bestScore;
    menuBest.textContent = "Рекорд: " + bestScore;
  }

  // Состояние игры
  let state = "menu"; // menu | play | pause | gameover
  let score = 0;
  let heightMeters = 0;
  let cameraOffset = 0;
  let time = 0;
  let shakeTimer = 0;
  let shakeMag = 0;
  let comboKills = 0;

  const player = {
    x: W / 2,
    y: H - 110,
    vx: 0,
    vy: -560,
    w: 36,
    h: 42,
    facing: 1,
    jetpackTimer: 0,
    propellerTimer: 0,
    shieldTimer: 0,
    shootAnim: 0,
    shootCooldown: 0,
    abductedBy: null
  };

  let platforms = [];
  let items = [];       // spring | trampoline | jetpack | propeller | shield
  let enemies = [];     // ufo | monster | jumper | shooter
  let enemyShots = [];
  let holes = [];       // black holes
  let projectiles = [];
  let particles = [];
  let highestGeneratedY = 0;

  const milestones = [
    { score: 500, label: "Doodler" },
    { score: 1500, label: "Andrew" },
    { score: 3000, label: "Sandra" },
    { score: 5000, label: "Nick" },
    { score: 8000, label: "Space Ace" },
    { score: 12000, label: "Legend" }
  ];

  const keys = {};
  let touchDir = 0;
  let tiltDir = 0;

  const GRAVITY = 980;
  const JUMP_VY = -560;
  const SPRING_VY = -730;
  const TRAMPOLINE_VY = -880;
  const PLAT_W = 64;
  const PLAT_H = 14;

  function addParticles(x, y, color, count = 8, speed = 130) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 35 + Math.random() * speed;
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
        size: 2.5 + Math.random() * 3
      });
    }
  }

  function triggerShake(mag = 6, dur = 0.22) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTimer = Math.max(shakeTimer, dur);
  }

  function makePlatform(x, y, type) {
    return {
      x,
      y,
      w: PLAT_W,
      h: PLAT_H,
      type: type || "normal", // normal | movingH | movingV | fragile | vanish
      baseY: y,
      dir: Math.random() < 0.5 ? -1 : 1,
      speed: 52 + Math.random() * 52,
      broken: false,
      breakVy: 0,
      used: false
    };
  }

  function resetWorld() {
    score = 0;
    heightMeters = 0;
    cameraOffset = 0;
    comboKills = 0;
    shakeTimer = 0;
    shakeMag = 0;

    platforms = [];
    items = [];
    enemies = [];
    enemyShots = [];
    holes = [];
    projectiles = [];
    particles = [];

    player.x = W / 2;
    player.y = H - 90;
    player.vx = 0;
    player.vy = JUMP_VY;
    player.facing = 1;
    player.jetpackTimer = 0;
    player.propellerTimer = 0;
    player.shieldTimer = 0;
    player.shootAnim = 0;
    player.shootCooldown = 0;
    player.abductedBy = null;

    let lastX = W / 2 - PLAT_W / 2;
    platforms.push(makePlatform(lastX, H - 42, "normal"));

    let y = H - 102;
    const maxDx = 115;
    while (y > -260) {
      const minX = Math.max(12, lastX - maxDx);
      const maxX = Math.min(W - PLAT_W - 12, lastX + maxDx);
      const x = minX + Math.random() * (maxX - minX);
      platforms.push(makePlatform(x, y, "normal"));
      lastX = x;
      y -= 48 + Math.random() * 18;
    }
    highestGeneratedY = y;
    generateAbove(highestGeneratedY - 700);
  }

  function getBiome() {
    const cycle = Math.floor(score / 2500) % 3;
    if (cycle === 0) return "notebook"; // Тетрадь
    if (cycle === 1) return "sky";      // Небо / облака
    return "space";                     // Космос
  }

  function generateAbove(targetY) {
    const difficulty = Math.min(1, heightMeters / 6000);
    while (highestGeneratedY > targetY) {
      const gap = 46 + Math.random() * (20 + difficulty * 22);
      highestGeneratedY -= gap;

      const prevPlat = platforms[platforms.length - 1];
      const maxDx = 120;
      const baseX = prevPlat ? prevPlat.x : W / 2 - PLAT_W / 2;
      const minX = Math.max(10, baseX - maxDx);
      const maxX = Math.min(W - PLAT_W - 10, baseX + maxDx);
      const x = minX + Math.random() * (maxX - minX);
      const r = Math.random();
      let type = "normal";
      if (r < 0.14 + difficulty * 0.14) type = "movingH";
      else if (r < 0.21 + difficulty * 0.08) type = "movingV";
      else if (r < 0.34 + difficulty * 0.12) type = "fragile";
      else if (heightMeters > 400 && r < 0.41 + difficulty * 0.08) type = "vanish";

      const plat = makePlatform(x, highestGeneratedY, type);
      platforms.push(plat);

      // Бонусы на платформах
      if ((type === "normal" || type === "movingH") && Math.random() < 0.16) {
        const rollItem = Math.random();
        let kind = "spring";
        if (rollItem < 0.10) kind = "jetpack";
        else if (rollItem < 0.24) kind = "propeller";
        else if (rollItem < 0.36) kind = "trampoline";
        else if (rollItem < 0.46) kind = "shield";
        items.push({
          kind,
          x: plat.x + plat.w / 2,
          y: plat.y - 10,
          collected: false
        });
      }

      // Враги: НЛО (с лучом), монстр, прыгун, стрелок
      if (heightMeters > 220 && Math.random() < 0.075 + difficulty * 0.055) {
        const rollE = Math.random();
        let kind = "monster";
        if (rollE < 0.32) kind = "ufo";
        else if (rollE < 0.58) kind = "jumper";
        else if (rollE < 0.78 && heightMeters > 800) kind = "shooter";

        enemies.push({
          kind,
          x: 42 + Math.random() * (W - 84),
          y: highestGeneratedY - 38,
          baseY: highestGeneratedY - 38,
          dir: Math.random() < 0.5 ? -1 : 1,
          speed: kind === "ufo" ? 44 : kind === "shooter" ? 28 : 34,
          w: kind === "ufo" ? 58 : 40,
          h: kind === "ufo" ? 24 : 34,
          phase: Math.random() * Math.PI * 2,
          fireTimer: 1.4 + Math.random() * 1.4,
          hp: kind === "shooter" ? 2 : 1
        });
      }

      // Чёрные дыры (с гравитацией)
      if (heightMeters > 450 && Math.random() < 0.045 + difficulty * 0.035) {
        holes.push({
          x: 46 + Math.random() * (W - 92),
          y: highestGeneratedY - 46,
          r: 22
        });
      }
    }
  }

  function startGame() {
    resetWorld();
    state = "play";
    menuOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    endOverlay.classList.add("hidden");
    hud.classList.remove("hidden");
    touchZones.classList.remove("hidden");
    hudScore.textContent = "0";
    syncBestLabels();
  }

  function togglePause() {
    if (state === "play") {
      state = "pause";
      pauseOverlay.classList.remove("hidden");
    } else if (state === "pause") {
      state = "play";
      pauseOverlay.classList.add("hidden");
    }
  }

  function goMenu() {
    state = "menu";
    hud.classList.add("hidden");
    touchZones.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    endOverlay.classList.add("hidden");
    menuOverlay.classList.remove("hidden");
    syncBestLabels();
  }

  function gameOver() {
    if (state === "gameover") return;
    state = "gameover";
    touchZones.classList.add("hidden");
    saveBest(score);
    sfx.gameOver();
    endTitle.textContent = "Падение!";
    endStats.textContent = `Счёт: ${score} | Рекорд: ${bestScore}`;
    endOverlay.classList.remove("hidden");
    haptic("notify", "error");
  }

  function shoot() {
    if (state !== "play" || player.shootCooldown > 0) return;
    if (projectiles.length >= 8) return;
    projectiles.push({
      x: player.x + player.facing * 12,
      y: player.y - 22,
      vx: player.facing * 45,
      vy: -720,
      r: 5.5
    });
    player.shootAnim = 0.16;
    player.shootCooldown = 0.14;
    sfx.shoot();
    haptic("impact", "light");
  }

  // Запрос разрешения на гироскоп на iOS (при первом клике «Играть»)
  function requestGyroPermission() {
    if (
      typeof DeviceOrientationEvent !== "undefined" &&
      typeof DeviceOrientationEvent.requestPermission === "function"
    ) {
      DeviceOrientationEvent.requestPermission().catch(() => {});
    }
  }

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "Space" && state === "play") {
      e.preventDefault();
      shoot();
    }
    if (e.code === "Escape" && (state === "play" || state === "pause")) togglePause();
  });
  window.addEventListener("keyup", (e) => { keys[e.code] = false; });

  canvas.addEventListener("touchstart", (e) => {
    if (state !== "play") return;
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const relX = t.clientX - rect.left;
    const relY = t.clientY - rect.top;
    if (relY < rect.height * 0.22) {
      shoot();
      return;
    }
    touchDir = relX < rect.width / 2 ? -1 : 1;
    player.facing = touchDir;
  }, { passive: true });

  canvas.addEventListener("touchmove", (e) => {
    if (state !== "play") return;
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const relX = t.clientX - rect.left;
    touchDir = relX < rect.width / 2 ? -1 : 1;
    player.facing = touchDir;
  }, { passive: true });

  canvas.addEventListener("touchend", () => { touchDir = 0; });

  canvas.addEventListener("mousedown", (e) => {
    if (state === "play" && e.button === 0) shoot();
  });

  window.addEventListener("deviceorientation", (e) => {
    if (typeof e.gamma !== "number") return;
    const clamped = Math.max(-22, Math.min(22, e.gamma));
    tiltDir = Math.abs(clamped) > 4 ? clamped / 22 : 0;
  });

  document.getElementById("btnPlay").addEventListener("click", () => {
    requestGyroPermission();
    startGame();
  });
  document.getElementById("btnPause").addEventListener("click", togglePause);
  document.getElementById("btnResume").addEventListener("click", togglePause);
  document.getElementById("btnRestartPause").addEventListener("click", startGame);
  document.getElementById("btnMenuPause").addEventListener("click", goMenu);
  document.getElementById("btnRestartEnd").addEventListener("click", startGame);
  document.getElementById("btnMenuEnd").addEventListener("click", goMenu);

  function update(dt) {
    time += dt;

    if (shakeTimer > 0) {
      shakeTimer = Math.max(0, shakeTimer - dt);
      if (shakeTimer === 0) shakeMag = 0;
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    if (state !== "play") return;

    if (player.shootCooldown > 0) player.shootCooldown = Math.max(0, player.shootCooldown - dt);
    if (player.shootAnim > 0) player.shootAnim = Math.max(0, player.shootAnim - dt);
    if (player.shieldTimer > 0) player.shieldTimer = Math.max(0, player.shieldTimer - dt);

    let moveX = 0;
    if (keys["ArrowLeft"] || keys["KeyA"]) moveX -= 1;
    if (keys["ArrowRight"] || keys["KeyD"]) moveX += 1;
    if (moveX === 0 && touchDir !== 0) moveX = touchDir;
    if (moveX === 0 && Math.abs(tiltDir) > 0.05) moveX = tiltDir;

    if (moveX < -0.05) player.facing = -1;
    else if (moveX > 0.05) player.facing = 1;

    const targetVx = moveX * 240;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * 8);
    player.x += player.vx * dt;

    if (player.x < -14) player.x = W + 14;
    if (player.x > W + 14) player.x = -14;

    // Похищение лучом НЛО
    if (player.abductedBy) {
      const ufo = player.abductedBy;
      player.x += (ufo.x - player.x) * Math.min(1, dt * 8);
      player.y += (ufo.y + 16 - player.y) * Math.min(1, dt * 8);
      ufo.abductTimer = (ufo.abductTimer || 0) + dt;
      if (ufo.abductTimer >= 1.15) {
        if (player.shieldTimer > 0) {
          player.shieldTimer = 0;
          player.abductedBy = null;
          player.vy = SPRING_VY;
          addParticles(player.x, player.y, "#38bdf8", 14, 180);
        } else {
          gameOver();
          return;
        }
      }
    } else if (player.jetpackTimer > 0) {
      player.jetpackTimer -= dt;
      player.vy = -480;
      player.y += player.vy * dt;
      if (Math.random() < 0.7) addParticles(player.x, player.y + 20, "#f97316", 2, 70);
    } else if (player.propellerTimer > 0) {
      player.propellerTimer -= dt;
      player.vy = -370;
      player.y += player.vy * dt;
    } else {
      const prevY = player.y;
      player.vy += GRAVITY * dt;
      player.y += player.vy * dt;

      if (player.vy > 0) {
        const footPrev = prevY + player.h * 0.45;
        const footNow = player.y + player.h * 0.45;
        for (const p of platforms) {
          if (p.broken || p.used) continue;
          const withinX = player.x + 13 > p.x && player.x - 13 < p.x + p.w;
          if (withinX && footPrev <= p.y + 8 && footNow >= p.y) {
            if (p.type === "fragile") {
              p.broken = true;
              p.breakVy = 130;
              sfx.breakPlat();
              addParticles(p.x + p.w / 2, p.y, "#cbd5e1", 7, 95);
            } else if (p.type === "vanish") {
              p.used = true;
              player.vy = JUMP_VY;
              sfx.jump();
              addParticles(p.x + p.w / 2, p.y, "#c084fc", 8, 90);
            } else {
              player.vy = JUMP_VY;
              sfx.jump();
              haptic("impact", "light");
            }
          }
        }
      }
    }

    // Движение платформ
    for (const p of platforms) {
      if (p.type === "movingH" && !p.broken) {
        p.x += p.dir * p.speed * dt;
        if (p.x < 6) { p.x = 6; p.dir = 1; }
        if (p.x + p.w > W - 6) { p.x = W - 6 - p.w; p.dir = -1; }
      } else if (p.type === "movingV" && !p.broken) {
        p.y = p.baseY + Math.sin(time * 2.4 + p.baseY * 0.05) * 18;
      }
      if (p.broken) {
        p.y += p.breakVy * dt;
        p.breakVy += 520 * dt;
      }
    }

    // Подбор предметов
    for (const it of items) {
      if (it.collected) continue;
      if (Math.hypot(player.x - it.x, player.y + 8 - it.y) < 28) {
        it.collected = true;
        if (it.kind === "spring") {
          player.vy = SPRING_VY;
          sfx.spring();
          haptic("impact", "heavy");
          addParticles(it.x, it.y, "#ef4444", 10, 120);
        } else if (it.kind === "trampoline") {
          player.vy = TRAMPOLINE_VY;
          sfx.spring();
          triggerShake(5, 0.15);
          addParticles(it.x, it.y, "#38bdf8", 12, 150);
        } else if (it.kind === "jetpack") {
          player.jetpackTimer = 2.5;
          player.abductedBy = null;
          score += 250;
          sfx.jetpack();
          haptic("notify", "success");
        } else if (it.kind === "propeller") {
          player.propellerTimer = 3.2;
          player.abductedBy = null;
          score += 200;
          sfx.propeller();
          haptic("notify", "success");
        } else if (it.kind === "shield") {
          player.shieldTimer = 9.0;
          score += 150;
          sfx.propeller();
        }
      }
    }

    // Снаряды игрока
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const pr = projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.y < -20) {
        projectiles.splice(i, 1);
        continue;
      }
      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const en = enemies[j];
        if (Math.abs(pr.x - en.x) < en.w * 0.58 && Math.abs(pr.y - en.y) < en.h * 0.58) {
          en.hp -= 1;
          hit = true;
          addParticles(pr.x, pr.y, "#facc15", 7, 120);
          if (en.hp <= 0) {
            if (player.abductedBy === en) player.abductedBy = null;
            enemies.splice(j, 1);
            comboKills += 1;
            score += 180 + comboKills * 30;
            sfx.hit();
            triggerShake(4, 0.12);
            haptic("notify", "success");
          }
          break;
        }
      }
      if (hit) projectiles.splice(i, 1);
    }

    // Враги и их выстрелы/луч
    for (let i = enemies.length - 1; i >= 0; i--) {
      const en = enemies[i];
      en.x += en.dir * en.speed * dt;
      if (en.x < 34) { en.x = 34; en.dir = 1; }
      if (en.x > W - 34) { en.x = W - 34; en.dir = -1; }
      if (en.kind === "jumper") {
        en.y = en.baseY + Math.sin(time * 4.5 + en.phase) * 18;
      }
      if (en.kind === "shooter") {
        en.fireTimer -= dt;
        if (en.fireTimer <= 0 && en.y > 40 && en.y < H - 120) {
          en.fireTimer = 2.2;
          const ang = Math.atan2(player.y - en.y, player.x - en.x);
          enemyShots.push({ x: en.x, y: en.y + 12, vx: Math.cos(ang) * 165, vy: Math.sin(ang) * 165, r: 5 });
        }
      }

      // Луч притяжения НЛО
      if (
        en.kind === "ufo" &&
        !player.abductedBy &&
        player.jetpackTimer <= 0 &&
        player.propellerTimer <= 0 &&
        Math.abs(player.x - en.x) < 26 &&
        player.y > en.y &&
        player.y - en.y < 105
      ) {
        player.abductedBy = en;
        en.abductTimer = 0;
      }

      if (player.jetpackTimer <= 0 && player.propellerTimer <= 0 && !player.abductedBy) {
        if (Math.abs(player.x - en.x) < en.w * 0.45 && Math.abs(player.y - en.y) < en.h * 0.55) {
          if (player.vy > 0 && player.y < en.y - 6) {
            enemies.splice(i, 1);
            player.vy = JUMP_VY * 1.15;
            score += 220;
            sfx.hit();
            addParticles(en.x, en.y, "#fb7185", 10, 140);
          } else if (player.shieldTimer > 0) {
            player.shieldTimer = 0;
            enemies.splice(i, 1);
            player.vy = JUMP_VY;
            addParticles(en.x, en.y, "#38bdf8", 12, 150);
          } else {
            gameOver();
            return;
          }
        }
      }
    }

    // Снаряды врагов
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const s = enemyShots[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y > H + 30 || s.x < -30 || s.x > W + 30) {
        enemyShots.splice(i, 1);
        continue;
      }
      if (player.jetpackTimer <= 0 && Math.hypot(player.x - s.x, player.y - s.y) < 16) {
        if (player.shieldTimer > 0) {
          player.shieldTimer = 0;
          enemyShots.splice(i, 1);
        } else {
          gameOver();
          return;
        }
      }
    }

    // Чёрные дыры с гравитацией
    for (const h of holes) {
      const dx = h.x - player.x;
      const dy = h.y - player.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 85 && player.jetpackTimer <= 0 && player.propellerTimer <= 0) {
        const pull = (1 - dist / 85) * 190 * dt;
        player.x += (dx / dist) * pull;
        player.y += (dy / dist) * pull;
      }
      if (dist < h.r + 6 && player.jetpackTimer <= 0 && player.propellerTimer <= 0) {
        if (player.shieldTimer > 0) {
          player.shieldTimer = 0;
          player.vy = SPRING_VY;
        } else {
          gameOver();
          return;
        }
      }
    }

    // Прокрутка камеры вверх
    const scrollThreshold = H * 0.42;
    if (player.y < scrollThreshold) {
      const diff = scrollThreshold - player.y;
      player.y = scrollThreshold;
      cameraOffset += diff;
      heightMeters += diff * 0.1;
      score = Math.max(score, Math.floor(heightMeters));
      generateAbove(-cameraOffset - 700);

      for (const p of platforms) { p.y += diff; p.baseY += diff; }
      for (const it of items) it.y += diff;
      for (const en of enemies) { en.y += diff; en.baseY += diff; }
      for (const s of enemyShots) s.y += diff;
      for (const h of holes) h.y += diff;
      for (const pr of projectiles) pr.y += diff;
      for (const pt of particles) pt.y += diff;
    }

    platforms = platforms.filter((p) => !p.used && p.y < H + 80);
    items = items.filter((it) => !it.collected && it.y < H + 80);
    enemies = enemies.filter((en) => en.y < H + 95);
    enemyShots = enemyShots.filter((s) => s.y < H + 40);
    holes = holes.filter((h) => h.y < H + 95);

    if (player.y > H + 32) {
      gameOver();
      return;
    }

    hudScore.textContent = String(score);
    if (score > bestScore) saveBest(score);
  }

  function drawBackground() {
    const biome = getBiome();
    if (biome === "notebook") {
      ctx.fillStyle = "#f7f3e8";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.lineWidth = 1;
      const step = 16;
      const shiftY = Math.floor(cameraOffset % step);
      for (let x = 0; x <= W; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      for (let y = shiftY; y <= H; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(239, 68, 68, 0.22)";
      ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(24, H); ctx.stroke();
    } else if (biome === "sky") {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#bae6fd");
      g.addColorStop(1, "#f0f9ff");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      for (let i = 0; i < 6; i++) {
        const cx = (i * 68 + 20) % W;
        const cy = ((i * 110 + cameraOffset * 0.25) % (H + 80)) - 40;
        ctx.beginPath(); ctx.ellipse(cx, cy, 34, 14, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.fillStyle = "#090d1e";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#f8fafc";
      for (let i = 0; i < 42; i++) {
        const sx = (i * 47) % W;
        const sy = ((i * 89 + cameraOffset * 0.35) % H);
        ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1.5, i % 3 === 0 ? 2 : 1.5);
      }
    }

    // Линии рекордов игроков на фоне (как в оригинальном Doodle Jump)
    ctx.font = "10px 'Courier New', monospace";
    ctx.textAlign = "right";
    for (const m of milestones) {
      const diffScore = m.score - score;
      if (diffScore > -120 && diffScore < 420) {
        const ly = H * 0.42 - diffScore * 0.5;
        ctx.strokeStyle = "rgba(239, 68, 68, 0.28)";
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(W, ly); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(185, 28, 28, 0.65)";
        ctx.fillText(`${m.label} (${m.score})`, W - 8, ly - 3);
      }
    }
  }

  function drawPlatforms() {
    for (const p of platforms) {
      if (p.type === "normal") {
        ctx.fillStyle = "#84cc16"; ctx.strokeStyle = "#365314";
      } else if (p.type === "movingH") {
        ctx.fillStyle = "#38bdf8"; ctx.strokeStyle = "#0c4a6e";
      } else if (p.type === "movingV") {
        ctx.fillStyle = "#2dd4bf"; ctx.strokeStyle = "#115e59";
      } else if (p.type === "vanish") {
        ctx.fillStyle = "#c084fc"; ctx.strokeStyle = "#581c87";
      } else {
        ctx.fillStyle = p.broken ? "#cbd5e1" : "#f8fafc";
        ctx.strokeStyle = "#475569";
      }
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 6);
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawItems() {
    for (const it of items) {
      if (it.collected) continue;
      if (it.kind === "spring") {
        ctx.strokeStyle = "#475569"; ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(it.x - 7, it.y + 8); ctx.lineTo(it.x + 7, it.y + 4);
        ctx.lineTo(it.x - 7, it.y); ctx.lineTo(it.x + 7, it.y - 4);
        ctx.stroke();
        ctx.fillStyle = "#ef4444"; ctx.fillRect(it.x - 9, it.y - 7, 18, 4);
      } else if (it.kind === "trampoline") {
        ctx.fillStyle = "#0284c7"; ctx.fillRect(it.x - 14, it.y - 2, 28, 6);
        ctx.fillStyle = "#facc15"; ctx.fillRect(it.x - 11, it.y - 4, 22, 3);
      } else if (it.kind === "jetpack") {
        ctx.fillStyle = "#f97316"; ctx.fillRect(it.x - 8, it.y - 12, 16, 22);
        ctx.fillStyle = "#fef08a"; ctx.fillRect(it.x - 5, it.y - 8, 10, 6);
      } else if (it.kind === "propeller") {
        ctx.fillStyle = "#facc15"; ctx.fillRect(it.x - 12, it.y - 6, 24, 4);
        ctx.fillStyle = "#0284c7"; ctx.fillRect(it.x - 4, it.y - 2, 8, 7);
      } else if (it.kind === "shield") {
        ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(it.x, it.y, 9, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  function drawHoles() {
    for (const h of holes) {
      const grad = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, h.r + 6);
      grad.addColorStop(0, "#09090b");
      grad.addColorStop(0.72, "#18181b");
      grad.addColorStop(1, "rgba(24,24,27,0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r + 6, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawEnemies() {
    for (const en of enemies) {
      ctx.save();
      ctx.translate(en.x, en.y);
      if (en.kind === "ufo") {
        ctx.fillStyle = "rgba(244, 114, 182, 0.25)";
        ctx.beginPath();
        ctx.moveTo(-12, 4); ctx.lineTo(12, 4); ctx.lineTo(28, 86); ctx.lineTo(-28, 86);
        ctx.closePath(); ctx.fill();

        ctx.fillStyle = "#cbd5e1"; ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, 27, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#bae6fd";
        ctx.beginPath(); ctx.arc(0, -6, 11, Math.PI, 0); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = en.kind === "shooter" ? "#a855f7" : en.kind === "jumper" ? "#f97316" : "#fb7185";
        ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-18, -15, 36, 30, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#fef08a";
        ctx.fillRect(-10, -7, 6, 6); ctx.fillRect(4, -7, 6, 6);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-8, -5, 2, 2); ctx.fillRect(6, -5, 2, 2);
      }
      ctx.restore();
    }

    ctx.fillStyle = "#e11d48";
    for (const s of enemyShots) {
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawDoodler() {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.scale(player.facing, 1);

    ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2.5;
    const legLift = player.vy < 0 ? -2 : 2;
    for (let i = -12; i <= 12; i += 8) {
      ctx.beginPath(); ctx.moveTo(i, 12); ctx.lineTo(i, 20 + legLift); ctx.stroke();
    }

    ctx.fillStyle = "#eab308"; ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(-14, -18, 28, 32, 12); ctx.fill(); ctx.stroke();

    ctx.fillStyle = "#0ea5e9"; ctx.fillRect(-13, 6, 26, 7);

    const snoutExtend = player.shootAnim > 0 ? 6 : 0;
    ctx.fillStyle = "#eab308";
    ctx.beginPath(); ctx.roundRect(10, -13, 14 + snoutExtend, 9, 4); ctx.fill(); ctx.stroke();

    ctx.fillStyle = "#1e293b";
    ctx.fillRect(2, -11, 3, 3); ctx.fillRect(9, -11, 3, 3);

    if (player.propellerTimer > 0) {
      const bladeW = 10 + Math.abs(Math.sin(time * 42)) * 18;
      ctx.fillStyle = "#facc15";
      ctx.fillRect(-bladeW / 2, -24, bladeW, 4);
    }

    if (player.jetpackTimer > 0) {
      ctx.fillStyle = Math.sin(time * 40) > 0 ? "#f97316" : "#fef08a";
      ctx.beginPath(); ctx.moveTo(-10, 14); ctx.lineTo(0, 36); ctx.lineTo(10, 14); ctx.closePath(); ctx.fill();
    }

    if (player.shieldTimer > 0) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke();
    }

    ctx.restore();
  }

  function drawProjectiles() {
    ctx.fillStyle = "#0284c7";
    for (const pr of projectiles) {
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawParticles() {
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    ctx.save();
    ctx.scale(CAMERA_ZOOM, CAMERA_ZOOM);
    if (shakeTimer > 0) {
      ctx.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);
    }
    drawBackground();
    drawHoles();
    drawPlatforms();
    drawItems();
    drawEnemies();
    drawProjectiles();
    drawDoodler();
    drawParticles();
    ctx.restore();
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  loadBest();
  requestAnimationFrame(loop);
})();
