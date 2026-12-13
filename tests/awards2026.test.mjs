// Tests de l'espace « AniMood 2026 » (src/utils/awards2026.js) : quels animés comptent, points du top 3, classements (points / plus de n°1 / meilleur ratio
// de n°1, communauté ou amis), grille personnalisable, et bloc de fin d'année (date de fin, fermeture mémorisée, remise à zéro à la déconnexion).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  AWARDS_YEAR, animeYear, isTypeEligible, isEligible2026, formatGroupOf, FORMAT_GROUPS, lightAnime, animeName,
  VOTE_WEIGHTS, RANK_MODES, normalizePicks, ballotFromRow, tally, defaultMinMentions, rankBy, scopeBallots, buildRanking,
  DEFAULT_GRID_KEYS, FEATURED_KEY, MAX_GRID_CELLS, MAX_LABEL_LENGTH, defaultGrid, cellLabel, setCellAnime, clearCell, renameCell, addCell,
  removeCell, moveCell, gridFilledCount, sanitizeGrid, setGridTitle, MAX_TITLE_LENGTH, GRID_CATALOG, GRID_KEYS, addCategory, usedCategories, gridColumns,
  isHeroCell, categoryFilter, CATEGORY_FILTERS, isOutsideJapan, ORIGIN_OTHER,
  GRID_SIZES, DEFAULT_GRID_SIZE, SMALL_GRID_KEYS, gridView, viewColumns, gridSizeKey, sanitizeGridSize, readGridSize, writeGridSize,
  SCOPES, buildAllRankings, rankingIds, visibleRanking,
  placePick, clearPick, slotsToPicks, sameTop3, gridKey, top3Key, readGrid, writeGrid, readTop3Draft, writeTop3Draft,
  BANNER_LAST_DAY, isBannerSeason, bannerKey, isBannerDismissed, dismissBanner, resetBannerDismissals,
  PODIUM_POLL_MS, buildPodium, samePodium, buildFullRanking,
} from "../src/utils/awards2026.js";
import { onAwardsChanged, notifyAwardsChanged } from "../src/utils/awardsSync.js";
import { AWARDS_I18N, awardsText } from "../src/constants/awardsI18n.js";
import { MEASURE_IMG_FIX_CSS } from "../src/utils/posterExport.js";

// Générateur d'identifiants prévisible (les vrais mêlent l'heure et un compteur)
const seqIds = () => { let n = 0; return () => `t${++n}`; };
const a26 = (mal_id, extra = {}) => ({ mal_id, title: `Anime ${mal_id}`, year: 2026, type: "TV", ...extra });
const ballot = (username, ...picks) => ({ username, picks });

// ── 1. Éligibilité ──────────────────────────────────────────────────────────────────────────────────────────────────
test("année : `year`, sinon la date de début de diffusion, sinon la saison ; inconnue → null", () => {
  assert.equal(AWARDS_YEAR, 2026);
  assert.equal(animeYear({ year: 2026 }), 2026);
  assert.equal(animeYear({ year: "2026" }), 2026);
  assert.equal(animeYear({ year: null, aired_from: "2026-04-05T00:00:00+00:00" }), 2026);
  assert.equal(animeYear({ aired_from: "2025-12-31" }), 2025);
  assert.equal(animeYear({ anime_season_label: "Hiver 2026" }), 2026);
  assert.equal(animeYear({ anime_season_label: "Summer 2026" }), 2026);
  assert.equal(animeYear({ year: 0, aired_from: "n'importe quoi", anime_season_label: "Bientôt" }), null);
  assert.equal(animeYear({}), null);
  assert.equal(animeYear(null), null);
  assert.equal(animeYear(undefined), null);
});

test("tous les formats comptent : série, film, OVA, ONA, spécial… (donghua chinois et animation coréenne compris)", () => {
  for (const type of ["TV", "Movie", "OVA", "ONA", "Special", "TV Special", "tv", "MOVIE", "TV Short", null, undefined, ""]) {
    assert.equal(isEligible2026(a26(1, { type })), true, `type ${JSON.stringify(type)}`);
  }
  // l'origine (Japon, Chine, Corée…) n'entre jamais dans la règle
  for (const country of ["JP", "CN", "KR", "other", null]) assert.equal(isEligible2026(a26(1, { country })), true, `pays ${country}`);
});

test("pubs, bandes-annonces et clips musicaux ne comptent pas", () => {
  for (const type of ["CM", "PV", "Music", "cm", " pv "]) {
    assert.equal(isTypeEligible(type), false, type);
    assert.equal(isEligible2026(a26(1, { type })), false, type);
  }
  assert.equal(isTypeEligible("TV"), true);
  assert.equal(isTypeEligible(undefined), true);
});

test("seule l'année 2026 compte : 2025 et 2027 sont écartés, sans année aussi", () => {
  assert.equal(isEligible2026(a26(1, { year: 2025 })), false);
  assert.equal(isEligible2026(a26(1, { year: 2027 })), false);
  assert.equal(isEligible2026({ mal_id: 1, type: "TV" }), false);
  assert.equal(isEligible2026(null), false);
  assert.equal(isEligible2026(a26(1, { year: null, aired_from: "2026-01-02" })), true);
  assert.equal(isEligible2026(a26(1, { year: null, aired_from: null, anime_season_label: "Automne 2026" })), true);
});

test("contenu pour adultes : écarté (sauf demande explicite)", () => {
  const rx = a26(1, { rating: "Rx - Hentai" });
  const tagged = a26(2, { genres: [{ name: "Hentai" }] });
  assert.equal(isEligible2026(rx), false);
  assert.equal(isEligible2026(tagged), false);
  assert.equal(isEligible2026(rx, { allowAdult: true }), true);
  assert.equal(isEligible2026(a26(3, { rating: "PG-13 - Teens 13 or older" })), true);
});

test("groupes de format du sélecteur : chaque type MAL tombe dans un seul groupe", () => {
  assert.deepEqual(FORMAT_GROUPS.map((g) => g.id), ["all", "tv", "movie", "ova", "ona"]);
  assert.equal(formatGroupOf("TV"), "tv");
  assert.equal(formatGroupOf("Movie"), "movie");
  assert.equal(formatGroupOf("OVA"), "ova");
  assert.equal(formatGroupOf("Special"), "ova");
  assert.equal(formatGroupOf("TV Special"), "ova");
  assert.equal(formatGroupOf("ONA"), "ona");
  assert.equal(formatGroupOf("Mystère"), "other");
  const seen = new Map();
  for (const g of FORMAT_GROUPS) for (const t of g.types || []) { assert.equal(seen.has(t), false, `${t} dans deux groupes`); seen.set(t, g.id); }
});

test("version légère d'un animé : garde l'essentiel, accepte aussi le format de l'appli (images.jpg)", () => {
  const light = lightAnime({ mal_id: "7", title: "Titre", title_en: "Title", image_url: "i.jpg", large_image: "l.jpg", score: 8.1, year: 2026, type: "TV", popularity: 12, genres: ["x"], synopsis: "long texte" });
  assert.deepEqual(light, { mal_id: 7, title: "Titre", title_en: "Title", image_url: "i.jpg", large_image: "l.jpg", score: 8.1, year: 2026, type: "TV", popularity: 12 });
  const fromApp = lightAnime({ mal_id: 8, title: "T", title_english: "E", images: { jpg: { image_url: "a.jpg", large_image_url: "b.jpg" } } });
  assert.equal(fromApp.title_en, "E");
  assert.equal(fromApp.image_url, "a.jpg");
  assert.equal(fromApp.large_image, "b.jpg");
  assert.equal(lightAnime(null), null);
  assert.equal(lightAnime({ title: "sans identifiant" }), null);
  assert.equal(animeName({ title: "Titre", title_en: "Title" }), "Title");
  assert.equal(animeName({ title: "Titre" }), "Titre");
  assert.equal(animeName(null), "");
});

// ── 2. Votes : points et classements ──────────────────────────────────────────────────────────────────────────────────
test("points : 1er = 3, 2e = 2, 3e = 1", () => {
  assert.deepEqual([...VOTE_WEIGHTS], [3, 2, 1]);
  const { voters, rows } = tally([ballot("a", 10, 20, 30)]);
  assert.equal(voters, 1);
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.equal(byId[10].points, 3);
  assert.equal(byId[20].points, 2);
  assert.equal(byId[30].points, 1);
  assert.deepEqual([byId[10].firsts, byId[20].seconds, byId[30].thirds], [1, 1, 1]);
});

test("un vote valide = 3 animés différents (entiers positifs) ; le reste est refusé", () => {
  assert.deepEqual(normalizePicks([1, 2, 3]), [1, 2, 3]);
  assert.deepEqual(normalizePicks(["4", "5", "6"]), [4, 5, 6]);
  assert.equal(normalizePicks([1, 1, 2]), null);
  assert.equal(normalizePicks([1, 2]), null);
  assert.equal(normalizePicks([1, 2, 3, 4]), null);
  assert.equal(normalizePicks([1, 2, 0]), null);
  assert.equal(normalizePicks([1, 2, -3]), null);
  assert.equal(normalizePicks([1, 2, 2.5]), null);
  assert.equal(normalizePicks([1, 2, "x"]), null);
  assert.equal(normalizePicks(null), null);
  assert.equal(normalizePicks("1,2,3"), null);
});

test("ligne de la table → vote ; incomplète ou sans pseudo → ignorée", () => {
  assert.deepEqual(ballotFromRow({ username: "alice", pick1: 1, pick2: 2, pick3: 3, updated_at: "x" }), { username: "alice", picks: [1, 2, 3] });
  assert.equal(ballotFromRow({ username: "alice", pick1: 1, pick2: 1, pick3: 3 }), null);
  assert.equal(ballotFromRow({ username: "alice", pick1: 1, pick2: 2, pick3: null }), null);
  assert.equal(ballotFromRow({ pick1: 1, pick2: 2, pick3: 3 }), null);
  assert.equal(ballotFromRow(null), null);
});

test("décompte : points cumulés, votes reçus et part de n°1 ; un membre = un seul vote (le dernier)", () => {
  const { voters, rows } = tally([
    ballot("a", 1, 2, 3),
    ballot("b", 1, 3, 2),
    ballot("c", 2, 1, 3),
    ballot("a", 3, 2, 1),                       // « a » change d'avis : seul ce dernier vote compte
  ]);
  assert.equal(voters, 3);
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  // b : 1er=1, 2e=3, 3e=2 ; c : 1er=2, 2e=1, 3e=3 ; a (dernier) : 1er=3, 2e=2, 3e=1
  assert.deepEqual([by[1].points, by[1].firsts, by[1].mentions], [3 + 2 + 1, 1, 3]);
  assert.deepEqual([by[2].points, by[2].firsts, by[2].mentions], [1 + 3 + 2, 1, 3]);
  assert.deepEqual([by[3].points, by[3].firsts, by[3].mentions], [2 + 1 + 3, 1, 3]);
  assert.equal(by[1].ratio, 1 / 3);
  assert.equal(rows.reduce((s, r) => s + r.points, 0), 3 * 6, "chaque votant distribue 6 points");
});

test("votes invalides ignorés (doublon, incomplet, vide) ; listes vides sans erreur", () => {
  const { voters, rows } = tally([ballot("a", 1, 1, 2), ballot("b", 1, 2), null, undefined, { username: "c" }, ballot("d", 4, 5, 6)]);
  assert.equal(voters, 1);
  assert.deepEqual(rows.map((r) => r.id).sort(), [4, 5, 6]);
  assert.deepEqual(tally([]), { voters: 0, rows: [] });
  assert.deepEqual(tally(null), { voters: 0, rows: [] });
});

