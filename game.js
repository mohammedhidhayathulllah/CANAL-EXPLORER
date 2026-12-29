"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const distanceEl = document.getElementById("distance");
const keysCountEl = document.getElementById("keysCount");
const fuelEl = document.getElementById("fuel");
const timerEl = document.getElementById("timer");
const gateProgressEl = document.getElementById("gateProgress");
const resourcesCountEl = document.getElementById("resourcesCount");
const levelLabelEl = document.getElementById("levelLabel");

const homeOverlay = document.getElementById("homeOverlay");
const modalOverlay = document.getElementById("modalOverlay");
const modalTitle = document.getElementById("modalTitle");
const modalBody = document.getElementById("modalBody");

const playBtn = document.getElementById("playBtn");
const levelsBtn = document.getElementById("levelsBtn");
const howToBtn = document.getElementById("howToBtn");
const settingsBtn = document.getElementById("settingsBtn");
const exitBtn = document.getElementById("exitBtn");
const closeModalBtn = document.getElementById("closeModalBtn");

const homeBtn = document.getElementById("homeBtn");
const pauseBtn = document.getElementById("pauseBtn");
const resetBtn = document.getElementById("resetBtn");

const LEVELS = [
  { id: "beginner", name: "Beginner's Creek (Guided)", currentSpeed: 75, waterEdge: "#115e59", waterMid: "#2a9d8f", guided: true },
  { id: "emerald", name: "Emerald Waterway", currentSpeed: 95, waterEdge: "#0f4c5c", waterMid: "#1b6b78" },
  { id: "misty", name: "Misty Locks", currentSpeed: 130, waterEdge: "#16425b", waterMid: "#2f6690" },
  { id: "lantern", name: "Lantern Gorge", currentSpeed: 165, waterEdge: "#1b3a4b", waterMid: "#065a60" },
  { id: "ironlock", name: "Ironlock Rapids (Hard)", currentSpeed: 195, waterEdge: "#1e293b", waterMid: "#0f4c5c", hard: true },
];

const WORLD = {
  width: canvas.width,
  height: canvas.height,
  bankWidth: 92,
  boatSpeed: 260,
};

const state = {
  running: false,
  paused: false,
  selectedLevelIndex: 0,
  settings: {
    ripples: true,
    highSpeed: false,
    sound: true,
  },
  score: 0,
  distance: 0,
  worldY: 0,
  keysHeld: 0,
  resourcesCollected: 0,
  gatesUnlocked: 0,
  fuel: 100,
  timeLeft: 90,
  tutorialStep: 0,
  scrollOffset: 0,
  lastTime: 0,
  keys: new Set(),
  pointer: {
    active: false,
    x: WORLD.width / 2,
    y: WORLD.height * 0.72,
  },
  boat: {
    x: WORLD.width / 2,
    y: WORLD.height * 0.72,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 18,
    oarPhase: 0,
    hitTimer: 0,
  },
  particles: [],
  ripples: [],
  lanterns: [],
  reeds: [],
  rocks: [],
  lilyPads: [],
  bridges: [],
  waterfalls: [],
  motes: [],
  gates: [],
  gateKeys: [],
  switches: [],
  flowControllers: [],
  flowMultiplier: 1,
  flowTimer: 0,
  fuelCrates: [],
  logs: [],
  whirlpools: [],
  blockades: [],
};

const AudioEngine = {
  ctx: null,
  ambienceGain: null,
  musicTimer: null,
  lastOarTime: 0,
  lastAlertTime: 0,

  init() {
    if (this.ctx || !state.settings.sound) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.startWaterAmbience();
    this.startBackgroundMusic();
  },

  setEnabled(enabled) {
    state.settings.sound = enabled;
    if (!this.ctx) {
      if (enabled) this.init();
      return;
    }
    if (enabled) {
      this.ctx.resume();
    } else {
      this.ctx.suspend();
    }
  },

  startWaterAmbience() {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 380;

    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = 0.08;

    noise.connect(filter);
    filter.connect(this.ambienceGain);
    this.ambienceGain.connect(this.ctx.destination);
    noise.start();
  },

  startBackgroundMusic() {
    if (!this.ctx || this.musicTimer) return;
    const notes = [261.63, 293.66, 329.63, 392.0, 440.0];
    let step = 0;
    this.musicTimer = setInterval(() => {
      if (!state.running || state.paused || !state.settings.sound || !this.ctx) return;
      const freq = notes[step % notes.length];
      step += 1;
      this.playTone(freq, 1.4, "sine", 0.035);
    }, 1800);
  },

  playTone(freq, duration, type = "sine", volume = 0.08) {
    if (!this.ctx || !state.settings.sound) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  },

  playOarSplash() {
    const now = performance.now();
    if (now - this.lastOarTime < 420) return;
    this.lastOarTime = now;
    this.playTone(150, 0.12, "triangle", 0.025);
  },

  playGateUnlock() {
    this.playTone(392, 0.25, "sine", 0.09);
    setTimeout(() => this.playTone(523.25, 0.35, "sine", 0.09), 90);
    setTimeout(() => this.playTone(659.25, 0.45, "sine", 0.09), 180);
  },

  playSwitch() {
    this.playTone(587.33, 0.14, "triangle", 0.07);
  },

  playCollect() {
    this.playTone(659.25, 0.15, "sine", 0.07);
  },

  playAlert() {
    const now = performance.now();
    if (now - this.lastAlertTime < 2200) return;
    this.lastAlertTime = now;
    this.playTone(220, 0.2, "sawtooth", 0.04);
  },
};

function currentLevel() {
  return LEVELS[state.selectedLevelIndex];
}

function getCanalBounds(yScreen) {
  const wy = state.worldY - yScreen;
  const meander = Math.sin(wy * 0.0022) * 85 + Math.cos(wy * 0.0011) * 45;
  const narrowWave = Math.sin(wy * 0.0017);
  const halfWidth = 225 + narrowWave * 65; // Varies between ~160px (narrow passage) and ~290px (wide)
  const center = WORLD.width / 2 + meander;

  const leftBank = Math.max(48, center - halfWidth);
  const rightBank = Math.min(WORLD.width - 48, center + halfWidth);

  // Branching island every ~1400px of worldY when canal is wide enough
  const cycle = ((wy % 1400) + 1400) % 1400;
  let island = null;
  if (cycle > 450 && cycle < 950 && rightBank - leftBank > 260) {
    const t = Math.sin(((cycle - 450) / 500) * Math.PI);
    const islandHalf = 42 * t;
    if (islandHalf > 8) {
      island = { left: center - islandHalf, right: center + islandHalf };
    }
  }

  return { leftBank, rightBank, island, center };
}

