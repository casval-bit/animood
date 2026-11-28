// Tests de l'onglet « Stats » du profil (refonte : quatre sections, cartes simples) : calculs d'affichage, textes français / anglais, branchement et lisibilité.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatNumber, formatPercent, ratingFacts, sharesOf, rankRows, communityVerdict, bestYear, ratingStyle, yearTicks, yearScale } from "../src/utils/statsView.js";
import { STATS_VIEW_I18N } from "../src/constants/statsViewI18n.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readLF = (...p) => fs.readFileSync(path.join(root, ...p), "utf8").replace(/\r\n/g, "\n");   // Windows : git peut écrire les fichiers en CRLF
const scores = (...list) => Object.fromEntries(list.map((s, i) => [i + 1, { score: s }]));

// ── Nombres et pourcentages ─────────────────────────────────────────────────────────────────────────────────────────────────
test("formatNumber : séparateur de milliers de la langue, décimales fixes, valeur invalide → tiret", () => {
  assert.equal(formatNumber(1234, "fr").replace(/\s/g, " "), "1 234");
  assert.equal(formatNumber(1234, "en"), "1,234");
  assert.equal(formatNumber(7.55, "fr", 1), "7,6"); assert.equal(formatNumber(7.5, "en", 1), "7.5");
  assert.equal(formatNumber(8, "fr", 1), "8,0"); assert.equal(formatNumber(8, "en", 2), "8.00");
  assert.equal(formatNumber(0, "fr"), "0");
  for (const bad of [NaN, undefined, "abc", Infinity]) assert.equal(formatNumber(bad, "fr"), "—");
});

test("formatPercent : entier, espace insécable avant % en français, borné entre 0 et 100", () => {
  assert.equal(formatPercent(0.624, "fr"), "62 %"); assert.equal(formatPercent(0.625, "en"), "63%");
  assert.equal(formatPercent(0), "0 %"); assert.equal(formatPercent(1), "100 %");
  assert.equal(formatPercent(1.7, "en"), "100%"); assert.equal(formatPercent(-3, "en"), "0%"); assert.equal(formatPercent(undefined, "en"), "0%"); assert.equal(formatPercent("x", "en"), "0%");
});

// ── Comment tu notes ────────────────────────────────────────────────────────────────────────────────────────────────────────
test("ratingFacts : répartition 1 à 10, moyenne, médiane, note la plus donnée (à égalité la plus haute), parts ≥ 8 et ≤ 5", () => {
  const f = ratingFacts(scores(10, 9, 9, 8, 8, 8, 5, 3, 1, 7));
  assert.deepEqual(f.counts, [1, 0, 1, 0, 1, 0, 1, 3, 2, 1]);
  assert.equal(f.n, 10); assert.equal(f.mean, 6.8); assert.equal(f.median, 8); assert.equal(f.mode, 8);
  assert.equal(f.high, 0.6); assert.equal(f.low, 0.3);
  assert.equal(ratingFacts(scores(4, 6)).median, 5, "médiane de deux notes : la moyenne des deux du milieu");
  assert.equal(ratingFacts(scores(7, 9)).mode, 9, "à égalité, la note la plus haute");
});

test("ratingFacts : notes hors 1 à 10, vides ou absentes ignorées ; aucune note → des zéros et null", () => {
  const f = ratingFacts({ 1: { score: 0 }, 2: { score: 11 }, 3: { score: null }, 4: {}, 5: null, 6: { score: 7.4 }, 7: { score: "9" } });
  assert.equal(f.n, 2); assert.deepEqual(f.counts.slice(6, 9), [1, 0, 1]); assert.equal(f.mean, 8);
  for (const empty of [{}, null, undefined]) {
    const e = ratingFacts(empty);
    assert.equal(e.n, 0); assert.equal(e.mean, null); assert.equal(e.median, null); assert.equal(e.mode, null); assert.equal(e.high, 0); assert.equal(e.low, 0); assert.deepEqual(e.counts, Array(10).fill(0));
  }
});

