// main.js — Emberwick Labyrinth game loop and state.
//
// You are a lantern-bearer in a stone labyrinth. Explore by lantern light while
// the map fills in, gather every Ember Key from the dead ends to unlock the
// exit portal, and get out fast: every run is timed, every tile you step on is
// counted, and the score rewards speed, keys and thorough exploring.

import { generateMaze, levelConfig, bfsDistances, bfsPath } from './maze-gen.js';
import { createPlayer, updatePlayer } from './player.js';
import { MazeAudio } from './audio.js';
import { drawScene, VIEW_W, VIEW_H, TILE } from './render.js';
import {
  drawPanel, drawTitle, drawPause, drawHelp, drawLevelComplete, drawToast,
  START_BUTTON, NEXT_BUTTON, RESUME_BUTTON,
} from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new MazeAudio();

const BASE_LANTERN_RADIUS = 5.8;   // tiles
const BOOST_LANTERN_RADIUS = 7.6;  // with lantern oil
const REVEAL_RADIUS = 4.2;         // tiles marked explored around you
const CHALK_PER_LEVEL = 14;

const game = {
  state: 'title', // title | playing | paused | help | complete
  level: 1,
  maze: null,
  player: null,
  camera: { x: 0, y: 0 },
  explored: new Set(),
  exploredPercent: 0,
  chalkMarks: new Set(),
  chalkLeft: CHALK_PER_LEVEL,
  keysHeld: 0,
  portalOpen: false,
  elapsed: 0,
  moves: 0,
  score: 0,
  lanternRadius: BASE_LANTERN_RADIUS,
  lanternBoost: 0,
  particles: [],
  mouse: { x: VIEW_W / 2, y: VIEW_H / 2 },
  hoverButton: null,
  toast: null,
  bestTimes: {},
  lastResult: null,
  parMoves: 1,
  lockedToastAt: 0,
};

const keysDown = new Set();

function showToast(text, color = '#ffcf5e', ms = 2600) {
  game.toast = { text, color, until: performance.now() + ms };
}

/** Rough optimal route length: start -> each key (nearest first) -> exit. */
function computeParMoves(maze) {
  const remaining = maze.keys.map((k) => ({ x: k.x, y: k.y }));
  let from = maze.start;
  let total = 0;
  while (remaining.length > 0) {
    const dist = bfsDistances(maze.tiles, maze.tileCols, maze.tileRows, from.x, from.y);
    let bestIndex = 0;
    let bestDist = Infinity;
    remaining.forEach((key, i) => {
      const d = dist[key.y * maze.tileCols + key.x];
      if (d >= 0 && d < bestDist) { bestDist = d; bestIndex = i; }
    });
    total += Math.max(0, bestDist);
    from = remaining.splice(bestIndex, 1)[0];
  }
  const dist = bfsDistances(maze.tiles, maze.tileCols, maze.tileRows, from.x, from.y);
  total += Math.max(0, dist[maze.exit.y * maze.tileCols + maze.exit.x]);
  return Math.max(1, total);
}

/** Set up a fresh level and (optionally) drop straight into play. */
function startLevel(level, play = true) {
  const config = levelConfig(level);
  game.level = level;
  game.maze = generateMaze({
    cols: config.cols, rows: config.rows, seed: config.seed,
    braid: config.braid, keyCount: config.keys,
  });
  game.player = createPlayer(game.maze.start);
  game.explored = new Set();
  game.chalkMarks = new Set();
  game.chalkLeft = CHALK_PER_LEVEL;
  game.keysHeld = 0;
  game.portalOpen = false;
  game.elapsed = 0;
  game.moves = 0;
  game.lanternBoost = 0;
  game.lanternRadius = BASE_LANTERN_RADIUS;
  game.particles = [];
  game.toast = null;
  game.parMoves = computeParMoves(game.maze);
  revealAroundPlayer();
  updateExploredPercent();
  updateScore();
  snapCamera();
  if (play) {
    game.state = 'playing';
    const keyWord = game.maze.keys.length === 1 ? '1 Ember Key' : `${game.maze.keys.length} Ember Keys`;
    showToast(`Level ${level} — find ${keyWord}, then reach the EXIT`, '#ffcf5e', 3400);
  }
}

