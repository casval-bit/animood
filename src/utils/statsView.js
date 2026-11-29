// ─── Onglet « Stats » du profil : les calculs de l'affichage (purs, testés) ───────────────────────────────────────────────────────────
// ProfileView lit les données (statsData) ; views/ProfileStats.jsx les affiche ; ici, ce qu'on en tire : faits sur les notes, parts d'une liste,
// verdict face à la communauté, classements, meilleure année, nombres et pourcentages écrits à la française ou à l'anglaise.

const num = (x) => { const n = Number(x); return Number.isFinite(n) ? n : 0; };

/** Nombre avec séparateur de milliers de la langue (« 1 234 » / « 1,234 »), `digits` décimales fixes. */
export function formatNumber(value, lang = "fr", digits = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString(lang === "en" ? "en-US" : "fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Pourcentage entier d'une part (0 à 1) : « 62 % » en français (espace insécable), « 62% » en anglais. */
export function formatPercent(ratio, lang = "fr") {
  const p = Math.round(Math.max(0, Math.min(1, num(ratio))) * 100);
  return lang === "en" ? `${p}%` : `${p}\u00a0%`;
}

/** Faits sur les notes (1 à 10) : répartition, nombre, moyenne, médiane, note la plus donnée (à égalité, la plus haute), parts de notes ≥ 8 et ≤ 5. */
export function ratingFacts(ratings) {
  const scores = Object.values(ratings || {}).map((r) => Math.round(num(r?.score))).filter((s) => s >= 1 && s <= 10);
  const counts = Array(10).fill(0);
  for (const s of scores) counts[s - 1]++;
  const n = scores.length;
  const sorted = [...scores].sort((a, b) => a - b);
  let mode = null;
  counts.forEach((c, i) => { if (c > 0 && (mode == null || c >= counts[mode - 1])) mode = i + 1; });
  return {
    counts, n,
    mean: n ? scores.reduce((a, b) => a + b, 0) / n : null,
    median: n ? (n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2) : null,
    mode,
    high: n ? scores.filter((s) => s >= 8).length / n : 0,
    low: n ? scores.filter((s) => s <= 5).length / n : 0,
  };
}

/**
 * Parts d'un total pour une liste { key, label, value, color } : les valeurs nulles sont écartées, `ratio` = part du total (0 à 1),
 * `pct` = la même en pourcentage entier. `sort` : du plus grand au plus petit (par défaut l'ordre donné).
 */
export function sharesOf(items, { sort = false } = {}) {
  const rows = (items || []).filter((x) => x && num(x.value) > 0);
  const total = rows.reduce((a, x) => a + num(x.value), 0);
  const out = rows.map((x) => ({ ...x, value: num(x.value), ratio: total ? num(x.value) / total : 0, pct: total ? Math.round((num(x.value) / total) * 100) : 0 }));
  return sort ? out.sort((a, b) => b.value - a.value) : out;
}

/**
 * Classement de { name, count, avg } : `sort` « count » = les plus vus, « avg » = les mieux notés (à égalité : les plus vus d'abord, puis l'ordre alphabétique).
 * Chaque entrée reçoit son `rank` (1, 2…) et `ratio` : sa longueur de barre (0 à 1) par rapport à la première.
 */
export function rankRows(items, { sort = "count", limit = 8 } = {}) {
  const key = (x) => (sort === "avg" ? Number.parseFloat(x.avg) || 0 : num(x.count));
  const rows = (items || []).filter((x) => x && x.name).sort((a, b) => key(b) - key(a) || num(b.count) - num(a.count) || String(a.name).localeCompare(String(b.name)));
  const top = rows.slice(0, Math.max(0, limit));
  const max = Math.max(0, ...top.map(key)) || 1;
  return top.map((x, i) => ({ ...x, rank: i + 1, ratio: key(x) / max }));
}

/** Écart moyen avec la communauté (ta note − score MAL, en points) : le sens (« same » sous 0,15 point, « higher », « lower ») et l'ampleur (0 à 3). */
export function communityVerdict(delta) {
  if (delta == null || !Number.isFinite(Number(delta))) return null;
  const d = Number(delta), abs = Math.abs(d);
  const tone = abs < 0.15 ? "same" : d > 0 ? "higher" : "lower";
  return { tone, strength: tone === "same" ? 0 : abs < 0.5 ? 1 : abs < 1 ? 2 : 3, abs, sign: tone === "higher" ? "+" : tone === "lower" ? "−" : "" };
}

/** Ta meilleure année : la note moyenne la plus haute parmi les années où tu as noté au moins 2 animés (sinon aucune). */
export function bestYear(yearCurve) {
  return (yearCurve || []).reduce((best, d) => (d && d.count >= 2 && d.avg > (best?.avg ?? 0) ? d : best), null);
}

/** Ta façon de noter : « generous » (au moins 60 % de notes ≥ 8), « strict » (au moins 35 % de notes ≤ 5), sinon « balanced » ; aucune tendance sous 5 notes. */
export function ratingStyle(facts) {
  if (!facts || facts.n < 5) return null;
  if (facts.high >= 0.6) return "generous";
  if (facts.low >= 0.35) return "strict";
  return "balanced";
}

/** Années à écrire sous le graphique : les multiples du pas (1, 2, 5 ou 10 ans selon la durée couverte) compris entre la première et la dernière année. */
export function yearTicks(minX, maxX) {
  const span = maxX - minX;
  const step = span <= 8 ? 1 : span <= 20 ? 2 : span <= 40 ? 5 : 10;
  const out = [];
  for (let y = Math.ceil(minX / step) * step; y <= maxX; y += step) out.push(y);
  return out;
}

/**
 * Le graphique « note moyenne par année de sortie » : bornes de l'axe des notes (entiers, au moins 2 de plus que le plus bas), lignes de repère,
 * et position de chaque point en % de la largeur (x) et de la hauteur (y, 0 = haut). Aucun résultat sous 2 années.
 */
export function yearScale(data) {
  const pts = (data || []).filter((d) => d && Number.isFinite(d.year) && Number.isFinite(d.avg)).sort((a, b) => a.year - b.year);
  if (pts.length < 2) return null;
  const minX = pts[0].year, maxX = pts[pts.length - 1].year;
  const avgs = pts.map((d) => d.avg);
  let lo = Math.max(1, Math.floor(Math.min(...avgs) - 0.5)), hi = Math.min(10, Math.ceil(Math.max(...avgs) + 0.5));
  if (hi - lo < 2) { lo = Math.max(1, hi - 2); hi = Math.min(10, lo + 2); }
  const PAD_X = 4, PAD_Y = 7;                                  // marge intérieure (%) : les points des extrémités ne sont pas coupés
  const x = (year) => PAD_X + (100 - 2 * PAD_X) * (maxX === minX ? 0.5 : (year - minX) / (maxX - minX));
  const y = (avg) => PAD_Y + (100 - 2 * PAD_Y) * (1 - (avg - lo) / (hi - lo));
  const lines = [];
  for (let v = lo; v <= hi; v++) lines.push({ value: v, y: y(v) });
  return {
    minX, maxX, lo, hi, lines,
    points: pts.map((d) => ({ ...d, x: x(d.year), y: y(d.avg) })),
    ticks: yearTicks(minX, maxX).map((year) => ({ year, x: x(year) })),
  };
}