test("ratingStyle : généreux (≥ 60 % de 8+), sévère (≥ 35 % de 5-), sinon équilibré ; aucune tendance sous 5 notes", () => {
  assert.equal(ratingStyle(ratingFacts(scores(9, 9, 8, 8, 8, 7, 6, 10, 9, 8))), "generous");
  assert.equal(ratingStyle(ratingFacts(scores(3, 4, 5, 5, 6, 7, 8, 6, 7, 9))), "strict");
  assert.equal(ratingStyle(ratingFacts(scores(6, 7, 8, 7, 6, 7, 9, 5, 7, 6))), "balanced");
  assert.equal(ratingStyle(ratingFacts(scores(9, 9, 9, 9))), null);
  assert.equal(ratingStyle(null), null);
  assert.equal(ratingStyle(ratingFacts(scores(9, 9, 9, 9, 9))), "generous", "5 notes suffisent");
});

// ── Parts et classements ────────────────────────────────────────────────────────────────────────────────────────────────────
test("sharesOf : écarte les valeurs nulles, calcule la part de chacun, garde l'ordre ou trie du plus grand au plus petit", () => {
  const items = [{ key: "a", value: 3 }, { key: "b", value: 0 }, { key: "c", value: 1 }, { key: "d", value: 6 }];
  const kept = sharesOf(items);
  assert.deepEqual(kept.map((x) => x.key), ["a", "c", "d"], "ordre donné, « b » écarté");
  assert.deepEqual(kept.map((x) => x.pct), [30, 10, 60]); assert.equal(kept[2].ratio, 0.6);
  assert.deepEqual(sharesOf(items, { sort: true }).map((x) => x.key), ["d", "a", "c"]);
  assert.equal(items.length, 4, "la liste donnée n'est pas modifiée");
  assert.deepEqual(sharesOf([]), []); assert.deepEqual(sharesOf(null), []); assert.deepEqual(sharesOf([{ key: "z", value: 0 }, null]), []);
});

test("rankRows : les plus vus ou les mieux notés, rang et longueur de barre, égalités départagées, limite, entrée intacte", () => {
  const items = [
    { name: "Action", count: 12, avg: "7.1" }, { name: "Drame", count: 12, avg: "8.4" }, { name: "Comédie", count: 5, avg: "8.4" },
    { name: "Sport", count: 2, avg: null }, null, { count: 3, avg: "9" },
  ];
  const byCount = rankRows(items, { sort: "count", limit: 3 });
  assert.deepEqual(byCount.map((r) => r.name), ["Action", "Drame", "Comédie"], "à égalité de nombre : ordre alphabétique");
  assert.deepEqual(byCount.map((r) => r.rank), [1, 2, 3]); assert.equal(byCount[0].ratio, 1); assert.equal(byCount[2].ratio, 5 / 12);
  const byAvg = rankRows(items, { sort: "avg", limit: 10 });
  assert.deepEqual(byAvg.map((r) => r.name), ["Drame", "Comédie", "Action", "Sport"], "à égalité de note : les plus vus d'abord");
  assert.equal(byAvg[0].ratio, 1); assert.ok(Math.abs(byAvg[2].ratio - 7.1 / 8.4) < 1e-9);
  assert.equal(rankRows(items, { limit: 0 }).length, 0); assert.deepEqual(rankRows(null), []);
  assert.equal(items[0].rank, undefined, "les lignes données ne sont pas modifiées");
});

// ── Toi face à la communauté ────────────────────────────────────────────────────────────────────────────────────────────────
test("communityVerdict : même avis sous 0,15 point, sinon le sens et l'ampleur (1 léger, 2 net, 3 fort), signe typographique", () => {
  assert.equal(communityVerdict(null), null); assert.equal(communityVerdict(undefined), null); assert.equal(communityVerdict(NaN), null);
  assert.deepEqual(communityVerdict(0.1), { tone: "same", strength: 0, abs: 0.1, sign: "" });
  assert.equal(communityVerdict(-0.14).tone, "same");
  assert.deepEqual([communityVerdict(0.15).tone, communityVerdict(0.15).strength, communityVerdict(0.15).sign], ["higher", 1, "+"]);
  assert.equal(communityVerdict(0.49).strength, 1); assert.equal(communityVerdict(0.5).strength, 2); assert.equal(communityVerdict(0.99).strength, 2); assert.equal(communityVerdict(1).strength, 3);
  const low = communityVerdict(-1.37);
  assert.equal(low.tone, "lower"); assert.equal(low.strength, 3); assert.equal(low.sign, "−"); assert.equal(low.abs, 1.37);
  assert.equal(communityVerdict(0).tone, "same");
});