/** Mark every tile within lantern reach as explored; note keys you can see. */
function revealAroundPlayer() {
  const { maze, player } = game;
  const r = Math.ceil(REVEAL_RADIUS);
  for (let ty = Math.floor(player.y) - r; ty <= Math.floor(player.y) + r; ty++) {
    for (let tx = Math.floor(player.x) - r; tx <= Math.floor(player.x) + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= maze.tileCols || ty >= maze.tileRows) continue;
      const dx = tx + 0.5 - player.x;
      const dy = ty + 0.5 - player.y;
      if (dx * dx + dy * dy <= REVEAL_RADIUS * REVEAL_RADIUS) {
        game.explored.add(`${tx},${ty}`);
      }
    }
  }
  for (const key of maze.keys) {
    if (!key.taken && game.explored.has(`${key.x},${key.y}`)) key.seen = true;
  }
}

function updateExploredPercent() {
  let exploredFloor = 0;
  for (const key of game.explored) {
    const [tx, ty] = key.split(',').map(Number);
    if (game.maze.isFloor(tx, ty)) exploredFloor++;
  }
  game.exploredPercent = Math.min(100, Math.round((exploredFloor / game.maze.floorCount) * 100));
}

/** Score: level base + keys + exploring, minus time and steps. */
function updateScore() {
  game.score = Math.max(0, Math.round(
    1000 * game.level
    + game.keysHeld * 300
    + game.exploredPercent * 6
    - game.elapsed * 4
    - game.moves * 2,
  ));
}

function snapCamera() {
  const viewTilesX = VIEW_W / TILE;
  const viewTilesY = VIEW_H / TILE;
  game.camera.x = clampCamera(game.player.x - viewTilesX / 2, game.maze.tileCols - viewTilesX);
  game.camera.y = clampCamera(game.player.y - viewTilesY / 2, game.maze.tileRows - viewTilesY);
}

function clampCamera(value, max) {
  if (max <= 0) return max / 2; // maze narrower than the view: centre it
  return Math.max(0, Math.min(max, value));
}

function followCamera(dt) {
  const viewTilesX = VIEW_W / TILE;
  const viewTilesY = VIEW_H / TILE;
  const targetX = clampCamera(game.player.x - viewTilesX / 2, game.maze.tileCols - viewTilesX);
  const targetY = clampCamera(game.player.y - viewTilesY / 2, game.maze.tileRows - viewTilesY);
  const blend = Math.min(1, dt * 6.5);
  game.camera.x += (targetX - game.camera.x) * blend;
  game.camera.y += (targetY - game.camera.y) * blend;
}

function burst(x, y, color, count = 22, speed = 1.6) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    game.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 0.5,
      life: 0.7 + Math.random() * 0.7,
      maxLife: 1.4,
      size: 1.8 + Math.random() * 2.6,
      color,
    });
  }
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy -= dt * 0.55; // embers rise
    p.vx *= 1 - dt * 1.4;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  // Ambient embers drifting up from the lantern.
  if (Math.random() < dt * 7) {
    game.particles.push({
      x: game.player.x + (Math.random() - 0.5) * 0.7,
      y: game.player.y + (Math.random() - 0.5) * 0.7,
      vx: (Math.random() - 0.5) * 0.16,
      vy: -0.32 - Math.random() * 0.3,
      life: 1.5 + Math.random(),
      maxLife: 2.5,
      size: 1.4 + Math.random() * 1.8,
      color: 'rgba(255,190,100,A)',
    });
  }
}

function readInput() {
  const left = keysDown.has('a') || keysDown.has('arrowleft');
  const right = keysDown.has('d') || keysDown.has('arrowright');
  const up = keysDown.has('w') || keysDown.has('arrowup');
  const down = keysDown.has('s') || keysDown.has('arrowdown');
  return {
    x: (right ? 1 : 0) - (left ? 1 : 0),
    y: (down ? 1 : 0) - (up ? 1 : 0),
    sprint: keysDown.has('shift'),
  };
}