test("classement par points : le plus de points d'abord ; à égalité, plus de n°1, puis plus de votes", () => {
  // A : 1 n°1 (3) → 3 pts ; B : deux 2es (4) → 4 pts ; C : 3e ×3 → 3 pts ; D : 1 n°1 + 1 3e → 4 pts
  const { rows } = tally([ballot("u1", 100, 200, 300), ballot("u2", 400, 200, 300), ballot("u3", 500, 600, 300), ballot("u4", 700, 800, 400)]);
  const order = rankBy(rows, "points").map((r) => r.id);
  // 200 : 2+2=4 pts (0 n°1) ; 400 : 3+1=4 pts (1 n°1) ; 300 : 1+1+1=3 pts ; 100/500/700 : 3 pts (1 n°1)
  assert.deepEqual(order.slice(0, 2), [400, 200], "4 pts chacun : celui qui a un n°1 passe devant");
  const three = order.slice(2, 6);
  assert.equal(new Set(three).size, 4);
  assert.equal(three[three.length - 1], 300, "3 pts sans aucun n°1 : après ceux qui en ont un");
});

test("classement par n°1 : le plus de 1res places d'abord ; à égalité, points", () => {
  const { rows } = tally([ballot("u1", 1, 2, 3), ballot("u2", 1, 3, 2), ballot("u3", 2, 1, 3), ballot("u4", 3, 2, 1)]);
  // 1 : deux n°1 ; 2 : un n°1 ; 3 : un n°1 ; points → 1 : 3+3+2+1=9, 2 : 2+1+3+2=8, 3 : 1+2+1+3=7
  assert.deepEqual(rankBy(rows, "firsts").map((r) => r.id), [1, 2, 3]);
});

test("ratio de n°1 : part de n°1 parmi les votes reçus ; en dessous du minimum de votes, pas classé", () => {
  // 10 : cité 2 fois, deux fois en 1er (100 %) ; 20 : cité 4 fois, 3 fois en 1er (75 %) ; 30 : cité 1 fois, en 1er (100 % mais trop peu de votes)
  const ballots = [
    ballot("a", 10, 40, 50), ballot("b", 10, 40, 50),
    ballot("c", 20, 40, 50), ballot("d", 20, 40, 50), ballot("e", 20, 40, 50), ballot("f", 60, 20, 50),
    ballot("g", 30, 40, 50),
  ];
  const { rows } = tally(ballots);
  assert.deepEqual(rankBy(rows, "ratio", { minMentions: 2 }).map((r) => r.id).slice(0, 2), [10, 20]);
  assert.equal(rankBy(rows, "ratio", { minMentions: 2 }).some((r) => r.id === 30), false, "cité une seule fois : écarté");
  assert.equal(rankBy(rows, "ratio", { minMentions: 1 })[0].id === 10 || rankBy(rows, "ratio", { minMentions: 1 })[0].id === 30, true);
  assert.equal(rankBy(rows, "ratio", { minMentions: 99 }).length, 0);
});

test("minimum de votes pour le ratio : 10 % des votants, entre 2 et 5", () => {
  assert.equal(defaultMinMentions(0), 2);
  assert.equal(defaultMinMentions(5), 2);
  assert.equal(defaultMinMentions(40), 4);
  assert.equal(defaultMinMentions(200), 5);
  assert.equal(defaultMinMentions(100000), 5);
  assert.equal(defaultMinMentions(undefined), 2);
});

test("égalité parfaite : l'animé le plus populaire (rang MAL le plus petit) d'abord, puis l'identifiant", () => {
  const { rows } = tally([ballot("a", 1, 2, 3), ballot("b", 2, 1, 3)]);   // 1 et 2 : 5 points, un n°1, 2 votes
  const pop = { 1: 500, 2: 20 };
  assert.deepEqual(rankBy(rows, "points", { popularity: (id) => pop[id] }).map((r) => r.id).slice(0, 2), [2, 1]);
  assert.deepEqual(rankBy(rows, "points").map((r) => r.id).slice(0, 2), [1, 2], "sans popularité : identifiant croissant");
  assert.deepEqual(rankBy(rows, "points", { popularity: () => 0 }).map((r) => r.id).slice(0, 2), [1, 2], "popularité inconnue ou nulle : ignorée");
  // l'ordre ne dépend pas de l'ordre d'arrivée des votes
  const shuffled = tally([ballot("b", 2, 1, 3), ballot("a", 1, 2, 3)]).rows;
  assert.deepEqual(rankBy(shuffled, "points").map((r) => r.id), rankBy(rows, "points").map((r) => r.id));
});

test("mode inconnu → classement par points ; la liste d'origine n'est pas modifiée", () => {
  assert.deepEqual(RANK_MODES, ["points", "firsts", "ratio"]);
  const { rows } = tally([ballot("a", 5, 6, 7), ballot("b", 6, 5, 7)]);
  const copy = rows.map((r) => ({ ...r }));
  assert.deepEqual(rankBy(rows, "n'importe quoi").map((r) => r.id), rankBy(rows, "points").map((r) => r.id));
  assert.deepEqual(rows, copy);
});

test("amis : seuls les votes des membres que je suis comptent (mon propre vote n'en fait pas partie)", () => {
  const ballots = [ballot("me", 1, 2, 3), ballot("ami1", 9, 8, 7), ballot("ami2", 9, 7, 8), ballot("inconnu", 5, 6, 4)];
  const friends = new Set(["ami1", "ami2"]);
  assert.deepEqual(scopeBallots(ballots, "friends", { friends }).map((b) => b.username), ["ami1", "ami2"]);
  assert.equal(scopeBallots(ballots, "community").length, 4);
  assert.deepEqual(scopeBallots(ballots, "friends", { friends: ["ami1"] }).map((b) => b.username), ["ami1"], "tableau accepté comme ensemble");
  assert.deepEqual(scopeBallots(ballots, "friends", { friends: undefined }), [], "pas d'amis : liste vide");
  assert.deepEqual(scopeBallots(null, "friends", { friends }), []);
  const top = buildRanking(ballots, { scope: "friends", friends, mode: "points", limit: 3 });
  assert.equal(top.voters, 2);
  assert.deepEqual(top.list.map((r) => r.id), [9, 7, 8]);
  assert.deepEqual(top.list.map((r) => r.points), [6, 3, 3]);
});

test("classement prêt à afficher : limite, votants, minimum de votes, 3 modes", () => {
  const ballots = Array.from({ length: 30 }, (_, i) => ballot(`u${i}`, 1 + (i % 4), 5 + (i % 3), 20));
  const byPoints = buildRanking(ballots, { limit: 3 });
  assert.equal(byPoints.voters, 30);
  assert.equal(byPoints.list.length, 3);
  assert.equal(byPoints.minMentions, 3);
  for (const mode of RANK_MODES) {
    const r = buildRanking(ballots, { mode });
    assert.ok(r.list.length > 0, mode);
    assert.ok(r.list.length <= 10, mode);
  }
  assert.deepEqual(buildRanking([], { mode: "ratio" }), { voters: 0, minMentions: 2, list: [] });
  assert.deepEqual(buildRanking(null).list, []);
});

test("tous les classements d'un coup : 2 portées × 3 modes ; identifiants à retrouver ; animés inconnus écartés", () => {
  const ballots = [ballot("me", 1, 2, 3), ballot("ami", 9, 8, 7), ballot("autre", 9, 1, 2), ballot("autre2", 8, 9, 1)];
  const all = buildAllRankings(ballots, { friends: new Set(["ami"]) });
  assert.deepEqual(SCOPES, ["community", "friends"]);
  for (const scope of SCOPES) assert.deepEqual(Object.keys(all[scope]), ["points", "firsts", "ratio"]);
  assert.equal(all.community.points.voters, 4);
  assert.equal(all.friends.points.voters, 1);
  assert.deepEqual(all.friends.points.list.map((r) => r.id), [9, 8, 7]);
  assert.equal(all.community.points.list[0].id, 9, "9 : 3 + 3 + 2 = 8 points");
  assert.deepEqual(rankingIds(all).sort((a, b) => a - b), [1, 2, 3, 7, 8, 9]);
  const known = new Map([[9, {}], [1, {}], [2, {}]]);
  assert.deepEqual(visibleRanking(all.community.points, known, 10).list.map((r) => r.id).sort(), [1, 2, 9]);
  assert.equal(visibleRanking(all.community.points, known, 2).list.length, 2);
  assert.equal(visibleRanking(all.community.points, known).voters, 4, "le nombre de votants reste celui du classement complet");
  assert.deepEqual(rankingIds(null), []);
  assert.deepEqual(visibleRanking(undefined, known).list, []);
  // la popularité sert à départager, et le même classement est reproductible
  const pop = (id) => ({ 7: 5, 8: 6, 9: 7 })[id];
  const withPop = buildAllRankings(ballots, { friends: ["ami"], popularity: pop });
  assert.deepEqual(withPop.friends.points.list.map((r) => r.id), [9, 8, 7], "amis : 9 (3 pts) > 8 (2 pts) > 7 (1 pt)");
});

// ── 2 bis. Podium du bloc de fin d'année ───────────────────────────────────────────────────────────────────────────────
test("podium du bloc : les 3 premiers au total des points, avec leur fiche ; même résultat que le classement « Points » de la fenêtre", () => {
  const ballots = [ballot("a", 1, 2, 3), ballot("b", 1, 3, 4), ballot("c", 2, 1, 5), ballot("d", 1, 2, 6)];
  const details = new Map([1, 2, 3, 4, 5, 6].map((id) => [id, a26(id, { popularity: id })]));
  const p = buildPodium(ballots, details);
  assert.equal(p.voters, 4);
  assert.deepEqual(p.top.map((r) => [r.id, r.points]), [[1, 11], [2, 7], [3, 3]]);
  assert.equal(p.top[0].anime, details.get(1), "la fiche du catalogue est jointe (affiche, titre)");
  assert.equal(p.top[0].firsts, 3);
  const all = buildAllRankings(ballots, { popularity: (id) => details.get(id)?.popularity });
  assert.deepEqual(p.top.map((r) => r.id), visibleRanking(all.community.points, details, 3).list.map((r) => r.id), "le même podium dans le bloc et dans l'onglet Top 3");
});

test("podium du bloc : à égalité parfaite, l'animé le plus populaire passe devant (comme dans l'onglet Top 3)", () => {
  const ballots = [ballot("a", 1, 2, 3), ballot("b", 2, 1, 3)];              // 1 et 2 : 5 points, un n°1 chacun ; 3 : 2 points
  const pop = (a, b, c) => new Map([[1, a26(1, { popularity: a })], [2, a26(2, { popularity: b })], [3, a26(3, { popularity: c })]]);
  assert.deepEqual(buildPodium(ballots, pop(50, 10, 5)).top.map((r) => r.id), [2, 1, 3]);
  assert.deepEqual(buildPodium(ballots, pop(5, 10, 7)).top.map((r) => r.id), [1, 2, 3]);
});

test("podium du bloc : un animé hors du catalogue de 2026 est écarté (le suivant monte) ; moins de 3 animés ou aucun vote → podium incomplet, sans erreur", () => {
  const ballots = [ballot("a", 1, 2, 3), ballot("b", 1, 2, 4)];
  const details = new Map([[1, a26(1)], [3, a26(3)], [4, a26(4)]]);          // le 2 est introuvable
  assert.deepEqual(buildPodium(ballots, details).top.map((r) => r.id), [1, 3, 4]);
  assert.deepEqual(buildPodium(ballots, new Map([[1, a26(1)]])).top.map((r) => r.id), [1], "un seul animé retrouvé : une seule place");
  assert.equal(buildPodium(ballots, new Map()).top.length, 0);
  assert.deepEqual(buildPodium([], new Map()), { voters: 0, top: [] });
  assert.deepEqual(buildPodium(null, null), { voters: 0, top: [] });
  assert.equal(buildPodium(ballots, new Map([[1, a26(1)]])).voters, 2, "le nombre de votants reste celui de tous les votes");
});