function seedEnvironment() {
  state.reeds = [];
  for (let i = 0; i < 34; i += 1) {
    const side = i % 2 === 0 ? "left" : "right";
    const x =
      side === "left"
        ? 14 + Math.random() * (WORLD.bankWidth - 24)
        : WORLD.width - WORLD.bankWidth + 10 + Math.random() * (WORLD.bankWidth - 24);
    state.reeds.push({
      x,
      y: Math.random() * WORLD.height,
      size: 7 + Math.random() * 9,
      swayOffset: Math.random() * Math.PI * 2,
      hue: Math.random() > 0.5 ? "#3a6b48" : "#2e5a3c",
    });
  }

  state.rocks = [];
  for (let i = 0; i < 14; i += 1) {
    const side = i % 2 === 0 ? "left" : "right";
    const x =
      side === "left"
        ? WORLD.bankWidth - 6 + Math.random() * 18
        : WORLD.width - WORLD.bankWidth - 12 + Math.random() * 18;
    state.rocks.push({
      x,
      y: Math.random() * WORLD.height,
      rx: 8 + Math.random() * 10,
      ry: 6 + Math.random() * 7,
      shade: Math.random() > 0.5 ? "#6b705c" : "#585c4e",
    });
  }

  state.lilyPads = [];
  for (let i = 0; i < 9; i += 1) {
    const margin = WORLD.bankWidth + 28;
    state.lilyPads.push({
      x: margin + Math.random() * (WORLD.width - margin * 2),
      y: Math.random() * WORLD.height,
      radius: 9 + Math.random() * 6,
      angle: Math.random() * Math.PI * 2,
      hasFlower: Math.random() > 0.55,
    });
  }

  state.waterfalls = [
    { side: "left", y: 140, width: 42 },
    { side: "right", y: 420, width: 46 },
  ];

  state.bridges = [{ y: -160 }];

  state.motes = [];
  for (let i = 0; i < 22; i += 1) {
    state.motes.push({
      x: Math.random() * WORLD.width,
      y: Math.random() * WORLD.height,
      r: 1.2 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
    });
  }

  state.lanterns = [];
  for (let i = 0; i < 5; i += 1) {
    spawnLantern(Math.random() * (WORLD.height * 0.8));
  }

  state.gates = [{ y: -420, unlocked: false, openProgress: 0, discovered: false }];
  state.gateKeys = [];
  spawnGateKey(-180);

  state.switches = [{ x: WORLD.width / 2 - 90, y: -260, active: false }];
  state.flowControllers = [{ x: WORLD.width / 2 + 80, y: -340, mode: "calm" }];
  state.flowMultiplier = 1;
  state.flowTimer = 0;
  state.bridges = [{ y: -160, raised: false, openProgress: 0 }];
  state.fuelCrates = [];
  spawnFuelCrate(-120);
  spawnFuelCrate(-360);

  state.logs = [
    { x: WORLD.width / 2 - 40, y: -100, vx: 45, width: 54, height: 14 },
    { x: WORLD.width / 2 + 60, y: -380, vx: -50, width: 60, height: 14 },
  ];

  state.whirlpools = [{ x: WORLD.width / 2 + 55, y: -240, radius: 34, phase: 0 }];
  state.blockades = [{ x: WORLD.width / 2 - 75, y: -460, width: 80, height: 18 }];
}

function spawnFuelCrate(yPos = -80) {
  const bounds = getCanalBounds(yPos);
  const x = bounds.leftBank + 40 + Math.random() * Math.max(40, bounds.rightBank - bounds.leftBank - 80);
  state.fuelCrates.push({ x, y: yPos });
}

function spawnGateKey(yPos = -80) {
  const bounds = getCanalBounds(yPos);
  const nearLeft = Math.random() > 0.5;
  const x = nearLeft ? bounds.leftBank + 26 : bounds.rightBank - 26;
  state.gateKeys.push({ x, y: yPos, pulse: Math.random() * Math.PI * 2 });
}

function spawnLantern(yPos = -30) {
  const bounds = getCanalBounds(yPos);
  let x = bounds.center;
  if (bounds.island) {
    const goLeft = Math.random() > 0.5;
    x = goLeft
      ? (bounds.leftBank + bounds.island.left) / 2
      : (bounds.island.right + bounds.rightBank) / 2;
  } else {
    const span = Math.max(40, bounds.rightBank - bounds.leftBank - 64);
    x = bounds.leftBank + 32 + Math.random() * span;
  }
  state.lanterns.push({
    x,
    y: yPos,
    pulse: Math.random() * Math.PI * 2,
  });
}

function resetGame() {
  state.score = 0;
  state.distance = 0;
  state.worldY = 0;
  state.keysHeld = 0;
  state.resourcesCollected = 0;
  state.gatesUnlocked = 0;
  state.fuel = 100;
  state.timeLeft = currentLevel().hard ? 75 : 90;
  state.tutorialStep = currentLevel().guided ? 1 : 0;
  state.scrollOffset = 0;
  state.paused = false;
  state.boat.x = WORLD.width / 2;
  state.boat.y = WORLD.height * 0.72;
  state.boat.vx = 0;
  state.boat.vy = 0;
  state.boat.angle = 0;
  state.boat.oarPhase = 0;
  state.boat.hitTimer = 0;
  state.ripples = [];
  state.particles = [];
  seedEnvironment();
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.alpha -= dt * 2.2;
    if (p.alpha <= 0) state.particles.splice(i, 1);
  }

  for (let i = state.gateKeys.length - 1; i >= 0; i -= 1) {
    const gk = state.gateKeys[i];
    gk.y += flow * 0.9;
    gk.pulse += dt * 3.5;

    if (Math.hypot(gk.x - state.boat.x, gk.y - state.boat.y) < 30) {
      state.keysHeld += 1;
      state.gateKeys.splice(i, 1);
      continue;
    }

    if (gk.y > WORLD.height + 40) {
      state.gateKeys.splice(i, 1);
      spawnGateKey(-60);
    }
  }

  for (const gate of state.gates) {
    gate.y += flow;
    if (Math.abs(gate.y - state.boat.y) < 250) {
      gate.discovered = true;
    }

    if (gate.unlocked) {
      gate.openProgress = Math.min(1, gate.openProgress + dt * 2.2);
    } else if (Math.abs(state.boat.y - gate.y) < 24) {
      if (state.keysHeld > 0) {
        state.keysHeld -= 1;
        gate.unlocked = true;
        state.gatesUnlocked += 1;
        state.score += 50; // Hidden gate bonus
        state.timeLeft = Math.min(120, state.timeLeft + 10);
        AudioEngine.playGateUnlock();
        if (state.tutorialStep === 3) state.tutorialStep = 4;
      } else {
        state.boat.y = gate.y + 26;
        state.boat.vy = Math.max(80, Math.abs(state.boat.vy));
        state.boat.hitTimer = 0.2;
      }
    }

    if (gate.y > WORLD.height + 80) {
      gate.y = -720;
      gate.unlocked = false;
      gate.openProgress = 0;
      gate.discovered = false;
      spawnGateKey(-320);
    }
  }

  // Environmental switches (unlock gates & raise drawbridges)
  for (const sw of state.switches) {
    sw.y += flow;
    if (!sw.active && Math.hypot(sw.x - state.boat.x, sw.y - state.boat.y) < 28) {
      sw.active = true;
      state.score += 25;
      AudioEngine.playSwitch();
      for (const gate of state.gates) {
        gate.discovered = true;
        gate.unlocked = true;
      }
      for (const bridge of state.bridges) {
        bridge.raised = true;
      }
    }
    if (sw.y > WORLD.height + 40) {
      sw.y = -520;
      sw.active = false;
      const b = getCanalBounds(sw.y);
      sw.x = b.leftBank + 40 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 80);
    }
  }

  // Water-flow controllers
  for (const fc of state.flowControllers) {
    fc.y += flow;
    if (Math.hypot(fc.x - state.boat.x, fc.y - state.boat.y) < 28) {
      state.flowMultiplier = fc.mode === "calm" ? 0.55 : 1.35;
      state.flowTimer = 5;
      AudioEngine.playSwitch();
      fc.mode = fc.mode === "calm" ? "surge" : "calm";
      fc.y = -480;
      const b = getCanalBounds(fc.y);
      fc.x = b.leftBank + 40 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 80);
    }
    if (fc.y > WORLD.height + 40) {
      fc.y = -480;
      const b = getCanalBounds(fc.y);
      fc.x = b.leftBank + 40 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 80);
    }
  }

  // Fuel crates
  for (let i = state.fuelCrates.length - 1; i >= 0; i -= 1) {
    const fc = state.fuelCrates[i];
    fc.y += flow * 0.9;
    if (Math.hypot(fc.x - state.boat.x, fc.y - state.boat.y) < 28) {
      state.fuel = Math.min(100, state.fuel + 25);
      state.resourcesCollected += 1;
      state.score += 15; // Resource bonus
      state.fuelCrates.splice(i, 1);
      spawnFuelCrate(-120);
      continue;
    }
    if (fc.y > WORLD.height + 40) {
      state.fuelCrates.splice(i, 1);
      spawnFuelCrate(-120);
    }
  }

  // Moving obstacles (drifting logs)
  for (const log of state.logs) {
    log.y += flow * 0.85;
    log.x += log.vx * dt;
    const b = getCanalBounds(log.y);
    if (log.x - log.width / 2 < b.leftBank + 8 || log.x + log.width / 2 > b.rightBank - 8) {
      log.vx *= -1;
    }
    if (
      Math.abs(state.boat.x - log.x) < log.width / 2 + state.boat.radius * 0.7 &&
      Math.abs(state.boat.y - log.y) < log.height / 2 + state.boat.radius * 0.7
    ) {
      state.boat.vy = 140;
      if (state.boat.hitTimer <= 0) {
        state.fuel = Math.max(0, state.fuel - 10);
        state.score = Math.max(0, state.score - 10); // Collision penalty
        state.boat.hitTimer = 0.45;
      }
    }
    if (log.y > WORLD.height + 40) {
      log.y = -80;
    }
  }

  // Blocked routes (debris blockades)
  for (const blk of state.blockades) {
    blk.y += flow;
    if (
      Math.abs(state.boat.x - blk.x) < blk.width / 2 + state.boat.radius * 0.75 &&
      Math.abs(state.boat.y - blk.y) < blk.height / 2 + state.boat.radius * 0.75
    ) {
      state.boat.y = blk.y + blk.height / 2 + state.boat.radius;
      state.boat.vy = 120;
      state.boat.hitTimer = 0.25;
    }
    if (blk.y > WORLD.height + 40) {
      blk.y = -520;
      const b = getCanalBounds(blk.y);
      blk.x = b.leftBank + 60 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 120);
    }
  }

  // Dangerous water zones (whirlpools)
  for (const wp of state.whirlpools) {
    wp.y += flow * 0.9;
    wp.phase += dt * 4;
    const dxWp = wp.x - state.boat.x;
    const dyWp = wp.y - state.boat.y;
    const dist = Math.hypot(dxWp, dyWp);
    if (dist < wp.radius + state.boat.radius) {
      const pull = 75 * dt;
      state.boat.vx += (dxWp / (dist || 1)) * pull;
      state.boat.vy += (dyWp / (dist || 1)) * pull;
      state.fuel = Math.max(0, state.fuel - 18 * dt);
      state.boat.hitTimer = 0.15;
    }
    if (wp.y > WORLD.height + 60) {
      wp.y = -440;
      const b = getCanalBounds(wp.y);
      wp.x = b.leftBank + 50 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 100);
    }
  }

  if (state.fuel <= 25 || state.timeLeft <= 15) {
    AudioEngine.playAlert();
  }

  updateHud();
  pauseBtn.textContent = "Pause";
}

