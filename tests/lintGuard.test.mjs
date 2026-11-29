// Garde-fou ESLint (scripts/lint-guard-lib.mjs) : comparaison avec la base, par fichier et par règle.
import test from "node:test";
import assert from "node:assert/strict";
import { relPath, tally, total, compare, locate } from "../scripts/lint-guard-lib.mjs";

const ROOT = "/repo";
const res = (file, ...rules) => ({ filePath: `${ROOT}/${file}`, messages: rules.map((r, i) => (r === "FATAL" ? { fatal: true, line: i + 1, message: "Parsing error" } : { ruleId: r, line: 10 + i, message: `problème ${r}` })) });

test("chemins : relatifs au dépôt, avec des « / », même venus de Windows", () => {
  assert.equal(relPath("C:\\Users\\brice\\animood\\src\\App.jsx", "C:\\Users\\brice\\animood"), "src/App.jsx");
  assert.equal(relPath("/repo/src/App.jsx", "/repo/"), "src/App.jsx");
  assert.equal(relPath("/ailleurs/x.js", "/repo"), "/ailleurs/x.js");
});

test("décompte : par fichier et par règle, les fichiers propres sont omis, une erreur de syntaxe compte", () => {
  const t = tally([res("src/a.jsx", "no-unused-vars", "no-unused-vars", "react-hooks/exhaustive-deps"), res("src/b.jsx"), res("src/c.js", "FATAL")], ROOT);
  assert.deepEqual(t, { "src/a.jsx": { "no-unused-vars": 2, "react-hooks/exhaustive-deps": 1 }, "src/c.js": { "(erreur de syntaxe)": 1 } });
  assert.equal(total(t), 4);
});

test("aucun changement, ou moins de problèmes : rien d'ajouté (et les progrès sont listés)", () => {
  const base = { "src/a.jsx": { "no-unused-vars": 2 }, "src/b.jsx": { "no-empty": 1 } };
  assert.deepEqual(compare(base, base), { added: [], removed: [] });
  const better = compare(base, { "src/a.jsx": { "no-unused-vars": 1 } });
  assert.deepEqual(better.added, []);
  assert.deepEqual(better.removed.map((r) => `${r.file}:${r.rule}:${r.was}>${r.now}`), ["src/a.jsx:no-unused-vars:2>1", "src/b.jsx:no-empty:1>0"]);
});

test("un problème de plus, dans un fichier connu, dans un nouveau fichier, ou d'une nouvelle règle : détecté", () => {
  const base = { "src/a.jsx": { "no-unused-vars": 2 } };
  const now = { "src/a.jsx": { "no-unused-vars": 3, "no-empty": 1 }, "src/new.jsx": { "react-hooks/purity": 1 } };
  assert.deepEqual(compare(base, now).added.map((a) => `${a.file}:${a.rule}:${a.was}>${a.now}`),
    ["src/a.jsx:no-empty:0>1", "src/a.jsx:no-unused-vars:2>3", "src/new.jsx:react-hooks/purity:0>1"]);
});

test("décaler du code (autres numéros de ligne) ne change rien : on compte les problèmes, pas leurs lignes", () => {
  const before = tally([res("src/a.jsx", "no-unused-vars")], ROOT);
  const after = tally([{ filePath: `${ROOT}/src/a.jsx`, messages: [{ ruleId: "no-unused-vars", line: 999, message: "x" }] }], ROOT);
  assert.deepEqual(compare(before, after), { added: [], removed: [] });
});

test("localiser : « fichier:ligne règle — message » pour montrer où regarder", () => {
  const r = [res("src/a.jsx", "no-empty", "no-unused-vars", "no-unused-vars")];
  assert.deepEqual(locate(r, ROOT, "src/a.jsx", "no-unused-vars"), ["src/a.jsx:11 no-unused-vars — problème no-unused-vars", "src/a.jsx:12 no-unused-vars — problème no-unused-vars"]);
  assert.deepEqual(locate(r, ROOT, "src/autre.jsx", "no-empty"), []);
});
