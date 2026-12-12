// Emberwick Labyrinth — a lantern-lit maze game (Node 22, standard library only).
//
// The game itself is the game/ folder beside this file: plain static files a desktop
// browser loads offline (game/index.html plus its ES modules, no library, no network).
// This program hands the entry in: it copies game/ and screenshots/ to the output
// directory and writes dossier.json there with the vendored make.fun library, so the
// judge reads exactly the sources and screenshots that ship.
//
// In the grader's container the output is /output. Locally, MAKEFUN_OUTPUT_DIR
// stands in for it:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally by serving game/ with any static file server and opening index.html.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: text_max_bytes shapes the dossier text; the rest refuse an
// entry the scorer would refuse (over 4 screenshots or one over 256 KiB, an
// oversized game tree, or a game path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`main.ts: wrote dossier.json (${dossier.length} bytes) with game/ and screenshots/ in ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; name it and fail, so a local run
  // shows exactly which cap or rule the entry breaks before it is submitted.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
