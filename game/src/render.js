// render.js — drawing Emberwick Labyrinth: stone walls with lit edges, worn
// floor tiles, mud, chalk marks, Ember Keys, the exit portal, wall torches,
// the hooded lantern-bearer, drifting ember particles and the lantern fog
// that keeps the maze dark beyond your light.

import { tileHash } from './maze-gen.js';

export const VIEW_W = 940;
export const VIEW_H = 760;
export const PANEL_X = 940;
export const PANEL_W = 340;
export const TILE = 54;

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** World tile coordinates -> screen pixels inside the game view. */
export function toScreen(game, wx, wy) {
  return { x: (wx - game.camera.x) * TILE, y: (wy - game.camera.y) * TILE };
}

function visibleTileRange(game) {
  return {
    x0: Math.max(0, Math.floor(game.camera.x) - 1),
    y0: Math.max(0, Math.floor(game.camera.y) - 1),
    x1: Math.min(game.maze.tileCols - 1, Math.ceil(game.camera.x + VIEW_W / TILE) + 1),
    y1: Math.min(game.maze.tileRows - 1, Math.ceil(game.camera.y + VIEW_H / TILE) + 1),
  };
}

/** Worn flagstone floor: varied slabs, grout lines, the odd carved rune. */
export function drawFloor(ctx, game) {
  const { maze } = game;
  const range = visibleTileRange(game);
  ctx.fillStyle = '#14121f';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (let ty = range.y0; ty <= range.y1; ty++) {
    for (let tx = range.x0; tx <= range.x1; tx++) {
      if (!maze.isFloor(tx, ty)) continue;
      const { x, y } = toScreen(game, tx, ty);
      const v = tileHash(tx, ty, maze.seed);
      const warm = (tx + ty) % 2 === 0;
      ctx.fillStyle = warm
        ? `rgb(${44 + v * 10},${38 + v * 8},${52 + v * 10})`
        : `rgb(${36 + v * 9},${33 + v * 7},${47 + v * 9})`;
      ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
      ctx.fillStyle = 'rgba(255,220,170,0.05)';
      ctx.fillRect(x + 1, y + 1, TILE - 2, 3);
      if (v > 0.93) { // a faint carved diamond in rare slabs
        ctx.strokeStyle = 'rgba(255,190,110,0.20)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + TILE / 2, y + 14);
        ctx.lineTo(x + TILE - 14, y + TILE / 2);
        ctx.lineTo(x + TILE / 2, y + TILE - 14);
        ctx.lineTo(x + 14, y + TILE / 2);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }
}

/** Slick mud traps: dark glossy puddles that slow your boots. */
export function drawMud(ctx, game, now) {
  for (const key of game.maze.mud) {
    const [tx, ty] = key.split(',').map(Number);
    const { x, y } = toScreen(game, tx, ty);
    if (x < -TILE || y < -TILE || x > VIEW_W || y > VIEW_H) continue;
    const v = tileHash(tx, ty, 77);
    ctx.fillStyle = 'rgba(43,32,20,0.92)';
    ctx.beginPath();
    ctx.ellipse(x + TILE / 2, y + TILE / 2, TILE * (0.36 + v * 0.08), TILE * 0.3, v * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,115,70,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + TILE * 0.38, y + TILE * 0.4, TILE * 0.16, TILE * 0.07, -0.4, 0, Math.PI * 2);
    ctx.fill();
    if (Math.sin(now / 700 + v * 9) > 0.92) { // an occasional slow bubble
      ctx.strokeStyle = 'rgba(190,150,95,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + TILE * (0.35 + v * 0.3), y + TILE * 0.55, 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

/** Stone block walls: gradient faces, lit top edges, brick seams, cracks. */
export function drawWalls(ctx, game) {
  const { maze } = game;
  const range = visibleTileRange(game);
  for (let ty = range.y0; ty <= range.y1; ty++) {
    for (let tx = range.x0; tx <= range.x1; tx++) {
      if (maze.isFloor(tx, ty)) continue;
      // Only draw walls that touch the maze; deep rock stays near-black.
      const touchesFloor =
        maze.isFloor(tx + 1, ty) || maze.isFloor(tx - 1, ty) ||
        maze.isFloor(tx, ty + 1) || maze.isFloor(tx, ty - 1) ||
        maze.isFloor(tx + 1, ty + 1) || maze.isFloor(tx - 1, ty - 1) ||
        maze.isFloor(tx + 1, ty - 1) || maze.isFloor(tx - 1, ty + 1);
      const { x, y } = toScreen(game, tx, ty);
      if (!touchesFloor) {
        ctx.fillStyle = '#0d0f1c';
        ctx.fillRect(x, y, TILE, TILE);
        continue;
      }
      const v = tileHash(tx, ty, maze.seed + 5);
      const grad = ctx.createLinearGradient(x, y, x, y + TILE);
      grad.addColorStop(0, `rgb(${86 + v * 22},${88 + v * 20},${118 + v * 26})`);
      grad.addColorStop(0.55, `rgb(${58 + v * 16},${60 + v * 14},${88 + v * 20})`);
      grad.addColorStop(1, `rgb(${34 + v * 10},${35 + v * 10},${58 + v * 14})`);
      ctx.fillStyle = grad;
      roundRect(ctx, x + 1.5, y + 1.5, TILE - 3, TILE - 3, 7);
      ctx.fill();
      // Lit top edge where the lantern catches the stone.
      ctx.fillStyle = 'rgba(255,214,160,0.28)';
      roundRect(ctx, x + 4, y + 3, TILE - 8, 5, 3);
      ctx.fill();
      // Brick seam, offset per row like real masonry.
      ctx.strokeStyle = 'rgba(10,10,22,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + TILE * 0.52);
      ctx.lineTo(x + TILE - 4, y + TILE * 0.52);
      const seamX = x + TILE * (ty % 2 === 0 ? 0.34 : 0.66);
      ctx.moveTo(seamX, y + 5);
      ctx.lineTo(seamX, y + TILE * 0.52);
      ctx.moveTo(x + TILE - (seamX - x), y + TILE * 0.52);
      ctx.lineTo(x + TILE - (seamX - x), y + TILE - 5);
      ctx.stroke();
      if (v > 0.86) { // a hairline crack
        ctx.strokeStyle = 'rgba(8,8,18,0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + TILE * 0.3, y + 8);
        ctx.lineTo(x + TILE * 0.45, y + TILE * 0.4);
        ctx.lineTo(x + TILE * 0.36, y + TILE * 0.72);
        ctx.stroke();
      }
      // Shadow cast onto the floor below a wall.
      if (maze.isFloor(tx, ty + 1)) {
        const shade = ctx.createLinearGradient(x, y + TILE, x, y + TILE + 16);
        shade.addColorStop(0, 'rgba(0,0,0,0.42)');
        shade.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = shade;
        ctx.fillRect(x, y + TILE, TILE, 16);
      }
    }
  }
}

/** Chalk marks the player dropped: white X breadcrumbs that stay on the map. */
export function drawChalkMarks(ctx, game) {
  ctx.strokeStyle = 'rgba(245,242,230,0.92)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const key of game.chalkMarks) {
    const [tx, ty] = key.split(',').map(Number);
    const { x, y } = toScreen(game, tx + 0.5, ty + 0.5);
    if (x < -TILE || y < -TILE || x > VIEW_W + TILE || y > VIEW_H + TILE) continue;
    const r = 11;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

/** A glowing Ember Key, bobbing over its dead end. */
export function drawKey(ctx, x, y, scale, now, phase = 0) {
  const bob = Math.sin(now / 420 + phase) * 3 * scale;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(scale, scale);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
  glow.addColorStop(0, 'rgba(255,190,70,0.55)');
  glow.addColorStop(1, 'rgba(255,190,70,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffcf5e';
  ctx.fillStyle = '#ffcf5e';
  ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.arc(-8, -8, 7.5, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3, -3); ctx.lineTo(13, 13);
  ctx.stroke();
  ctx.fillRect(7, 10, 4.5, 8);
  ctx.fillRect(12, 5, 4.5, 8);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(-10.5, -10.5, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawKeysAndOil(ctx, game, now) {
  game.maze.keys.forEach((key, i) => {
    if (key.taken) return;
    const { x, y } = toScreen(game, key.x + 0.5, key.y + 0.5);
    if (x < -60 || y < -60 || x > VIEW_W + 60 || y > VIEW_H + 60) return;
    drawKey(ctx, x, y, 1, now, i * 1.7);
  });
  for (const oil of game.maze.oils) {
    if (oil.taken) continue;
    const { x, y } = toScreen(game, oil.x + 0.5, oil.y + 0.5);
    if (x < -60 || y < -60 || x > VIEW_W + 60 || y > VIEW_H + 60) continue;
    const bob = Math.sin(now / 500 + oil.x) * 2.5;
    const glow = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, 26);
    glow.addColorStop(0, 'rgba(120,220,255,0.4)');
    glow.addColorStop(1, 'rgba(120,220,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y + bob, 26, 0, Math.PI * 2); ctx.fill();
    // Glass flask of lantern oil.
    ctx.fillStyle = 'rgba(140,220,250,0.85)';
    roundRect(ctx, x - 8, y - 6 + bob, 16, 20, 6); ctx.fill();
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(x - 4, y - 13 + bob, 8, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(x - 5, y - 2 + bob, 3.5, 12);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(x + 2, y + 6 + bob, 3, 0, Math.PI * 2); ctx.fill();
  }
}

/**
 * The exit portal: a stone arch with a swirling disc. Locked it is cold grey
 * with chains; once every Ember Key is held it burns gold and teal.
 */
export function drawPortal(ctx, game, now) {
  const { exit } = game.maze;
  const { x, y } = toScreen(game, exit.x + 0.5, exit.y + 0.5);
  if (x < -140 || y < -160 || x > VIEW_W + 140 || y > VIEW_H + 160) return;
  const open = game.portalOpen;
  const pulse = 0.5 + 0.5 * Math.sin(now / 380);

  // Halo on the floor.
  const halo = ctx.createRadialGradient(x, y + 16, 4, x, y + 16, 74);
  halo.addColorStop(0, open ? `rgba(255,196,80,${0.34 + pulse * 0.14})` : 'rgba(120,140,200,0.20)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y + 16, 74, 0, Math.PI * 2); ctx.fill();

  // Stone arch.
  ctx.fillStyle = '#4a4e6e';
  roundRect(ctx, x - 34, y - 44, 13, 72, 5); ctx.fill();
  roundRect(ctx, x + 21, y - 44, 13, 72, 5); ctx.fill();
  ctx.fillStyle = '#5d6288';
  roundRect(ctx, x - 38, y - 58, 76, 18, 8); ctx.fill();
  ctx.fillStyle = 'rgba(255,214,160,0.35)';
  ctx.fillRect(x - 34, y - 58, 68, 3.5);
  ctx.fillStyle = open ? '#ffcf5e' : '#7c86ad';
  ctx.beginPath(); ctx.arc(x, y - 49, 5, 0, Math.PI * 2); ctx.fill();

  // Swirling disc.
  const disc = ctx.createRadialGradient(x, y - 8, 3, x, y - 8, 34);
  if (open) {
    disc.addColorStop(0, '#fff6d8');
    disc.addColorStop(0.35, '#ffd166');
    disc.addColorStop(0.7, '#2ec4b6');
    disc.addColorStop(1, 'rgba(20,90,110,0.15)');
  } else {
    disc.addColorStop(0, '#aebadd');
    disc.addColorStop(0.5, '#5d6b96');
    disc.addColorStop(1, 'rgba(40,48,80,0.2)');
  }
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.ellipse(x, y - 8, 24, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y - 8, 24, 36, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = open ? 'rgba(255,255,255,0.55)' : 'rgba(220,228,255,0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const a = now / 620 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.ellipse(x, y - 8, 8 + i * 6.5, 12 + i * 9, a * 0.35, a, a + 2.1);
    ctx.stroke();
  }
  ctx.restore();

  if (!open) {
    // Chains and a padlock across the sealed portal.
    ctx.strokeStyle = '#2c2f45';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 30, y - 34); ctx.lineTo(x + 30, y + 16);
    ctx.moveTo(x + 30, y - 34); ctx.lineTo(x - 30, y + 16);
    ctx.stroke();
    ctx.fillStyle = '#39406a';
    roundRect(ctx, x - 11, y - 12, 22, 19, 4); ctx.fill();
    ctx.strokeStyle = '#9aa5cc';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(x, y - 12, 8, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#ffcf5e';
    ctx.beginPath(); ctx.arc(x, y - 4, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - 1.6, y - 4, 3.2, 7);
  }

  // EXIT label above the arch — the goal is never a secret.
  ctx.font = '700 21px Georgia, serif';
  ctx.textAlign = 'center';
  const label = open ? 'EXIT — OPEN' : 'EXIT — LOCKED';
  const w = ctx.measureText(label).width + 22;
  ctx.fillStyle = 'rgba(10,12,26,0.82)';
  roundRect(ctx, x - w / 2, y - 96, w, 30, 8); ctx.fill();
  ctx.strokeStyle = open ? '#ffcf5e' : '#7c86ad';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x - w / 2, y - 96, w, 30, 8); ctx.stroke();
  ctx.fillStyle = open ? '#ffe29a' : '#c3cbec';
  ctx.fillText(label, x, y - 75);
}

/** Wall torches with flickering flames; they light corners your lantern misses. */
export function drawTorches(ctx, game, now) {
  for (const torch of game.maze.torches) {
    const { x, y } = toScreen(game, torch.x + 0.5, torch.y + 0.5);
    if (x < -90 || y < -90 || x > VIEW_W + 90 || y > VIEW_H + 90) continue;
    const flicker = Math.sin(now / 90 + torch.phase * 7) * 0.5 + Math.sin(now / 47 + torch.phase) * 0.5;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 86 + flicker * 9);
    glow.addColorStop(0, 'rgba(255,166,66,0.34)');
    glow.addColorStop(1, 'rgba(255,166,66,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, 92, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2c1c';
    ctx.fillRect(x - 2.5, y - 2, 5, 17);
    ctx.fillStyle = '#6e4a22';
    roundRect(ctx, x - 6, y - 9, 12, 9, 3); ctx.fill();
    const flameH = 19 + flicker * 4;
    const flame = ctx.createRadialGradient(x, y - 12, 1, x, y - 12, flameH);
    flame.addColorStop(0, '#fff3c4');
    flame.addColorStop(0.45, '#ffb347');
    flame.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.ellipse(x + flicker * 2, y - 13, 7.5, flameH * 0.62, flicker * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The hooded lantern-bearer: teal cloak, ember scarf, swinging lantern. */
export function drawPlayer(ctx, game, now) {
  const p = game.player;
  const { x, y } = toScreen(game, p.x, p.y);
  const bob = p.moving ? Math.abs(Math.sin(p.bobPhase)) * 3.2 : Math.sin(now / 600) * 1.1;
  const sway = Math.sin(p.bobPhase * 0.5 + now / 900) * (p.moving ? 0.16 : 0.06);

  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + 21, 17, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y - bob);
  ctx.scale(p.facing, 1);

  // Cloak body.
  const cloak = ctx.createLinearGradient(0, -26, 0, 24);
  cloak.addColorStop(0, '#2e7f86');
  cloak.addColorStop(1, '#17454f');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-6, -24);
  ctx.quadraticCurveTo(-19, -6, -16, 22);
  ctx.quadraticCurveTo(-8, 17, -3, 22);
  ctx.quadraticCurveTo(2, 16, 7, 22);
  ctx.quadraticCurveTo(13, 17, 16, 21);
  ctx.quadraticCurveTo(17, -8, 7, -24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,230,220,0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Ember scarf trailing behind.
  ctx.fillStyle = '#e86a33';
  ctx.beginPath();
  ctx.moveTo(-4, -17);
  ctx.quadraticCurveTo(-22 - sway * 30, -12 + sway * 22, -26 - sway * 36, -2 + sway * 30);
  ctx.quadraticCurveTo(-15, -4, -5, -9);
  ctx.closePath();
  ctx.fill();

  // Hood and shadowed face with two warm eyes.
  ctx.fillStyle = '#256b73';
  ctx.beginPath(); ctx.arc(1, -25, 13.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#10131f';
  ctx.beginPath(); ctx.ellipse(4.5, -23.5, 8.6, 9.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(2.5, -24, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(8.5, -24, 1.9, 0, Math.PI * 2); ctx.fill();

  // Arm reaching to the lantern.
  ctx.strokeStyle = '#1d5a63';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(7, -10);
  ctx.quadraticCurveTo(17, -6, 20, 1);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.restore();

  // Lantern, swinging gently, always on the facing side.
  const lx = x + p.facing * 21 + Math.sin(sway * 4) * 2.5;
  const ly = y - bob + 6 + Math.cos(p.bobPhase * 0.5) * (p.moving ? 2 : 0.6);
  const flicker = 0.9 + Math.sin(now / 83) * 0.06 + Math.sin(now / 37) * 0.04;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 44 * flicker);
  glow.addColorStop(0, 'rgba(255,205,110,0.75)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, 46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c2418';
  roundRect(ctx, lx - 7.5, ly - 10, 15, 20, 3); ctx.fill();
  ctx.strokeStyle = '#57462a';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(lx, ly - 11, 5, Math.PI, 0); ctx.stroke();
  const glass = ctx.createRadialGradient(lx, ly, 1, lx, ly, 9);
  glass.addColorStop(0, '#fff8dc');
  glass.addColorStop(0.6, '#ffc95e');
  glass.addColorStop(1, '#ff8c3a');
  ctx.fillStyle = glass;
  roundRect(ctx, lx - 5, ly - 7, 10, 14, 2.5); ctx.fill();
}

/** Drifting embers and pickup bursts. */
export function drawParticles(ctx, game) {
  for (const particle of game.particles) {
    const { x, y } = toScreen(game, particle.x, particle.y);
    if (x < -20 || y < -20 || x > VIEW_W + 20 || y > VIEW_H + 20) continue;
    const alpha = Math.max(0, Math.min(1, particle.life / particle.maxLife));
    ctx.fillStyle = particle.color.replace('A', String(alpha * 0.9));
    ctx.beginPath();
    ctx.arc(x, y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Lantern fog: the world falls to darkness beyond your light. The mouse leans
 * the light a little toward where you are looking. The exit keeps a faint gold
 * beacon through the dark so the goal is always findable, never visible.
 */
export function drawFog(ctx, game, now) {
  const p = game.player;
  const centre = toScreen(game, p.x, p.y);
  const leanX = Math.max(-46, Math.min(46, (game.mouse.x - centre.x) * 0.09));
  const leanY = Math.max(-46, Math.min(46, (game.mouse.y - centre.y) * 0.09));
  const flicker = 1 + Math.sin(now / 91) * 0.018 + Math.sin(now / 43) * 0.012;
  const radius = game.lanternRadius * TILE * flicker;

  const fog = ctx.createRadialGradient(
    centre.x + leanX, centre.y + leanY, radius * 0.32,
    centre.x + leanX, centre.y + leanY, radius,
  );
  fog.addColorStop(0, 'rgba(5,7,18,0)');
  fog.addColorStop(0.55, 'rgba(5,7,18,0.10)');
  fog.addColorStop(0.82, 'rgba(5,7,18,0.55)');
  fog.addColorStop(1, 'rgba(4,6,16,0.93)');
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Warm tint inside the lantern's reach.
  const warm = ctx.createRadialGradient(centre.x, centre.y, 8, centre.x, centre.y, radius * 0.8);
  warm.addColorStop(0, 'rgba(255,180,90,0.13)');
  warm.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Exit beacon through the fog.
  const exitPos = toScreen(game, game.maze.exit.x + 0.5, game.maze.exit.y + 0.5);
  if (exitPos.x > -80 && exitPos.y > -80 && exitPos.x < VIEW_W + 80 && exitPos.y < VIEW_H + 80) {
    const dist = Math.hypot(exitPos.x - centre.x, exitPos.y - centre.y);
    if (dist > radius * 0.72) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 460);
      const beacon = ctx.createRadialGradient(exitPos.x, exitPos.y, 2, exitPos.x, exitPos.y, 42);
      beacon.addColorStop(0, `rgba(255,205,90,${0.20 + pulse * 0.12})`);
      beacon.addColorStop(1, 'rgba(255,205,90,0)');
      ctx.fillStyle = beacon;
      ctx.beginPath(); ctx.arc(exitPos.x, exitPos.y, 42, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Vignette to seat the scene.
  const vignette = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.86);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

/** The whole game view, back to front. */
export function drawScene(ctx, game, now) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, VIEW_H);
  ctx.clip();
  drawFloor(ctx, game);
  drawMud(ctx, game, now);
  drawChalkMarks(ctx, game);
  drawKeysAndOil(ctx, game, now);
  drawWalls(ctx, game);
  drawPortal(ctx, game, now); // after walls: the arch and EXIT label stay readable
  drawTorches(ctx, game, now);
  drawPlayer(ctx, game, now);
  drawParticles(ctx, game);
  drawFog(ctx, game, now);
  ctx.restore();
}
