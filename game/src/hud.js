// hud.js — the right-hand panel (run stats, keys, stamina, exit compass and
// the minimap that fills in as you explore) plus the title, pause, help and
// level-complete overlays. Everything is drawn big enough to read at a glance.

import { PANEL_X, PANEL_W, VIEW_W, VIEW_H, roundRect, drawKey } from './render.js';

export const START_BUTTON = { x: VIEW_W / 2 - 150, y: 566, w: 300, h: 60 };
export const NEXT_BUTTON = { x: VIEW_W / 2 - 150, y: 540, w: 300, h: 60 };
export const RESUME_BUTTON = { x: VIEW_W / 2 - 150, y: 430, w: 300, h: 56 };

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const t = Math.floor((seconds * 10) % 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${t}`;
}

function panelCard(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,160,210,0.22)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
}

function statBlock(ctx, x, y, label, value, valueColor = '#f4ecd8') {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9aa5cc';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = valueColor;
  ctx.font = '700 27px Georgia, serif';
  ctx.fillText(value, x, y + 29);
}

/**
 * The minimap: only tiles your lantern has revealed are drawn, so the map
 * visibly fills as you explore. You are the bright dot, the exit a gold
 * diamond, seen keys gold specks, chalk marks white crosses.
 */
export function drawMinimap(ctx, game, now) {
  const { maze } = game;
  const boxX = PANEL_X + 18;
  const boxY = 330;
  const boxW = PANEL_W - 36;
  const boxH = 300;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText('MAP — fills as you explore', boxX, boxY - 10);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffcf5e';
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText(`${game.exploredPercent}%`, boxX + boxW, boxY - 10);

  ctx.fillStyle = '#0a0c1a';
  roundRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,160,210,0.35)';
  ctx.lineWidth = 1.4;
  roundRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.stroke();

  const cell = Math.min(boxW / maze.tileCols, boxH / maze.tileRows);
  const mapW = cell * maze.tileCols;
  const mapH = cell * maze.tileRows;
  const ox = boxX + (boxW - mapW) / 2;
  const oy = boxY + (boxH - mapH) / 2;

  for (let ty = 0; ty < maze.tileRows; ty++) {
    for (let tx = 0; tx < maze.tileCols; tx++) {
      if (!game.explored.has(`${tx},${ty}`)) continue;
      ctx.fillStyle = maze.isFloor(tx, ty) ? '#57492e' : '#39406a';
      ctx.fillRect(ox + tx * cell, oy + ty * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }

  // Start marker.
  ctx.fillStyle = '#8fd8d2';
  ctx.beginPath();
  ctx.arc(ox + (maze.start.x + 0.5) * cell, oy + (maze.start.y + 0.5) * cell, Math.max(3, cell * 0.32), 0, Math.PI * 2);
  ctx.fill();

  // Chalk marks.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  for (const key of game.chalkMarks) {
    const [tx, ty] = key.split(',').map(Number);
    const cx = ox + (tx + 0.5) * cell;
    const cy = oy + (ty + 0.5) * cell;
    const r = Math.max(3, cell * 0.34);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }

  // Keys you have actually seen (or hold — held ones vanish from the map).
  for (const key of maze.keys) {
    if (key.taken || !key.seen) continue;
    ctx.fillStyle = '#ffcf5e';
    ctx.beginPath();
    ctx.arc(ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, Math.max(3.4, cell * 0.36), 0, Math.PI * 2);
    ctx.fill();
  }

  // Exit: always marked in gold — the goal is known, the route is not.
  const ex = ox + (maze.exit.x + 0.5) * cell;
  const ey = oy + (maze.exit.y + 0.5) * cell;
  const pulse = 1 + Math.sin(now / 380) * 0.18;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = game.portalOpen ? '#ffe29a' : '#ffcf5e';
  const r = Math.max(5, cell * 0.52) * pulse;
  ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
  ctx.strokeStyle = '#7a5410';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf5e';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText('EXIT', ex, ey - Math.max(9, cell * 0.8));

  // You: bright pulsing dot with a white ring.
  const px = ox + game.player.x * cell;
  const py = oy + game.player.y * cell;
  ctx.fillStyle = 'rgba(120,240,225,0.35)';
  ctx.beginPath(); ctx.arc(px, py, Math.max(8, cell * 0.85), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#aef2e8';
  ctx.beginPath(); ctx.arc(px, py, Math.max(4, cell * 0.42), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(px, py, Math.max(4, cell * 0.42), 0, Math.PI * 2); ctx.stroke();
}

/** Compass dial pointing at the exit, with straight-line distance in tiles. */
export function drawCompass(ctx, game, now) {
  const cx = PANEL_X + 52;
  const cy = 278;
  const dx = game.maze.exit.x + 0.5 - game.player.x;
  const dy = game.maze.exit.y + 0.5 - game.player.y;
  const angle = Math.atan2(dy, dx);
  const tiles = Math.round(Math.hypot(dx, dy));

  ctx.fillStyle = '#10142a';
  ctx.beginPath(); ctx.arc(cx, cy, 31, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = game.portalOpen ? '#ffcf5e' : 'rgba(150,160,210,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 31, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#9aa5cc';
  ctx.font = '700 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - 20);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle + Math.sin(now / 500) * 0.03);
  ctx.fillStyle = '#ffcf5e';
  ctx.beginPath();
  ctx.moveTo(23, 0); ctx.lineTo(-9, -8); ctx.lineTo(-3, 0); ctx.lineTo(-9, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f4ecd8';
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = game.portalOpen ? '#ffe29a' : '#f4ecd8';
  ctx.font = '700 20px Georgia, serif';
  ctx.fillText(game.portalOpen ? `EXIT OPEN — ${tiles} tiles` : `Exit ${tiles} tiles away`, cx + 44, cy - 2);
  ctx.fillStyle = '#9aa5cc';
  ctx.font = '15px Georgia, serif';
  ctx.fillText(
    game.portalOpen ? 'Follow the gold arrow home.' : 'Locked — find every Ember Key.',
    cx + 44, cy + 20,
  );
}

/** The full right-hand panel. */
export function drawPanel(ctx, game, now) {
  const x = PANEL_X;
  const grad = ctx.createLinearGradient(x, 0, x + PANEL_W, VIEW_H);
  grad.addColorStop(0, '#171b33');
  grad.addColorStop(1, '#0e1124');
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, PANEL_W, VIEW_H);
  ctx.fillStyle = 'rgba(255,207,94,0.55)';
  ctx.fillRect(x, 0, 2.5, VIEW_H);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffcf5e';
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText('EMBERWICK LABYRINTH', x + 18, 36);
  ctx.fillStyle = '#9aa5cc';
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText('Find the keys. Mind the mud. Reach the light.', x + 18, 57);

  panelCard(ctx, x + 18, 68, PANEL_W - 36, 58);
  statBlock(ctx, x + 32, 92, 'LEVEL', String(game.level));
  statBlock(ctx, x + 128, 92, 'TIME', formatTime(game.elapsed));
  statBlock(ctx, x + 242, 92, 'MOVES', String(game.moves));

  panelCard(ctx, x + 18, 134, PANEL_W - 36, 58);
  statBlock(ctx, x + 32, 158, 'SCORE', String(game.score), '#ffe29a');
  // Keys with little key icons.
  ctx.fillStyle = '#9aa5cc';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText('EMBER KEYS', x + 168, 158);
  for (let i = 0; i < game.maze.keys.length; i++) {
    const kx = x + 184 + i * 34;
    if (i < game.keysHeld) drawKey(ctx, kx, 176, 0.62, now, i);
    else {
      ctx.save();
      ctx.globalAlpha = 0.28;
      drawKey(ctx, kx, 176, 0.62, 0, i);
      ctx.restore();
    }
  }
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '700 22px Georgia, serif';
  ctx.fillText(`${game.keysHeld}/${game.maze.keys.length}`, x + 168 + game.maze.keys.length * 34 + 6, 184);

  // Stamina and chalk row.
  ctx.fillStyle = '#9aa5cc';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText('SPRINT STAMINA (SHIFT)', x + 18, 216);
  ctx.fillStyle = '#232847';
  roundRect(ctx, x + 18, 222, 190, 13, 6); ctx.fill();
  ctx.fillStyle = game.player.exhausted ? '#e86a33' : '#2ec4b6';
  if (game.player.stamina > 0.01) {
    roundRect(ctx, x + 18, 222, 190 * game.player.stamina, 13, 6); ctx.fill();
  }
  ctx.fillStyle = '#9aa5cc';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText('CHALK', x + 224, 216);
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText(`✕ ${game.chalkLeft}`, x + 224, 238);
  if (game.lanternBoost > 0) {
    ctx.fillStyle = '#8fd8f2';
    ctx.font = '700 14px Georgia, serif';
    ctx.fillText(`Lantern flaring ${Math.ceil(game.lanternBoost)}s`, x + 100, 254);
  }

  drawCompass(ctx, game, now);
  drawMinimap(ctx, game, now);

  // Legend + controls.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#c9d1f2';
  ctx.font = '15px Georgia, serif';
  const lines = [
    '◆ gold diamond = exit    ● teal dot = you',
    'WASD / arrows move · Shift sprint',
    'Click a tile (or Space) = chalk mark',
    'P pause · R restart · H help',
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 18, 662 + i * 23));
  if (game.bestTimes[game.level]) {
    ctx.fillStyle = '#ffcf5e';
    ctx.font = 'italic 14px Georgia, serif';
    ctx.fillText(`Best on level ${game.level}: ${formatTime(game.bestTimes[game.level])}`, x + 18, 662 + lines.length * 23);
  }
}

/** A big friendly button; returns nothing, click rects are exported constants. */
export function drawButton(ctx, rect, label, now, hover) {
  const pulse = hover ? 1 : 0.92 + Math.sin(now / 420) * 0.08;
  ctx.save();
  ctx.globalAlpha = pulse;
  const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  grad.addColorStop(0, hover ? '#ffd166' : '#f2b64f');
  grad.addColorStop(1, hover ? '#e88f2e' : '#d97f26');
  ctx.fillStyle = grad;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
  ctx.fill();
  ctx.strokeStyle = '#fff0c0';
  ctx.lineWidth = 2;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
  ctx.stroke();
  ctx.fillStyle = '#3a2408';
  ctx.font = '700 27px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 10);
  ctx.restore();
}

function dimView(ctx, alpha = 0.72) {
  ctx.fillStyle = `rgba(5,7,18,${alpha})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function overlayCard(ctx, w, h) {
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(16,19,38,0.94)';
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,207,94,0.65)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 20);
  ctx.stroke();
  return { x, y };
}

