"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");

const GAME_CONFIG = {
  width: canvas.width,
  height: canvas.height,
  playerSpeed: 240,
};

const state = {
  score: 0,
  lastTime: 0,
  keys: new Set(),
  player: {
    x: canvas.width / 2,
    y: canvas.height / 2,
    radius: 16,
    color: "#fbbf24",
  },
};

function handleKeyDown(event) {
  state.keys.add(event.key.toLowerCase());
}

function handleKeyUp(event) {
  state.keys.delete(event.key.toLowerCase());
}

function update(dt) {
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

  state.player.x += dx * GAME_CONFIG.playerSpeed * dt;
  state.player.y += dy * GAME_CONFIG.playerSpeed * dt;

  // Keep player inside canvas bounds
  const r = state.player.radius;
  state.player.x = Math.max(r, Math.min(GAME_CONFIG.width - r, state.player.x));
  state.player.y = Math.max(r, Math.min(GAME_CONFIG.height - r, state.player.y));

  scoreEl.textContent = `Score: ${state.score}`;
}

function render() {
  // Canal water background
  ctx.fillStyle = "#0c4a6e";
  ctx.fillRect(0, 0, GAME_CONFIG.width, GAME_CONFIG.height);

  // Canal banks
  ctx.fillStyle = "#14532d";
  ctx.fillRect(0, 0, 60, GAME_CONFIG.height);
  ctx.fillRect(GAME_CONFIG.width - 60, 0, 60, GAME_CONFIG.height);

  // Player
  ctx.beginPath();
  ctx.arc(state.player.x, state.player.y, state.player.radius, 0, Math.PI * 2);
  ctx.fillStyle = state.player.color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#fef3c7";
  ctx.stroke();
}

function gameLoop(timestamp) {
  const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, 0.1) : 0;
  state.lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

function init() {
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  requestAnimationFrame(gameLoop);
}

init();