/** Pickups, portal, timer — the rules of a run. */
function updateRun(dt) {
  game.elapsed += dt;
  if (game.lanternBoost > 0) {
    game.lanternBoost = Math.max(0, game.lanternBoost - dt);
  }
  const targetRadius = game.lanternBoost > 0 ? BOOST_LANTERN_RADIUS : BASE_LANTERN_RADIUS;
  game.lanternRadius += (targetRadius - game.lanternRadius) * Math.min(1, dt * 3);

  const p = game.player;
  for (const key of game.maze.keys) {
    if (key.taken) continue;
    if (Math.hypot(p.x - (key.x + 0.5), p.y - (key.y + 0.5)) < 0.58) {
      key.taken = true;
      game.keysHeld++;
      audio.pickupKey();
      burst(key.x + 0.5, key.y + 0.5, 'rgba(255,207,94,A)', 30, 2);
      if (game.keysHeld >= game.maze.keys.length) {
        game.portalOpen = true;
        audio.portalUnlocked();
        showToast('✦ The EXIT portal is OPEN — follow the gold arrow! ✦', '#2ec4b6', 4200);
      } else {
        showToast(`Ember Key ${game.keysHeld}/${game.maze.keys.length} — ${game.maze.keys.length - game.keysHeld} still hidden`, '#ffcf5e', 3000);
      }
    }
  }
  for (const oil of game.maze.oils) {
    if (oil.taken) continue;
    if (Math.hypot(p.x - (oil.x + 0.5), p.y - (oil.y + 0.5)) < 0.58) {
      oil.taken = true;
      game.lanternBoost = 16;
      audio.pickupOil();
      burst(oil.x + 0.5, oil.y + 0.5, 'rgba(140,220,250,A)', 24, 1.6);
      showToast('Lantern oil! Your light flares wider for a while.', '#8fd8f2', 3000);
    }
  }

  const exitDist = Math.hypot(p.x - (game.maze.exit.x + 0.5), p.y - (game.maze.exit.y + 0.5));
  if (exitDist < 0.58) {
    if (game.portalOpen) completeLevel();
    else if (performance.now() - game.lockedToastAt > 2600) {
      game.lockedToastAt = performance.now();
      audio.portalLocked();
      const left = game.maze.keys.length - game.keysHeld;
      showToast(`Sealed. ${left} Ember ${left === 1 ? 'Key' : 'Keys'} still hidden in the dead ends.`, '#c3cbec', 3000);
    }
  }
  updateScore();
}

function completeLevel() {
  const parTime = game.parMoves / 3.1;
  let stars = 1;
  if (game.elapsed <= parTime * 2.7) stars = 2;
  if (game.elapsed <= parTime * 1.65 && game.moves <= game.parMoves * 1.7) stars = 3;
  const previousBest = game.bestTimes[game.level];
  const newBest = previousBest === undefined || game.elapsed < previousBest;
  if (newBest) game.bestTimes[game.level] = game.elapsed;
  game.lastResult = {
    level: game.level,
    time: game.elapsed,
    moves: game.moves,
    exploredPercent: game.exploredPercent,
    score: game.score + 500, // escape bonus
    stars,
    newBest,
  };
  game.state = 'complete';
  audio.levelComplete();
  burst(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, 'rgba(255,225,150,A)', 70, 3);
  burst(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, 'rgba(46,196,182,A)', 46, 2.4);
}

/** Drop a chalk breadcrumb on a floor tile, if you have chalk left. */
function dropChalk(tx, ty) {
  const key = `${tx},${ty}`;
  if (game.state !== 'playing') return;
  if (!game.maze.isFloor(tx, ty) || game.chalkMarks.has(key)) return;
  if (game.chalkLeft <= 0) {
    showToast('Out of chalk! Your marks so far will have to do.', '#c3cbec', 2400);
    return;
  }
  game.chalkMarks.add(key);
  game.chalkLeft--;
  audio.chalkMark();
}