/** Title screen over the dimmed first maze. */
export function drawTitle(ctx, game, now) {
  dimView(ctx, 0.66);
  const { y } = overlayCard(ctx, 720, 620);
  ctx.textAlign = 'center';
  drawKey(ctx, VIEW_W / 2, y + 74, 1.15, now);
  ctx.fillStyle = '#ffe29a';
  ctx.font = '700 58px Georgia, serif';
  ctx.fillText('EMBERWICK', VIEW_W / 2, y + 152);
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '700 44px Georgia, serif';
  ctx.fillText('L A B Y R I N T H', VIEW_W / 2, y + 204);
  ctx.fillStyle = '#c9d1f2';
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText('A lantern, a map that draws itself, and a door that wants its keys.', VIEW_W / 2, y + 240);

  ctx.fillStyle = '#e8e2cf';
  ctx.font = '19px Georgia, serif';
  const how = [
    'Explore by lantern light — your map fills in as you go.',
    'Grab every Ember Key hidden in the dead ends to unlock the EXIT.',
    'Sprint with Shift, drop chalk marks with a click, dodge the mud.',
    'Every run is timed and counted. Beat your best, level after level.',
  ];
  how.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 288 + i * 31));

  ctx.fillStyle = '#9aa5cc';
  ctx.font = '16px Georgia, serif';
  ctx.fillText('WASD / arrows move · Shift sprint · Click = chalk · P pause · R restart', VIEW_W / 2, y + 440);
  drawButton(ctx, START_BUTTON, '▶  START  LEVEL 1', now, game.hoverButton === 'start');
}

