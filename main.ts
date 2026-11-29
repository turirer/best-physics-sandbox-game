// Tumblelab hand-in program (Node 22, standard library only).
//
// The game is the game/ folder beside this file: plain static files a
// desktop browser loads offline (game/index.html plus its ES modules,
// no library, no network request). This program copies game/ and
// screenshots/ to the output directory and writes dossier.json there
// with the vendored make.fun library, which is the summary the judge
// reads. Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in
// for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps, mirrored so a refusal here names the same limits
// the grader would: at most 4 screenshots of 256 KiB, at most 993
// files and directories under game/ totalling 48 MiB, paths up to
// 1,000 bytes, and a 160 KiB dossier text.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Pre-flight: the gate refuses more than 4 screenshots, and a stale
// starter image left in the folder counts toward that cap. Say what
// is about to be handed in, so a local run shows it before submit.
const shotNames = readdirSync(join(here, 'screenshots'))
  .filter((n) => !n.startsWith('.'))
  .sort();
console.log(`handing in ${shotNames.length} screenshot(s): ${shotNames.join(', ')}`);

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'));
  console.log(`dossier.json written to ${join(out, 'dossier.json')} (${Buffer.byteLength(dossier)} bytes, ${shots.length} screenshots)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