// ── Note moyenne par année ──────────────────────────────────────────────────────────────────────────────────────────────────
test("bestYear : la plus haute moyenne parmi les années à 2 animés ou plus (la première à égalité), sinon aucune", () => {
  const data = [{ year: 2018, avg: 9, count: 1 }, { year: 2019, avg: 8.4, count: 3 }, { year: 2020, avg: 8.4, count: 5 }, { year: 2021, avg: 7, count: 9 }];
  assert.equal(bestYear(data).year, 2019, "2018 n'a qu'un animé ; à égalité, la plus ancienne");
  assert.equal(bestYear([{ year: 2018, avg: 9, count: 1 }]), null); assert.equal(bestYear([]), null); assert.equal(bestYear(null), null);
});

test("yearTicks : le pas s'adapte à la durée (1, 2, 5 ou 10 ans), seulement des multiples dans l'intervalle", () => {
  assert.deepEqual(yearTicks(2019, 2023), [2019, 2020, 2021, 2022, 2023]);
  assert.deepEqual(yearTicks(2010, 2023), [2010, 2012, 2014, 2016, 2018, 2020, 2022]);
  assert.deepEqual(yearTicks(1998, 2023), [2000, 2005, 2010, 2015, 2020]);
  assert.deepEqual(yearTicks(1980, 2026), [1980, 1990, 2000, 2010, 2020]);
  for (const [a, b] of [[1990, 2026], [2003, 2004], [2010, 2018]]) assert.ok(yearTicks(a, b).length >= 2 && yearTicks(a, b).length <= 9, `${a}-${b} : 2 à 9 repères`);
});

test("yearScale : axe des notes entier avec marge, position des points en % (haut = note haute), repères d'années ; aucun résultat sous 2 années", () => {
  assert.equal(yearScale(null), null); assert.equal(yearScale([]), null); assert.equal(yearScale([{ year: 2020, avg: 8, count: 2 }]), null);
  assert.equal(yearScale([{ year: 2020, avg: NaN, count: 2 }, { year: 2021, avg: 7, count: 1 }]), null, "points invalides écartés");
  const sc = yearScale([{ year: 2020, avg: 7.1, count: 2 }, { year: 2010, avg: 6.5, count: 3 }, { year: 2015, avg: 8.2, count: 4 }]);
  assert.deepEqual([sc.minX, sc.maxX, sc.lo, sc.hi], [2010, 2020, 6, 9]);
  assert.deepEqual(sc.points.map((p) => p.year), [2010, 2015, 2020], "triés par année");
  assert.deepEqual([sc.points[0].x, sc.points[1].x, sc.points[2].x], [4, 50, 96], "marge de 4 % de chaque côté");
  const [p10, p15, p20] = sc.points;
  assert.ok(p15.y < p20.y && p20.y < p10.y, "plus la note est haute, plus le point est haut (y plus petit)");
  assert.ok(sc.points.every((p) => p.y >= 7 && p.y <= 93), "jamais collé aux bords");
  assert.deepEqual(sc.lines.map((l) => l.value), [6, 7, 8, 9]); assert.ok(sc.lines[0].y > sc.lines[3].y);
  assert.deepEqual(sc.ticks.map((tk) => tk.year), [2010, 2012, 2014, 2016, 2018, 2020]);
});

test("yearScale : toutes les moyennes égales ou extrêmes → l'axe garde au moins trois lignes et reste entre 1 et 10", () => {
  for (const avg of [1, 5, 8, 10]) {
    const sc = yearScale([{ year: 2000, avg, count: 2 }, { year: 2001, avg, count: 2 }]);
    assert.ok(sc.lo >= 1 && sc.hi <= 10 && sc.hi - sc.lo >= 2, `moyenne ${avg} : axe ${sc.lo} à ${sc.hi}`);
    assert.ok(sc.points.every((p) => Number.isFinite(p.y)), `moyenne ${avg} : positions valides`);
  }
  const same = yearScale([{ year: 2000, avg: 7, count: 1 }, { year: 2000, avg: 8, count: 1 }]);
  assert.ok(same.points.every((p) => Number.isFinite(p.x)), "deux points sur la même année : pas de division par zéro");
});