test("podium du bloc : deux lectures identiques ne redessinent rien ; un point de plus, une autre place ou un autre état, si", () => {
  const mk = (rows, status = "ready", voters = 4) => ({ status, voters, top: rows.map(([id, points]) => ({ id, points })) });
  const a = mk([[1, 11], [2, 7], [3, 3]]);
  assert.ok(samePodium(a, a));
  assert.ok(samePodium(a, mk([[1, 11], [2, 7], [3, 3]])));
  assert.ok(!samePodium(a, mk([[1, 12], [2, 7], [3, 3]])), "un point de plus");
  assert.ok(!samePodium(a, mk([[2, 7], [1, 11], [3, 3]])), "deux animés qui échangent leur place");
  assert.ok(!samePodium(a, mk([[1, 11], [2, 7]])), "une place de moins");
  assert.ok(!samePodium(a, mk([[1, 11], [2, 7], [3, 3]], "ready", 5)), "un votant de plus");
  assert.ok(!samePodium(a, mk([], "empty", 0)), "un autre état");
  assert.ok(!samePodium(null, a) && !samePodium(a, undefined));
  assert.ok(samePodium(null, null));
});

// ── 2 ter. Classement complet : la liste « Anime 2026 AniMood » (onglet « Classement », lecture seule) ──────────────────────────────────────
test("classement complet : TOUS les animés votés, du plus au moins plébiscité ; les 3 premiers sont exactement le podium du bloc", () => {
  const ballots = [ballot("a", 1, 2, 3), ballot("b", 1, 3, 4), ballot("c", 2, 1, 5), ballot("d", 1, 2, 6), ballot("e", 7, 8, 9), ballot("f", 9, 8, 7), ballot("g", 10, 1, 2)];
  const details = new Map(Array.from({ length: 10 }, (_, i) => [i + 1, a26(i + 1, { popularity: i + 1 })]));
  const full = buildFullRanking(ballots, details);
  assert.equal(full.voters, 7);
  assert.equal(full.list.length, 10, "aucune limite : les 10 animés cités sont là (le classement des 15 premiers de l'onglet Top 3 ne l'aurait pas montré s'il y en avait plus)");
  // 1 : 13 pts · 2 : 8 · 7, 9 et 8 : 4 pts (7 et 9 ont un n°1 : le plus populaire des deux d'abord ; 8 n'en a pas) · 10 et 3 : 3 pts (10 a un n°1) · 4, 5, 6 : 1 pt, par popularité
  assert.deepEqual(full.list.map((r) => r.id), [1, 2, 7, 9, 8, 10, 3, 4, 5, 6]);
  const pts = full.list.map((r) => r.points);
  assert.deepEqual(pts, [...pts].sort((x, y) => y - x), "les points ne font que baisser");
  assert.deepEqual(full.list.slice(0, 3).map((r) => r.id), buildPodium(ballots, details).top.map((r) => r.id), "mêmes trois premiers que le podium");
  const all = buildAllRankings(ballots, { popularity: (id) => details.get(id)?.popularity });
  assert.deepEqual(full.list.map((r) => r.id), visibleRanking(all.community.points, details, 100).list.map((r) => r.id), "et mêmes places que le classement « Points » de l'onglet Top 3");
});

test("classement complet : très longue liste (300 animés), égalités départagées (n°1, votes, popularité), animés inconnus écartés, entrées sans erreur", () => {
  const ballots = Array.from({ length: 100 }, (_, i) => ballot(`m${i}`, 100 + (i % 100), 200 + ((i * 7) % 100), 300 + ((i * 13) % 100)));
  const details = new Map();
  for (let id = 100; id < 400; id++) details.set(id, a26(id, { popularity: 1000 - id }));
  const full = buildFullRanking(ballots, details);
  assert.equal(full.list.length, 300);
  assert.equal(new Set(full.list.map((r) => r.id)).size, 300, "chaque animé une seule fois");
  for (let i = 1; i < full.list.length; i++) {
    const a = full.list[i - 1], b = full.list[i];
    assert.ok(a.points > b.points || (a.points === b.points && (a.firsts > b.firsts || (a.firsts === b.firsts && (a.mentions >= b.mentions)))), `ordre cassé entre ${a.id} et ${b.id}`);
  }
  // un animé retrouvé dans le catalogue seulement : les autres sont écartés mais le nombre de votants reste celui de tous les votes
  const partial = buildFullRanking(ballots, new Map([[100, a26(100)], [250, a26(250)]]));
  assert.ok(partial.list.every((r) => r.id === 100 || r.id === 250));
  assert.equal(partial.voters, 100);
  assert.deepEqual(buildFullRanking([], new Map()), { voters: 0, minMentions: 2, list: [] });
  assert.deepEqual(buildFullRanking(null, null).list, []);
  const frozen = Object.freeze([Object.freeze(ballot("a", 1, 2, 3))]);
  assert.doesNotThrow(() => buildFullRanking(frozen, new Map([[1, a26(1)]])), "les votes lus ne sont jamais modifiés");
});

test("classement complet : égalité parfaite → l'animé le plus populaire d'abord (comme le podium)", () => {
  const ballots = [ballot("a", 1, 2, 3), ballot("b", 2, 1, 3)];
  const pop = (a, b, c) => new Map([[1, a26(1, { popularity: a })], [2, a26(2, { popularity: b })], [3, a26(3, { popularity: c })]]);
  assert.deepEqual(buildFullRanking(ballots, pop(50, 10, 5)).list.map((r) => r.id), [2, 1, 3]);
  assert.deepEqual(buildFullRanking(ballots, pop(5, 10, 7)).list.map((r) => r.id), [1, 2, 3]);
});

test("onglet « Classement » : lecture seule, aucun moyen de modifier la liste (ni glisser, ni saisie, ni retrait) ; seuls « Réessayer » et « Mon top 3 » sont des boutons", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const panel = read("components/awards/RankingPanel.jsx");
  const code = panel.replace(/\/\/.*$/gm, "");                         // sans les commentaires (qui parlent de « glisser-déposer » pour dire qu'il n'y en a pas)
  for (const forbidden of [/draggable/i, /onDrag/, /onPointerDown/, /onKeyDown/, /SortableGrid/, /data-sort/, /<input/, /<textarea/, /<select/, /contentEditable/i, /onChange/, /useState/, /saveMe|saveMyBallot|deleteMyBallot|sb\.query|fetch\(/]) {
    assert.doesNotMatch(code, forbidden, `l'onglet Classement ne doit pas contenir ${forbidden}`);
  }
  const clicks = (code.match(/onClick=\{[^}]*\}/g) || []).map((c) => c.replace(/\s+/g, " "));
  assert.deepEqual(clicks.sort(), ["onClick={data.refresh}", "onClick={onOpenTop3}"].sort(), "les seuls boutons : Réessayer (relire) et Mon top 3 (changer d'onglet)");
  assert.match(code, /data-testid="ranking-readonly"/, "le cadenas « Lecture seule » est affiché");
  assert.match(code, /<ol[^>]*data-testid="ranking-list"/, "une vraie liste ordonnée");
  assert.match(panel, /buildFullRanking/, "le calcul vient de utils/awards2026.js");
});