function updateHud() {
  scoreEl.textContent = String(Math.floor(state.score));
  distanceEl.textContent = `${Math.floor(state.distance)} m`;
  keysCountEl.textContent = String(state.keysHeld);
  resourcesCountEl.textContent = String(state.resourcesCollected);
  gateProgressEl.textContent = `${state.gatesUnlocked} Open`;
  fuelEl.textContent = `${Math.ceil(state.fuel)}%`;
  fuelEl.classList.toggle("is-low", state.fuel <= 25);
  timerEl.textContent = `${Math.ceil(state.timeLeft)}s`;
  timerEl.classList.toggle("is-low", state.timeLeft <= 15);
  levelLabelEl.textContent = currentLevel().name;
}

function showHome() {
  state.running = false;
  state.paused = false;
  homeOverlay.classList.remove("is-hidden");
  modalOverlay.classList.add("is-hidden");
}

function startGame() {
  AudioEngine.init();
  resetGame();
  state.running = true;
  state.paused = false;
  homeOverlay.classList.add("is-hidden");
  modalOverlay.classList.add("is-hidden");
}

function openModal(title, renderBodyFn) {
  modalTitle.textContent = title;
  modalBody.innerHTML = "";
  renderBodyFn(modalBody);
  modalOverlay.classList.remove("is-hidden");
}

function closeModal() {
  modalOverlay.classList.add("is-hidden");
}