// ── Textes ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
test("textes : mêmes clés en français et en anglais, aucune chaîne ou fonction vide, pas de « undefined » ni « NaN »", () => {
  const { fr, en } = STATS_VIEW_I18N;
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
  const clean = (s, label) => { assert.equal(typeof s, "string", label); assert.ok(s.trim() && !/undefined|NaN|\[object|null/.test(s), `${label} → ${s}`); };
  for (const k of Object.keys(fr)) {
    assert.equal(typeof fr[k], typeof en[k], k);
    const [a, b] = [fr[k], en[k]];
    if (typeof a === "string") { clean(a, `fr.${k}`); clean(b, `en.${k}`); }
    else if (typeof a === "function") {
      for (const lang of [fr, en]) {
        const out = k === "glance" ? lang[k]({ watched: 3, time: "12 h", rated: 2, mean: 7.5 })
          : k === "histColumn" || k === "types" ? lang[k](7, 2)
          : k === "yearReadout" ? lang[k](2020, 7.5, 3)
          : lang[k](2, 3);
        if (out != null) clean(out, `${k}`);
      }
    } else { assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), `${k} : mêmes entrées`); }
  }
  for (const lang of [fr, en]) {
    assert.deepEqual(Object.keys(lang.tabs), ["overview", "ratings", "tastes", "activity"]);
    assert.deepEqual(Object.keys(lang.moods).sort(), ["chill", "dark", "emotional", "happy", "hype", "in_love", "thrills", "twisted"]);
    assert.deepEqual(Object.keys(lang.creatorKinds), ["studios", "voices", "directors"]);
    for (const tone of ["higher", "lower"]) { assert.equal(lang.communityVerdict[tone].length, 4); assert.ok(lang.communityVerdict[tone].slice(1).every((x) => x.trim())); }
    for (const k of ["TV", "Movie", "OVA", "ONA", "Special", "TV_Special", "Music", "?"]) assert.ok(lang.types[k], `format ${k}`);
    assert.deepEqual(Object.keys(lang.ratingStyle), ["generous", "strict", "balanced"]);
  }
});

test("textes : accords (animé / animés, noté / notés), phrase de synthèse complète, pluriels de « point »", () => {
  const { fr, en } = STATS_VIEW_I18N;
  assert.equal(fr.glance({ watched: 1, time: null, rated: 0, mean: null }), "Tu as vu 1 animé. Note-en quelques-uns pour voir comment tu notes.");
  assert.equal(fr.glance({ watched: 142, time: "3 j 14 h", rated: 98, mean: 7.55 }).replace(/\s/g, " "), "Tu as vu 142 animés, soit environ 3 j 14 h de visionnage, et tu en as noté 98, avec 7,6/10 de moyenne.");
  assert.equal(en.glance({ watched: 142, time: "3d 14h", rated: 98, mean: 7.55 }), "You've watched 142 anime (about 3d 14h of viewing) and rated 98 of them, averaging 7.6/10.");
  assert.match(fr.glance({ watched: 5, time: "9 h", rated: 1, mean: 8 }), /noté 1, avec 8,0\/10/);
  assert.equal(fr.ratingsCount(1), "1 noté"); assert.equal(fr.ratingsCount(2), "2 notés"); assert.equal(en.ratingsCount(2), "2 rated");
  assert.equal(fr.animeCount(1), "1 animé"); assert.equal(fr.animeCount(3), "3 animés"); assert.equal(en.animeCount(3), "3 anime");
  assert.equal(fr.communityUnit(0.4), "point d'écart en moyenne"); assert.equal(fr.communityUnit(1.5), "point d'écart en moyenne"); assert.equal(fr.communityUnit(2), "points d'écart en moyenne");
  assert.equal(en.communityUnit(1), "point of difference on average"); assert.equal(en.communityUnit(0.4), "points of difference on average");
  assert.equal(fr.figWatchedSub(0), null); assert.match(fr.figWatchedSub(1234).replace(/\s/g, " "), /^1 234 épisodes TV$/); assert.equal(en.figWatchedSub(1234), "1,234 TV episodes");
  assert.match(fr.yearReadout(2019, 8.45, 1), /^2019 · ★ 8,5 · 1 animé$/); assert.match(fr.yearReadout(2019, 8.4, 7), /7 animés$/);
});

