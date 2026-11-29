// Logique pure du garde-fou ESLint (scripts/lint-guard.mjs), testée dans tests/lintGuard.test.mjs.
//
// Le dépôt a des problèmes ESLint « historiques » (eslint-baseline.json). Plutôt que d'exiger de tout corriger d'un coup, le garde-fou
// compare, FICHIER PAR FICHIER et RÈGLE PAR RÈGLE, le nombre de problèmes avec cette base : en ajouter fait échouer le contrôle, en
// retirer est une bonne nouvelle (à enregistrer avec --update pour que ça ne puisse plus revenir en arrière).
// On compte par règle et non par ligne : décaler du code d'un cran ne doit pas faire échouer le contrôle.

/** Chemin relatif au dépôt, avec des « / » (comme sous Linux, sur GitHub) même depuis Windows. */
export function relPath(file, root) {
  const f = String(file).replace(/\\/g, "/");
  const r = String(root).replace(/\\/g, "/").replace(/\/$/, "");
  return f.startsWith(r + "/") ? f.slice(r.length + 1) : f;
}

/** Résultat « eslint -f json » → { "src/App.jsx": { "react-hooks/exhaustive-deps": 2, … }, … } (les fichiers sans problème sont omis). */
export function tally(results, root) {
  const out = {};
  for (const r of results || []) {
    const file = relPath(r.filePath, root);
    for (const m of r.messages || []) {
      const rule = m.ruleId || (m.fatal ? "(erreur de syntaxe)" : "(sans règle)");
      out[file] ||= {};
      out[file][rule] = (out[file][rule] || 0) + 1;
    }
  }
  return out;
}

export const total = (counts) => Object.values(counts).reduce((n, rules) => n + Object.values(rules).reduce((a, b) => a + b, 0), 0);

/** Différences entre la base et l'état actuel : { added: [{file, rule, was, now}], removed: [...] }. */
export function compare(baseline, current) {
  const added = [], removed = [];
  const files = new Set([...Object.keys(baseline), ...Object.keys(current)]);
  for (const file of [...files].sort()) {
    const was = baseline[file] || {}, now = current[file] || {};
    for (const rule of [...new Set([...Object.keys(was), ...Object.keys(now)])].sort()) {
      const a = was[rule] || 0, b = now[rule] || 0;
      if (b > a) added.push({ file, rule, was: a, now: b });
      else if (b < a) removed.push({ file, rule, was: a, now: b });
    }
  }
  return { added, removed };
}

/** Lignes « fichier:ligne règle — message » des problèmes d'une règle dans un fichier (pour montrer OÙ regarder). */
export function locate(results, root, file, rule) {
  const out = [];
  for (const r of results || []) {
    if (relPath(r.filePath, root) !== file) continue;
    for (const m of r.messages || []) {
      if ((m.ruleId || (m.fatal ? "(erreur de syntaxe)" : "(sans règle)")) === rule) out.push(`${file}:${m.line} ${rule} — ${m.message}`);
    }
  }
  return out;
}
