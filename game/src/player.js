// player.js — the lantern-bearer: smooth keyboard movement with circle-vs-grid
// wall collision, sprint stamina, mud slowdown and the little physical details
// (bobbing, facing, lantern sway, a thud when you walk into stone).

export const PLAYER_RADIUS = 0.31; // in tiles
const WALK_SPEED = 3.55;           // tiles per second
const SPRINT_SPEED = 5.5;
const MUD_FACTOR = 0.42;

export function createPlayer(startTile) {
  return {
    x: startTile.x + 0.5,
    y: startTile.y + 0.5,
    vx: 0,
    vy: 0,
    facing: 1,          // 1 = right, -1 = left
    facingAngle: 0,     // last movement direction, radians
    moving: false,
    sprinting: false,
    stamina: 1,         // 0..1
    exhausted: false,
    bobPhase: 0,
    stepDistance: 0,    // tiles since the last footstep sound
    tileX: startTile.x,
    tileY: startTile.y,
    thudCooldown: 0,
  };
}

/** True if a circle at (x, y) overlaps any solid tile. */
export function circleHitsWall(maze, x, y, radius) {
  const minTx = Math.floor(x - radius);
  const maxTx = Math.floor(x + radius);
  const minTy = Math.floor(y - radius);
  const maxTy = Math.floor(y + radius);
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (maze.isFloor(tx, ty)) continue;
      const nearestX = Math.max(tx, Math.min(x, tx + 1));
      const nearestY = Math.max(ty, Math.min(y, ty + 1));
      const dx = x - nearestX;
      const dy = y - nearestY;
      if (dx * dx + dy * dy < radius * radius) return true;
    }
  }
  return false;
}

/**
 * Advance the player one frame. `input` is {x, y, sprint} with x/y in -1..1.
 * Returns events the game loop reacts to: stepped tile, footstep, wall thud.
 */
export function updatePlayer(player, maze, input, dt) {
  const events = { newTile: false, footstep: false, thud: false };
  const inMud = maze.mud.has(`${Math.floor(player.x)},${Math.floor(player.y)}`);

  // Sprint drains stamina; running it dry locks sprint until it recovers.
  const wantsSprint = input.sprint && (input.x !== 0 || input.y !== 0) && !player.exhausted;
  player.sprinting = wantsSprint && player.stamina > 0.02;
  if (player.sprinting) {
    player.stamina = Math.max(0, player.stamina - dt / 3.2);
    if (player.stamina === 0) player.exhausted = true;
  } else {
    player.stamina = Math.min(1, player.stamina + dt / 4.5);
    if (player.exhausted && player.stamina > 0.35) player.exhausted = false;
  }

  let speed = player.sprinting ? SPRINT_SPEED : WALK_SPEED;
  if (inMud) speed *= MUD_FACTOR;

  const length = Math.hypot(input.x, input.y) || 1;
  const targetVx = (input.x / length) * speed * (input.x === 0 && input.y === 0 ? 0 : 1);
  const targetVy = (input.y / length) * speed * (input.x === 0 && input.y === 0 ? 0 : 1);

  // Snappy acceleration with a hint of glide, so movement feels responsive
  // but not robotic.
  const blend = Math.min(1, dt * 14);
  player.vx += (targetVx - player.vx) * blend;
  player.vy += (targetVy - player.vy) * blend;

  const beforeX = player.x;
  const beforeY = player.y;

  // Axis-separated movement: slide along walls instead of sticking to them.
  const nextX = player.x + player.vx * dt;
  if (!circleHitsWall(maze, nextX, player.y, PLAYER_RADIUS)) player.x = nextX;
  else player.vx = 0;
  const nextY = player.y + player.vy * dt;
  if (!circleHitsWall(maze, player.x, nextY, PLAYER_RADIUS)) player.y = nextY;
  else player.vy = 0;

  const movedX = player.x - beforeX;
  const movedY = player.y - beforeY;
  const moved = Math.hypot(movedX, movedY);
  player.moving = moved > 0.0005;

  // Pushing into a wall without going anywhere: that is the dead-end thud.
  player.thudCooldown = Math.max(0, player.thudCooldown - dt);
  const pushing = (input.x !== 0 || input.y !== 0);
  if (pushing && moved < speed * dt * 0.18 && player.thudCooldown === 0) {
    events.thud = true;
    player.thudCooldown = 0.45;
  }

  if (player.moving) {
    player.facingAngle = Math.atan2(movedY, movedX);
    if (Math.abs(movedX) > 0.0005) player.facing = movedX > 0 ? 1 : -1;
    player.bobPhase += moved * (player.sprinting ? 11 : 8.5);
    player.stepDistance += moved;
    const stride = player.sprinting ? 0.62 : 0.5;
    if (player.stepDistance >= stride) {
      player.stepDistance = 0;
      events.footstep = true;
    }
  }

  const tileX = Math.floor(player.x);
  const tileY = Math.floor(player.y);
  if (tileX !== player.tileX || tileY !== player.tileY) {
    player.tileX = tileX;
    player.tileY = tileY;
    events.newTile = true;
  }
  events.inMud = inMud;
  return events;
}
