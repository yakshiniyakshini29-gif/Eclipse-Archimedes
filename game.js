(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 580;

  // UI elements
  const scoreValue = document.getElementById("scoreValue");
  const bestValue = document.getElementById("bestValue");
  const levelValue = document.getElementById("levelValue");
  const comboValue = document.getElementById("comboValue");
  const livesValue = document.getElementById("livesValue");
  const chargeFill = document.getElementById("chargeFill");
  const pauseBtn = document.getElementById("pauseBtn");

  const menuOverlay = document.getElementById("menuOverlay");
  const levelsOverlay = document.getElementById("levelsOverlay");
  const instructionsOverlay = document.getElementById("instructionsOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const levelCompleteOverlay = document.getElementById("levelCompleteOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");

  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const menuFromCompleteBtn = document.getElementById("menuFromCompleteBtn");
  const levelCompleteMsg = document.getElementById("levelCompleteMsg");
  const completeScore = document.getElementById("completeScore");
  const completeWater = document.getElementById("completeWater");
  const completeUnlocked = document.getElementById("completeUnlocked");

  const startBtn = document.getElementById("startBtn");
  const levelsBtn = document.getElementById("levelsBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const menuSoundBtn = document.getElementById("menuSoundBtn");
  const menuSoundIcon = document.getElementById("menuSoundIcon");
  const menuSoundText = document.getElementById("menuSoundText");
  const hudHomeBtn = document.getElementById("hudHomeBtn");
  const hudLevelsBtn = document.getElementById("hudLevelsBtn");
  const hudRestartBtn = document.getElementById("hudRestartBtn");
  const hudSoundBtn = document.getElementById("hudSoundBtn");
  const selectedLevelLabel = document.getElementById("selectedLevelLabel");

  const playSelectedBtn = document.getElementById("playSelectedBtn");
  const levelsBackBtn = document.getElementById("levelsBackBtn");
  const instructionsBackBtn = document.getElementById("instructionsBackBtn");
  const levelCards = Array.from(document.querySelectorAll(".level-card"));

  const resumeBtn = document.getElementById("resumeBtn");
  const restartFromPauseBtn = document.getElementById("restartFromPauseBtn");
  const menuFromPauseBtn = document.getElementById("menuFromPauseBtn");
  const playAgainBtn = document.getElementById("playAgainBtn");
  const menuFromOverBtn = document.getElementById("menuFromOverBtn");

  const finalScore = document.getElementById("finalScore");
  const finalBest = document.getElementById("finalBest");
  const finalLevel = document.getElementById("finalLevel");

  const BEST_KEY = "eclipse_archimedes_best_v1";
  const SOUND_KEY = "eclipse_archimedes_sound_v1";
  const UNLOCK_KEY = "eclipse_archimedes_unlocked_v1";
  const COMPLETE_KEY = "eclipse_archimedes_completed_v1";
  const LEVEL_NAMES = {
    1: "1 · Twilight Meadow",
    2: "2 · Comet Terrace",
    3: "3 · Prism Dome",
    4: "4 · Solar Eclipse",
    5: "5 · Grand Solstice",
  };

  // Game state
  let state = "MENU"; // MENU | LEVELS | INSTRUCTIONS | PLAYING | PAUSED | LEVEL_COMPLETE | GAME_OVER
  let selectedLevel = 1;
  let unlockedLevel = Math.max(1, Number(localStorage.getItem(UNLOCK_KEY) || 1));
  let completedLevels = new Set(JSON.parse(localStorage.getItem(COMPLETE_KEY) || "[]"));
  let soundEnabled = localStorage.getItem(SOUND_KEY) !== "off";
  let audioCtx = null;
  let score = 0;
  let bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
  let level = 1;
  let combo = 1;
  let comboTimer = 0;
  let lives = 3;
  const MAX_LIVES = 3;
  let pulseCharge = 0; // 0..100
  let shakeTime = 0;
  let shakeMagnitude = 0;
  let time = 0;
  let spawnTimer = 0;
  let shootingStarTimer = 3.5;

  // Player astrolabe
  const player = {
    x: LOGICAL_WIDTH / 2,
    y: LOGICAL_HEIGHT - 86,
    targetX: LOGICAL_WIDTH / 2,
    radius: 42,
    speed: 520,
    tilt: 0,
    invuln: 0,
    glow: 0,
  };

  // Input state
  const keys = { left: false, right: false };
  let pointerActive = false;

  // World objects
  let entities = [];
  let particles = [];
  let popups = [];
  let pulseWaves = [];
  let shootingStars = [];
  let waterParcels = [];
  let waterSpawnTimer = 0.8;
  let targetWater = 0;
  const TARGET_WATER_GOAL = 10;

  // Connected rail paths: [start -> junction -> target cistern]
  const railPaths = [
    [
      { x: 156, y: 272 },
      { x: 196, y: 290 },
      { x: 286, y: LOGICAL_HEIGHT - 56 },
      { x: LOGICAL_WIDTH / 2 - 48, y: LOGICAL_HEIGHT - 56 },
    ],
    [
      { x: LOGICAL_WIDTH - 156, y: 272 },
      { x: LOGICAL_WIDTH - 196, y: 290 },
      { x: LOGICAL_WIDTH - 286, y: LOGICAL_HEIGHT - 56 },
      { x: LOGICAL_WIDTH / 2 + 48, y: LOGICAL_HEIGHT - 56 },
    ],
  ];

  function spawnWaterParcel(sideIndex) {
    const side = level === 1 ? 0 : sideIndex;
    waterParcels.push({
      side, // 0 = left, 1 = right
      seg: 0,
      t: 0,
      speed: 0.95 + Math.random() * 0.18,
      r: 9,
      guided: false,
    });
  }

  function updateWaterParcels(dt) {
    waterSpawnTimer -= dt;
    if (waterSpawnTimer <= 0) {
      waterSpawnTimer = Math.max(1.1, 2.0 - level * 0.1);
      spawnWaterParcel(Math.random() < 0.5 ? 0 : 1);
    }

    for (let i = waterParcels.length - 1; i >= 0; i--) {
      const p = waterParcels[i];
      const path = railPaths[p.side];
      p.t += p.speed * dt;

      if (p.t >= 1) {
        p.t = 0;
        p.seg++;

        // At the junction node (end of segment 0), guide water toward target cistern
        // when the corresponding node is rotated smoothly
        if (p.seg === 1) {
          const junctionNode = magicNodes[p.side === 0 ? 1 : 3];
          p.guided = true;
          if (junctionNode) {
            spawnBurst(junctionNode.x, junctionNode.y, "#4fc3ff", 5, 70);
          }
        }

        // Reached the Target Cistern!
        if (p.seg >= path.length - 1) {
          const end = path[path.length - 1];
          spawnBurst(end.x, end.y, "#4fc3ff", 10, 120);
          if (state === "PLAYING") {
            targetWater++;
            const bonus = 50 * combo;
            score += bonus;
            pulseCharge = Math.min(100, pulseCharge + 5);
            addPopup(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 88, `WATER +${bonus}`, "#7ae7ff");
            playTone(680, 0.09, "sine", 0.09, 980);

            // Water delivery detection:
            // Level 1 completes on 1 delivered parcel (unlocks Level 2)
            // Level 2 completes on 3 delivered parcels (unlocks Level 3)
            // Level 3 completes on 4 delivered parcels with balanced charges (unlocks Level 4)
            if (level === 1 && targetWater >= 1) {
              waterParcels.splice(i, 1);
              completeCurrentLevel(targetWater);
              return;
            }
            if (level === 2 && targetWater >= 3) {
              waterParcels.splice(i, 1);
              completeCurrentLevel(targetWater);
              return;
            }
            if (level === 3 && targetWater >= 4 && !hasRailChargeConflict(0) && !hasRailChargeConflict(1)) {
              waterParcels.splice(i, 1);
              completeCurrentLevel(targetWater);
              return;
            }
            if (level === 4 && targetWater >= 4 && !hasRailChargeConflict(0) && !hasRailChargeConflict(1)) {
              waterParcels.splice(i, 1);
              completeCurrentLevel(targetWater);
              return;
            }
            if (level === 5 && targetWater >= 5 && !hasRailChargeConflict(0) && !hasRailChargeConflict(1)) {
              waterParcels.splice(i, 1);
              completeCurrentLevel(targetWater);
              return;
            }

            if (targetWater >= TARGET_WATER_GOAL) {
              const delivered = targetWater;
              targetWater = 0;
              score += 500;
              addPopup(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 118, "CISTERN FULL! +500", "#34f0dc");
              spawnBurst(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 56, "#34f0dc", 22, 220);
              waterParcels.splice(i, 1);
              completeCurrentLevel(delivered);
              return;
            }
          }
          waterParcels.splice(i, 1);
        }
      }
    }
  }

  function drawWaterParcels() {
    for (const p of waterParcels) {
      const path = railPaths[p.side];
      const a = path[p.seg];
      const b = path[p.seg + 1];
      if (!a || !b) continue;
      const x = a.x + (b.x - a.x) * p.t;
      const y = a.y + (b.y - a.y) * p.t;

      ctx.save();
      // Trailing shimmer
      const glow = ctx.createRadialGradient(x, y, 2, x, y, 18);
      glow.addColorStop(0, "rgba(122, 231, 255, 0.95)");
      glow.addColorStop(0.55, "rgba(56, 178, 255, 0.45)");
      glow.addColorStop(1, "rgba(56, 178, 255, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();

      // Cartoon blue water parcel droplet
      ctx.fillStyle = "#3db8ff";
      ctx.strokeStyle = "#1a1238";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bright water highlight
      ctx.fillStyle = "#e8fbff";
      ctx.beginPath();
      ctx.arc(x - 3, y - 3, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawTargetCistern() {
    const cx = LOGICAL_WIDTH / 2;
    const y = LOGICAL_HEIGHT - 68;
    const w = 104;
    const h = 34;
    const fillRatio = clamp(targetWater / TARGET_WATER_GOAL, 0, 1);

    ctx.save();
    // Basin
    ctx.fillStyle = "#241d52";
    ctx.strokeStyle = "#ffd24c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, y, w, h, [6, 6, 14, 14]);
    ctx.fill();
    ctx.stroke();

    // Animated fill water
    if (fillRatio > 0) {
      const fh = Math.max(6, (h - 8) * fillRatio);
      const wg = ctx.createLinearGradient(0, y + h - fh, 0, y + h);
      wg.addColorStop(0, "#9bf0ff");
      wg.addColorStop(1, "#2a9dff");
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.roundRect(cx - w / 2 + 5, y + h - 4 - fh, w - 10, fh, [4, 4, 10, 10]);
      ctx.fill();
    }

    // Label
    ctx.font = "bold 11px 'Trebuchet MS', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff2b2";
    ctx.fillText(`TARGET ${targetWater}/${TARGET_WATER_GOAL}`, cx, y - 6);
    ctx.restore();
  }

  // Interactive magical nodes (selectable & rotatable)
  const magicNodes = [
    { id: 1, x: 54, y: 290, color: "#34f0dc", phase: 0.0, angle: 0, targetAngle: 0, charge: "+" },
    { id: 2, x: 196, y: 290, color: "#ffd24c", phase: 1.1, angle: 0, targetAngle: 0, charge: "+" },
    { id: 3, x: LOGICAL_WIDTH - 54, y: 290, color: "#4fc3ff", phase: 2.2, angle: 0, targetAngle: 0, charge: "−" },
    { id: 4, x: LOGICAL_WIDTH - 196, y: 290, color: "#ff5e95", phase: 3.1, angle: 0, targetAngle: 0, charge: "−" },
    { id: 5, x: 84, y: 412, color: "#a774ff", phase: 0.7, angle: 0, targetAngle: 0, charge: "+" },
    { id: 6, x: LOGICAL_WIDTH - 84, y: 412, color: "#58f287", phase: 2.7, angle: 0, targetAngle: 0, charge: "−" },
    { id: 7, x: 286, y: LOGICAL_HEIGHT - 56, color: "#ffd24c", phase: 1.8, angle: 0, targetAngle: 0, charge: "−" },
    { id: 8, x: LOGICAL_WIDTH - 286, y: LOGICAL_HEIGHT - 56, color: "#34f0dc", phase: 4.0, angle: 0, targetAngle: 0, charge: "+" },
  ];
  let selectedNodeIndex = 0;

  function rotateSelectedNode(dir) {
    const node = magicNodes[selectedNodeIndex];
    if (!node) return;
    node.targetAngle += dir * (Math.PI / 4); // 45 deg step
    spawnBurst(node.x, node.y, node.color, 6, 95);
    playTone(dir > 0 ? 640 : 480, 0.07, "triangle", 0.08, dir > 0 ? 780 : 390);
  }

  function flipSelectedNodeCharge() {
    if (level < 3) return;
    const node = magicNodes[selectedNodeIndex];
    if (!node) return;
    node.charge = node.charge === "+" ? "−" : "+";
    spawnBurst(node.x, node.y, node.charge === "+" ? "#34f0dc" : "#ff5e95", 8, 110);
    playTone(node.charge === "+" ? 720 : 420, 0.09, "triangle", 0.1);
  }

  function hasRailChargeConflict(side) {
    if (level < 3) return false;
    const a = magicNodes[side === 0 ? 1 : 3];
    const b = magicNodes[side === 0 ? 6 : 7];
    return a && b && a.charge === b.charge;
  }

  function getActiveNodeIndices() {
    if (level === 1) return [1, 6];
    if (level === 2) return [1, 3, 6];
    if (level === 3) return [1, 3, 6, 7];
    if (level === 4) return [1, 3, 4, 6, 7];
    return [0, 1, 3, 4, 6, 7]; // Level 5: six rotating nodes
  }

  function findNodeAt(x, y) {
    const active = getActiveNodeIndices();
    for (const i of active) {
      const n = magicNodes[i];
      if (Math.hypot(x - n.x, y - n.y) <= 30) return i;
    }
    return -1;
  }

  const stars = Array.from({ length: 130 }, () => ({
    x: Math.random() * LOGICAL_WIDTH,
    y: Math.random() * (LOGICAL_HEIGHT * 0.85),
    r: 0.7 + Math.random() * 2.1,
    phase: Math.random() * Math.PI * 2,
    speed: 0.8 + Math.random() * 2.2,
    color: pick(["#ffffff", "#ffe8a3", "#b8f4ff", "#e2b8ff", "#ffd1dc"]),
  }));

  const nebulae = [
    { x: 190, y: 150, r: 220, color: "rgba(157, 107, 255, 0.20)" },
    { x: 770, y: 170, r: 240, color: "rgba(56, 226, 211, 0.16)" },
    { x: 480, y: 240, r: 280, color: "rgba(255, 107, 139, 0.12)" },
    { x: 320, y: 310, r: 190, color: "rgba(245, 185, 66, 0.11)" },
  ];

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_WIDTH * dpr;
    canvas.height = LOGICAL_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateHUD() {
    scoreValue.textContent = Math.floor(score).toLocaleString();
    bestValue.textContent = Math.floor(bestScore).toLocaleString();
    levelValue.textContent = String(level);
    comboValue.textContent = `x${combo}`;
    livesValue.textContent = "✦".repeat(lives) + "✧".repeat(Math.max(0, MAX_LIVES - lives));
    chargeFill.style.width = `${clamp(pulseCharge, 0, 100)}%`;
  }

  function setOverlay(mode) {
    menuOverlay.classList.toggle("active", mode === "MENU");
    levelsOverlay.classList.toggle("active", mode === "LEVELS");
    instructionsOverlay.classList.toggle("active", mode === "INSTRUCTIONS");
    pauseOverlay.classList.toggle("active", mode === "PAUSED");
    levelCompleteOverlay.classList.toggle("active", mode === "LEVEL_COMPLETE");
    gameOverOverlay.classList.toggle("active", mode === "GAME_OVER");
  }

  function updateLevelLocks() {
    for (const card of levelCards) {
      const lvl = Number(card.dataset.level);
      const locked = lvl > unlockedLevel;
      card.disabled = locked;
      card.style.opacity = locked ? "0.52" : "1";
      card.style.cursor = locked ? "not-allowed" : "pointer";
      const tag = card.querySelector(".level-tag");
      if (tag && !tag.dataset.baseText) tag.dataset.baseText = tag.textContent;
      if (tag) {
        if (locked) tag.textContent = "🔒 Locked";
        else if (completedLevels.has(lvl)) tag.textContent = `✓ Completed · ${tag.dataset.baseText}`;
        else tag.textContent = tag.dataset.baseText;
      }
    }
  }

  function triggerVictoryAnimation(isGrandFinale = false) {
    const cx = LOGICAL_WIDTH / 2;
    const cy = LOGICAL_HEIGHT / 2;
    const colors = ["#ffd24c", "#34f0dc", "#ff5e95", "#a774ff", "#58f287"];
    const waves = isGrandFinale ? 8 : 4;
    for (let i = 0; i < waves; i++) {
      spawnBurst(
        cx + (Math.random() - 0.5) * (isGrandFinale ? 620 : 420),
        cy + (Math.random() - 0.5) * (isGrandFinale ? 260 : 80),
        colors[i % colors.length],
        isGrandFinale ? 26 : 22,
        isGrandFinale ? 310 : 270
      );
    }
    pulseWaves.push({ x: cx, y: LOGICAL_HEIGHT - 56, r: 24, maxR: 980, alpha: 1 });
    if (isGrandFinale) {
      setTimeout(() => {
        for (let i = 0; i < 6; i++) {
          spawnBurst(
            cx + (Math.random() - 0.5) * 600,
            180 + Math.random() * 200,
            colors[i % colors.length],
            24,
            290
          );
        }
        pulseWaves.push({ x: cx, y: 195, r: 24, maxR: 980, alpha: 1 });
      }, 360);
    }
  }

  function completeCurrentLevel(deliveredCount) {
    if (state !== "PLAYING") return;
    state = "LEVEL_COMPLETE";
    completedLevels.add(level);
    localStorage.setItem(COMPLETE_KEY, JSON.stringify(Array.from(completedLevels)));
    const nextLvl = Math.min(5, level + 1);
    if (nextLvl > unlockedLevel) {
      unlockedLevel = nextLvl;
      localStorage.setItem(UNLOCK_KEY, String(unlockedLevel));
    }
    if (score > bestScore) {
      bestScore = Math.floor(score);
      localStorage.setItem(BEST_KEY, String(bestScore));
    }
    updateLevelLocks();
    const isGrandFinale = level === 5;
    triggerVictoryAnimation(isGrandFinale);
    playTone(523, 0.22, "triangle", 0.14, 1046);
    setTimeout(() => playTone(659, 0.24, "triangle", 0.14, 1318), 110);
    if (isGrandFinale) {
      setTimeout(() => playTone(784, 0.3, "triangle", 0.15, 1568), 240);
    }

    levelCompleteMsg.textContent =
      level < 5
        ? `Water delivered! Level ${nextLvl} unlocked! Progress: ${completedLevels.size}/5`
        : `Grand Finale Victory! All ${completedLevels.size}/5 levels mastered!`;
    completeScore.textContent = Math.floor(score).toLocaleString();
    completeWater.textContent = String(deliveredCount);
    completeUnlocked.textContent = `Lv ${unlockedLevel}`;
    nextLevelBtn.textContent = level < 5 ? `Next Level (${nextLvl}) →` : "Replay Finale →";
    updateHUD();
    setOverlay("LEVEL_COMPLETE");
  }

  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) audioCtx = new AudioCtor();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration = 0.12, type = "sine", volume = 0.12, endFreq = null) {
    const ctxAudio = ensureAudio();
    if (!ctxAudio) return;
    const now = ctxAudio.currentTime;
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function updateSoundUI() {
    menuSoundIcon.textContent = soundEnabled ? "🔊" : "🔇";
    menuSoundText.textContent = soundEnabled ? "Sound: ON" : "Sound: OFF";
    menuSoundBtn.setAttribute("aria-pressed", String(soundEnabled));
    menuSoundBtn.classList.toggle("muted", !soundEnabled);
    hudSoundBtn.textContent = soundEnabled ? "🔊" : "🔇";
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    localStorage.setItem(SOUND_KEY, soundEnabled ? "on" : "off");
    updateSoundUI();
    if (soundEnabled) playTone(660, 0.1, "triangle", 0.12, 880);
  }

  function selectLevel(lvl) {
    const num = Number(lvl) || 1;
    if (num > unlockedLevel) {
      playTone(180, 0.1, "square", 0.08, 130);
      return;
    }
    selectedLevel = num;
    selectedLevelLabel.textContent = LEVEL_NAMES[selectedLevel] || LEVEL_NAMES[1];
    for (const card of levelCards) {
      card.classList.toggle("selected", Number(card.dataset.level) === selectedLevel);
    }
    playTone(440 + selectedLevel * 70, 0.09, "triangle", 0.1);
  }

  function openMenu() {
    state = "MENU";
    setOverlay("MENU");
    playTone(520, 0.08, "triangle", 0.08);
  }

  function resetGame() {
    score = 0;
    level = selectedLevel;
    combo = 1;
    comboTimer = 0;
    lives = MAX_LIVES;
    pulseCharge = 20;
    spawnTimer = 0.6;
    shakeTime = 0;
    entities = [];
    particles = [];
    popups = [];
    pulseWaves = [];
    waterParcels = [];
    targetWater = 0;
    waterSpawnTimer = 0.8;
    selectedNodeIndex = level <= 2 ? 1 : 0;
    if (level === 2) {
      // Level 2 starts with two water parcels flowing smoothly
      spawnWaterParcel(0);
      spawnWaterParcel(1);
    }
    player.x = LOGICAL_WIDTH / 2;
    player.targetX = LOGICAL_WIDTH / 2;
    player.invuln = 0;
    player.tilt = 0;
    updateHUD();
  }

  function startGame() {
    resetGame();
    state = "PLAYING";
    setOverlay("PLAYING");
    playTone(523, 0.14, "triangle", 0.12, 784);
  }

  function togglePause() {
    if (state === "PLAYING") {
      state = "PAUSED";
      pauseBtn.textContent = "▶";
      setOverlay("PAUSED");
    } else if (state === "PAUSED") {
      state = "PLAYING";
      pauseBtn.textContent = "⏸";
      setOverlay("PLAYING");
    }
  }

  function endGame() {
    state = "GAME_OVER";
    if (score > bestScore) {
      bestScore = Math.floor(score);
      localStorage.setItem(BEST_KEY, String(bestScore));
    }
    finalScore.textContent = Math.floor(score).toLocaleString();
    finalBest.textContent = Math.floor(bestScore).toLocaleString();
    finalLevel.textContent = String(level);
    updateHUD();
    setOverlay("GAME_OVER");
  }

  function spawnBurst(x, y, color, count = 14, speed = 170) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const mag = speed * (0.35 + Math.random() * 0.8);
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        r: 2 + Math.random() * 3.5,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        color,
      });
    }
  }

  function addPopup(x, y, text, color) {
    popups.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  function triggerEclipsePulse() {
    if (state !== "PLAYING" || pulseCharge < 100) return;
    pulseCharge = 0;
    player.glow = 1;
    shakeTime = 0.28;
    shakeMagnitude = 7;

    pulseWaves.push({
      x: player.x,
      y: player.y,
      r: 24,
      maxR: 980,
      alpha: 1,
    });
    playTone(260, 0.35, "sawtooth", 0.12, 920);

    let shattered = 0;
    for (const ent of entities) {
      if (ent.type === "umbra") {
        ent.dead = true;
        shattered++;
        score += 120 * combo;
        spawnBurst(ent.x, ent.y, "#ff6b8b", 12, 220);
      } else {
        ent.magnet = true;
      }
    }

    addPopup(
      player.x,
      player.y - 54,
      shattered > 0 ? `ECLIPSE PULSE! +${shattered * 120 * combo}` : "ECLIPSE PULSE!",
      "#38e2d3"
    );
    updateHUD();
  }

  function spawnEntity() {
    const roll = Math.random();
    const x = 62 + Math.random() * (LOGICAL_WIDTH - 124);
    const speedScale = 1 + (level - 1) * 0.14;

    if (roll < 0.045 && lives < MAX_LIVES) {
      entities.push({
        type: "aegis",
        x,
        y: -26,
        vx: (Math.random() - 0.5) * 35,
        vy: (125 + Math.random() * 35) * speedScale,
        r: 16,
        rot: 0,
        vrot: 2.2,
      });
    } else if (roll < 0.34 + Math.min(0.18, level * 0.02)) {
      entities.push({
        type: "umbra",
        x,
        y: -28,
        vx: (Math.random() - 0.5) * 55,
        vy: (170 + Math.random() * 85) * speedScale,
        r: 18,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 4,
      });
    } else if (roll < 0.58) {
      entities.push({
        type: "prism",
        x,
        y: -24,
        vx: (Math.random() - 0.5) * 42,
        vy: (150 + Math.random() * 65) * speedScale,
        r: 16,
        rot: Math.random() * Math.PI,
        vrot: 2.4,
        color: pick(["#38e2d3", "#ff6b8b", "#b688ff"]),
      });
    } else {
      entities.push({
        type: "solar",
        x,
        y: -22,
        vx: (Math.random() - 0.5) * 36,
        vy: (135 + Math.random() * 60) * speedScale,
        r: 15,
        rot: 0,
        vrot: 1.5,
      });
    }
  }

  function update(dt) {
    time += dt;

    // Ambient shooting stars
    shootingStarTimer -= dt;
    if (shootingStarTimer <= 0) {
      shootingStarTimer = 2.8 + Math.random() * 4.5;
      shootingStars.push({
        x: Math.random() * LOGICAL_WIDTH * 0.8,
        y: Math.random() * 180,
        vx: 360 + Math.random() * 180,
        vy: 140 + Math.random() * 80,
        life: 0.75,
        maxLife: 0.75,
      });
    }
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const s = shootingStars[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) shootingStars.splice(i, 1);
    }

    // Smooth magical node rotation animation
    for (const n of magicNodes) {
      n.angle += (n.targetAngle - n.angle) * Math.min(1, 12 * dt);
    }

    // Smooth blue water parcel movement along connected rails
    updateWaterParcels(dt);

    if (state !== "PLAYING") return;

    // Level progression
    const newLevel = Math.floor(score / 1800) + 1;
    if (newLevel > level) {
      level = newLevel;
      addPopup(LOGICAL_WIDTH / 2, 175, `LEVEL ${level}`, "#ffe8a3");
      spawnBurst(LOGICAL_WIDTH / 2, 175, "#f5b942", 22, 240);
    }

    // Combo decay
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 1;
    }

    // Screen shake decay
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
    }

    // Player movement
    const prevX = player.x;
    if (keys.left && !keys.right) {
      pointerActive = false;
      player.targetX -= player.speed * dt;
    } else if (keys.right && !keys.left) {
      pointerActive = false;
      player.targetX += player.speed * dt;
    }
    player.targetX = clamp(player.targetX, 64, LOGICAL_WIDTH - 64);

    const follow = pointerActive ? 16 : 20;
    player.x += (player.targetX - player.x) * Math.min(1, follow * dt);
    player.tilt = clamp((player.x - prevX) * 0.04, -0.35, 0.35);

    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
    if (player.glow > 0) player.glow = Math.max(0, player.glow - dt * 1.8);

    // Spawn entities
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnEntity();
      const baseInterval = Math.max(0.32, 0.92 - (level - 1) * 0.065);
      spawnTimer = baseInterval * (0.75 + Math.random() * 0.45);
    }

    // Update entities
    for (let i = entities.length - 1; i >= 0; i--) {
      const e = entities[i];
      if (e.magnet) {
        const dx = player.x - e.x;
        const dy = player.y - e.y;
        const dist = Math.hypot(dx, dy) || 1;
        e.vx = (dx / dist) * 620;
        e.vy = (dy / dist) * 620;
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.rot += e.vrot * dt;

      if (e.x < 34 || e.x > LOGICAL_WIDTH - 34) {
        e.vx *= -1;
        e.x = clamp(e.x, 34, LOGICAL_WIDTH - 34);
      }

      // Collision with player astrolabe
      const dist = Math.hypot(e.x - player.x, e.y - player.y);
      if (!e.dead && dist < player.radius + e.r - 4) {
        e.dead = true;
        handleCatch(e);
      }

      if (e.dead || e.y > LOGICAL_HEIGHT + 50) {
        entities.splice(i, 1);
      }
    }

    // Update pulse waves
    for (let i = pulseWaves.length - 1; i >= 0; i--) {
      const w = pulseWaves[i];
      w.r += 1100 * dt;
      w.alpha = Math.max(0, 1 - w.r / w.maxR);
      if (w.r >= w.maxR) pulseWaves.splice(i, 1);
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Update popups
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y -= 48 * dt;
      pop.life -= dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }

    if (score > bestScore) {
      bestScore = Math.floor(score);
    }
    updateHUD();
  }

  function handleCatch(e) {
    if (e.type === "solar") {
      const pts = 100 * combo;
      score += pts;
      combo = Math.min(12, combo + 1);
      comboTimer = 3.2;
      pulseCharge = Math.min(100, pulseCharge + 10);
      player.glow = 0.65;
      spawnBurst(e.x, e.y, "#f5b942", 14, 180);
      addPopup(e.x, e.y - 14, `+${pts}`, "#ffe8a3");
      playTone(580 + combo * 24, 0.1, "sine", 0.1, 760);
    } else if (e.type === "prism") {
      const pts = 250 * combo;
      score += pts;
      combo = Math.min(12, combo + 1);
      comboTimer = 3.6;
      pulseCharge = Math.min(100, pulseCharge + 22);
      player.glow = 0.9;
      spawnBurst(e.x, e.y, e.color, 18, 220);
      addPopup(e.x, e.y - 14, `+${pts}`, e.color);
      playTone(720 + combo * 25, 0.14, "triangle", 0.12, 1080);
    } else if (e.type === "aegis") {
      if (lives < MAX_LIVES) {
        lives++;
        addPopup(e.x, e.y - 14, "SHIELD +1", "#38e2d3");
      } else {
        score += 400;
        addPopup(e.x, e.y - 14, "+400", "#38e2d3");
      }
      spawnBurst(e.x, e.y, "#38e2d3", 20, 210);
      playTone(620, 0.2, "triangle", 0.13, 1240);
    } else if (e.type === "umbra") {
      if (player.invuln > 0) return;
      lives--;
      combo = 1;
      comboTimer = 0;
      player.invuln = 1.3;
      shakeTime = 0.3;
      shakeMagnitude = 9;
      spawnBurst(e.x, e.y, "#ff4d6d", 24, 260);
      addPopup(e.x, e.y - 14, "SHIELD HIT", "#ff6b8b");
      playTone(220, 0.22, "square", 0.1, 90);
      if (lives <= 0) {
        endGame();
      }
    }
  }

  // Rendering helpers
  function drawBackground() {
    // Rich twilight sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    sky.addColorStop(0, "#0b102c");
    sky.addColorStop(0.45, "#1b1d52");
    sky.addColorStop(0.78, "#2b2163");
    sky.addColorStop(1, "#3d2254");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Colourful nebula clouds
    for (const n of nebulae) {
      const grad = ctx.createRadialGradient(n.x, n.y, 10, n.x, n.y, n.r);
      grad.addColorStop(0, n.color);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Twinkling stars
    for (const s of stars) {
      const twinkle = 0.45 + 0.55 * Math.sin(time * s.speed + s.phase);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Shooting stars
    for (const s of shootingStars) {
      const a = s.life / s.maxLife;
      const grad = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.14, s.y - s.vy * 0.14);
      grad.addColorStop(0, `rgba(255, 244, 200, ${a})`);
      grad.addColorStop(1, "rgba(56, 226, 211, 0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.14, s.y - s.vy * 0.14);
      ctx.stroke();
    }
  }

  function drawArchimedesSpiral() {
    ctx.save();
    ctx.translate(LOGICAL_WIDTH / 2, 195);
    ctx.rotate(time * 0.08);

    // Subtle brass celestial rings
    ctx.strokeStyle = "rgba(245, 185, 66, 0.12)";
    ctx.lineWidth = 1.5;
    for (const r of [90, 155, 225, 295]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Golden Archimedes spiral r = a + b * theta
    ctx.strokeStyle = "rgba(245, 185, 66, 0.2)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const maxTheta = Math.PI * 6.5;
    for (let theta = 0; theta <= maxTheta; theta += 0.08) {
      const r = 10 + 13 * theta;
      const x = Math.cos(theta) * r;
      const y = Math.sin(theta) * r;
      if (theta === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawEclipseSun() {
    const cx = LOGICAL_WIDTH / 2;
    const cy = 195;

    // Outer corona glow
    const corona = ctx.createRadialGradient(cx, cy, 34, cx, cy, 130);
    corona.addColorStop(0, "rgba(255, 226, 138, 0.85)");
    corona.addColorStop(0.32, "rgba(255, 107, 139, 0.36)");
    corona.addColorStop(0.65, "rgba(157, 107, 255, 0.18)");
    corona.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(cx, cy, 130, 0, Math.PI * 2);
    ctx.fill();

    // Rotating eclipse ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.22);
    const ringGrad = ctx.createLinearGradient(-56, -56, 56, 56);
    ringGrad.addColorStop(0, "#ffe8a3");
    ringGrad.addColorStop(0.5, "#ff6b8b");
    ringGrad.addColorStop(1, "#38e2d3");
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Moon disc
    const moonGrad = ctx.createRadialGradient(cx - 14, cy - 16, 8, cx, cy, 52);
    moonGrad.addColorStop(0, "#2d356b");
    moonGrad.addColorStop(1, "#0d112b");
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawObservatoryEnvironment() {
    const isLevel1 = level === 1;
    const isLevel2 = level === 2;

    // Upper stone-and-brass platforms
    drawPlatform(36, 290, 175, 22);
    if (!isLevel1) {
      drawPlatform(LOGICAL_WIDTH - 211, 290, 175, 22);
    }

    // Level 2 features a slightly different raised center bridge platform
    if (isLevel2) {
      drawPlatform(LOGICAL_WIDTH / 2 - 110, 350, 220, 18);
    }

    // Mid observatory side platforms (Levels 3 & 4)
    if (!isLevel1 && !isLevel2) {
      drawPlatform(14, 412, 140, 18);
      drawPlatform(LOGICAL_WIDTH - 154, 412, 140, 18);
    }

    // Upper cistern(s): Level 1 has ONE upper cistern
    drawCistern(68, 232, 110, 58, "#34f0dc");
    if (!isLevel1) {
      drawCistern(LOGICAL_WIDTH - 178, 232, 110, 58, "#4fc3ff");
    }

    // Water source(s): Level 1 has ONE water source
    drawWaterfall(156, 272, LOGICAL_HEIGHT - 52, "#34f0dc");
    if (!isLevel1) {
      drawWaterfall(LOGICAL_WIDTH - 156, 272, LOGICAL_HEIGHT - 52, "#4fc3ff");
    }

    // Brass guide rails linking platforms to the balcony
    drawRail(211, 301, 286, LOGICAL_HEIGHT - 52);
    if (!isLevel1) {
      drawRail(LOGICAL_WIDTH - 211, 301, LOGICAL_WIDTH - 286, LOGICAL_HEIGHT - 52);
    }

    // Glowing water pathway & node connection lines
    // Highlight conflict rails in coral-red, valid balanced rails in teal/mint
    const leftConflict = hasRailChargeConflict(0);
    const rightConflict = hasRailChargeConflict(1);
    const leftColor = leftConflict ? "#ff5e95" : "#34f0dc";
    const rightColor = rightConflict ? "#ff5e95" : "#4fc3ff";

    drawGlowingConnection(156, 272, 196, 290, leftColor);
    drawGlowingConnection(196, 290, 286, LOGICAL_HEIGHT - 56, leftColor);
    drawGlowingConnection(286, LOGICAL_HEIGHT - 56, LOGICAL_WIDTH / 2 - 48, LOGICAL_HEIGHT - 56, leftColor);

    if (!isLevel1) {
      drawGlowingConnection(LOGICAL_WIDTH - 156, 272, LOGICAL_WIDTH - 196, 290, rightColor);
      drawGlowingConnection(LOGICAL_WIDTH - 196, 290, LOGICAL_WIDTH - 286, LOGICAL_HEIGHT - 56, rightColor);
      drawGlowingConnection(LOGICAL_WIDTH - 286, LOGICAL_HEIGHT - 56, LOGICAL_WIDTH / 2 + 48, LOGICAL_HEIGHT - 56, rightColor);
    }

    // Extra node-to-node bridge glow on Levels 2–4
    if (!isLevel1) {
      drawGlowingConnection(196, 290, LOGICAL_WIDTH - 196, 290, "#a774ff", 0.32);
    }

    // Horizontal brass astrolabe rail above the deck
    ctx.save();
    ctx.strokeStyle = "#f5b942";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(40, LOGICAL_HEIGHT - 60);
    ctx.lineTo(LOGICAL_WIDTH - 40, LOGICAL_HEIGHT - 60);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 248, 214, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(40, LOGICAL_HEIGHT - 62);
    ctx.lineTo(LOGICAL_WIDTH - 40, LOGICAL_HEIGHT - 62);
    ctx.stroke();
    ctx.restore();

    // Glowing magical nodes:
    // Level 1 -> 2 nodes [1, 6], Level 2 -> 3 nodes [1, 3, 6], Levels 3-4 -> all 8
    const activeNodes = getActiveNodeIndices();
    for (const i of activeNodes) {
      drawMagicalNode(magicNodes[i], i === selectedNodeIndex);
    }

    // Simple on-canvas tutorial banner + visual arrow hints for Level 1
    if (isLevel1 && state === "PLAYING") {
      // Animated golden hint chevrons along the pathway
      ctx.save();
      const hints = [
        { x: 238, y: 404, ang: 1.15 },
        { x: 356, y: LOGICAL_HEIGHT - 56, ang: 0 },
      ];
      for (const h of hints) {
        const bounce = Math.sin(time * 5) * 4;
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.ang);
        ctx.translate(bounce, 0);
        ctx.strokeStyle = "#ffe8a3";
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(-7, -7);
        ctx.lineTo(3, 0);
        ctx.lineTo(-7, 7);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      ctx.save();
      const bx = LOGICAL_WIDTH / 2;
      const by = 44;
      ctx.fillStyle = "rgba(22, 18, 60, 0.88)";
      ctx.strokeStyle = "#ffd24c";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx - 290, by - 20, 580, 38, 18);
      ctx.fill();
      ctx.stroke();

      ctx.font = "bold 14px 'Trebuchet MS', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff2b2";
      ctx.fillText(
        "Puzzle: Rotate the 2 glowing nodes (Click or Q / E) • Unlimited attempts!",
        bx,
        by + 4
      );
      ctx.restore();
    }

    // Helpful hint banner for Level 2 challenge
    if (isLevel2 && state === "PLAYING") {
      ctx.save();
      const bx = LOGICAL_WIDTH / 2;
      const by = 44;
      ctx.fillStyle = "rgba(22, 18, 60, 0.88)";
      ctx.strokeStyle = "#4fc3ff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx - 300, by - 20, 600, 38, 18);
      ctx.fill();
      ctx.stroke();

      ctx.font = "bold 14px 'Trebuchet MS', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#b8f4ff";
      ctx.fillText(
        `Level 2 Challenge: Deliver 3 water parcels (${targetWater}/3) • Unlimited retries!`,
        bx,
        by + 4
      );
      ctx.restore();
    }

    // Charge introduction banner / friendly conflict warning for Level 3
    if (level === 3 && state === "PLAYING") {
      const conflict = hasRailChargeConflict(0) || hasRailChargeConflict(1);
      ctx.save();
      const bx = LOGICAL_WIDTH / 2;
      const by = 44;
      ctx.fillStyle = conflict ? "rgba(74, 18, 42, 0.92)" : "rgba(22, 18, 60, 0.88)";
      ctx.strokeStyle = conflict ? "#ff5e95" : "#58f287";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx - 310, by - 20, 620, 38, 18);
      ctx.fill();
      ctx.stroke();

      ctx.font = "bold 13.5px 'Trebuchet MS', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = conflict ? "#ffd1e0" : "#c8ffd8";
      ctx.fillText(
        conflict
          ? "Friendly tip: Same charges can't share a rail! Press C to flip (+) / (−)"
          : "Great! Opposite charges (+) & (−) balanced • Press C to flip any charge",
        bx,
        by + 4
      );
      ctx.restore();
    }

    // Level 4 & 5: slowly moving solar shadow with golden sunlight & purple shadow effects
    if (level >= 4) {
      const shadowCenterX = LOGICAL_WIDTH / 2 + Math.sin(time * 0.45) * 280;
      const bandWidth = 170;

      ctx.save();
      // Golden sunlight glow sweeping ahead of the shadow
      const sunGrad = ctx.createRadialGradient(
        shadowCenterX - 180,
        195,
        24,
        shadowCenterX - 180,
        195,
        290
      );
      sunGrad.addColorStop(0, "rgba(255, 226, 110, 0.34)");
      sunGrad.addColorStop(1, "rgba(255, 210, 76, 0)");
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Slow predictable purple solar shadow band
      const shGrad = ctx.createLinearGradient(
        shadowCenterX - bandWidth,
        0,
        shadowCenterX + bandWidth,
        0
      );
      shGrad.addColorStop(0, "rgba(92, 34, 148, 0)");
      shGrad.addColorStop(0.5, "rgba(92, 34, 148, 0.42)");
      shGrad.addColorStop(1, "rgba(92, 34, 148, 0)");
      ctx.fillStyle = shGrad;
      ctx.fillRect(shadowCenterX - bandWidth, 0, bandWidth * 2, LOGICAL_HEIGHT);
      ctx.restore();

      if (state === "PLAYING") {
        ctx.save();
        const bx = LOGICAL_WIDTH / 2;
        const by = 44;
        ctx.fillStyle = "rgba(38, 16, 68, 0.9)";
        ctx.strokeStyle = "#ffd24c";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(bx - 305, by - 20, 610, 38, 18);
        ctx.fill();
        ctx.stroke();

        ctx.font = "bold 13.5px 'Trebuchet MS', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffe8a3";
        ctx.fillText(
          level === 5
            ? `Final Level 5: 6 Nodes • Deliver ${targetWater}/5 water with balanced (+/−) charges!`
            : "Level 4: Solar Eclipse • 5 nodes • Predictable golden light & purple shadow!",
          bx,
          by + 4
        );
        ctx.restore();
      }
    }
  }

  function drawGlowingConnection(x1, y1, x2, y2, color, alpha = 0.72) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = "round";

    // Outer soft glow beam
    ctx.strokeStyle = color;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Inner bright flowing water core
    ctx.globalAlpha = Math.min(1, alpha + 0.25);
    ctx.strokeStyle = "#e8fbff";
    ctx.lineWidth = 2.8;
    ctx.setLineDash([10, 12]);
    ctx.lineDashOffset = -time * 65;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function drawPlatform(x, y, w, h) {
    ctx.save();
    // Underside shadow
    ctx.fillStyle = "rgba(10, 8, 28, 0.45)";
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 6, w, h, 8);
    ctx.fill();

    // Stone body
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, "#4c4391");
    grad.addColorStop(1, "#262054");
    ctx.fillStyle = grad;
    ctx.strokeStyle = "#1a1238";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    // Brass top rim
    ctx.strokeStyle = "#ffd24c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 2);
    ctx.lineTo(x + w - 8, y + 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawCistern(x, y, w, h, waterColor) {
    ctx.save();
    // Basin body
    const bodyGrad = ctx.createLinearGradient(x, y, x, y + h);
    bodyGrad.addColorStop(0, "#3b3578");
    bodyGrad.addColorStop(1, "#201a4a");
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = "#1a1238";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, [14, 14, 8, 8]);
    ctx.fill();
    ctx.stroke();

    // Glowing water surface inside cistern
    const wave = Math.sin(time * 3.2) * 2.5;
    const waterGrad = ctx.createLinearGradient(x, y + 10, x, y + h - 8);
    waterGrad.addColorStop(0, "#c8fffa");
    waterGrad.addColorStop(0.4, waterColor);
    waterGrad.addColorStop(1, "rgba(24, 90, 140, 0.85)");
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.roundRect(x + 8, y + 10 + wave * 0.4, w - 16, h - 18, [8, 8, 5, 5]);
    ctx.fill();

    // Brass rim band
    ctx.strokeStyle = "#ffd24c";
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 4, y + 6, w - 8, 6);

    // Decorative arches on cistern front
    ctx.fillStyle = "rgba(255, 232, 163, 0.25)";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.roundRect(x + 18 + i * 28, y + 26, 18, 22, [9, 9, 2, 2]);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWaterfall(x, startY, endY, color) {
    ctx.save();
    const height = endY - startY;

    // Soft outer glow
    ctx.fillStyle = `${color}33`;
    ctx.fillRect(x - 12, startY, 24, height);

    // Main water stream
    const streamGrad = ctx.createLinearGradient(x - 7, 0, x + 7, 0);
    streamGrad.addColorStop(0, `${color}88`);
    streamGrad.addColorStop(0.5, "#e6ffff");
    streamGrad.addColorStop(1, `${color}88`);
    ctx.fillStyle = streamGrad;
    ctx.fillRect(x - 7, startY, 14, height);

    // Animated falling water streaks
    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.lineWidth = 2;
    const offset = (time * 120) % 44;
    for (let y = startY + offset - 44; y < endY - 8; y += 44) {
      if (y < startY) continue;
      ctx.beginPath();
      ctx.moveTo(x - 3, y);
      ctx.lineTo(x - 3, Math.min(endY, y + 18));
      ctx.moveTo(x + 3, y + 14);
      ctx.lineTo(x + 3, Math.min(endY, y + 30));
      ctx.stroke();
    }

    // Splash ripple at balcony
    const splashR = 14 + Math.sin(time * 9) * 4;
    ctx.fillStyle = "rgba(220, 255, 255, 0.65)";
    ctx.beginPath();
    ctx.ellipse(x, endY, splashR, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRail(x1, y1, x2, y2) {
    ctx.save();
    // Dark outline
    ctx.strokeStyle = "#1a1238";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Brass rail bar
    ctx.strokeStyle = "#ffd24c";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Support posts
    ctx.strokeStyle = "#8a7bc9";
    ctx.lineWidth = 3;
    for (const t of [0.33, 0.66]) {
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, LOGICAL_HEIGHT - 52);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMagicalNode(node, isSelected) {
    const pulse = 0.72 + 0.28 * Math.sin(time * 3.8 + node.phase);
    ctx.save();
    ctx.translate(node.x, node.y);

    // Selected node highlight ring
    if (isSelected) {
      ctx.save();
      ctx.rotate(time * 1.4);
      ctx.strokeStyle = "#fff2b2";
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 21 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Outer halo
    const haloR = (isSelected ? 30 : 24) * pulse;
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, haloR);
    grad.addColorStop(0, `${node.color}${isSelected ? "ee" : "cc"}`);
    grad.addColorStop(1, `${node.color}00`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Rotate crystal smoothly to its target angle
    ctx.rotate(node.angle);

    // Cartoon diamond crystal
    ctx.fillStyle = node.color;
    ctx.strokeStyle = isSelected ? "#ffffff" : "#1a1238";
    ctx.lineWidth = isSelected ? 3 : 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(9, 0);
    ctx.lineTo(0, 12);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Top directional notch so rotation is clearly visible
    ctx.fillStyle = "#fff8d6";
    ctx.beginPath();
    ctx.arc(0, -7, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Clear + / − charge badge on Level 3 & 4
    if (level >= 3 && node.charge) {
      const isPos = node.charge === "+";
      ctx.save();
      ctx.translate(node.x, node.y - 24);
      ctx.fillStyle = isPos ? "#34f0dc" : "#ff5e95";
      ctx.strokeStyle = "#1a1238";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = "900 14px 'Trebuchet MS', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#1a1238";
      ctx.fillText(node.charge, 0, 0.5);
      ctx.restore();
    }
  }

  function drawObservatorySilhouette() {
    // Distant hills
    ctx.fillStyle = "#171438";
    ctx.beginPath();
    ctx.moveTo(0, LOGICAL_HEIGHT);
    ctx.lineTo(0, LOGICAL_HEIGHT - 90);
    ctx.quadraticCurveTo(180, LOGICAL_HEIGHT - 145, 360, LOGICAL_HEIGHT - 98);
    ctx.quadraticCurveTo(590, LOGICAL_HEIGHT - 140, 790, LOGICAL_HEIGHT - 88);
    ctx.quadraticCurveTo(900, LOGICAL_HEIGHT - 115, LOGICAL_WIDTH, LOGICAL_HEIGHT - 82);
    ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Left & right observatory towers
    drawDomeTower(120, LOGICAL_HEIGHT - 74, 46);
    drawDomeTower(LOGICAL_WIDTH - 120, LOGICAL_HEIGHT - 72, 42);

    // Observatory balcony horizon rail
    const deckGrad = ctx.createLinearGradient(0, LOGICAL_HEIGHT - 54, 0, LOGICAL_HEIGHT);
    deckGrad.addColorStop(0, "#262052");
    deckGrad.addColorStop(1, "#120f2b");
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, LOGICAL_HEIGHT - 52, LOGICAL_WIDTH, 52);

    // Brass trim line
    ctx.strokeStyle = "rgba(245, 185, 66, 0.58)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, LOGICAL_HEIGHT - 52);
    ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT - 52);
    ctx.stroke();

    // Warm arched skylight windows along the deck
    for (let x = 80; x < LOGICAL_WIDTH; x += 100) {
      ctx.fillStyle = "rgba(255, 214, 112, 0.14)";
      ctx.beginPath();
      ctx.roundRect(x - 16, LOGICAL_HEIGHT - 36, 32, 26, [16, 16, 2, 2]);
      ctx.fill();
    }
  }

  function drawDomeTower(cx, baseY, r) {
    ctx.fillStyle = "#1c1840";
    ctx.fillRect(cx - r * 0.85, baseY - 26, r * 1.7, 50);

    ctx.beginPath();
    ctx.arc(cx, baseY - 26, r * 0.88, Math.PI, 0);
    ctx.fill();

    // Brass dome stripe
    ctx.strokeStyle = "rgba(245, 185, 66, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, baseY - 26, r * 0.88, Math.PI, 0);
    ctx.stroke();

    // Warm observatory window glow
    ctx.fillStyle = "rgba(56, 226, 211, 0.35)";
    ctx.fillRect(cx - 10, baseY - 12, 20, 14);
  }

  function drawPlayer() {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.tilt);

    // Invulnerability blink
    if (player.invuln > 0 && Math.floor(player.invuln * 14) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    // Aura glow when catching or pulse-ready
    const ready = pulseCharge >= 100;
    const auraR = 54 + (ready ? Math.sin(time * 8) * 6 : 0) + player.glow * 16;
    const aura = ctx.createRadialGradient(0, 0, 12, 0, 0, auraR);
    if (ready) {
      aura.addColorStop(0, "rgba(56, 226, 211, 0.6)");
      aura.addColorStop(1, "rgba(56, 226, 211, 0)");
    } else {
      aura.addColorStop(0, `rgba(245, 185, 66, ${0.28 + player.glow * 0.35})`);
      aura.addColorStop(1, "rgba(245, 185, 66, 0)");
    }
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Astrolabe brass dish
    const dishGrad = ctx.createLinearGradient(-44, -14, 44, 18);
    dishGrad.addColorStop(0, "#ffe8a3");
    dishGrad.addColorStop(0.5, "#f5b942");
    dishGrad.addColorStop(1, "#c7831e");
    ctx.strokeStyle = dishGrad;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -10, 42, Math.PI * 0.14, Math.PI * 0.86);
    ctx.stroke();

    // Luminous collector field inside the dish
    const fieldGrad = ctx.createRadialGradient(0, -4, 4, 0, 4, 34);
    fieldGrad.addColorStop(0, "rgba(255, 255, 255, 0.85)");
    fieldGrad.addColorStop(0.45, ready ? "rgba(56, 226, 211, 0.6)" : "rgba(245, 185, 66, 0.45)");
    fieldGrad.addColorStop(1, "rgba(157, 107, 255, 0)");
    ctx.fillStyle = fieldGrad;
    ctx.beginPath();
    ctx.ellipse(0, 2, 34, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Brass base ring
    ctx.fillStyle = "#2b2152";
    ctx.strokeStyle = "#f5b942";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 26, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawEntity(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.rot);

    if (e.type === "solar") {
      const g = ctx.createRadialGradient(-3, -3, 2, 0, 0, e.r + 5);
      g.addColorStop(0, "#fff8d6");
      g.addColorStop(0.55, "#f5b942");
      g.addColorStop(1, "rgba(245, 185, 66, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffe58a";
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === "prism") {
      ctx.shadowColor = e.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = e.color;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -e.r);
      ctx.lineTo(e.r * 0.8, 0);
      ctx.lineTo(0, e.r);
      ctx.lineTo(-e.r * 0.8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (e.type === "aegis") {
      ctx.shadowColor = "#38e2d3";
      ctx.shadowBlur = 16;
      ctx.fillStyle = "#38e2d3";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI * 2 * i) / 8;
        const rad = i % 2 === 0 ? e.r : e.r * 0.48;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (e.type === "umbra") {
      ctx.shadowColor = "#ff4d6d";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#261230";
      ctx.strokeStyle = "#ff4d6d";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const spikes = 6;
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (Math.PI * i) / spikes;
        const rad = i % 2 === 0 ? e.r + 3 : e.r * 0.56;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  function render() {
    ctx.save();
    if (shakeTime > 0) {
      const dx = (Math.random() - 0.5) * shakeMagnitude * 2;
      const dy = (Math.random() - 0.5) * shakeMagnitude * 2;
      ctx.translate(dx, dy);
    }

    drawBackground();
    drawArchimedesSpiral();
    drawEclipseSun();
    drawObservatorySilhouette();
    drawObservatoryEnvironment();
    drawTargetCistern();
    drawWaterParcels();

    // Expanding Eclipse Pulse waves
    for (const w of pulseWaves) {
      ctx.strokeStyle = `rgba(56, 226, 211, ${w.alpha * 0.9})`;
      ctx.lineWidth = 8 * w.alpha;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const e of entities) {
      drawEntity(e);
    }

    drawPlayer();

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Score popups
    ctx.font = "bold 17px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const pop of popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  // Main loop
  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Input listeners
  function setPointerX(clientX) {
    const rect = canvas.getBoundingClientRect();
    const ratio = LOGICAL_WIDTH / rect.width;
    player.targetX = (clientX - rect.left) * ratio;
    pointerActive = true;
  }

  function toCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) * (LOGICAL_WIDTH / rect.width),
      y: (clientY - rect.top) * (LOGICAL_HEIGHT / rect.height),
    };
  }

  canvas.addEventListener("pointermove", (e) => {
    if (state === "PLAYING") setPointerX(e.clientX);
  });

  canvas.addEventListener("pointerdown", (e) => {
    const pos = toCanvasCoords(e.clientX, e.clientY);
    const hitIdx = findNodeAt(pos.x, pos.y);
    if (hitIdx !== -1) {
      if (e.button === 2) {
        selectedNodeIndex = hitIdx;
        rotateSelectedNode(-1); // Right-click: anticlockwise
      } else if (selectedNodeIndex === hitIdx) {
        rotateSelectedNode(1); // Click selected node: clockwise
      } else {
        selectedNodeIndex = hitIdx;
        playTone(540, 0.06, "triangle", 0.08);
      }
      return;
    }
    if (state === "PLAYING") setPointerX(e.clientX);
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener("wheel", (e) => {
    if (state !== "PLAYING") return;
    e.preventDefault();
    rotateSelectedNode(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      keys.left = true;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      keys.right = true;
    } else if (e.code === "KeyQ" || e.code === "KeyZ") {
      rotateSelectedNode(-1); // Anticlockwise
    } else if (e.code === "KeyE" || e.code === "KeyX") {
      rotateSelectedNode(1); // Clockwise
    } else if (e.code === "KeyC") {
      flipSelectedNodeCharge(); // Toggle + / − charge on Levels 3 & 4
    } else if (e.code === "Tab") {
      e.preventDefault();
      const active = getActiveNodeIndices();
      const curPos = Math.max(0, active.indexOf(selectedNodeIndex));
      selectedNodeIndex = active[(curPos + 1) % active.length];
      playTone(540, 0.06, "triangle", 0.08);
    } else if (e.code === "Space") {
      if (state === "PLAYING") {
        e.preventDefault();
        triggerEclipsePulse();
      }
    } else if (e.code === "KeyP") {
      togglePause();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      keys.left = false;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      keys.right = false;
    }
  });

  window.addEventListener("resize", resizeCanvas);

  startBtn.addEventListener("click", startGame);
  levelsBtn.addEventListener("click", () => {
    state = "LEVELS";
    setOverlay("LEVELS");
    playTone(580, 0.09, "triangle", 0.1);
  });
  instructionsBtn.addEventListener("click", () => {
    state = "INSTRUCTIONS";
    setOverlay("INSTRUCTIONS");
    playTone(620, 0.09, "triangle", 0.1);
  });
  menuSoundBtn.addEventListener("click", toggleSound);
  hudHomeBtn.addEventListener("click", openMenu);
  hudLevelsBtn.addEventListener("click", () => {
    state = "LEVELS";
    updateLevelLocks();
    setOverlay("LEVELS");
    playTone(580, 0.09, "triangle", 0.1);
  });
  hudRestartBtn.addEventListener("click", startGame);
  hudSoundBtn.addEventListener("click", toggleSound);

  for (const card of levelCards) {
    card.addEventListener("click", () => selectLevel(card.dataset.level));
  }
  playSelectedBtn.addEventListener("click", startGame);
  levelsBackBtn.addEventListener("click", openMenu);
  instructionsBackBtn.addEventListener("click", openMenu);

  resumeBtn.addEventListener("click", togglePause);
  restartFromPauseBtn.addEventListener("click", startGame);
  menuFromPauseBtn.addEventListener("click", openMenu);
  nextLevelBtn.addEventListener("click", () => {
    selectLevel(Math.min(5, level + 1));
    startGame();
  });
  menuFromCompleteBtn.addEventListener("click", openMenu);
  playAgainBtn.addEventListener("click", startGame);
  menuFromOverBtn.addEventListener("click", openMenu);
  pauseBtn.addEventListener("click", togglePause);

  // Initialize
  resizeCanvas();
  updateSoundUI();
  updateLevelLocks();
  selectLevel(1);
  updateHUD();
  requestAnimationFrame(loop);
})();
