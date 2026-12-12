// maze-gen.js — procedural maze generation for Emberwick Labyrinth.
//
// A maze is carved on a grid of cells with the recursive-backtracker algorithm,
// then expanded to a tile grid (walls become solid tiles) that movement, collision
// and rendering all share. Higher levels braid some dead ends into loops, so a
// wrong turn can sometimes be escaped without backtracking the whole way.

/** Deterministic seeded RNG (mulberry32): same seed, same maze, every run. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Small stable hash of a tile coordinate, for per-tile visual variation. */
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

/**
 * Carve a perfect maze over cols x rows cells with an iterative recursive
 * backtracker. Returns cells with wall flags, plus the dead-end cells.
 */
export function carvePassages(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  const stack = [at(0, rows - 1)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(current.x + d.dx, current.y + d.dy) }))
      .filter((o) => o.next && !o.next.visited);
    if (options.length === 0) { stack.pop(); continue; }
    const { d, next } = options[Math.floor(rng() * options.length)];
    current.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  return cells;
}

/** Knock down one wall of a fraction of dead ends, creating loops (braiding). */
export function braidDeadEnds(cells, cols, rows, rng, fraction) {
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  for (const cell of cells) {
    const open = DIRS.filter((d) => !cell.walls[d.wall]);
    if (open.length !== 1 || rng() > fraction) continue;
    const closed = DIRS.filter((d) => cell.walls[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    if (closed.length === 0) continue;
    const d = closed[Math.floor(rng() * closed.length)];
    cell.walls[d.wall] = false;
    at(cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
  }
}

/** Expand cells to a tile grid: 1 = solid wall tile, 0 = open floor tile. */
export function expandToTiles(cells, cols, rows) {
  const tileCols = cols * 2 + 1;
  const tileRows = rows * 2 + 1;
  const tiles = new Uint8Array(tileCols * tileRows).fill(1);
  const carve = (tx, ty) => { tiles[ty * tileCols + tx] = 0; };
  for (const cell of cells) {
    const tx = cell.x * 2 + 1;
    const ty = cell.y * 2 + 1;
    carve(tx, ty);
    if (!cell.walls.n) carve(tx, ty - 1);
    if (!cell.walls.s) carve(tx, ty + 1);
    if (!cell.walls.w) carve(tx - 1, ty);
    if (!cell.walls.e) carve(tx + 1, ty);
  }
  return { tiles, tileCols, tileRows };
}

/** Breadth-first distances over floor tiles from (sx, sy); -1 where unreachable. */
export function bfsDistances(tiles, tileCols, tileRows, sx, sy) {
  const dist = new Int32Array(tileCols * tileRows).fill(-1);
  const queue = [sy * tileCols + sx];
  dist[sy * tileCols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % tileCols;
    const cy = (cur / tileCols) | 0;
    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= tileCols || ny >= tileRows) continue;
      const ni = ny * tileCols + nx;
      if (tiles[ni] === 1 || dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

/** Shortest floor path from (sx, sy) to (tx, ty) as a list of tiles, or []. */
export function bfsPath(tiles, tileCols, tileRows, sx, sy, tx, ty) {
  const prev = new Int32Array(tileCols * tileRows).fill(-2);
  const queue = [sy * tileCols + sx];
  prev[sy * tileCols + sx] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur === ty * tileCols + tx) break;
    const cx = cur % tileCols;
    const cy = (cur / tileCols) | 0;
    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= tileCols || ny >= tileRows) continue;
      const ni = ny * tileCols + nx;
      if (tiles[ni] === 1 || prev[ni] !== -2) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  const path = [];
  let cur = ty * tileCols + tx;
  if (prev[cur] === -2) return path;
  while (cur !== -1) {
    path.push({ x: cur % tileCols, y: (cur / tileCols) | 0 });
    cur = prev[cur];
  }
  return path.reverse();
}

/**
 * Generate a full level: maze, start, exit (the farthest cell from the start),
 * Ember Keys hidden in far dead ends, lantern-oil flasks, mud traps and wall
 * torches. Everything is placed from the level seed, so a level is reproducible.
 */
export function generateMaze({ cols, rows, seed, braid, keyCount }) {
  const rng = makeRng(seed);
  const cells = carvePassages(cols, rows, rng);
  if (braid > 0) braidDeadEnds(cells, cols, rows, rng, braid);
  const { tiles, tileCols, tileRows } = expandToTiles(cells, cols, rows);
  const isFloor = (tx, ty) => tx >= 0 && ty >= 0 && tx < tileCols && ty < tileRows && tiles[ty * tileCols + tx] === 0;

  const start = { x: 1, y: tileRows - 2 };
  const distFromStart = bfsDistances(tiles, tileCols, tileRows, start.x, start.y);

  // Exit: the reachable cell centre farthest from the start — worth the walk.
  let exit = { x: tileCols - 2, y: 1 };
  let bestDist = -1;
  for (const cell of cells) {
    const tx = cell.x * 2 + 1;
    const ty = cell.y * 2 + 1;
    const d = distFromStart[ty * tileCols + tx];
    if (d > bestDist) { bestDist = d; exit = { x: tx, y: ty }; }
  }

  const used = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]);
  const claim = (tx, ty) => { used.add(`${tx},${ty}`); };
  const free = (tx, ty) => isFloor(tx, ty) && !used.has(`${tx},${ty}`);

  // Keys live in dead ends far from the start and spread away from each other,
  // so finding one always means committing to a wrong-looking branch.
  const deadEnds = cells
    .filter((c) => DIRS.filter((d) => !c.walls[d.wall]).length === 1)
    .map((c) => ({ x: c.x * 2 + 1, y: c.y * 2 + 1 }))
    .filter((t) => free(t.x, t.y))
    .sort((a, b) => distFromStart[b.y * tileCols + b.x] - distFromStart[a.y * tileCols + a.x]);
  const keys = [];
  for (const spot of deadEnds) {
    if (keys.length >= keyCount) break;
    if (distFromStart[spot.y * tileCols + spot.x] < bestDist * 0.35) continue;
    if (keys.some((k) => Math.abs(k.x - spot.x) + Math.abs(k.y - spot.y) < Math.max(cols, rows))) continue;
    keys.push({ x: spot.x, y: spot.y, taken: false, seen: false });
    claim(spot.x, spot.y);
  }
  // Fallback if braiding ate the dead ends: farthest free floor tiles.
  while (keys.length < keyCount) {
    let spot = null;
    let spotDist = -1;
    for (let ty = 1; ty < tileRows; ty += 2) {
      for (let tx = 1; tx < tileCols; tx += 2) {
        if (!free(tx, ty)) continue;
        const d = distFromStart[ty * tileCols + tx];
        if (d > spotDist) { spotDist = d; spot = { x: tx, y: ty }; }
      }
    }
    if (!spot) break;
    keys.push({ x: spot.x, y: spot.y, taken: false, seen: false });
    claim(spot.x, spot.y);
  }

  // Lantern oil: two flasks on ordinary floor, away from the start.
  const oils = [];
  for (let tries = 0; tries < 400 && oils.length < 2; tries++) {
    const tx = 1 + Math.floor(rng() * (tileCols - 2));
    const ty = 1 + Math.floor(rng() * (tileRows - 2));
    if (free(tx, ty) && distFromStart[ty * tileCols + tx] > 8) {
      oils.push({ x: tx, y: ty, taken: false });
      claim(tx, ty);
    }
  }

  // Mud traps: slick tiles that slow you down — the cost of a careless route.
  const mud = new Set();
  const mudTarget = Math.round(cols * rows * 0.045);
  for (let tries = 0; tries < 900 && mud.size < mudTarget; tries++) {
    const tx = 1 + Math.floor(rng() * (tileCols - 2));
    const ty = 1 + Math.floor(rng() * (tileRows - 2));
    if (free(tx, ty) && distFromStart[ty * tileCols + tx] > 5) {
      mud.add(`${tx},${ty}`);
      claim(tx, ty);
    }
  }

  // Torches: wall tiles facing a corridor, spaced out, purely for light and mood.
  const torches = [];
  for (let ty = 1; ty < tileRows - 1; ty++) {
    for (let tx = 1; tx < tileCols - 1; tx++) {
      if (tiles[ty * tileCols + tx] !== 1) continue;
      if (!isFloor(tx, ty + 1) && !isFloor(tx, ty - 1)) continue;
      if (tileHash(tx, ty, seed) < 0.86) continue;
      if (torches.some((t) => Math.abs(t.x - tx) + Math.abs(t.y - ty) < 5)) continue;
      torches.push({ x: tx, y: ty, phase: rng() * Math.PI * 2 });
    }
  }

  let floorCount = 0;
  for (const t of tiles) if (t === 0) floorCount++;

  return {
    cols, rows, seed, tiles, tileCols, tileRows, isFloor,
    start, exit, keys, oils, mud, torches, floorCount,
    exitDistance: bestDist,
  };
}

/** Level table: mazes grow, keys multiply, loops appear as you descend. */
export function levelConfig(level) {
  const table = [
    { cols: 9, rows: 7, keys: 1, braid: 0 },
    { cols: 12, rows: 9, keys: 2, braid: 0 },
    { cols: 15, rows: 11, keys: 2, braid: 0.12 },
    { cols: 18, rows: 13, keys: 3, braid: 0.18 },
    { cols: 21, rows: 15, keys: 3, braid: 0.24 },
  ];
  if (level <= table.length) return { ...table[level - 1], seed: 1200 + level * 7919 };
  const extra = level - table.length;
  return {
    cols: 21 + extra * 3, rows: 15 + extra * 2, keys: 3,
    braid: Math.min(0.35, 0.24 + extra * 0.03), seed: 1200 + level * 7919,
  };
}
