"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const distanceEl = document.getElementById("distance");
const overlayEl = document.getElementById("overlay");
const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const resetBtn = document.getElementById("resetBtn");

const WORLD = {
  width: canvas.width,
  height: canvas.height,
  bankWidth: 88,
  currentSpeed: 95,
  boatSpeed: 260,
};

const state = {
  running: false,
  paused: false,
  score: 0,
  distance: 0,
  scrollOffset: 0,
  lastTime: 0,
  keys: new Set(),
  boat: {
    x: WORLD.width / 2,
    y: WORLD.height * 0.72,
    vx: 0,
    vy: 0,
    angle: 0,
    width: 26,
    height: 48,
  },
  ripples: [],
  lanterns: [],
  reeds: [],
};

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
    radius: 10,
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
  state.boat.vx = 0;
  state.boat.vy = 0;
  state.boat.angle = 0;
  state.ripples = [];
  seedEnvironment();
  updateHud();
  pauseBtn.textContent = "Pause";
}

function updateHud() {
  scoreEl.textContent = String(state.score);
  distanceEl.textContent = `${Math.floor(state.distance)} m`;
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

function togglePause() {
  if (!state.running) return;
  state.paused = !state.paused;
  pauseBtn.textContent = state.paused ? "Resume" : "Pause";
}

function startGame() {
  state.running = true;
  state.paused = false;
  overlayEl.classList.add("is-hidden");
  pauseBtn.textContent = "Pause";
}

function update(dt, now) {
  if (!state.running || state.paused) return;

  const flow = WORLD.currentSpeed * dt;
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

  state.boat.vx = dx * WORLD.boatSpeed;
  state.boat.vy = dy * WORLD.boatSpeed;
  state.boat.x += state.boat.vx * dt;
  state.boat.y += state.boat.vy * dt;

  const targetAngle = dx * 0.22;
  state.boat.angle += (targetAngle - state.boat.angle) * Math.min(1, dt * 10);

  const minX = WORLD.bankWidth + 24;
  const maxX = WORLD.width - WORLD.bankWidth - 24;
  const minY = 48;
  const maxY = WORLD.height - 44;
  state.boat.x = Math.max(minX, Math.min(maxX, state.boat.x));
  state.boat.y = Math.max(minY, Math.min(maxY, state.boat.y));

  // Wake ripples behind the boat
  if (Math.random() < 0.35) {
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
    if (r.alpha <= 0) {
      state.ripples.splice(i, 1);
    }
  }

  // Scroll reeds
  for (const reed of state.reeds) {
    reed.y += flow;
    if (reed.y > WORLD.height + 20) {
      reed.y = -20;
    }
    reed.sway = Math.sin(now * 0.002 + reed.swayOffset) * 2.5;
  }

  // Update lanterns & collect
  for (let i = state.lanterns.length - 1; i >= 0; i -= 1) {
    const lantern = state.lanterns[i];
    lantern.y += flow * 0.9;
    lantern.pulse += dt * 3;

    const dist = Math.hypot(lantern.x - state.boat.x, lantern.y - state.boat.y);
    if (dist < 30) {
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
  const waterGrad = ctx.createLinearGradient(WORLD.bankWidth, 0, WORLD.width - WORLD.bankWidth, 0);
  waterGrad.addColorStop(0, "#0f4c5c");
  waterGrad.addColorStop(0.5, "#1b6b78");
  waterGrad.addColorStop(1, "#0f4c5c");
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  // Subtle current lines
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
  // Left & right grassy banks
  ctx.fillStyle = "#244732";
  ctx.fillRect(0, 0, WORLD.bankWidth, WORLD.height);
  ctx.fillRect(WORLD.width - WORLD.bankWidth, 0, WORLD.bankWidth, WORLD.height);

  // Shoreline mud/stone edge
  ctx.fillStyle = "#5c5346";
  ctx.fillRect(WORLD.bankWidth - 8, 0, 8, WORLD.height);
  ctx.fillRect(WORLD.width - WORLD.bankWidth, 0, 8, WORLD.height);

  // Reeds & foliage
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

  // Hull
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

  // Deck bench
  ctx.fillStyle = "#6f4423";
  ctx.fillRect(-8, -2, 16, 6);

  // Bow lantern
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
  startBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);
  resetBtn.addEventListener("click", resetGame);
  requestAnimationFrame(gameLoop);
}

init();