function openLevelsModal() {
  openModal("Level Selection", (container) => {
    LEVELS.forEach((lvl, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `level-option${idx === state.selectedLevelIndex ? " is-active" : ""}`;
      btn.innerHTML = `
        <span><strong>${lvl.name}</strong></span>
        <span class="level-option__meta">Current ${lvl.currentSpeed} px/s</span>
      `;
      btn.addEventListener("click", () => {
        state.selectedLevelIndex = idx;
        for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.alpha -= dt * 2.2;
    if (p.alpha <= 0) state.particles.splice(i, 1);
  }

  for (let i = state.gateKeys.length - 1; i >= 0; i -= 1) {
    const gk = state.gateKeys[i];
    gk.y += flow * 0.9;
    gk.pulse += dt * 3.5;

    if (Math.hypot(gk.x - state.boat.x, gk.y - state.boat.y) < 30) {
      state.keysHeld += 1;
      state.gateKeys.splice(i, 1);
      continue;
    }

    if (gk.y > WORLD.height + 40) {
      state.gateKeys.splice(i, 1);
      spawnGateKey(-60);
    }
  }

  for (const gate of state.gates) {
    gate.y += flow;
    if (Math.abs(gate.y - state.boat.y) < 250) {
      gate.discovered = true;
    }

    if (gate.unlocked) {
      gate.openProgress = Math.min(1, gate.openProgress + dt * 2.2);
    } else if (Math.abs(state.boat.y - gate.y) < 24) {
      if (state.keysHeld > 0) {
        state.keysHeld -= 1;
        gate.unlocked = true;
        state.gatesUnlocked += 1;
        state.score += 50; // Hidden gate bonus
        state.timeLeft = Math.min(120, state.timeLeft + 10);
        AudioEngine.playGateUnlock();
        if (state.tutorialStep === 3) state.tutorialStep = 4;
      } else {
        state.boat.y = gate.y + 26;
        state.boat.vy = Math.max(80, Math.abs(state.boat.vy));
        state.boat.hitTimer = 0.2;
      }
    }

    if (gate.y > WORLD.height + 80) {
      gate.y = -720;
      gate.unlocked = false;
      gate.openProgress = 0;
      gate.discovered = false;
      spawnGateKey(-320);
    }
  }

  // Environmental switches (unlock gates & raise drawbridges)
  for (const sw of state.switches) {
    sw.y += flow;
    if (!sw.active && Math.hypot(sw.x - state.boat.x, sw.y - state.boat.y) < 28) {
      sw.active = true;
      state.score += 25;
      AudioEngine.playSwitch();
      for (const gate of state.gates) {
        gate.discovered = true;
        gate.unlocked = true;
      }
      for (const bridge of state.bridges) {
        bridge.raised = true;
      }
    }
    if (sw.y > WORLD.height + 40) {
      sw.y = -520;
      sw.active = false;
      const b = getCanalBounds(sw.y);
      sw.x = b.leftBank + 40 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 80);
    }
  }

  // Water-flow controllers
  for (const fc of state.flowControllers) {
    fc.y += flow;
    if (Math.hypot(fc.x - state.boat.x, fc.y - state.boat.y) < 28) {
      state.flowMultiplier = fc.mode === "calm" ? 0.55 : 1.35;
      state.flowTimer = 5;
      AudioEngine.playSwitch();
      fc.mode = fc.mode === "calm" ? "surge" : "calm";
      fc.y = -480;
      const b = getCanalBounds(fc.y);
      fc.x = b.leftBank + 40 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 80);
    }
    if (fc.y > WORLD.height + 40) {
      fc.y = -480;
      const b = getCanalBounds(fc.y);
      fc.x = b.leftBank + 40 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 80);
    }
  }

  // Fuel crates
  for (let i = state.fuelCrates.length - 1; i >= 0; i -= 1) {
    const fc = state.fuelCrates[i];
    fc.y += flow * 0.9;
    if (Math.hypot(fc.x - state.boat.x, fc.y - state.boat.y) < 28) {
      state.fuel = Math.min(100, state.fuel + 25);
      state.resourcesCollected += 1;
      state.score += 15; // Resource bonus
      state.fuelCrates.splice(i, 1);
      spawnFuelCrate(-120);
      continue;
    }
    if (fc.y > WORLD.height + 40) {
      state.fuelCrates.splice(i, 1);
      spawnFuelCrate(-120);
    }
  }

  // Moving obstacles (drifting logs)
  for (const log of state.logs) {
    log.y += flow * 0.85;
    log.x += log.vx * dt;
    const b = getCanalBounds(log.y);
    if (log.x - log.width / 2 < b.leftBank + 8 || log.x + log.width / 2 > b.rightBank - 8) {
      log.vx *= -1;
    }
    if (
      Math.abs(state.boat.x - log.x) < log.width / 2 + state.boat.radius * 0.7 &&
      Math.abs(state.boat.y - log.y) < log.height / 2 + state.boat.radius * 0.7
    ) {
      state.boat.vy = 140;
      if (state.boat.hitTimer <= 0) {
        state.fuel = Math.max(0, state.fuel - 10);
        state.score = Math.max(0, state.score - 10); // Collision penalty
        state.boat.hitTimer = 0.45;
      }
    }
    if (log.y > WORLD.height + 40) {
      log.y = -80;
    }
  }

  // Blocked routes (debris blockades)
  for (const blk of state.blockades) {
    blk.y += flow;
    if (
      Math.abs(state.boat.x - blk.x) < blk.width / 2 + state.boat.radius * 0.75 &&
      Math.abs(state.boat.y - blk.y) < blk.height / 2 + state.boat.radius * 0.75
    ) {
      state.boat.y = blk.y + blk.height / 2 + state.boat.radius;
      state.boat.vy = 120;
      state.boat.hitTimer = 0.25;
    }
    if (blk.y > WORLD.height + 40) {
      blk.y = -520;
      const b = getCanalBounds(blk.y);
      blk.x = b.leftBank + 60 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 120);
    }
  }

  // Dangerous water zones (whirlpools)
  for (const wp of state.whirlpools) {
    wp.y += flow * 0.9;
    wp.phase += dt * 4;
    const dxWp = wp.x - state.boat.x;
    const dyWp = wp.y - state.boat.y;
    const dist = Math.hypot(dxWp, dyWp);
    if (dist < wp.radius + state.boat.radius) {
      const pull = 75 * dt;
      state.boat.vx += (dxWp / (dist || 1)) * pull;
      state.boat.vy += (dyWp / (dist || 1)) * pull;
      state.fuel = Math.max(0, state.fuel - 18 * dt);
      state.boat.hitTimer = 0.15;
    }
    if (wp.y > WORLD.height + 60) {
      wp.y = -440;
      const b = getCanalBounds(wp.y);
      wp.x = b.leftBank + 50 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 100);
    }
  }

  if (state.fuel <= 25 || state.timeLeft <= 15) {
    AudioEngine.playAlert();
  }

  updateHud();
        closeModal();
      });
      container.appendChild(btn);
    });
  });
}

function openHowToModal() {
  openModal("How to Play", (container) => {
    container.innerHTML = `
      <p>Steer your wooden skiff along the canal and collect glowing lanterns to earn points.</p>
      <p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or <strong>Arrow Keys</strong> — Steer the boat</p>
      <p><kbd>Space</kbd> — Pause or resume navigation</p>
    `;
  });
}

function openSettingsModal() {
  openModal("Settings", (container) => {
    const rippleRow = document.createElement("label");
    rippleRow.className = "setting-row";
    rippleRow.innerHTML = `<span>Water Wake Ripples</span><input type="checkbox" ${state.settings.ripples ? "checked" : ""} />`;
    rippleRow.querySelector("input").addEventListener("change", (e) => {
      state.settings.ripples = e.target.checked;
    });

    const speedRow = document.createElement("label");
    speedRow.className = "setting-row";
    speedRow.innerHTML = `<span>Swift Rudder (Faster Steering)</span><input type="checkbox" ${state.settings.highSpeed ? "checked" : ""} />`;
    speedRow.querySelector("input").addEventListener("change", (e) => {
      state.settings.highSpeed = e.target.checked;
    });

    const soundRow = document.createElement("label");
    soundRow.className = "setting-row";
    soundRow.innerHTML = `<span>Sound &amp; Music</span><input type="checkbox" ${state.settings.sound ? "checked" : ""} />`;
    soundRow.querySelector("input").addEventListener("change", (e) => {
      AudioEngine.setEnabled(e.target.checked);
    });

    container.appendChild(rippleRow);
    container.appendChild(speedRow);
    container.appendChild(soundRow);
  });
}

function showEndScreen(isVictory, reason) {
  state.running = false;
  const title = isVictory ? "Voyage Complete!" : "Voyage Ended";
  const objDistance = state.distance >= 300;
  const objGate = state.gatesUnlocked >= 1;
  const objResources = state.resourcesCollected >= 3;

  openModal(title, (container) => {
    container.innerHTML = `
      <p>${reason}</p>
      <div class="summary-stats">
        <div><strong>Final Score:</strong> ${Math.floor(state.score)}</div>
        <div><strong>Distance:</strong> ${Math.floor(state.distance)} m</div>
        <div><strong>Resources:</strong> ${state.resourcesCollected}</div>
        <div><strong>Gates Unlocked:</strong> ${state.gatesUnlocked}</div>
      </div>
      <div class="summary-objectives">
        <p>${objDistance ? "✅" : "⬜"} Charted 300+ m of waterway</p>
        <p>${objGate ? "✅" : "⬜"} Unlocked a Hidden Gate</p>
        <p>${objResources ? "✅" : "⬜"} Collected 3+ Resources</p>
      </div>
    `;

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "0.6rem";
    actions.style.marginTop = "0.5rem";

    const replayBtn = document.createElement("button");
    replayBtn.type = "button";
    replayBtn.className = "btn btn--primary";
    replayBtn.textContent = "Replay";
    replayBtn.addEventListener("click", startGame);

    const menuBtn = document.createElement("button");
    menuBtn.type = "button";
    menuBtn.className = "btn btn--secondary";
    menuBtn.textContent = "Home";
    menuBtn.addEventListener("click", showHome);

    actions.appendChild(replayBtn);
    actions.appendChild(menuBtn);
    container.appendChild(actions);
  });
}

function handleExit() {
  openModal("Docked at Harbor", (container) => {
    container.innerHTML = `<p>Your skiff is safely moored. You can close this tab or return to the home screen anytime.</p>`;
    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "btn btn--primary";
    backBtn.textContent = "Return to Home";
    backBtn.addEventListener("click", closeModal);
    container.appendChild(backBtn);
  });
}