test("onglet « Classement » dans la fenêtre : 2e onglet, après Top 3 ; le lien du podium l'ouvre directement ; le lien de l'onglet Top 3 aussi", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const hub = read("components/awards/AwardsHub.jsx");
  assert.match(hub, /id: "top3"[\s\S]*id: "ranking"[\s\S]*id: "tierlist"[\s\S]*id: "grid"/, "Top 3, Classement, Tierlist, Grille");
  assert.match(hub, /pane\("ranking", <RankingPanel data=\{data\}/, "le panneau reçoit les données déjà lues (aucune lecture de plus)");
  assert.doesNotMatch(hub, /<RankingPanel[^>]*pickAnime/, "pas de sélecteur d'animé dans le classement");
  assert.match(hub, /minmax\(max-content, 1fr\)/, "4 onglets : chaque colonne au moins aussi large que son libellé");
  assert.match(read("components/awards/useAwardsData.js"), /buildFullRanking\(/, "le classement complet est calculé avec les données de la fenêtre");
  assert.match(read("App.jsx"), /onOpenRanking=\{\(\) => setShowAwards\("ranking"\)\}/, "le bloc de fin d'année ouvre la fenêtre sur le classement");
  assert.match(read("App.jsx"), /initialTab=\{showAwards === "ranking" \? "ranking" : "top3"\}/);
  assert.match(read("components/awards/Podium.jsx"), /data-testid="yearend-ranking"/, "lien sous le podium");
  assert.match(read("components/awards/Top3Panel.jsx"), /data-testid="open-ranking"/, "lien dans l'onglet Top 3");
});

test("onglet « Classement » : textes français et anglais (titre, lecture seule, compteur, « mon n° »)", () => {
  for (const lang of ["fr", "en"]) {
    const t = awardsText(lang);
    for (const key of ["tabRanking", "rankingTitle", "rankingReadOnly", "rankingIntro", "rankingHow", "rankingCta", "fullRankingLink", "podiumAll"]) assert.ok(String(t[key]).length > 2, `${lang}.${key}`);
    assert.match(t.rankingCount(12, 23), /12/);
    assert.match(t.rankingCount(12, 23), /23/);
    assert.match(t.rankingMine(2), /2/);
  }
  assert.equal(awardsText("fr").rankingTitle, "Anime 2026 AniMood");
  assert.match(AWARDS_I18N.fr.rankingIntro, /personne ne peut la modifier/);
  assert.match(AWARDS_I18N.en.rankingIntro, /nobody can edit it/);
  assert.equal(awardsText("fr").rankingCount(1, 1), "1 animé classé · 1 votant");
});

test("vote enregistré ou retiré : les abonnés (le podium du bloc) sont prévenus ; se désabonner suffit ; un abonné qui plante n'empêche pas les autres", () => {
  let a = 0, b = 0, c = 0;
  const offA = onAwardsChanged(() => { a++; });
  const offB = onAwardsChanged(() => { b++; });
  notifyAwardsChanged();
  assert.deepEqual([a, b], [1, 1]);
  offA();
  notifyAwardsChanged();
  assert.deepEqual([a, b], [1, 2], "un abonné désabonné n'est plus prévenu");
  const offBad = onAwardsChanged(() => { throw new Error("abonné défaillant"); });
  const offC = onAwardsChanged(() => { c++; });
  assert.doesNotThrow(() => notifyAwardsChanged());
  assert.deepEqual([b, c], [3, 1], "les autres abonnés sont prévenus malgré l'erreur");
  offB(); offBad(); offC();
  assert.doesNotThrow(() => notifyAwardsChanged(), "plus aucun abonné : rien ne se passe");
});

test("le podium du bloc suit les points : lecture à l'affichage, toutes les 90 s, au retour sur la page et tout de suite après mon vote", () => {
  assert.equal(PODIUM_POLL_MS, 90_000);
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const hook = read("components/awards/useCommunityPodium.js");
  assert.match(hook, /setInterval\([\s\S]*PODIUM_POLL_MS\)/, "actualisation régulière");
  assert.match(hook, /visibilitychange/, "page de nouveau visible");
  assert.match(hook, /addEventListener\("focus"/, "retour sur la fenêtre");
  assert.match(hook, /onAwardsChanged\(/, "vote enregistré ou retiré dans la fenêtre");
  assert.match(hook, /document\.hidden/, "pas de lecture quand la page est cachée");
  assert.match(read("components/YearEndBanner.jsx"), /useCommunityPodium\(live\)/, "aucune lecture tant que le bloc est fermé ou hors saison");
  assert.ok((read("components/awards/Top3Panel.jsx").match(/notifyAwardsChanged\(\)/g) || []).length >= 2, "enregistrer ET retirer mon vote préviennent le bloc");
});

// ── 3. Grille ───────────────────────────────────────────────────────────────────────────────────────────────────────────
test("grille par défaut : 21 cases façon awards (anime de l'année, nouvelle série, suite, film, donghua, animation, OST, héros, héroïne, opening, ending, combat…), toutes vides", () => {
  const g = defaultGrid(seqIds());
  assert.equal(g.v, 3);
  assert.equal(g.cells.length, 21);
  assert.equal(DEFAULT_GRID_KEYS.length, 21);
  assert.deepEqual(g.cells.map((c) => c.key), DEFAULT_GRID_KEYS);
  for (const key of ["new_series", "continuing", "film", "donghua", "animation", "art", "ost", "story", "mc_m", "mc_f", "villain", "side", "opening", "ending", "fight", "action", "comedy", "romance", "surprise", "letdown"]) {
    assert.ok(g.cells.some((c) => c.key === key), key);
  }
  assert.ok(g.cells.every((c) => c.anime === null && c.label === null));
  assert.equal(new Set(g.cells.map((c) => c.id)).size, 21, "identifiants uniques");
  assert.equal(g.cells[0].key, FEATURED_KEY, "l'animé de l'année en premier");
  assert.equal(gridFilledCount(g), 0);
});

test("la grande case : c'est la case de l'anime de l'année quand elle ouvre la grille, et seulement elle", () => {
  const g = defaultGrid(seqIds());
  assert.equal(isHeroCell(g, 0), true);
  assert.deepEqual(g.cells.map((_, i) => isHeroCell(g, i)).filter(Boolean).length, 1, "une seule grande case");
  // la case est déplacée ailleurs : plus de grande case (elle redevient une case comme les autres, et rien d'autre ne la remplace)
  const moved = moveCell(g, g.cells[0].id, 1);
  assert.equal(moved.cells[1].key, FEATURED_KEY);
  assert.equal(moved.cells.some((_, i) => isHeroCell(moved, i)), false);
  // une case retirée, une grille sans anime de l'année, une grille vide : jamais d'erreur
  assert.equal(isHeroCell(removeCell(g, g.cells[0].id), 0), false);
  assert.equal(isHeroCell({ cells: [] }, 0), false);
  assert.equal(isHeroCell(null, 0), false);
  assert.equal(isHeroCell(undefined, 0), false);
  // renommer la case ne lui retire pas sa place : la grande case suit la catégorie, pas le nom
  assert.equal(isHeroCell(renameCell(g, g.cells[0].id, "Mon coup de cœur"), 0), true);
  // la grille de départ contient toutes les cases de départ de la version précédente (elles ne se perdent donc jamais à la mise à niveau)
  for (const key of ["best", "animation", "story", "ost", "mc_m", "mc_f", "villain", "side", "opening", "ending", "fight", "art", "romance", "comedy", "surprise", "letdown"]) {
    assert.ok(DEFAULT_GRID_KEYS.includes(key), key);
  }
});

test("catalogue : chaque catégorie n'existe qu'une fois, a un nom français ET anglais, et chaque groupe aussi ; la grille de départ en est tirée", () => {
  assert.equal(new Set(GRID_KEYS).size, GRID_KEYS.length, "une catégorie ne peut pas être dans deux groupes");
  assert.deepEqual(GRID_KEYS, GRID_CATALOG.flatMap((g) => g.keys));
  assert.ok(GRID_KEYS.length >= 30, `${GRID_KEYS.length} catégories`);
  assert.ok(GRID_KEYS.length <= MAX_GRID_CELLS * 2, "un catalogue qui reste lisible");
  for (const key of DEFAULT_GRID_KEYS) assert.ok(GRID_KEYS.includes(key), `${key} de la grille de départ absent du catalogue`);
  assert.equal(new Set(DEFAULT_GRID_KEYS).size, DEFAULT_GRID_KEYS.length, "pas de doublon dans la grille de départ");
  for (const lang of ["fr", "en"]) {
    const t = AWARDS_I18N[lang];
    for (const key of GRID_KEYS) {
      assert.equal(typeof t.cellLabels[key], "string", `${lang} : nom manquant pour « ${key} »`);
      assert.ok(t.cellLabels[key].trim().length >= 3 && t.cellLabels[key].length <= 40, `${lang} : nom de « ${key} » (${t.cellLabels[key]})`);
    }
    assert.deepEqual(Object.keys(t.cellLabels).sort(), [...GRID_KEYS].sort(), `${lang} : aucun nom en trop ni en moins`);
    for (const g of GRID_CATALOG) assert.ok(t.catalogGroups[g.id]?.length > 2, `${lang} : nom du groupe « ${g.id} »`);
    assert.deepEqual(Object.keys(t.catalogGroups).sort(), GRID_CATALOG.map((g) => g.id).sort());
  }
  // deux catégories d'une même langue ne portent jamais le même nom (on ne les distinguerait plus dans la grille)
  for (const lang of ["fr", "en"]) assert.equal(new Set(Object.values(AWARDS_I18N[lang].cellLabels)).size, GRID_KEYS.length, `${lang} : noms en double`);
  // des catégories inspirées des Crunchyroll Anime Awards sont bien là
  for (const key of ["opening", "ending", "fight", "art", "char_design", "side", "romance", "comedy", "film", "new_series", "continuing", "protect"]) assert.ok(GRID_KEYS.includes(key), key);
});

test("colonnes de la grille : 3 jusqu'à 9 cases, 4 jusqu'à 16, 6 au-delà (la grille de départ tient en 4 rangées de 6, avec la grande case)", () => {
  assert.deepEqual([1, 6, 9].map(gridColumns), [3, 3, 3]);
  assert.deepEqual([10, 12, 16].map(gridColumns), [4, 4, 4]);
  assert.deepEqual([17, 21, 33].map(gridColumns), [6, 6, 6]);
  assert.equal(MAX_GRID_CELLS, 33);
  const start = defaultGrid();
  assert.equal(gridColumns(start.cells.length), 6);
  // la grande case prend 4 places (2 × 2), soit 3 de plus qu'une case : les rangées sont pleines à 3, 4 et 6 colonnes, au départ comme grille pleine
  for (const cells of [start.cells.length, MAX_GRID_CELLS]) for (const cols of [3, 4, 6]) assert.equal((cells + 3) % cols, 0, `${cells} cases en ${cols} colonnes`);
});

test("petite et grande grille : la petite = l'essentiel (l'anime de l'année + 8 grands prix), mêmes cases que la grande, 12 places", () => {
  assert.deepEqual(GRID_SIZES, ["small", "large"]);
  assert.equal(DEFAULT_GRID_SIZE, "large", "la grande reste la grille par défaut : rien ne change pour qui ne touche à rien");
  assert.equal(SMALL_GRID_KEYS.length, 9);
  assert.equal(new Set(SMALL_GRID_KEYS).size, 9, "pas de doublon");
  assert.equal(SMALL_GRID_KEYS[0], FEATURED_KEY, "l'anime de l'année ouvre la petite grille, dans sa grande case");
  for (const key of SMALL_GRID_KEYS) assert.ok(DEFAULT_GRID_KEYS.includes(key), `${key} est dans la grille de départ`);
  for (const key of ["new_series", "continuing", "film", "donghua"]) assert.ok(SMALL_GRID_KEYS.includes(key), key);
  // 9 cases + les 3 places de plus de la grande case = 12 : rangées pleines à 3 et à 4 colonnes
  for (const cols of [3, 4]) assert.equal((SMALL_GRID_KEYS.length + 3) % cols, 0, `${cols} colonnes`);
  const g = defaultGrid(seqIds());
  const large = gridView(g, "large"), small = gridView(g, "small");
  assert.equal(large.length, 21);
  assert.deepEqual(large.map((v) => v.index), g.cells.map((_, i) => i));
  assert.deepEqual(small.map((v) => v.cell.key), SMALL_GRID_KEYS, "dans l'ordre de la grille de départ");
  assert.ok(small.every((v) => g.cells[v.index] === v.cell), "chaque case garde sa place dans la grille complète");
  assert.equal(isHeroCell({ cells: small.map((v) => v.cell) }, 0), true, "l'anime de l'année est aussi la grande case de la petite grille");
  assert.deepEqual(gridView(g).map((v) => v.index), large.map((v) => v.index), "sans taille : la grande");
  assert.equal(gridView(g, "énorme").length, 21, "taille inconnue : la grande");
});

test("petite et grande grille : mêmes choix dans les deux ; la petite suit l'ordre et les retraits de la grande", () => {
  const ids = seqIds();
  let g = defaultGrid(ids);
  const byKey = (grid, key) => grid.cells.find((c) => c.key === key);
  const filled = (view) => view.filter((v) => v.cell.anime).map((v) => v.cell.anime.mal_id);
  g = setCellAnime(g, byKey(g, "film").id, a26(7));
  g = setCellAnime(g, byKey(g, "art").id, a26(8));
  assert.deepEqual(filled(gridView(g, "small")), [7], "« art » n'est pas dans la petite : seul le film s'y voit");
  assert.deepEqual(filled(gridView(g, "large")), [7, 8]);
  g = clearCell(g, byKey(g, "film").id);
  assert.deepEqual(filled(gridView(g, "small")), [], "vider une case dans l'une la vide dans l'autre");
  // renommée : toujours dans la petite, avec son nom
  g = renameCell(g, byKey(g, "ost").id, "Mon son");
  assert.equal(cellLabel(gridView(g, "small").find((v) => v.cell.key === "ost").cell, {}), "Mon son");
  // déplacée dans la grande : la petite suit l'ordre de la grande
  const moved = moveCell(g, byKey(g, "film").id, -1);
  assert.deepEqual(gridView(moved, "small").map((v) => v.cell.key).slice(0, 4), ["best", "new_series", "film", "continuing"]);
  // retirée de la grande : disparaît de la petite ; une case personnelle n'y entre jamais
  const noFilm = removeCell(g, byKey(g, "film").id);
  assert.equal(gridView(noFilm, "small").length, 8);
  assert.equal(gridView(addCell(g, "Mon prix", ids), "large").length, 22);
  assert.equal(gridView(addCell(g, "Mon prix", ids), "small").length, 9, "une case personnelle reste dans la grande");
  // la catégorie phare ajoutée de nouveau revient dans la petite
  assert.equal(gridView(addCategory(noFilm, "film", ids), "small").length, 9);
});

test("petite grille : une grille presque toute personnelle montre ses premières cases (jamais vide) ; rien d'exploitable → pas d'erreur", () => {
  const ids = seqIds();
  let own = { v: 3, title: "", cells: [] };
  for (let i = 0; i < 12; i++) own = addCell(own, `Prix ${i}`, ids);
  assert.deepEqual(gridView(own, "small").map((v) => v.index), [0, 1, 2, 3, 4, 5, 6, 7, 8], "aucune catégorie phare : les 9 premières cases");
  // 2 catégories phares seulement (moins de 3) : on reste sur les premières cases
  let two = { ...own, cells: own.cells.slice(0, 5) };
  two = addCategory(addCategory(two, "best", ids), "film", ids);
  assert.equal(gridView(two, "small").length, 7);
  // 3 catégories phares : ce sont elles
  const three = addCategory(two, "ost", ids);
  assert.deepEqual(gridView(three, "small").map((v) => v.cell.key), ["best", "film", "ost"]);
  assert.deepEqual(gridView(null, "small"), []);
  assert.deepEqual(gridView({ cells: [] }, "small"), []);
  assert.deepEqual(gridView({}, "large"), []);
});

test("colonnes de la petite grille : 4 colonnes × 3 rangées avec la grande case, sinon comme la grande", () => {
  assert.equal(viewColumns("small", 9, true), 4);
  assert.equal(viewColumns("small", 7, true), 4);
  assert.equal(viewColumns("small", 6, true), 3, "6 cases + la grande case = 9 places : 3 × 3");
  assert.equal(viewColumns("small", 9, false), 3, "sans grande case : 3 × 3 pleines");
  for (const count of [1, 6, 9, 10, 16, 17, 21, 33]) for (const hero of [true, false]) assert.equal(viewColumns("large", count, hero), gridColumns(count), `grande : ${count} cases`);
  assert.equal(viewColumns("large", 21, true), 6);
  assert.equal(viewColumns(undefined, 9, true), 3, "taille inconnue : comme la grande");
});

test("taille de grille choisie : gardée par pseudo, à part de la grille ; grande par défaut ; jamais d'erreur si le stockage est bloqué", () => {
  const store = (() => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, keys: () => [...m.keys()] }; })();
  assert.equal(readGridSize(store, "alice"), "large", "rien d'enregistré : la grande, comme avant");
  writeGridSize(store, "alice", "small");
  assert.equal(readGridSize(store, "alice"), "small");
  assert.equal(readGridSize(store, "bob"), "large", "un autre compte garde la grande");
  assert.deepEqual(store.keys(), [gridSizeKey("alice")]);
  assert.notEqual(gridSizeKey("alice"), gridSizeKey("bob"));
  assert.notEqual(gridSizeKey("alice"), gridKey("alice"), "la grille elle-même n'est pas touchée");
  writeGridSize(store, "alice", "énorme");
  assert.equal(readGridSize(store, "alice"), "large", "valeur inconnue : la grande");
  store.setItem(gridSizeKey("carol"), "{pas du json");
  assert.equal(readGridSize(store, "carol"), "large");
  assert.equal(sanitizeGridSize("small"), "small");
  assert.equal(sanitizeGridSize(null), "large");
  assert.equal(readGridSize(store, ""), "large");
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.equal(readGridSize(broken, "alice"), "large");
  assert.doesNotThrow(() => writeGridSize(broken, "alice", "small"));
  assert.equal(readGridSize(undefined, "alice"), "large");
  // choisir la petite ne change rien à la grille enregistrée
  const ids = seqIds();
  const g = defaultGrid(ids);
  writeGrid(store, "dave", g);
  writeGridSize(store, "dave", "small");
  assert.deepEqual(readGrid(store, "dave", ids), g);
});

test("petite et grande grille à l'écran : choix Petite / Grande au-dessus de la carte (hors de l'image) ; la petite ne propose ni ajout, ni retrait, ni déplacement, ni remise à zéro", () => {
  const panel = readFileSync(new URL("../src/components/awards/GridPanel.jsx", import.meta.url), "utf8");
  const iSize = panel.indexOf('data-testid="grid-size"'), iCard = panel.indexOf('data-testid="grid-card"');
  assert.ok(iSize > 0 && iSize < iCard, "le choix de taille est au-dessus de la carte exportée");
  assert.match(panel, /aria-pressed=\{size === id\}/);
  assert.match(panel, /data-testid=\{`grid-size-\$\{id\}`\}/);
  assert.match(panel, /readGridSize\(safeLocal\(\), myUsername\)/);
  assert.match(panel, /writeGridSize\(safeLocal\(\), myUsername, size\)/);
  assert.match(panel, /const view = useMemo\(\(\) => gridView\(grid, size\), \[grid, size\]\)/);
  assert.match(panel, /viewColumns\(size, view\.length, isHeroCell\(viewGrid, 0\)\)/);
  assert.match(panel, /exportLayout\(cols\)/, "l'image a la mise en page de la taille affichée");
  assert.match(panel, /hero=\{isHeroCell\(viewGrid, i\)\} structure=\{!small\}/);
  assert.match(panel, /t\.gridFilled\(viewFilled, view\.length\)/, "le compteur de l'image est celui de la taille affichée");
  assert.match(panel, /\{!small && \(\s*<>[\s\S]*?data-testid="grid-add"[\s\S]*?data-testid="grid-reset"[\s\S]*?<\/>\s*\)\}/, "ajouter une catégorie et réinitialiser : grande grille seulement");
  assert.match(panel, /\{structure && \(\s*<>[\s\S]*?t\.moveBefore[\s\S]*?t\.removeCell[\s\S]*?<\/>\s*\)\}/, "déplacer et supprimer une case : grande grille seulement");
  assert.match(panel, /setSize\(next\); setEditing\(null\); setConfirmReset\(false\); setCatalogOpen\(false\)/, "changer de taille ferme le catalogue et l'édition");
  const fr = AWARDS_I18N.fr, en = AWARDS_I18N.en;
  for (const k of ["gridSizeLabel", "gridSizeSmall", "gridSizeLarge", "gridSizeSmallDesc", "gridSizeLargeDesc", "gridHintSmall"]) {
    assert.equal(typeof fr[k], "string", `fr : ${k}`);
    assert.equal(typeof en[k], "string", `en : ${k}`);
  }
});

test("identifiants de cases : toujours différents, même créés à la même milliseconde", () => {
  const ids = Array.from({ length: 200 }, () => defaultGrid().cells[0].id);
  assert.equal(new Set(ids).size, 200);
});

test("le même animé peut remplir plusieurs cases", () => {
  let g = defaultGrid(seqIds());
  const anime = a26(42, { image_url: "x.jpg", synopsis: "texte long à ne pas garder" });
  g = setCellAnime(g, g.cells[0].id, anime);
  g = setCellAnime(g, g.cells[1].id, anime);
  g = setCellAnime(g, g.cells[8].id, anime);
  assert.equal(gridFilledCount(g), 3);
  assert.deepEqual(g.cells.filter((c) => c.anime).map((c) => c.anime.mal_id), [42, 42, 42]);
  assert.equal(g.cells[0].anime.synopsis, undefined, "seule la version légère est gardée");
});

test("changer / vider une case n'en touche aucune autre ; la grille d'origine n'est pas modifiée", () => {
  const g0 = defaultGrid(seqIds());
  const g1 = setCellAnime(g0, g0.cells[2].id, a26(1));
  assert.equal(g0.cells[2].anime, null);
  const g2 = setCellAnime(g1, g1.cells[3].id, a26(2));
  const g3 = clearCell(g2, g2.cells[2].id);
  assert.deepEqual(g3.cells.map((c) => c.anime?.mal_id ?? null), Array.from({ length: 21 }, (_, i) => (i === 3 ? 2 : null)));
  assert.equal(g2.cells[2].anime.mal_id, 1);
  assert.equal(setCellAnime(g0, g0.cells[0].id, null).cells[0].anime, null);
  assert.equal(setCellAnime(g0, "inexistant", a26(5)).cells.every((c) => !c.anime), true);
});

test("renommer une case : nom nettoyé et limité ; vide = nom d'origine", () => {
  const labels = { best: "Anime de l'année", ost: "Meilleure OST" };
  let g = defaultGrid(seqIds());
  const id = g.cells[0].id;
  assert.equal(cellLabel(g.cells[0], labels), "Anime de l'année");
  g = renameCell(g, id, "   Plus beau   combat \n");
  assert.equal(g.cells[0].label, "Plus beau combat");
  assert.equal(cellLabel(g.cells[0], labels), "Plus beau combat");
  g = renameCell(g, id, "x".repeat(200));
  assert.equal(g.cells[0].label.length, MAX_LABEL_LENGTH);
  g = renameCell(g, id, "   ");
  assert.equal(g.cells[0].label, null);
  assert.equal(cellLabel(g.cells[0], labels), "Anime de l'année");
  assert.equal(cellLabel({ key: null, label: null }, labels), "");
  assert.equal(cellLabel(null, labels), "");
});

test("ajouter, retirer et déplacer des cases : plafond de 33, au moins 1 case, déplacement aux bornes sans effet", () => {
  const ids = seqIds();
  let g = defaultGrid(ids);
  g = addCell(g, "  Plus gros choc ", ids);
  assert.equal(g.cells.length, 22);
  assert.deepEqual([g.cells[21].key, g.cells[21].label], [null, "Plus gros choc"]);
  while (g.cells.length < MAX_GRID_CELLS) g = addCell(g, "", ids);
  assert.equal(g.cells.length, MAX_GRID_CELLS);
  assert.equal(addCell(g, "de trop", ids), g, "au-delà du plafond : inchangée");
  g = removeCell(g, g.cells[0].id);
  assert.equal(g.cells.length, MAX_GRID_CELLS - 1);
  let tiny = { v: 3, cells: [{ id: "solo", key: null, label: "seule", anime: null }] };
  assert.equal(removeCell(tiny, "solo"), tiny, "il reste toujours une case");
  const m = defaultGrid(seqIds());
  const firstId = m.cells[0].id, secondId = m.cells[1].id;
  assert.equal(moveCell(m, firstId, -1), m, "déjà en première position");
  assert.equal(moveCell(m, m.cells[20].id, 1), m, "déjà en dernière position");
  const moved = moveCell(m, firstId, 1);
  assert.deepEqual([moved.cells[0].id, moved.cells[1].id], [secondId, firstId]);
  assert.equal(moveCell(m, "inexistant", 1), m);
});

test("grille relue du stockage : texte abîmé, cases invalides et trop nombreuses → nettoyées ; rien d'exploitable → grille par défaut", () => {
  const ids = seqIds();
  for (const bad of [null, undefined, "", "pas du json", "{}", '{"cells":[]}', '{"cells":"x"}', 42, [], { cells: [null, 3, "x"] }]) {
    const g = sanitizeGrid(bad, ids);
    assert.equal(g.cells.length, 21, `entrée ${JSON.stringify(bad)}`);
    assert.deepEqual(g.cells.map((c) => c.key), DEFAULT_GRID_KEYS);
  }
  const raw = {
    v: 3,
    cells: [
      { id: "a", key: "ost", label: "  Mon  OST  ", anime: { mal_id: 5, title: "Cinq", synopsis: "à jeter" } },
      { id: "a", key: "inconnue", label: 12, anime: { mal_id: "zéro" } },       // identifiant en double, catégorie inconnue, nom non texte, animé sans identifiant
      null,
      { key: "mc_f", anime: null },                                              // sans identifiant : on en fabrique un
    ],
  };
  const g = sanitizeGrid(JSON.stringify(raw), ids);
  assert.equal(g.cells.length, 3);
  assert.deepEqual([g.cells[0].id, g.cells[0].key, g.cells[0].label, g.cells[0].anime.mal_id], ["a", "ost", "Mon OST", 5]);
  assert.equal(g.cells[0].anime.synopsis, undefined);
  assert.equal(g.cells[1].key, null);
  assert.equal(g.cells[1].label, null);
  assert.equal(g.cells[1].anime, null);
  assert.notEqual(g.cells[1].id, "a", "identifiant en double remplacé");
  assert.equal(g.cells[2].key, "mc_f");
  assert.equal(new Set(g.cells.map((c) => c.id)).size, 3);
  const many = { cells: Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, key: null, label: `case ${i}`, anime: null })) };
  assert.equal(sanitizeGrid(many, ids).cells.length, MAX_GRID_CELLS);
  // aller-retour : une grille enregistrée se relit à l'identique
  let filled = defaultGrid(ids);
  filled = setCellAnime(filled, filled.cells[0].id, a26(7, { image_url: "a.jpg", score: 8.5, popularity: 33 }));
  filled = renameCell(filled, filled.cells[1].id, "Mon préféré");
  assert.deepEqual(sanitizeGrid(JSON.stringify(filled), ids), filled);
  // toutes les catégories du catalogue sont gardées à la relecture (pas seulement celles de la grille de départ)
  const every = { v: 3, cells: GRID_KEYS.map((key, i) => ({ id: `k${i}`, key, label: null, anime: null })).slice(0, MAX_GRID_CELLS) };
  assert.deepEqual(sanitizeGrid(every, ids).cells.map((c) => c.key), GRID_KEYS.slice(0, MAX_GRID_CELLS));
});