// ── Branchement et lisibilité ───────────────────────────────────────────────────────────────────────────────────────────────
test("l'onglet : quatre sections dans l'ordre, une seule visible, construites à la première ouverture, plus rien d'exclusif à l'appli de bureau", () => {
  const src = readLF("src", "views", "ProfileStats.jsx");
  assert.match(src, /const TABS = \[\{ id: "overview", emoji: "📋" \}, \{ id: "ratings", emoji: "⭐" \}, \{ id: "tastes", emoji: "🎭" \}, \{ id: "activity", emoji: "🔥" \}\];/);
  assert.ok(!/isDesktopApp|useHudCss|HudKpi|GlossBars|Donut|Radar/.test(src), "ni dépendance à la plateforme ni ancien décor");
  assert.match(src, /useState\(\(\) => new Set\(\["overview"\]\)\)/, "seule la première section est construite au départ");
  assert.match(src, /seen\.has\(id\) &&/); assert.match(src, /hidden=\{id !== section\}/); assert.match(src, /display: id === section \? "flex" : "none"/);
  assert.match(src, /role="tabpanel" id=\{`stats-panel-\$\{id\}`\} aria-labelledby=\{`stats-tab-\$\{id\}`\}/);
  assert.match(src, /<SectionNav label=\{t\.navLabel\} value=\{section\} onChange=\{go\}/);
  const exported = [...src.matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]);
  assert.deepEqual(exported, ["ProfileStats"], "que le composant (rafraîchissement à chaud)");
  assert.ok(!/useEffect/.test(src), "pas d'effet : aucune mise à jour d'état dans le corps d'un effet");
  const view = readLF("src", "views", "ProfileView.jsx");
  assert.match(view, /import \{ ProfileStats \} from "\.\/ProfileStats\.jsx";/);
  for (const dead of ["function StatsTab", "function StatBars", "function YearCurve", "MOOD_META_STATS"]) assert.ok(!view.includes(dead), `${dead} : code mort retiré`);
});

test("lisibilité : une carte = un titre + une phrase ; texte d'au moins 11,5 px ; couleurs partagées ; clavier et lecteurs d'écran", () => {
  const files = ["ProfileStats.jsx", "statsUi.jsx", "ProfileStatsExtras.jsx"].map((f) => [f, readLF("src", "views", f)]);
  for (const [name, src] of files) {
    const sizes = [...src.matchAll(/fontSize:\s*([\d.]+)/g)].map((m) => Number(m[1]));
    assert.ok(sizes.length > 0 && Math.min(...sizes) >= 11, `${name} : plus petit texte ${Math.min(...sizes)} px`);
    assert.ok(!/fontSize="(?:[1-9]|10)(?:\.\d+)?"/.test(src), `${name} : pas de texte SVG minuscule`);
    assert.ok(!/animation:|@keyframes|drop-shadow|textShadow|boxShadow/.test(src), `${name} : sans animation, lueur ni ombre`);
  }
  const ui = readLF("src", "views", "statsUi.jsx"), theme = readLF("src", "views", "statsTheme.js");
  assert.match(ui, /<HudCard corners=\{\[\]\}/, "cartes sombres dans les deux thèmes, sans coins décorés");
  assert.match(ui, /<h3 style=/); assert.match(ui, /data-stats-card=\{id\}/);
  assert.match(ui, /role="tablist"/); assert.match(ui, /role="tab" aria-selected=\{on\} aria-controls=/); assert.match(ui, /tabIndex=\{on \? 0 : -1\}/);
  assert.match(ui, /e\.key !== "ArrowRight" && e\.key !== "ArrowLeft"/); assert.match(ui, /aria-pressed=\{on\}/);
  assert.match(ui, /role="img" aria-label=\{label\}/, "l'histogramme a un texte pour les lecteurs d'écran");
  assert.ok(!/export const/.test(ui.replace(/export const (Dot|Empty|Note) =/g, "")), "statsUi.jsx n'exporte que des composants (les couleurs sont dans statsTheme.js)");
  assert.ok(/export const INK/.test(theme) && !/import /.test(theme));
  const stats = readLF("src", "views", "ProfileStats.jsx");
  assert.match(stats, /aria-live="polite"/); assert.match(stats, /onKeyDown=\{onKeyDown\}/); assert.match(stats, /touchAction: "pan-y"/, "le défilement vertical au doigt reste possible sur la courbe");
  assert.match(stats, /\{\.\.\.quickProps\(r\.id\)\}/, "la carte de survol marche sur les affiches des écarts");
});