function togglePause() {
  if (!state.running) return;
  state.paused = !state.paused;
  pauseBtn.textContent = state.paused ? "Resume" : "Pause";
}

function handleKeyDown(event) {
  const key = event.key.toLowerCase();
  if (key === " " && state.running) {
    event.preventDefault();
    togglePause();
    return;
  }
  state.keys.add(key);
}

function handleKeyUp(event) {
  state.keys.delete(event.key.toLowerCase());
}

function updatePointerPosition(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  state.pointer.x = ((clientX - rect.left) / rect.width) * WORLD.width;
  state.pointer.y = ((clientY - rect.top) / rect.height) * WORLD.height;
}

function handlePointerDown(event) {
  if (!state.running || state.paused) return;
  state.pointer.active = true;
  updatePointerPosition(event.clientX, event.clientY);
}

function handlePointerMove(event) {
  if (!state.pointer.active) return;
  updatePointerPosition(event.clientX, event.clientY);
}

function handlePointerUp() {
  state.pointer.active = false;
}

function update(dt, now) {
  if (!state.running || state.paused) return;

  const lvl = currentLevel();
  if (state.flowTimer > 0) {
    state.flowTimer = Math.max(0, state.flowTimer - dt);
    if (state.flowTimer === 0) state.flowMultiplier = 1;
  }
  const flow = lvl.currentSpeed * state.flowMultiplier * dt;
  state.worldY += flow;
  state.scrollOffset = (state.scrollOffset + flow) % 120;
  state.distance += flow * 0.15;
  state.score += flow * 0.02; // Exploration points

  if (state.distance >= 500) {
    showEndScreen(true, `You successfully navigated ${lvl.name} and reached the harbor!`);
    return;
  }

  state.timeLeft = Math.max(0, state.timeLeft - dt);
  if (state.timeLeft <= 0) {
    showEndScreen(state.gatesUnlocked >= 1, `Time expired in ${lvl.name}.`);
    return;
  }

  let dx = 0;
  let dy = 0;
  if (state.keys.has("w") || state.keys.has("arrowup")) dy -= 1;
  if (state.keys.has("s") || state.keys.has("arrowdown")) dy += 1;
  if (state.keys.has("a") || state.keys.has("arrowleft")) dx -= 1;
  if (state.keys.has("d") || state.keys.has("arrowright")) dx += 1;

  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  } else if (dx === 0 && dy === 0 && state.pointer.active) {
    const pdx = state.pointer.x - state.boat.x;
    const pdy = state.pointer.y - state.boat.y;
    const dist = Math.hypot(pdx, pdy);
    if (dist > 10) {
      dx = pdx / dist;
      dy = pdy / dist;
    }
  }

  const maxSpeed = state.settings.highSpeed ? WORLD.boatSpeed * 1.3 : WORLD.boatSpeed;
  const accel = 950;
  const drag = 4.2;

  state.boat.vx += dx * accel * dt;
  state.boat.vy += dy * accel * dt;
  state.boat.vx -= state.boat.vx * drag * dt;
  state.boat.vy -= state.boat.vy * drag * dt;

  const currentSpeed = Math.hypot(state.boat.vx, state.boat.vy);
  if (currentSpeed > maxSpeed) {
    state.boat.vx = (state.boat.vx / currentSpeed) * maxSpeed;
    state.boat.vy = (state.boat.vy / currentSpeed) * maxSpeed;
  }

  state.boat.x += state.boat.vx * dt;
  state.boat.y += state.boat.vy * dt;

  if (currentSpeed > 15) {
    state.boat.oarPhase += dt * (4 + currentSpeed * 0.03);
    AudioEngine.playOarSplash();
    if (state.tutorialStep === 1) state.tutorialStep = 2;
  }

  // Fuel consumption tracking across all levels
  const baseDrain = lvl.hard ? 4.2 : 2.2;
  const drain = (currentSpeed > 15 ? baseDrain : baseDrain * 0.45) * dt;
  state.fuel = Math.max(0, state.fuel - drain);
  if (state.fuel <= 0) {
    showEndScreen(false, `Your skiff ran out of fuel in ${lvl.name}.`);
    return;
  }

  if (state.boat.hitTimer > 0) {
    state.boat.hitTimer = Math.max(0, state.boat.hitTimer - dt);
  }

  const targetAngle = (state.boat.vx / maxSpeed) * 0.28;
  state.boat.angle += (targetAngle - state.boat.angle) * Math.min(1, dt * 10);

  // Curved bank & island collision
  const bounds = getCanalBounds(state.boat.y);
  const minX = bounds.leftBank + state.boat.radius;
  const maxX = bounds.rightBank - state.boat.radius;
  if (state.boat.x < minX) {
    state.boat.x = minX;
    state.boat.vx = Math.abs(state.boat.vx) * 0.45;
  } else if (state.boat.x > maxX) {
    state.boat.x = maxX;
    state.boat.vx = -Math.abs(state.boat.vx) * 0.45;
  }

  if (bounds.island) {
    const iLeft = bounds.island.left - state.boat.radius;
    const iRight = bounds.island.right + state.boat.radius;
    if (state.boat.x > iLeft && state.boat.x < iRight) {
      if (state.boat.x < bounds.center) {
        state.boat.x = iLeft;
        state.boat.vx = -Math.abs(state.boat.vx) * 0.45 - 40;
      } else {
        state.boat.x = iRight;
        state.boat.vx = Math.abs(state.boat.vx) * 0.45 + 40;
      }
      state.boat.hitTimer = 0.25;
    }
  }
  state.boat.y = Math.max(48, Math.min(WORLD.height - 44, state.boat.y));

  // Rock collision
  for (const rock of state.rocks) {
    const rx = rock.rx + state.boat.radius * 0.7;
    const ry = rock.ry + state.boat.radius * 0.7;
    const dxRock = state.boat.x - rock.x;
    const dyRock = state.boat.y - rock.y;
    const normDist = (dxRock * dxRock) / (rx * rx) + (dyRock * dyRock) / (ry * ry);
    if (normDist < 1) {
      const len = Math.hypot(dxRock, dyRock) || 1;
      state.boat.vx = (dxRock / len) * 180;
      state.boat.vy = (dyRock / len) * 180;
      state.boat.hitTimer = 0.35;
    }
  }

  if (state.settings.ripples && Math.random() < 0.35) {
    state.ripples.push({
      x: state.boat.x + (Math.random() - 0.5) * 8,
      y: state.boat.y + 22,
      radius: 4,
      alpha: 0.45,
    });
  }

  for (let i = state.ripples.length - 1; i >= 0; i -= 1) {
    const r = state.ripples[i];
    r.y += flow * 0.85;
    r.radius += dt * 18;
    r.alpha -= dt * 0.55;
    if (r.alpha <= 0) state.ripples.splice(i, 1);
  }

  for (const reed of state.reeds) {
    reed.y += flow;
    if (reed.y > WORLD.height + 20) reed.y = -20;
    reed.sway = Math.sin(now * 0.002 + reed.swayOffset) * 2.5;
  }

  for (const rock of state.rocks) {
    rock.y += flow;
    if (rock.y > WORLD.height + 24) rock.y = -24;
  }

  for (const pad of state.lilyPads) {
    pad.y += flow * 0.75;
    pad.angle += dt * 0.2;
    if (pad.y > WORLD.height + 24) pad.y = -24;
  }

  for (const wf of state.waterfalls) {
    wf.y += flow;
    if (wf.y > WORLD.height + 80) wf.y = -80;
  }

  for (const bridge of state.bridges) {
    bridge.y += flow;
    if (bridge.raised) {
      bridge.openProgress = Math.min(1, bridge.openProgress + dt * 2.5);
    }
    if (bridge.y > WORLD.height + 120) {
      bridge.y = -220;
      bridge.raised = false;
      bridge.openProgress = 0;
    }
  }

  for (const mote of state.motes) {
    mote.y += flow * 0.35;
    mote.x += Math.sin(now * 0.0015 + mote.phase) * 12 * dt;
    if (mote.y > WORLD.height + 10) mote.y = -10;
  }

  for (let i = state.lanterns.length - 1; i >= 0; i -= 1) {
    const lantern = state.lanterns[i];
    lantern.y += flow * 0.9;
    lantern.pulse += dt * 3;

    if (Math.hypot(lantern.x - state.boat.x, lantern.y - state.boat.y) < 30) {
      state.score += 10;
      state.resourcesCollected += 1;
      state.timeLeft = Math.min(120, state.timeLeft + 3);
      AudioEngine.playCollect();
      if (state.tutorialStep === 2) state.tutorialStep = 3;
      for (let p = 0; p < 8; p += 1) {
        const a = (Math.PI * 2 * p) / 8;
        state.particles.push({
          x: lantern.x,
          y: lantern.y,
          vx: Math.cos(a) * 65,
          vy: Math.sin(a) * 65,
          alpha: 1,
        });
      }
      state.lanterns.splice(i, 1);
      spawnLantern(-25);
      continue;
    }

    if (lantern.y > WORLD.height + 30) {
      state.lanterns.splice(i, 1);
      spawnLantern(-25);
    }
  }

  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.alpha -= dt * 2.2;
    if (p.alpha <= 0) state.particles.splice(i, 1);
  }

  for (let i = state.gateKeys.length - 1; i >= 0; i -= 1) {
    const gk = state.gateKeys[i];
    gk.y += flow * 0.9;
    gk.pulse += dt * 3.5;

    if (Math.hypot(gk.x - state.boat.x, gk.y - state.boat.y) < 30) {
      state.keysHeld += 1;
      state.gateKeys.splice(i, 1);
      continue;
    }

    if (gk.y > WORLD.height + 40) {
      state.gateKeys.splice(i, 1);
      spawnGateKey(-60);
    }
  }

  for (const gate of state.gates) {
    gate.y += flow;
    if (Math.abs(gate.y - state.boat.y) < 250) {
      gate.discovered = true;
    }

    if (gate.unlocked) {
      gate.openProgress = Math.min(1, gate.openProgress + dt * 2.2);
    } else if (Math.abs(state.boat.y - gate.y) < 24) {
      if (state.keysHeld > 0) {
        state.keysHeld -= 1;
        gate.unlocked = true;
        state.gatesUnlocked += 1;
        state.score += 50; // Hidden gate bonus
        state.timeLeft = Math.min(120, state.timeLeft + 10);
        AudioEngine.playGateUnlock();
        if (state.tutorialStep === 3) state.tutorialStep = 4;
      } else {
        state.boat.y = gate.y + 26;
        state.boat.vy = Math.max(80, Math.abs(state.boat.vy));
        state.boat.hitTimer = 0.2;
      }
    }

    if (gate.y > WORLD.height + 80) {
      gate.y = -720;
      gate.unlocked = false;
      gate.openProgress = 0;
      gate.discovered = false;
      spawnGateKey(-320);
    }
  }

  // Environmental switches (unlock gates & raise drawbridges)
  for (const sw of state.switches) {
    sw.y += flow;
    if (!sw.active && Math.hypot(sw.x - state.boat.x, sw.y - state.boat.y) < 28) {
      sw.active = true;
      state.score += 25;
      AudioEngine.playSwitch();
      for (const gate of state.gates) {
        gate.discovered = true;
        gate.unlocked = true;
      }
      for (const bridge of state.bridges) {
        bridge.raised = true;
      }
    }
    if (sw.y > WORLD.height + 40) {
      sw.y = -520;
      sw.active = false;
      const b = getCanalBounds(sw.y);
      sw.x = b.leftBank + 40 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 80);
    }
  }

  // Water-flow controllers
  for (const fc of state.flowControllers) {
    fc.y += flow;
    if (Math.hypot(fc.x - state.boat.x, fc.y - state.boat.y) < 28) {
      state.flowMultiplier = fc.mode === "calm" ? 0.55 : 1.35;
      state.flowTimer = 5;
      AudioEngine.playSwitch();
      fc.mode = fc.mode === "calm" ? "surge" : "calm";
      fc.y = -480;
      const b = getCanalBounds(fc.y);
      fc.x = b.leftBank + 40 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 80);
    }
    if (fc.y > WORLD.height + 40) {
      fc.y = -480;
      const b = getCanalBounds(fc.y);
      fc.x = b.leftBank + 40 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 80);
    }
  }

  // Fuel crates
  for (let i = state.fuelCrates.length - 1; i >= 0; i -= 1) {
    const fc = state.fuelCrates[i];
    fc.y += flow * 0.9;
    if (Math.hypot(fc.x - state.boat.x, fc.y - state.boat.y) < 28) {
      state.fuel = Math.min(100, state.fuel + 25);
      state.resourcesCollected += 1;
      state.score += 15; // Resource bonus
      state.fuelCrates.splice(i, 1);
      spawnFuelCrate(-120);
      continue;
    }
    if (fc.y > WORLD.height + 40) {
      state.fuelCrates.splice(i, 1);
      spawnFuelCrate(-120);
    }
  }

  // Moving obstacles (drifting logs)
  for (const log of state.logs) {
    log.y += flow * 0.85;
    log.x += log.vx * dt;
    const b = getCanalBounds(log.y);
    if (log.x - log.width / 2 < b.leftBank + 8 || log.x + log.width / 2 > b.rightBank - 8) {
      log.vx *= -1;
    }
    if (
      Math.abs(state.boat.x - log.x) < log.width / 2 + state.boat.radius * 0.7 &&
      Math.abs(state.boat.y - log.y) < log.height / 2 + state.boat.radius * 0.7
    ) {
      state.boat.vy = 140;
      if (state.boat.hitTimer <= 0) {
        state.fuel = Math.max(0, state.fuel - 10);
        state.score = Math.max(0, state.score - 10); // Collision penalty
        state.boat.hitTimer = 0.45;
      }
    }
    if (log.y > WORLD.height + 40) {
      log.y = -80;
    }
  }

  // Blocked routes (debris blockades)
  for (const blk of state.blockades) {
    blk.y += flow;
    if (
      Math.abs(state.boat.x - blk.x) < blk.width / 2 + state.boat.radius * 0.75 &&
      Math.abs(state.boat.y - blk.y) < blk.height / 2 + state.boat.radius * 0.75
    ) {
      state.boat.y = blk.y + blk.height / 2 + state.boat.radius;
      state.boat.vy = 120;
      state.boat.hitTimer = 0.25;
    }
    if (blk.y > WORLD.height + 40) {
      blk.y = -520;
      const b = getCanalBounds(blk.y);
      blk.x = b.leftBank + 60 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 120);
    }
  }

  // Dangerous water zones (whirlpools)
  for (const wp of state.whirlpools) {
    wp.y += flow * 0.9;
    wp.phase += dt * 4;
    const dxWp = wp.x - state.boat.x;
    const dyWp = wp.y - state.boat.y;
    const dist = Math.hypot(dxWp, dyWp);
    if (dist < wp.radius + state.boat.radius) {
      const pull = 75 * dt;
      state.boat.vx += (dxWp / (dist || 1)) * pull;
      state.boat.vy += (dyWp / (dist || 1)) * pull;
      state.fuel = Math.max(0, state.fuel - 18 * dt);
      state.boat.hitTimer = 0.15;
    }
    if (wp.y > WORLD.height + 60) {
      wp.y = -440;
      const b = getCanalBounds(wp.y);
      wp.x = b.leftBank + 50 + Math.random() * Math.max(40, b.rightBank - b.leftBank - 100);
    }
  }

  if (state.fuel <= 25 || state.timeLeft <= 15) {
    AudioEngine.playAlert();
  }

  updateHud();
}