test("ajouter une catégorie du catalogue : à la fin, une seule fois, jamais une catégorie inconnue, jamais au-delà du plafond", () => {
  const ids = seqIds();
  let g = defaultGrid(ids);
  assert.deepEqual([...usedCategories(g)].sort(), [...DEFAULT_GRID_KEYS].sort());
  const missing = GRID_KEYS.filter((k) => !DEFAULT_GRID_KEYS.includes(k));
  assert.ok(missing.length >= 15, `${missing.length} catégories à ajouter`);
  g = addCategory(g, "duo", ids);
  assert.equal(g.cells.length, 22);
  assert.deepEqual(g.cells[21], { id: g.cells[21].id, key: "duo", label: null, anime: null });
  assert.equal(addCategory(g, "duo", ids), g, "déjà dans la grille : inchangée");
  assert.equal(addCategory(g, "ost", ids), g, "une catégorie de départ déjà là : inchangée");
  assert.equal(addCategory(g, "inconnue", ids), g);
  assert.equal(addCategory(g, null, ids), g);
  assert.equal(addCategory(g, "__proto__", ids), g);
  // une catégorie renommée reste « déjà là »
  const renamed = renameCell(g, g.cells[21].id, "Mon duo");
  assert.equal(addCategory(renamed, "duo", ids), renamed);
  // une catégorie retirée peut être rajoutée
  const without = removeCell(g, g.cells[21].id);
  assert.equal(addCategory(without, "duo", ids).cells.length, 22);
  // le plafond
  let full = defaultGrid(ids);
  for (const key of missing) full = addCategory(full, key, ids);
  assert.equal(full.cells.length, Math.min(MAX_GRID_CELLS, GRID_KEYS.length));
  if (GRID_KEYS.length > MAX_GRID_CELLS) assert.equal(addCategory(full, missing.at(-1), ids), full, "grille pleine : inchangée");
  assert.equal(new Set(full.cells.map((c) => c.key)).size, full.cells.length, "jamais deux fois la même catégorie");
  // on ne touche jamais à la grille d'origine
  assert.equal(defaultGrid(ids).cells.length, 21);
});