export function drawPause(ctx, game, now) {
  dimView(ctx, 0.62);
  const { y } = overlayCard(ctx, 520, 330);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe29a';
  ctx.font = '700 46px Georgia, serif';
  ctx.fillText('PAUSED', VIEW_W / 2, y + 84);
  ctx.fillStyle = '#c9d1f2';
  ctx.font = '19px Georgia, serif';
  ctx.fillText(`Level ${game.level} · ${formatTime(game.elapsed)} · ${game.moves} moves`, VIEW_W / 2, y + 128);
  ctx.fillText('The lantern waits. So does the maze.', VIEW_W / 2, y + 160);
  drawButton(ctx, RESUME_BUTTON, 'RESUME', now, game.hoverButton === 'resume');
  ctx.fillStyle = '#9aa5cc';
  ctx.font = '15px Georgia, serif';
  ctx.fillText('or press P / Esc', VIEW_W / 2, y + 300);
}

export function drawHelp(ctx) {
  dimView(ctx, 0.7);
  const { y } = overlayCard(ctx, 680, 560);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe29a';
  ctx.font = '700 40px Georgia, serif';
  ctx.fillText('HOW TO PLAY', VIEW_W / 2, y + 66);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8e2cf';
  ctx.font = '19px Georgia, serif';
  const lines = [
    ['Move', 'WASD or arrow keys'],
    ['Sprint', 'Hold Shift (watch the stamina bar)'],
    ['Chalk mark', 'Click a tile, or press Space — breadcrumbs'],
    ['Ember Keys', 'Hidden in dead ends; all of them unlock the EXIT'],
    ['Lantern oil', 'Blue flasks widen your light for a while'],
    ['Mud', 'Dark puddles slow you right down — route around'],
    ['Map', 'Fills in as you explore; gold diamond is the exit'],
    ['Compass', 'The gold arrow always points at the exit'],
    ['Pause / Restart', 'P or Esc / R'],
  ];
  lines.forEach(([head, body], i) => {
    ctx.fillStyle = '#ffcf5e';
    ctx.font = '700 19px Georgia, serif';
    ctx.fillText(head, VIEW_W / 2 - 300, y + 122 + i * 40);
    ctx.fillStyle = '#e8e2cf';
    ctx.font = '19px Georgia, serif';
    ctx.fillText(body, VIEW_W / 2 - 92, y + 122 + i * 40);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9aa5cc';
  ctx.font = '16px Georgia, serif';
  ctx.fillText('Press H or click anywhere to return', VIEW_W / 2, y + 522);
}

function drawStar(ctx, x, y, r, filled) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.46;
    const px = x + Math.cos(angle) * rad;
    const py = y + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? '#ffcf5e' : 'rgba(150,160,210,0.25)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#fff0c0' : 'rgba(150,160,210,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** Level-complete card: time, moves, score and 1–3 stars. */
export function drawLevelComplete(ctx, game, now) {
  dimView(ctx, 0.55);
  const { y } = overlayCard(ctx, 620, 520);
  const result = game.lastResult;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe29a';
  ctx.font = '700 48px Georgia, serif';
  ctx.fillText(`LEVEL ${result.level} COMPLETE!`, VIEW_W / 2, y + 76);
  for (let i = 0; i < 3; i++) {
    const pop = 1 + Math.max(0, Math.sin(now / 300 - i * 0.7)) * 0.08;
    drawStar(ctx, VIEW_W / 2 - 86 + i * 86, y + 140, 40 * pop, i < result.stars);
  }
  ctx.fillStyle = '#e8e2cf';
  ctx.font = '22px Georgia, serif';
  const rows = [
    ['Time', formatTime(result.time)],
    ['Moves', String(result.moves)],
    ['Map explored', `${result.exploredPercent}%`],
    ['Score', String(result.score)],
  ];
  rows.forEach(([label, value], i) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9aa5cc';
    ctx.fillText(label, VIEW_W / 2 - 170, y + 216 + i * 42);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f4ecd8';
    ctx.font = '700 24px Georgia, serif';
    ctx.fillText(value, VIEW_W / 2 + 170, y + 216 + i * 42);
    ctx.font = '22px Georgia, serif';
  });
  ctx.textAlign = 'center';
  if (result.newBest) {
    ctx.fillStyle = '#2ec4b6';
    ctx.font = '700 19px Georgia, serif';
    ctx.fillText('★ New best time for this level! ★', VIEW_W / 2, y + 392);
  }
  drawButton(ctx, NEXT_BUTTON, `NEXT LEVEL ${result.level + 1}  ▶`, now, game.hoverButton === 'next');
  ctx.fillStyle = '#9aa5cc';
  ctx.font = '15px Georgia, serif';
  ctx.fillText('or press Enter', VIEW_W / 2, y + 492);
}

/** Short-lived message ribbon at the top of the game view. */
export function drawToast(ctx, game) {
  if (!game.toast || game.toast.until < performance.now()) return;
  ctx.font = '700 21px Georgia, serif';
  const w = ctx.measureText(game.toast.text).width + 44;
  const x = (VIEW_W - w) / 2;
  ctx.fillStyle = 'rgba(10,12,26,0.88)';
  roundRect(ctx, x, 18, w, 42, 12);
  ctx.fill();
  ctx.strokeStyle = game.toast.color || '#ffcf5e';
  ctx.lineWidth = 1.8;
  roundRect(ctx, x, 18, w, 42, 12);
  ctx.stroke();
  ctx.fillStyle = '#f4ecd8';
  ctx.textAlign = 'center';
  ctx.fillText(game.toast.text, VIEW_W / 2, 47);
}