function drawWater(now) {
  const lvl = currentLevel();
  const waterGrad = ctx.createLinearGradient(WORLD.bankWidth, 0, WORLD.width - WORLD.bankWidth, 0);
  waterGrad.addColorStop(0, lvl.waterEdge);
  waterGrad.addColorStop(0.5, lvl.waterMid);
  waterGrad.addColorStop(1, lvl.waterEdge);
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  // Flowing current lines
  ctx.strokeStyle = "rgba(186, 230, 224, 0.11)";
  ctx.lineWidth = 2;
  for (let x = WORLD.bankWidth + 36; x < WORLD.width - WORLD.bankWidth; x += 64) {
    for (let y = -120 + state.scrollOffset; y < WORLD.height + 40; y += 120) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(now * 0.002 + y * 0.02) * 3, y + 46);
      ctx.stroke();
    }
  }

  // Sunlit shimmer highlights
  ctx.fillStyle = "rgba(224, 247, 244, 0.06)";
  for (let i = 0; i < 6; i += 1) {
    const sx = WORLD.bankWidth + 90 + i * 110;
    const sy = ((state.scrollOffset * 1.4 + i * 95) % (WORLD.height + 60)) - 30;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLilyPads() {
  for (const pad of state.lilyPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.beginPath();
    ctx.arc(0, 0, pad.radius, 0.25, Math.PI * 2 - 0.25);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = "#3f7d4c";
    ctx.fill();

    if (pad.hasFlower) {
      ctx.beginPath();
      ctx.arc(2, -2, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = "#f9bec7";
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawWaterfalls(now) {
  for (const wf of state.waterfalls) {
    const isLeft = wf.side === "left";
    const startX = isLeft ? 0 : WORLD.width - WORLD.bankWidth;
    const endX = isLeft ? WORLD.bankWidth + 24 : WORLD.width - WORLD.bankWidth - 24;

    const grad = ctx.createLinearGradient(startX, wf.y, endX, wf.y);
    grad.addColorStop(0, "rgba(186, 230, 253, 0.85)");
    grad.addColorStop(1, "rgba(224, 247, 250, 0.15)");

    ctx.fillStyle = grad;
    ctx.fillRect(Math.min(startX, endX), wf.y - wf.width / 2, Math.abs(endX - startX), wf.width);

    // Foam & mist at splash zone
    const splashX = isLeft ? WORLD.bankWidth + 14 : WORLD.width - WORLD.bankWidth - 14;
    for (let i = 0; i < 4; i += 1) {
      const r = 6 + ((now * 0.02 + i * 7) % 12);
      ctx.beginPath();
      ctx.arc(splashX, wf.y + (i - 1.5) * 9, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(240, 253, 255, 0.32)";
      ctx.fill();
    }
  }
}

function drawBanks() {
  const step = 12;

  // Left bank
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let y = 0; y <= WORLD.height; y += step) {
    ctx.lineTo(getCanalBounds(y).leftBank, y);
  }
  ctx.lineTo(0, WORLD.height);
  ctx.closePath();
  ctx.fillStyle = "#244732";
  ctx.fill();

  // Right bank
  ctx.beginPath();
  ctx.moveTo(WORLD.width, 0);
  for (let y = 0; y <= WORLD.height; y += step) {
    ctx.lineTo(getCanalBounds(y).rightBank, y);
  }
  ctx.lineTo(WORLD.width, WORLD.height);
  ctx.closePath();
  ctx.fillStyle = "#244732";
  ctx.fill();

  // Shoreline mud/stone edges
  ctx.strokeStyle = "#5c5346";
  ctx.lineWidth = 8;
  ctx.beginPath();
  for (let y = 0; y <= WORLD.height; y += step) {
    const x = getCanalBounds(y).leftBank;
    if (y === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.beginPath();
  for (let y = 0; y <= WORLD.height; y += step) {
    const x = getCanalBounds(y).rightBank;
    if (y === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Branching central islands
  for (let y = 0; y <= WORLD.height; y += step) {
    const b = getCanalBounds(y);
    if (b.island) {
      ctx.fillStyle = "#2d5a3c";
      ctx.fillRect(b.island.left, y, b.island.right - b.island.left, step + 1);
      ctx.fillStyle = "#5c5346";
      ctx.fillRect(b.island.left - 3, y, 4, step + 1);
      ctx.fillRect(b.island.right - 1, y, 4, step + 1);
    }
  }

  for (const rock of state.rocks) {
    ctx.beginPath();
    ctx.ellipse(rock.x, rock.y, rock.rx, rock.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = rock.shade;
    ctx.fill();
  }

  for (const reed of state.reeds) {
    ctx.beginPath();
    ctx.arc(reed.x + (reed.sway || 0), reed.y, reed.size, 0, Math.PI * 2);
    ctx.fillStyle = reed.hue;
    ctx.fill();
  }
}

function drawBridges() {
  for (const bridge of state.bridges) {
    const gap = bridge.openProgress * 90;
    const mid = WORLD.width / 2;

    // Shadow on water
    ctx.fillStyle = "rgba(4, 15, 20, 0.32)";
    ctx.fillRect(WORLD.bankWidth, bridge.y + 18, mid - WORLD.bankWidth - gap, 46);
    ctx.fillRect(mid + gap, bridge.y + 18, WORLD.width - WORLD.bankWidth - (mid + gap), 46);

    // Wooden/stone bridge deck (splits open when raised)
    ctx.fillStyle = "#6f4e37";
    ctx.fillRect(0, bridge.y, mid - gap, 42);
    ctx.fillRect(mid + gap, bridge.y, WORLD.width - (mid + gap), 42);

    // Bridge railings
    ctx.fillStyle = "#4a3323";
    ctx.fillRect(0, bridge.y, mid - gap, 6);
    ctx.fillRect(0, bridge.y + 36, mid - gap, 6);
    ctx.fillRect(mid + gap, bridge.y, WORLD.width - (mid + gap), 6);
    ctx.fillRect(mid + gap, bridge.y + 36, WORLD.width - (mid + gap), 6);
  }
}

function drawRipples() {
  for (const r of state.ripples) {
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(224, 247, 244, ${r.alpha})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawLanterns() {
  for (const lantern of state.lanterns) {
    const glow = 16 + Math.sin(lantern.pulse) * 3;
    const grad = ctx.createRadialGradient(lantern.x, lantern.y, 2, lantern.x, lantern.y, glow);
    grad.addColorStop(0, "rgba(253, 224, 71, 0.95)");
    grad.addColorStop(0.5, "rgba(233, 196, 106, 0.35)");
    grad.addColorStop(1, "rgba(233, 196, 106, 0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, glow, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#fef08a";
    ctx.fill();
  }
}

function drawBoat(now) {
  const { x, y, angle, oarPhase, hitTimer } = state.boat;
  const bob = Math.sin(now * 0.004) * 1.5;
  const oarSweep = Math.sin(oarPhase) * 0.45;

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(angle);

  // Animated oars
  ctx.strokeStyle = "#d4a373";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";

  ctx.save();
  ctx.translate(-11, 2);
  ctx.rotate(-0.4 + oarSweep);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-14, 10);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(11, 2);
  ctx.rotate(0.4 - oarSweep);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, 10);
  ctx.stroke();
  ctx.restore();

  // Hull
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.quadraticCurveTo(15, -6, 12, 20);
  ctx.lineTo(-12, 20);
  ctx.quadraticCurveTo(-15, -6, 0, -24);
  ctx.closePath();
  ctx.fillStyle = hitTimer > 0 ? "#e76f51" : "#8d5b32";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#e9c46a";
  ctx.stroke();

  ctx.fillStyle = "#6f4423";
  ctx.fillRect(-8, -2, 16, 6);

  ctx.beginPath();
  ctx.arc(0, -14, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = "#fde047";
  ctx.fill();

  ctx.restore();
}

function drawParticles() {
  for (const p of state.particles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(253, 224, 71, ${p.alpha})`;
    ctx.fill();
  }
}

function drawMotes() {
  ctx.fillStyle = "rgba(233, 196, 106, 0.35)";
  for (const mote of state.motes) {
    ctx.beginPath();
    ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGateKeys() {
  for (const gk of state.gateKeys) {
    const glow = 14 + Math.sin(gk.pulse) * 3;
    ctx.beginPath();
    ctx.arc(gk.x, gk.y, glow, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(gk.x, gk.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#38bdf8";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#e0f2fe";
    ctx.stroke();
  }
}

function drawGates() {
  for (const gate of state.gates) {
    if (!gate.discovered) continue;
    const bounds = getCanalBounds(gate.y);
    const span = bounds.rightBank - bounds.leftBank;
    const halfSpan = span / 2;
    const openOffset = gate.openProgress * (halfSpan - 12);

    ctx.fillStyle = gate.unlocked ? "#2a9d8f" : "#9b5de5";
    ctx.fillRect(bounds.leftBank, gate.y - 7, halfSpan - openOffset, 14);
    ctx.fillRect(bounds.leftBank + halfSpan + openOffset, gate.y - 7, halfSpan - openOffset, 14);

    if (!gate.unlocked) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      ctx.fillRect(bounds.center - 95, gate.y - 34, 190, 22);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Hidden Gate — Find a Key", bounds.center, gate.y - 19);
    }
  }
}

function drawTutorialBanner() {
  if (!state.running || state.tutorialStep === 0) return;

  const messages = {
    1: "Step 1/3 — Navigation: Use WASD or Arrow Keys to steer your skiff.",
    2: "Step 2/3 — Route Discovery: Follow the channel and collect a glowing lantern.",
    3: "Step 3/3 — Hidden Gates: Collect a cyan Canal Key near the bank, then unlock the gate!",
    4: "Training Complete! You're ready to chart deeper waterways.",
  };

  const text = messages[state.tutorialStep];
  if (!text) return;

  ctx.save();
  ctx.fillStyle = "rgba(11, 25, 30, 0.82)";
  ctx.strokeStyle = "rgba(42, 157, 143, 0.6)";
  ctx.lineWidth = 1.5;
  const boxW = 620;
  const boxX = (WORLD.width - boxW) / 2;
  ctx.beginPath();
  ctx.roundRect(boxX, 16, boxW, 36, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f1f5f2";
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(text, WORLD.width / 2, 39);
  ctx.restore();
}

function drawSwitchesAndFuel() {
  for (const sw of state.switches) {
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = sw.active ? "#2a9d8f" : "#e76f51";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#f1f5f2";
    ctx.stroke();
  }

  for (const fc of state.flowControllers) {
    ctx.beginPath();
    ctx.arc(fc.x, fc.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = fc.mode === "calm" ? "#38bdf8" : "#f59e0b";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#e0f2fe";
    ctx.stroke();
  }

  for (const fc of state.fuelCrates) {
    ctx.fillStyle = "#f4a261";
    ctx.fillRect(fc.x - 9, fc.y - 9, 18, 18);
    ctx.strokeStyle = "#fef3c7";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(fc.x - 9, fc.y - 9, 18, 18);
  }
}

function drawLowFuelWarning() {
  if (!state.running || state.fuel > 25) return;
  ctx.save();
  ctx.fillStyle = "rgba(127, 29, 29, 0.85)";
  ctx.strokeStyle = "#f87171";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(WORLD.width / 2 - 150, WORLD.height - 48, 300, 30, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#fef2f2";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("LOW FUEL — Collect Supply Crates!", WORLD.width / 2, WORLD.height - 29);
  ctx.restore();
}

function drawHazards() {
  for (const wp of state.whirlpools) {
    ctx.save();
    ctx.translate(wp.x, wp.y);
    ctx.rotate(wp.phase);
    ctx.strokeStyle = "rgba(186, 230, 253, 0.45)";
    ctx.lineWidth = 2;
    for (let r = 10; r <= wp.radius; r += 8) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 1.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const blk of state.blockades) {
    ctx.fillStyle = "#5c4033";
    ctx.fillRect(blk.x - blk.width / 2, blk.y - blk.height / 2, blk.width, blk.height);
    ctx.strokeStyle = "#3e2723";
    ctx.lineWidth = 2;
    ctx.strokeRect(blk.x - blk.width / 2, blk.y - blk.height / 2, blk.width, blk.height);
  }

  for (const log of state.logs) {
    ctx.fillStyle = "#7c5836";
    ctx.beginPath();
    ctx.roundRect(log.x - log.width / 2, log.y - log.height / 2, log.width, log.height, 6);
    ctx.fill();
    ctx.strokeStyle = "#4a3323";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawNavigationIndicator() {
  if (!state.running) return;

  // Target nearest key if no key held, otherwise nearest locked gate
  let target = null;
  let label = "Route";
  if (state.keysHeld === 0 && state.gateKeys.length > 0) {
    target = state.gateKeys[0];
    label = "Key";
  } else if (state.gates.length > 0 && !state.gates[0].unlocked) {
    const b = getCanalBounds(state.gates[0].y);
    target = { x: b.center, y: state.gates[0].y };
    label = "Gate";
  }

  const cx = WORLD.width - 54;
  const cy = 54;
  ctx.save();
  ctx.fillStyle = "rgba(11, 25, 30, 0.78)";
  ctx.strokeStyle = "rgba(148, 210, 189, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (target) {
    const angle = Math.atan2(target.y - state.boat.y, target.x - state.boat.x);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fillStyle = label === "Key" ? "#38bdf8" : "#e9c46a";
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, cx, cy + 40);
  ctx.restore();
}

function render(now) {
  drawWater(now);
  drawLilyPads();
  drawRipples();
  drawHazards();
  drawLanterns();
  drawGateKeys();
  drawSwitchesAndFuel();
  drawBanks();
  drawWaterfalls(now);
  drawGates();
  drawBoat(now);
  drawParticles();
  drawBridges();
  drawMotes();
  drawTutorialBanner();
  drawLowFuelWarning();
  drawNavigationIndicator();
}

function gameLoop(timestamp) {
  const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, 0.1) : 0;
  state.lastTime = timestamp;

  update(dt, timestamp);
  render(timestamp);

  requestAnimationFrame(gameLoop);
}

function init() {
  resetGame();
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);

  canvas.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", handlePointerUp);

  playBtn.addEventListener("click", startGame);
  levelsBtn.addEventListener("click", openLevelsModal);
  howToBtn.addEventListener("click", openHowToModal);
  settingsBtn.addEventListener("click", openSettingsModal);
  exitBtn.addEventListener("click", handleExit);
  closeModalBtn.addEventListener("click", closeModal);

  homeBtn.addEventListener("click", showHome);
  pauseBtn.addEventListener("click", togglePause);
  resetBtn.addEventListener("click", resetGame);

  requestAnimationFrame(gameLoop);
}

init();