const V1_KEYS = ["animation", "ost", "story", "mc_m", "best", "mc_f", "villain", "surprise", "letdown"];
const V2_KEYS = ["best", "animation", "story", "ost", "mc_m", "mc_f", "villain", "side", "opening", "ending", "fight", "art", "romance", "comedy", "surprise", "letdown"];
const NEW_SINCE_V2 = ["new_series", "continuing", "film", "donghua", "action"];

test("anciennes grilles jamais touchées (version 1 : 9 cases ; version 2 : 16 cases) : elles prennent la disposition actuelle, chaque animé et chaque nom restent sur leur catégorie", () => {
  const ids = seqIds();
  const saved = {
    v: 1, title: "Ma grille",
    cells: V1_KEYS.map((key, i) => ({ id: `old${i}`, key, label: key === "ost" ? "Ma musique" : null, anime: i % 2 ? { mal_id: 100 + i, title: `A${i}` } : null })),
  };
  // sans numéro de version (le tout premier format) : même traitement
  for (const raw of [saved, JSON.stringify(saved), { ...saved, v: undefined }]) {
    const g = sanitizeGrid(raw, ids);
    assert.equal(g.v, 3);
    assert.equal(g.title, "Ma grille");
    assert.deepEqual(g.cells.map((c) => c.key), DEFAULT_GRID_KEYS, "la disposition de la grille de départ actuelle (anime de l'année en grande case)");
    for (const old of saved.cells) {
      const now = g.cells.find((c) => c.key === old.key);
      assert.equal(now.id, old.id, `${old.key} : même identifiant`);
      assert.equal(now.label, old.label, `${old.key} : même nom`);
      assert.equal(now.anime?.mal_id ?? null, old.anime?.mal_id ?? null, `${old.key} : même animé`);
    }
    assert.equal(g.cells.find((c) => c.key === "ost").label, "Ma musique");
    const added = g.cells.filter((c) => !saved.cells.some((o) => o.key === c.key));
    assert.equal(added.length, 12, "9 anciennes + 12 nouvelles");
    assert.ok(added.every((c) => c.anime === null && c.label === null));
    assert.equal(new Set(g.cells.map((c) => c.id)).size, 21);
    // une fois en version 3, relire ne rajoute plus rien : ce que la personne retire reste retiré
    const trimmed = removeCell(g, g.cells[5].id);
    const again = sanitizeGrid(JSON.stringify(trimmed), ids);
    assert.deepEqual(again, trimmed);
    assert.equal(again.cells.length, 20);
  }
  // version 2 (les 16 cases de départ de la v.14.05 à la v.15.01), jamais touchée : même chose
  const savedV2 = {
    v: 2, title: "Ma grille 2",
    cells: V2_KEYS.map((key, i) => ({ id: `two${i}`, key, label: key === "ost" ? "Ma musique" : null, anime: i % 3 === 0 ? { mal_id: 200 + i, title: `B${i}` } : null })),
  };
  const g2 = sanitizeGrid(JSON.stringify(savedV2), ids);
  assert.equal(g2.v, 3);
  assert.equal(g2.title, "Ma grille 2");
  assert.deepEqual(g2.cells.map((c) => c.key), DEFAULT_GRID_KEYS);
  for (const old of savedV2.cells) {
    const now = g2.cells.find((c) => c.key === old.key);
    assert.deepEqual([now.id, now.label, now.anime?.mal_id ?? null], [old.id, old.label, old.anime?.mal_id ?? null], old.key);
  }
  assert.deepEqual(g2.cells.filter((c) => !savedV2.cells.some((o) => o.key === c.key)).map((c) => c.key), NEW_SINCE_V2, "les 5 nouvelles cases de départ");
  assert.equal(g2.cells.length, 21);
  // et elle s'enregistre en version 3 : relue, elle ne change plus
  assert.deepEqual(sanitizeGrid(JSON.stringify(g2), ids), g2);
});

test("anciennes grilles déjà arrangées : l'ordre ne bouge pas, les nouvelles cases de départ s'ajoutent à la suite une seule fois, sans redonner une case retirée", () => {
  const ids = seqIds();
  const cell = (id, key, extra = {}) => ({ id, key, label: null, anime: null, ...extra });
  // version 2 : « surprise en dernier » retirée, une case perso ajoutée
  const custom2 = { v: 2, cells: [...V2_KEYS.filter((k) => k !== "letdown").map((k, i) => cell(`b${i}`, k)), cell("mine", null, { label: "Mon top" })] };
  const g = sanitizeGrid(JSON.stringify(custom2), ids);
  assert.equal(g.v, 3);
  assert.deepEqual(g.cells.slice(0, 16).map((c) => c.key), [...V2_KEYS.filter((k) => k !== "letdown"), null], "l'ordre d'origine est gardé");
  assert.deepEqual(g.cells.slice(16).map((c) => c.key), NEW_SINCE_V2);
  assert.equal(g.cells.some((c) => c.key === "letdown"), false, "la case retirée ne revient pas");
  assert.equal(g.cells.length, 21);
  assert.deepEqual(sanitizeGrid(JSON.stringify(g), ids), g, "ensuite, plus rien n'est ajouté");
  // une nouvelle catégorie déjà présente (ajoutée à la main) n'est pas ajoutée une 2e fois ; les cases perso restent avant les nouvelles
  const mixed = sanitizeGrid({ v: 1, cells: [{ id: "x1", key: "ost" }, { id: "x2", key: null, label: "Perso" }, { id: "x3", key: "fight" }] }, ids);
  assert.deepEqual(mixed.cells.map((c) => c.key),
    ["ost", null, "fight", "new_series", "continuing", "film", "donghua", "art", "side", "opening", "ending", "action", "comedy", "romance"]);
  // une grille entièrement personnelle n'est pas touchée
  const own = sanitizeGrid({ v: 1, cells: [{ id: "p1", key: null, label: "Mon top" }, { id: "p2", key: null, label: "Mon flop" }] }, ids);
  assert.deepEqual(own.cells.map((c) => c.label), ["Mon top", "Mon flop"]);
  assert.equal(own.v, 3);
  const own2 = sanitizeGrid({ v: 2, cells: [{ id: "p1", key: "duo" }, { id: "p2", key: null, label: "Mon flop" }] }, ids);
  assert.deepEqual(own2.cells.map((c) => c.key), ["duo", null], "version 2 sans aucune case de départ : inchangée");
  // jamais au-delà du plafond
  const big = sanitizeGrid({ v: 1, cells: [{ id: "k0", key: "ost" }, ...Array.from({ length: 29 }, (_, i) => ({ id: `n${i}`, key: null, label: `case ${i}` }))] }, ids);
  assert.equal(big.cells.length, MAX_GRID_CELLS, "30 cases + 3 nouvelles seulement");
  assert.deepEqual(big.cells.slice(30).map((c) => c.key), ["new_series", "continuing", "film"]);
  // une grille déjà en version 3 n'est jamais complétée
  assert.equal(sanitizeGrid({ v: 3, cells: [{ id: "k0", key: "ost" }] }, ids).cells.length, 1);
  // un numéro de version illisible = version 1
  assert.equal(sanitizeGrid({ v: "bizarre", cells: V1_KEYS.map((key, i) => ({ id: `z${i}`, key })) }, ids).cells.length, 21);
  // stockage : la grille d'avant se relit mise à niveau, puis s'enregistre en version 3
  const saved = { v: 1, title: "Ma grille", cells: V1_KEYS.map((key, i) => ({ id: `old${i}`, key, label: null, anime: null })) };
  const store = new Map([[gridKey("brice"), JSON.stringify(saved)]]);
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const loaded = readGrid(storage, "brice", ids);
  assert.equal(loaded.cells.length, 21);
  writeGrid(storage, "brice", loaded);
  assert.equal(JSON.parse(store.get(gridKey("brice"))).v, 3);
  assert.deepEqual(readGrid(storage, "brice", ids), loaded);
});

test("catégories à filtre : Film, ONA et OVA ouvrent le sélecteur sur leur format, Donghua sur « hors Japon » ; les autres ne filtrent rien", () => {
  assert.deepEqual(categoryFilter("film"), { format: "movie" });
  assert.deepEqual(categoryFilter("ona"), { format: "ona" });
  assert.deepEqual(categoryFilter("ova"), { format: "ova" });
  assert.deepEqual(categoryFilter("donghua"), { origin: ORIGIN_OTHER });
  for (const key of ["best", "ost", "mc_m", "inconnue", "__proto__", "constructor", "toString", "", null, undefined]) assert.equal(categoryFilter(key), null, String(key));
  // chaque filtre vise une catégorie du catalogue et un format que le sélecteur connaît
  for (const [key, f] of Object.entries(CATEGORY_FILTERS)) {
    assert.ok(GRID_KEYS.includes(key), key);
    if (f.format) assert.ok(FORMAT_GROUPS.some((g) => g.id === f.format), `${key} : format ${f.format}`);
    assert.ok(Object.isFrozen(f), `${key} : filtre figé`);
  }
  assert.ok(Object.isFrozen(CATEGORY_FILTERS));
  // film, donghua, ONA et OVA sont groupés ensemble dans le catalogue
  const formats = GRID_CATALOG.find((g) => g.id === "formats");
  assert.deepEqual(formats.keys, ["film", "donghua", "ona", "ova"]);
  // hors Japon : « JP » = Japon ; pays inconnu = on ne sait pas, donc non
  assert.equal(isOutsideJapan({ country: "CN" }), true);
  assert.equal(isOutsideJapan({ country: "KR" }), true);
  assert.equal(isOutsideJapan({ country: "other" }), true);
  assert.equal(isOutsideJapan({ country: "JP" }), false);
  assert.equal(isOutsideJapan({ country: "jp" }), false);
  assert.equal(isOutsideJapan({ country: null }), false);
  assert.equal(isOutsideJapan({}), false);
  assert.equal(isOutsideJapan(null), false);
});

