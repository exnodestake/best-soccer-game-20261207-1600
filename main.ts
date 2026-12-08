/* Derby at Dusk — hand-in program.
   Copies game/ and screenshots/ from this repository to the output directory
   and writes dossier.json with buildDossier from vendor/makefun-game.ts.
   The output directory itself is never removed, only its contents, so the
   program works when /output is a mount the grader owns. */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = import.meta.dirname;
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function clearContents(dir) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    return;
  }
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function countFiles(dir) {
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) n += countFiles(join(dir, entry.name));
    else n += 1;
  }
  return n;
}

function main() {
  clearContents(outDir);
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  const gameFiles = countFiles(join(outDir, 'game'));
  const shots = readdirSync(join(outDir, 'screenshots')).length;
  console.log('derby-at-dusk: ' + gameFiles + ' game files, ' + shots + ' screenshots, dossier ' + dossier.length + ' bytes -> ' + outDir);
}

main();
