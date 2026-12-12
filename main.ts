// main.ts — hand-in program for Ember & Ink (make.fun roguelike deckbuilder).
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json with the kit's vendored buildDossier,
// exactly as the grader rebuilds it. Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The contest's dossier caps: 160 KiB of source text, at most 4 screenshots
// of at most 256 KiB each, game/ within 993 entries and 48 MiB.
const CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function handIn(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoDir, "game"), join(outputDir, "game"), { recursive: true });
  cpSync(join(repoDir, "screenshots"), join(outputDir, "screenshots"), { recursive: true });
  const dossier = buildDossier(outputDir, CAPS);
  writeFileSync(join(outputDir, "dossier.json"), dossier);
  console.log(`Ember & Ink handed in: game/, screenshots/ and dossier.json (${dossier.length} bytes) in ${outputDir}`);
}

handIn();