test("grille à l'écran : le catalogue s'ouvre sous la carte (jamais dans l'image exportée), 3 colonnes sur téléphone, textes dans les deux langues", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const panel = read("components/awards/GridPanel.jsx");
  const catalog = read("components/awards/CategoryCatalog.jsx");
  assert.match(panel, /import \{ CategoryCatalog \} from "\.\/CategoryCatalog\.jsx"/);
  const iCard = panel.indexOf('data-testid="grid-card"'), iAdd = panel.indexOf('data-testid="grid-add"'), iCat = panel.indexOf("<CategoryCatalog");
  assert.ok(iCard > 0 && iCard < iAdd && iAdd < iCat, "ordre : carte exportée, boutons, catalogue");
  assert.match(panel, /viewColumns\(size, view\.length, isHeroCell\(viewGrid, 0\)\)/);
  assert.match(panel, /3: "grid-cols-3"/);
  assert.match(panel, /4: "grid-cols-3 min-\[560px\]:grid-cols-4"/, "4 colonnes seulement sur écran large");
  assert.match(panel, /6: "grid-cols-3 min-\[560px\]:grid-cols-4 min-\[900px\]:grid-cols-6"/);
  assert.doesNotMatch(panel, /grid-cols-5/, "plus de 5 colonnes : 3, 4 ou 6");
  assert.match(panel, /const CARD_MAX = \{ 3: 560, 4: 680, 6: 960 \}/);
  // la grande case de l'anime de l'année : 2 colonnes × 2 rangées, repérée par isHeroCell, avec sa grande affiche
  assert.match(panel, /hero=\{isHeroCell\(viewGrid, i\)\}/);
  assert.match(panel, /gridColumn: "span 2", gridRow: "span 2"/);
  assert.match(panel, /big=\{hero\}/);
  assert.match(read("components/Poster.jsx"), /big \? \[anime\?\.large_image, anime\?\.image_url\]/, "grande affiche : on essaie d'abord la grande image");
  // Film, Donghua, ONA, OVA : le sélecteur s'ouvre déjà filtré
  assert.match(panel, /\.\.\.categoryFilter\(cell\.key\)/);
  const hub = read("components/awards/AwardsHub.jsx"), picker = read("components/awards/AnimePicker2026.jsx"), api = read("api/awards2026.js");
  assert.match(hub, /initialFormat=\{picker\.format\} initialOrigin=\{picker\.origin\}/);
  assert.match(picker, /initialFormat = "all", initialOrigin = "all"/);
  assert.match(picker, /searchAnime2026\(\{ q, format, origin, sort, limit: PAGE_SIZE, offset: 0 \}\)/);
  assert.match(picker, /searchAnime2026\(\{ q, format, origin, sort, limit: PAGE_SIZE, offset: next \}\)/, "« Voir plus » garde le filtre");
  assert.match(picker, /data-testid="awards-picker-origin"/);
  assert.match(picker, /scrollIntoView\?\.\(\{ inline: "nearest", block: "nearest" \}\)/, "le filtre actif est amené à l'écran sur un petit écran");
  assert.match(panel, /\{!cell\.anime && <span data-no-export="1"[^>]*>\{t\.heroHint\}<\/span>\}/, "la phrase d'accroche de la grande case vide n'est pas dans l'image exportée");
  assert.match(api, /origin === ORIGIN_OTHER \? "&country=neq\.JP" : ""/, "hors Japon = tout pays sauf JP");
  assert.doesNotMatch(panel, /repeat\(3, minmax/, "plus de colonnes écrites en dur");
  assert.match(panel, /aria-expanded=\{catalogOpen\}/);
  // l'image exportée a toujours la mise en page « grand écran » (même image sur téléphone et ordinateur) : la copie dessinée est remise en forme, pas la carte affichée
  assert.match(panel, /adjustClone: \(doc\) =>/);
  assert.match(panel, /data-export-card=""/);
  assert.match(panel, /data-export-cells=""/);
  assert.match(panel, /exportLayout\(cols\)/);
  assert.match(read("utils/posterExport.js"), /adjustClone\?\.\(doc\)/);
  assert.match(catalog, /data-keep-bright=""/, "îlot sombre : mêmes couleurs en thème clair et sombre");
  assert.match(catalog, /role="status"/, "l'ajout est annoncé aux lecteurs d'écran");
  assert.match(catalog, /key === "Escape"/, "Échap ferme le catalogue");
  assert.match(catalog, /GRID_CATALOG\.map/, "le catalogue affiche tous les groupes");
  const fr = AWARDS_I18N.fr, en = AWARDS_I18N.en;
  for (const k of ["gridHint", "addCell", "gridFull", "catalogTitle", "catalogHint", "catalogCount", "catalogUsed", "catalogAdded", "catalogCustom", "catalogClose", "catalogDone", "catalogGroups",
    "heroHint", "originOther", "originOtherHint", "pickerNoneAbroad"]) {
    assert.ok(k in fr && k in en, k);
    assert.equal(typeof fr[k], typeof en[k], `${k} : même type dans les deux langues`);
  }
  for (const t of [fr, en]) {
    assert.ok(t.gridHint(33).includes("33") && t.gridFull(33).includes("33"));
    assert.ok(t.catalogCount(7, 33).includes("7") && t.catalogCount(7, 33).includes("33"));
    assert.ok(t.catalogAdded("Meilleur combat").includes("Meilleur combat"));
  }
  assert.equal(fr.addCell, "+ Ajouter une catégorie");
  assert.equal(en.addCell, "+ Add a category");
});

// ── Mon top 3 : les 3 places ─────────────────────────────────────────────────────────────────────────────────────────────
test("top 3 : choisir un animé remplit la place ; un animé déjà placé échange les deux places (jamais de doublon)", () => {
  let slots = [null, null, null];
  slots = placePick(slots, 0, a26(10));
  slots = placePick(slots, 1, a26(20));
  slots = placePick(slots, 2, a26(30));
  assert.deepEqual(slots.map((s) => s.mal_id), [10, 20, 30]);
  // 30 passe en 1re place : l'ancien n°1 (10) prend sa place
  slots = placePick(slots, 0, a26(30));
  assert.deepEqual(slots.map((s) => s.mal_id), [30, 20, 10]);
  // choisir pour une place vide un animé déjà placé : il se déplace, l'ancienne place devient vide
  slots = clearPick(slots, 2);
  slots = placePick(slots, 2, a26(30));
  assert.deepEqual(slots.map((s) => s?.mal_id ?? null), [null, 20, 30]);
  // même animé, même place : rien ne change
  assert.deepEqual(placePick(slots, 1, a26(20)).map((s) => s?.mal_id ?? null), [null, 20, 30]);
  // remplacer par un autre animé
  assert.deepEqual(placePick(slots, 1, a26(99)).map((s) => s?.mal_id ?? null), [null, 99, 30]);
});

test("top 3 : places invalides ou animé invalide → rien ne change ; la liste d'origine n'est pas modifiée", () => {
  const base = [a26(1), null, null].map((a) => (a ? lightAnime(a) : null));
  const copy = JSON.stringify(base);
  assert.deepEqual(placePick(base, 3, a26(2)), base);
  assert.deepEqual(placePick(base, -1, a26(2)), base);
  assert.deepEqual(placePick(base, 1.5, a26(2)), base);
  assert.deepEqual(placePick(base, 1, { title: "sans identifiant" }), base);
  assert.deepEqual(placePick(null, 0, a26(5)).map((s) => s?.mal_id ?? null), [5, null, null]);
  assert.equal(JSON.stringify(base), copy);
  assert.equal(placePick(base, 1, a26(2)).length, 3);
});

test("top 3 : complet seulement avec 3 animés différents ; comparaison avec ce qui est enregistré", () => {
  let slots = [null, null, null];
  assert.equal(slotsToPicks(slots), null);
  slots = placePick(placePick(slots, 0, a26(1)), 1, a26(2));
  assert.equal(slotsToPicks(slots), null, "il manque la 3e place");
  slots = placePick(slots, 2, a26(3));
  assert.deepEqual(slotsToPicks(slots), [1, 2, 3]);
  assert.equal(sameTop3(slots, [1, 2, 3]), true);
  assert.equal(sameTop3(slots, [1, 3, 2]), false, "même animés, autre ordre : à enregistrer");
  assert.equal(sameTop3(slots, null), false);
  assert.equal(sameTop3([null, null, null], [1, 2, 3]), false);
  assert.deepEqual(slotsToPicks(clearPick(slots, 1)), null);
  assert.deepEqual(clearPick(slots, 7).map((s) => s.mal_id), [1, 2, 3], "place inexistante : rien ne change");
});

test("titre de la grille : nettoyé, limité, vide par défaut", () => {
  const g = defaultGrid(seqIds());
  assert.equal(g.title, "");
  assert.equal(setGridTitle(g, "  Mon   année \n 2026  ").title, "Mon année 2026");
  assert.equal(setGridTitle(g, "x".repeat(300)).title.length, MAX_TITLE_LENGTH);
  assert.equal(setGridTitle(g, null).title, "");
  assert.equal(g.title, "", "grille d'origine intacte");
  assert.equal(sanitizeGrid({ cells: [{ id: "a", key: "ost" }], title: "  Ma   grille " }, seqIds()).title, "Ma grille");
  assert.equal(sanitizeGrid({ cells: [{ id: "a", key: "ost" }], title: 42 }, seqIds()).title, "42");
  assert.equal(sanitizeGrid({ cells: [{ id: "a", key: "ost" }] }, seqIds()).title, "");
});

// ── Sauvegarde sur l'appareil ───────────────────────────────────────────────────────────────────────────────────────────────
test("sauvegarde locale de la grille : par pseudo, relue à l'identique, jamais d'erreur si le stockage est bloqué", () => {
  const store = (() => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, keys: () => [...m.keys()] }; })();
  const ids = seqIds();
  let g = defaultGrid(ids);
  g = setCellAnime(g, g.cells[0].id, a26(5, { image_url: "a.jpg" }));
  g = setGridTitle(renameCell(g, g.cells[1].id, "Mon choix"), "Ma grille");
  writeGrid(store, "alice", g);
  assert.deepEqual(store.keys(), [gridKey("alice")]);
  assert.deepEqual(readGrid(store, "alice", ids), g);
  assert.equal(readGrid(store, "bob", ids).cells.every((c) => !c.anime), true, "un autre compte repart d'une grille vide");
  assert.notEqual(gridKey("alice"), gridKey("bob"));
  assert.equal(readGrid(store, "", ids).cells.length, 21);
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.equal(readGrid(broken, "alice", ids).cells.length, 21);
  assert.doesNotThrow(() => writeGrid(broken, "alice", g));
  assert.equal(readGrid(undefined, "alice", ids).cells.length, 21);
});

