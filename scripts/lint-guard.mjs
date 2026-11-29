// Garde-fou ESLint : échoue si on AJOUTE des problèmes par rapport à eslint-baseline.json (voir scripts/lint-guard-lib.mjs).
//   npm run lint:check       vérifie (code de sortie 1 s'il y a du nouveau) : c'est ce que lance le contrôle automatique GitHub
//   npm run lint:baseline    réécrit la base : à faire après avoir CORRIGÉ des problèmes (pour qu'ils ne reviennent pas), jamais pour cacher du nouveau
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tally, total, compare, locate } from "./lint-guard-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const baselineFile = path.join(root, "eslint-baseline.json");
const update = process.argv.includes("--update");

// ESLint est lancé avec le même Node, sans passer par « npx » : fonctionne pareil sous Windows, Linux et sur GitHub
const eslintBin = path.join(root, "node_modules", "eslint", "bin", "eslint.js");
if (!fs.existsSync(eslintBin)) { console.error("ESLint n'est pas installé : lance « npm install » (ou « npm ci ») d'abord."); process.exit(2); }
const run = spawnSync(process.execPath, [eslintBin, ".", "-f", "json"], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
let results;
try { results = JSON.parse(run.stdout); }
catch { console.error("ESLint n'a pas rendu de résultat lisible :\n" + (run.stderr || run.stdout || "").slice(0, 2000)); process.exit(2); }

const current = tally(results, root);
const n = total(current);

if (update) {
  const sorted = Object.fromEntries(Object.keys(current).sort().map((f) => [f, Object.fromEntries(Object.entries(current[f]).sort())]));
  fs.writeFileSync(baselineFile, JSON.stringify(sorted, null, 2) + "\n");
  console.log(`Base réécrite : ${n} problème(s) dans ${Object.keys(sorted).length} fichier(s) → eslint-baseline.json`);
  process.exit(0);
}

let baseline = {};
try { baseline = JSON.parse(fs.readFileSync(baselineFile, "utf8")); }
catch { console.error("eslint-baseline.json introuvable ou illisible : lance « npm run lint:baseline » pour le créer."); process.exit(2); }

const { added, removed } = compare(baseline, current);
if (added.length) {
  console.error(`\n✖ ${added.length} règle(s) avec PLUS de problèmes qu'avant (${n} au total, base : ${total(baseline)}) :\n`);
  for (const a of added) {
    console.error(`  ${a.file} · ${a.rule} : ${a.was} → ${a.now}`);
    for (const l of locate(results, root, a.file, a.rule).slice(0, 8)) console.error(`      ${l}`);
  }
  console.error("\nCorrige-les (npx eslint <fichier>). Ne réécris la base qu'après avoir corrigé, jamais pour cacher du nouveau.");
  process.exit(1);
}
console.log(`✔ Aucun nouveau problème ESLint (${n} au total, base : ${total(baseline)}).`);
if (removed.length) console.log(`  ${removed.length} règle(s) en amélioration : lance « npm run lint:baseline » pour l'enregistrer (le total ne pourra plus remonter).`);