function insideButton(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function activatePrimary() {
  audio.unlock();
  if (game.state === 'title') { audio.uiClick(); startLevel(1); }
  else if (game.state === 'complete') { audio.uiClick(); startLevel(game.level + 1); }
  else if (game.state === 'paused') { audio.uiClick(); game.state = 'playing'; }
  else if (game.state === 'help') { game.state = game.helpReturn || 'playing'; }
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  audio.unlock();
  keysDown.add(key === ' ' ? 'space' : key);

  if (key === 'enter' && (game.state === 'title' || game.state === 'complete')) activatePrimary();
  else if ((key === 'p' || key === 'escape') && game.state === 'playing') game.state = 'paused';
  else if ((key === 'p' || key === 'escape') && game.state === 'paused') game.state = 'playing';
  else if (key === 'h' && (game.state === 'playing' || game.state === 'title')) {
    game.helpReturn = game.state;
    game.state = 'help';
  } else if (key === 'h' && game.state === 'help') game.state = game.helpReturn || 'playing';
  else if (key === 'r' && (game.state === 'playing' || game.state === 'paused')) startLevel(game.level);
  else if (key === ' ' && game.state === 'playing') dropChalk(game.player.tileX, game.player.tileY);
});

window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  keysDown.delete(key === ' ' ? 'space' : key);
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

canvas.addEventListener('mousemove', (event) => {
  const point = canvasPoint(event);
  game.mouse = point;
  game.hoverButton = null;
  if (game.state === 'title' && insideButton(START_BUTTON, point.x, point.y)) game.hoverButton = 'start';
  if (game.state === 'complete' && insideButton(NEXT_BUTTON, point.x, point.y)) game.hoverButton = 'next';
  if (game.state === 'paused' && insideButton(RESUME_BUTTON, point.x, point.y)) game.hoverButton = 'resume';
  canvas.style.cursor = game.hoverButton ? 'pointer' : 'crosshair';
});

canvas.addEventListener('mousedown', (event) => {
  audio.unlock();
  const point = canvasPoint(event);
  if (game.state === 'title' && insideButton(START_BUTTON, point.x, point.y)) activatePrimary();
  else if (game.state === 'complete' && insideButton(NEXT_BUTTON, point.x, point.y)) activatePrimary();
  else if (game.state === 'paused' && insideButton(RESUME_BUTTON, point.x, point.y)) activatePrimary();
  else if (game.state === 'help') game.state = game.helpReturn || 'playing';
  else if (game.state === 'playing' && point.x < VIEW_W) {
    const tx = Math.floor(game.camera.x + point.x / TILE);
    const ty = Math.floor(game.camera.y + point.y / TILE);
    if (game.explored.has(`${tx},${ty}`)) dropChalk(tx, ty);
  }
});

// ---------------------------------------------------------------- main loop

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (game.state === 'playing') {
    const events = updatePlayer(game.player, game.maze, readInput(), dt);
    if (events.newTile) {
      game.moves++;
      revealAroundPlayer();
      updateExploredPercent();
    }
    if (events.footstep) audio.footstep(game.player.sprinting, events.inMud);
    if (events.thud) audio.wallThud();
    updateRun(dt);
    followCamera(dt);
  }
  updateParticles(dt);

  drawScene(ctx, game, now);
  drawPanel(ctx, game, now);
  if (game.state === 'title') drawTitle(ctx, game, now);
  else if (game.state === 'paused') drawPause(ctx, game, now);
  else if (game.state === 'help') drawHelp(ctx);
  else if (game.state === 'complete') drawLevelComplete(ctx, game, now);
  else drawToast(ctx, game);

  requestAnimationFrame(frame);
}

// ------------------------------------------------- screenshot staging hooks
// Real game states, arranged for the entry screenshots (and handy for testing):
// ?shot=title | gameplay | exit | complete. Normal play never touches these.