test("sauvegarde locale du brouillon du top 3 : places + ce que le serveur a déjà reçu", () => {
  const store = (() => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); } }; })();
  assert.deepEqual(readTop3Draft(store, "alice"), { slots: [null, null, null], savedIds: null });
  let slots = placePick(placePick(null, 0, a26(7)), 2, a26(9));
  writeTop3Draft(store, "alice", { slots, savedIds: null });
  const back = readTop3Draft(store, "alice");
  assert.deepEqual(back.slots.map((s) => s?.mal_id ?? null), [7, null, 9]);
  assert.equal(back.savedIds, null);
  slots = placePick(slots, 1, a26(8));
  writeTop3Draft(store, "alice", { slots, savedIds: [7, 8, 9] });
  const full = readTop3Draft(store, "alice");
  assert.deepEqual(full.savedIds, [7, 8, 9]);
  assert.equal(sameTop3(full.slots, full.savedIds), true);
  assert.notEqual(top3Key("alice"), top3Key("bob"));
  // contenu abîmé : brouillon vide, doublons écartés
  store.setItem(top3Key("eve"), "pas du json");
  assert.deepEqual(readTop3Draft(store, "eve"), { slots: [null, null, null], savedIds: null });
  store.setItem(top3Key("eve"), JSON.stringify({ slots: [a26(1), a26(1), a26(2)], savedIds: [1, 1, 2] }));
  const dup = readTop3Draft(store, "eve");
  assert.equal(new Set(dup.slots.filter(Boolean).map((s) => s.mal_id)).size, dup.slots.filter(Boolean).length, "jamais deux fois le même animé");
  assert.equal(dup.savedIds, null);
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.deepEqual(readTop3Draft(broken, "alice"), { slots: [null, null, null], savedIds: null });
  assert.doesNotThrow(() => writeTop3Draft(broken, "alice", { slots, savedIds: null }));
});

// ── 4. Bloc de fin d'année ──────────────────────────────────────────────────────────────────────────────────────────────
test("le bloc s'affiche jusqu'au 15 janvier 2027 inclus (heure locale), puis disparaît", () => {
  assert.deepEqual({ ...BANNER_LAST_DAY }, { year: 2027, month: 1, day: 15 });
  assert.equal(isBannerSeason(new Date(2026, 10, 26, 12, 0)), true, "26 nov. 2026");
  assert.equal(isBannerSeason(new Date(2026, 11, 25, 9, 0)), true, "Noël");
  assert.equal(isBannerSeason(new Date(2026, 11, 31, 23, 59)), true, "31 déc.");
  assert.equal(isBannerSeason(new Date(2027, 0, 1, 0, 0)), true, "1er janv.");
  assert.equal(isBannerSeason(new Date(2027, 0, 15, 23, 59, 59)), true, "dernier jour, fin de soirée");
  assert.equal(isBannerSeason(new Date(2027, 0, 16, 0, 0, 0)), false, "lendemain, minuit");
  assert.equal(isBannerSeason(new Date(2027, 5, 1)), false);
});

// Stockage de session factice (même interface que sessionStorage)
function fakeStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    dump: () => Object.fromEntries(m),
  };
}

test("fermeture : mémorisée par pseudo ; un autre compte revoit le bloc", () => {
  const s = fakeStorage();
  assert.equal(isBannerDismissed(s, "alice"), false);
  dismissBanner(s, "alice");
  assert.equal(isBannerDismissed(s, "alice"), true, "rechargement de la page : toujours fermé");
  assert.equal(isBannerDismissed(s, "bob"), false);
  assert.equal(isBannerDismissed(s, null), false);
  dismissBanner(s, null);
  assert.equal(isBannerDismissed(s, undefined), true, "visiteur sans compte : clé commune");
  assert.notEqual(bannerKey("alice"), bannerKey("bob"));
});

test("déconnexion : efface les marques de fermeture (le bloc revient à la prochaine connexion) sans toucher au reste", () => {
  const s = fakeStorage({ autre_reglage: "1" });
  dismissBanner(s, "alice"); dismissBanner(s, "bob"); dismissBanner(s, null);
  resetBannerDismissals(s);
  assert.equal(isBannerDismissed(s, "alice"), false);
  assert.equal(isBannerDismissed(s, "bob"), false);
  assert.equal(isBannerDismissed(s, null), false);
  assert.deepEqual(s.dump(), { autre_reglage: "1" });
});

test("stockage indisponible (navigation privée, politique du navigateur) : jamais d'erreur", () => {
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); }, key() { throw new Error("blocked"); }, length: 1 };
  assert.equal(isBannerDismissed(broken, "alice"), false);
  assert.doesNotThrow(() => dismissBanner(broken, "alice"));
  assert.doesNotThrow(() => resetBannerDismissals(broken));
  assert.equal(isBannerDismissed(undefined, "alice"), false);
  assert.doesNotThrow(() => dismissBanner(undefined, "alice"));
  assert.doesNotThrow(() => resetBannerDismissals(undefined));
});

// ── 5. Textes (français / anglais) ──────────────────────────────────────────────────────────────────────────────────────
test("textes : le français et l'anglais ont exactement les mêmes clés, du même type, et rien de vide", () => {
  const fr = AWARDS_I18N.fr, en = AWARDS_I18N.en;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(fr).sort(), "clés différentes entre FR et EN");
  for(const key of Object.keys(fr)) {
    assert.equal(typeof en[key], typeof fr[key], `type différent pour « ${key} »`);
    if(typeof fr[key] === "string") {
      assert.ok(fr[key].trim() && en[key].trim(), `texte vide : ${key}`);
    } else if(typeof fr[key] === "function") {
      for(const lang of [fr, en]) for(const args of [[0, 0, 0], [1, 1, 1], [2, 3, 4]]) {
        const out = lang[key](...args);
        assert.equal(typeof out, "string", `${key}() doit renvoyer du texte`);
        assert.ok(out.trim(), `${key}() renvoie un texte vide`);
        assert.ok(!/undefined|NaN|\[object/.test(out), `${key}(${args}) → « ${out} »`);
      }
    } else {
      assert.deepEqual(Object.keys(en[key]).sort(), Object.keys(fr[key]).sort(), `sous-clés différentes pour « ${key} »`);
    }
  }
});

test("textes : chaque case de grille par défaut a un nom dans les deux langues ; langue inconnue → français", () => {
  for(const lang of ["fr", "en"]) for(const key of DEFAULT_GRID_KEYS) assert.ok(AWARDS_I18N[lang].cellLabels[key], `${lang} : nom manquant pour la case « ${key} »`);
  assert.equal(AWARDS_I18N.fr.cellLabels.mc_m, "Meilleur perso masculin");
  assert.equal(AWARDS_I18N.fr.cellLabels.mc_f, "Meilleur perso féminin");
  assert.equal(AWARDS_I18N.fr.cellLabels.animation, "Meilleure animation");
  assert.equal(AWARDS_I18N.fr.cellLabels.ost, "Meilleure OST");
  assert.equal(awardsText("de"), AWARDS_I18N.fr);
  assert.equal(awardsText("en"), AWARDS_I18N.en);
});

test("textes : le bloc de fin d'année souhaite de bonnes fêtes et annonce la tierlist et la grille (FR et EN)", () => {
  assert.match(AWARDS_I18N.fr.bannerTitle, /bonnes fêtes/i);
  assert.match(AWARDS_I18N.fr.bannerBody, /tierlist/i);
  assert.match(AWARDS_I18N.fr.bannerBody, /grille/i);
  assert.match(AWARDS_I18N.en.bannerTitle, /happy holidays|happy new year|season/i);
  assert.match(AWARDS_I18N.en.bannerBody, /tier ?list/i);
  assert.match(AWARDS_I18N.en.bannerBody, /grid/i);
});

test("textes : le podium du bloc a ses textes ; le libellé d'une place donne le rang, le nom et les points (FR et EN)", () => {
  for(const lang of ["fr", "en"]) {
    const t = AWARDS_I18N[lang];
    for(const k of ["podiumTitle", "podiumSub", "podiumEmpty", "podiumLoading", "hubTabs"]) assert.ok(String(t[k]).trim(), `${lang} : ${k}`);
    const label = t.podiumPlace(2, "Crimson Orchard", 15);
    assert.ok(label.includes("Crimson Orchard") && label.includes("15"), label);
    assert.match(t.podiumPlace(1, "X", 1), /\b1 point\b/, "singulier");
    assert.match(t.podiumPlace(1, "X", 2), /\b2 points\b/, "pluriel");
  }
  assert.match(AWARDS_I18N.fr.podiumPlace(1, "X", 3), /^1er/);
  assert.match(AWARDS_I18N.fr.podiumPlace(3, "X", 3), /^3e/);
  assert.match(AWARDS_I18N.fr.podiumSub, /total des points/i);
  assert.match(AWARDS_I18N.en.podiumSub, /total points/i);
});

test("fenêtre AniMood 2026 : habillage festif de GameModal (croix « Close » conservée), quatre gros onglets accessibles au clavier", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const modal = read("components/Modal.jsx"), hub = read("components/awards/AwardsHub.jsx");
  assert.match(modal, /festive = false, hero = null/);
  assert.equal((modal.match(/aria-label="Close"/g) || []).length, 2, "la croix existe dans la barre de titre classique ET dans l'habillage festif");
  assert.match(hub, /<GameModal[^>]*\bfestive\b/, "la fenêtre utilise l'habillage festif");
  assert.match(hub, /role="tablist"/); assert.match(hub, /role="tab"/); assert.match(hub, /aria-selected/);
  for(const key of ["ArrowRight", "ArrowLeft", "Home", "End"]) assert.ok(hub.includes(`"${key}"`), `touche ${key}`);
  assert.match(hub, /id: "top3"[\s\S]*id: "ranking"[\s\S]*id: "tierlist"[\s\S]*id: "grid"/, "les quatre onglets, dans l'ordre");
  assert.match(hub, /minHeight: 5\d/, "onglets d'au moins 50 px de haut (faciles à viser)");
});

// ── 5. Export en image ────────────────────────────────────────────────────────────────────────────────────────────
test("export PNG : l'image est dessinée en thème sombre (en thème clair, html2canvas butait sur les couleurs oklch())", () => {
  const src = readFileSync(new URL("../src/utils/posterExport.js", import.meta.url), "utf8");
  const clone = /onclone\s*:\s*\(doc\)\s*=>\s*\{[\s\S]*?\n    \},/.exec(src);
  assert.ok(clone, "onclone introuvable dans renderToCanvas");
  assert.match(clone[0], /documentElement\.setAttribute\(\s*"data-theme"\s*,\s*"dark"\s*\)/, "le clone doit passer en thème sombre avant le dessin");
});

test("export PNG : le texte est dessiné à sa vraie place (le GIF de mesure de html2canvas reste « inline » malgré le CSS de base de Tailwind)", () => {
  // html2canvas mesure la ligne de base du texte avec un GIF 1×1 posé dans la vraie page ; en « display:block » (Tailwind) la mesure se trompe de
  // 5 à 7 px et tout le texte de l'image sortait trop bas (noms de cases de la grille coupés en deux).
  const src = readFileSync(new URL("../src/utils/posterExport.js", import.meta.url), "utf8");
  assert.match(MEASURE_IMG_FIX_CSS, /display:inline!important/);
  assert.match(src, /fixTextBaseline\(\);\s*\n\s*const imgs = /, "renderToCanvas doit poser la règle avant de dessiner");
  // La règle reconnaît le GIF par son adresse : si html2canvas change de GIF, ce test le dit au lieu de laisser le texte retomber trop bas.
  const h2c = new URL("../node_modules/html2canvas/dist/html2canvas.js", import.meta.url);
  if(existsSync(h2c)) {
    const probe = /SMALL_IMAGE\s*=\s*'([^']+)'/.exec(readFileSync(h2c, "utf8"));
    assert.ok(probe, "GIF de mesure introuvable dans html2canvas");
    const prefix = /img\[src\^="([^"]+)"\]/.exec(MEASURE_IMG_FIX_CSS)?.[1];
    assert.ok(prefix && probe[1].startsWith(prefix), "la règle ne reconnaît plus le GIF de mesure de html2canvas");
  }
});
