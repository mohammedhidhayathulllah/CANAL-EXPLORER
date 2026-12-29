"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const distanceEl = document.getElementById("distance");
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
  { id: "emerald", name: "Emerald Waterway", currentSpeed: 95, waterEdge: "#0f4c5c", waterMid: "#1b6b78" },
  { id: "misty", name: "Misty Locks", currentSpeed: 130, waterEdge: "#16425b", waterMid: "#2f6690" },
  { id: "lantern", name: "Lantern Gorge", currentSpeed: 165, waterEdge: "#1b3a4b", waterMid: "#065a60" },
];

const WORLD = {
  width: canvas.width,
  height: canvas.height,
  bankWidth: 88,
  boatSpeed: 260,
};

const state = {
  running: false,
  paused: false,
  selectedLevelIndex: 0,
  settings: {
    ripples: true,
    highSpeed: false,
  },
  score: 0,
  distance: 0,
  scrollOffset: 0,
  lastTime: 0,
  keys: new Set(),
  boat: {
    x: WORLD.width / 2,
    y: WORLD.height * 0.72,
    angle: 0,
  },
  ripples: [],
  lanterns: [],
  reeds: [],
};

function currentLevel() {
  return LEVELS[state.selectedLevelIndex];
}

function seedEnvironment() {
  state.reeds = [];
  for (let i = 0; i < 28; i += 1) {
    const side = i % 2 === 0 ? "left" : "right";
    const x =
      side === "left"
        ? 18 + Math.random() * (WORLD.bankWidth - 28)
        : WORLD.width - WORLD.bankWidth + 10 + Math.random() * (WORLD.bankWidth - 28);
    state.reeds.push({
      x,
      y: Math.random() * WORLD.height,
      size: 6 + Math.random() * 8,
      swayOffset: Math.random() * Math.PI * 2,
    });
  }

  state.lanterns = [];
  for (let i = 0; i < 5; i += 1) {
    spawnLantern(Math.random() * (WORLD.height * 0.8));
  }
}

function spawnLantern(yPos = -30) {
  const margin = WORLD.bankWidth + 40;
  const x = margin + Math.random() * (WORLD.width - margin * 2);
  state.lanterns.push({
    x,
    y: yPos,
    pulse: Math.random() * Math.PI * 2,
  });
}

function resetGame() {
  state.score = 0;
  state.distance = 0;
  state.scrollOffset = 0;
  state.paused = false;
  state.boat.x = WORLD.width / 2;
  state.boat.y = WORLD.height * 0.72;
  state.boat.angle = 0;
  state.ripples = [];
  seedEnvironment();
  updateHud();
  pauseBtn.textContent = "Pause";
}

function updateHud() {
  scoreEl.textContent = String(state.score);
  distanceEl.textContent = `${Math.floor(state.distance)} m`;
  levelLabelEl.textContent = currentLevel().name;
}

function showHome() {
  state.running = false;
  state.paused = false;
  homeOverlay.classList.remove("is-hidden");
  modalOverlay.classList.add("is-hidden");
}

function startGame() {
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

    container.appendChild(rippleRow);
    container.appendChild(speedRow);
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

function update(dt, now) {
  if (!state.running || state.paused) return;

  const lvl = currentLevel();
  const flow = lvl.currentSpeed * dt;
  state.scrollOffset = (state.scrollOffset + flow) % 120;
  state.distance += flow * 0.15;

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
  }

  const speed = state.settings.highSpeed ? WORLD.boatSpeed * 1.3 : WORLD.boatSpeed;
  state.boat.x += dx * speed * dt;
  state.boat.y += dy * speed * dt;

  const targetAngle = dx * 0.22;
  state.boat.angle += (targetAngle - state.boat.angle) * Math.min(1, dt * 10);

  const minX = WORLD.bankWidth + 24;
  const maxX = WORLD.width - WORLD.bankWidth - 24;
  state.boat.x = Math.max(minX, Math.min(maxX, state.boat.x));
  state.boat.y = Math.max(48, Math.min(WORLD.height - 44, state.boat.y));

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

  for (let i = state.lanterns.length - 1; i >= 0; i -= 1) {
    const lantern = state.lanterns[i];
    lantern.y += flow * 0.9;
    lantern.pulse += dt * 3;

    if (Math.hypot(lantern.x - state.boat.x, lantern.y - state.boat.y) < 30) {
      state.score += 10;
      state.lanterns.splice(i, 1);
      spawnLantern(-25);
      continue;
    }

    if (lantern.y > WORLD.height + 30) {
      state.lanterns.splice(i, 1);
      spawnLantern(-25);
    }
  }

  updateHud();
}

function drawWater() {
  const lvl = currentLevel();
  const waterGrad = ctx.createLinearGradient(WORLD.bankWidth, 0, WORLD.width - WORLD.bankWidth, 0);
  waterGrad.addColorStop(0, lvl.waterEdge);
  waterGrad.addColorStop(0.5, lvl.waterMid);
  waterGrad.addColorStop(1, lvl.waterEdge);
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.strokeStyle = "rgba(186, 230, 224, 0.09)";
  ctx.lineWidth = 2;
  for (let x = WORLD.bankWidth + 36; x < WORLD.width - WORLD.bankWidth; x += 68) {
    for (let y = -120 + state.scrollOffset; y < WORLD.height + 40; y += 120) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 42);
      ctx.stroke();
    }
  }
}

function drawBanks() {
  ctx.fillStyle = "#244732";
  ctx.fillRect(0, 0, WORLD.bankWidth, WORLD.height);
  ctx.fillRect(WORLD.width - WORLD.bankWidth, 0, WORLD.bankWidth, WORLD.height);

  ctx.fillStyle = "#5c5346";
  ctx.fillRect(WORLD.bankWidth - 8, 0, 8, WORLD.height);
  ctx.fillRect(WORLD.width - WORLD.bankWidth, 0, 8, WORLD.height);

  for (const reed of state.reeds) {
    ctx.beginPath();
    ctx.arc(reed.x + (reed.sway || 0), reed.y, reed.size, 0, Math.PI * 2);
    ctx.fillStyle = "#3a6b48";
    ctx.fill();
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

function drawBoat() {
  const { x, y, angle } = state.boat;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.quadraticCurveTo(15, -6, 12, 20);
  ctx.lineTo(-12, 20);
  ctx.quadraticCurveTo(-15, -6, 0, -24);
  ctx.closePath();
  ctx.fillStyle = "#8d5b32";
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

function render() {
  drawWater();
  drawRipples();
  drawLanterns();
  drawBanks();
  drawBoat();
}

function gameLoop(timestamp) {
  const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, 0.1) : 0;
  state.lastTime = timestamp;

  update(dt, timestamp);
  render();

  requestAnimationFrame(gameLoop);
}

function init() {
  resetGame();
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);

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