function revealByDistance(fraction) {
  const { maze } = game;
  const dist = bfsDistances(maze.tiles, maze.tileCols, maze.tileRows, maze.start.x, maze.start.y);
  const floorDists = [];
  for (let ty = 0; ty < maze.tileRows; ty++) {
    for (let tx = 0; tx < maze.tileCols; tx++) {
      if (maze.isFloor(tx, ty)) floorDists.push(dist[ty * maze.tileCols + tx]);
    }
  }
  floorDists.sort((a, b) => a - b);
  const threshold = floorDists[Math.floor(floorDists.length * fraction)];
  game.explored = new Set();
  for (let ty = 0; ty < maze.tileRows; ty++) {
    for (let tx = 0; tx < maze.tileCols; tx++) {
      if (dist[ty * maze.tileCols + tx] >= 0 && dist[ty * maze.tileCols + tx] <= threshold + 1) {
        game.explored.add(`${tx},${ty}`);
      } else if (!maze.isFloor(tx, ty)) {
        // Walls beside revealed floor are revealed too.
        const near = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .some(([dx, dy]) => maze.isFloor(tx + dx, ty + dy)
            && dist[(ty + dy) * maze.tileCols + (tx + dx)] <= threshold + 1);
        if (near) game.explored.add(`${tx},${ty}`);
      }
    }
  }
  for (const key of maze.keys) {
    if (game.explored.has(`${key.x},${key.y}`)) key.seen = true;
  }
  updateExploredPercent();
  return threshold;
}

function teleportToTile(tx, ty) {
  game.player.x = tx + 0.5;
  game.player.y = ty + 0.5;
  game.player.tileX = tx;
  game.player.tileY = ty;
  revealAroundPlayer();
  updateExploredPercent();
  snapCamera();
}

const staging = {
  title() {
    startLevel(1, false);
    game.state = 'title';
  },
  gameplay() {
    startLevel(2);
    revealByDistance(0.52);
    // Stand partway along the true route to the exit, one key already held.
    const path = bfsPath(game.maze.tiles, game.maze.tileCols, game.maze.tileRows,
      game.maze.start.x, game.maze.start.y, game.maze.exit.x, game.maze.exit.y);
    const spot = path[Math.floor(path.length * 0.46)];
    game.maze.keys[0].taken = true;
    game.maze.keys[0].seen = true;
    game.keysHeld = 1;
    game.elapsed = 83.4;
    game.moves = 112;
    game.player.stamina = 0.72;
    game.lanternBoost = 11; // just picked up lantern oil: light flaring wide
    game.lanternRadius = BOOST_LANTERN_RADIUS;
    const spotIndex = Math.floor(path.length * 0.46);
    game.chalkMarks = new Set(
      [path[6], path[14], path[22], path[Math.max(0, spotIndex - 3)]].map((t) => `${t.x},${t.y}`),
    );
    game.chalkLeft = CHALK_PER_LEVEL - 4;
    teleportToTile(spot.x, spot.y);
    updateScore();
    showToast('Ember Key 1/2 — one still hidden in a dead end', '#ffcf5e', 60000);
  },
  exit() {
    startLevel(2);
    revealByDistance(0.8);
    for (const key of game.maze.keys) { key.taken = true; key.seen = true; }
    game.keysHeld = game.maze.keys.length;
    game.portalOpen = true;
    game.elapsed = 127.8;
    game.moves = 164;
    const path = bfsPath(game.maze.tiles, game.maze.tileCols, game.maze.tileRows,
      game.maze.start.x, game.maze.start.y, game.maze.exit.x, game.maze.exit.y);
    const spot = path[path.length - 4];
    teleportToTile(spot.x, spot.y);
    updateScore();
    showToast('✦ The EXIT portal is OPEN — step through! ✦', '#2ec4b6', 60000);
  },
  complete() {
    startLevel(1);
    revealByDistance(0.64);
    for (const key of game.maze.keys) { key.taken = true; key.seen = true; }
    game.keysHeld = game.maze.keys.length;
    game.portalOpen = true;
    game.elapsed = 54.2;
    game.moves = 76;
    teleportToTile(game.maze.exit.x, game.maze.exit.y);
    updateScore();
    completeLevel();
  },
};

startLevel(1, false);
game.state = 'title';
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot && staging[shot]) staging[shot]();
window.__game = { game, startLevel, staging };
requestAnimationFrame(frame);
