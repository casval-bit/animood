// Contenu pour adultes (v.16.01) : jamais affiché, sauf dans la RECHERCHE et dans un PROFIL, et seulement si le réglage
// « Contenu pour adultes » (Paramètres → Préférences) n'est pas sur « Masqué » (réglage par défaut).
// Ici : la règle (src/utils/adultContent.js), le réglage (adultMode.js) et le câblage dans le code des écrans.
// Ce qui se voit à l'écran est vérifié dans le navigateur : tests/e2e/smoke.e2e.mjs, section « Contenu pour adultes ».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  isAdultAnime, ADULT_MODES, DEFAULT_ADULT_MODE, resolveAdultMode, keepsAdult, ADULT_SURFACES, adultTreatment, filterAdult,
  ADULT_COLUMNS, isAnimeCacheRead, withAdultColumns, dropAdult, isVisibleInCalendar,
} from "../src/utils/adultContent.js";

const read = (...p) => readFileSync(new URL(`../${p.join("/")}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const HENTAI = { mal_id: 1, title: "Titre adulte", rating: "Rx - Hentai", genres: [{ name: "Hentai" }] };
const SAFE = { mal_id: 2, title: "Titre tout public", rating: "PG-13", genres: [{ name: "Action" }, { name: "Drame" }] };

// ─── Reconnaître un titre pour adultes ──────────────────────────────────────────────────────────────────────────────────────
test("isAdultAnime : classement Rx, genre ou thème « Hentai » / « Erotica », ou « doujin » dans le titre", () => {
  assert.equal(isAdultAnime({ rating: "Rx - Hentai" }), true);
  assert.equal(isAdultAnime({ rating: "rx - hentai" }), true, "casse");
  assert.equal(isAdultAnime({ genres: [{ name: "Hentai" }] }), true);
  assert.equal(isAdultAnime({ genres: ["Hentai"] }), true, "genres sous forme de simples chaînes (AniList)");
  assert.equal(isAdultAnime({ genres: [{ name: "Action" }], themes: [{ name: "Erotica" }] }), true);
  assert.equal(isAdultAnime({ title: "Quelque chose Doujin" }), true);
  assert.equal(isAdultAnime({ title_english: "Some Doujinshi" }), true, "objet Jikan : title_english");
  assert.equal(isAdultAnime({ title_japanese: "同人アニメ" }), true, "objet Jikan : title_japanese");
  assert.equal(isAdultAnime({ title_jp: "同人アニメ" }), true, "anime_cache : title_jp");
});

test("isAdultAnime : un titre tout public (ou une valeur vide) n'est jamais pris pour adulte", () => {
  assert.equal(isAdultAnime(SAFE), false);
  assert.equal(isAdultAnime({ rating: "R - 17+ (violence & profanity)" }), false, "« R - 17+ » n'est pas « Rx »");
  assert.equal(isAdultAnime({ title: "Hentai Kamen" }), false, "le mot « hentai » dans un titre ne suffit pas (Hentai Kamen est un animé comique)");
  for (const v of [null, undefined, {}, { genres: null }, { genres: "Hentai" }, { rating: 5 }]) assert.equal(isAdultAnime(v), false, JSON.stringify(v));
});

// ─── Le réglage ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
test("réglage : trois choix, « masqué » par défaut, et toute valeur abîmée redonne « masqué »", () => {
  assert.deepEqual(ADULT_MODES, ["hide", "blur", "show"]);
  assert.equal(DEFAULT_ADULT_MODE, "hide");
  for (const m of ADULT_MODES) assert.equal(resolveAdultMode(m), m);
  for (const v of [null, undefined, "", "HIDE", "yes", 1, {}, "show "]) assert.equal(resolveAdultMode(v), "hide", JSON.stringify(v));
  assert.equal(keepsAdult("hide"), false);
  assert.equal(keepsAdult("blur"), true);
  assert.equal(keepsAdult("show"), true);
  assert.equal(keepsAdult(undefined), false, "pas de réglage : on ne garde rien");
});

// ─── La règle : où le réglage s'applique ────────────────────────────────────────────────────────────────────────────────────
test("règle : un titre adulte n'est montré que dans la recherche et le profil, selon le réglage ; ailleurs, jamais", () => {
  assert.deepEqual(ADULT_SURFACES, ["search", "profile"]);
  for (const mode of ADULT_MODES) {
    for (const surface of ["search", "profile", "home", "other", "calendar", "forum", undefined]) {
      assert.equal(adultTreatment(SAFE, surface, mode), "show", `tout public, ${surface}, ${mode}`);
    }
    for (const surface of ["home", "other", "calendar", "forum", "tierlist", undefined]) {
      assert.equal(adultTreatment(HENTAI, surface, mode), "hide", `adulte, ${surface}, ${mode} : jamais, même réglé sur « affiché »`);
    }
  }
  for (const surface of ADULT_SURFACES) {
    assert.equal(adultTreatment(HENTAI, surface, "hide"), "hide");
    assert.equal(adultTreatment(HENTAI, surface, "blur"), "blur");
    assert.equal(adultTreatment(HENTAI, surface, "show"), "show");
    assert.equal(adultTreatment(HENTAI, surface, "n'importe quoi"), "hide", "réglage inconnu : masqué");
    assert.equal(adultTreatment(HENTAI, surface, undefined), "hide", "pas de réglage : masqué");
  }
});

test("filterAdult : retire les titres à masquer à cet endroit, garde l'ordre, accepte une liste de lignes", () => {
  const list = [SAFE, HENTAI, { ...SAFE, mal_id: 3 }];
  assert.deepEqual(filterAdult(list, "search", "hide").map(a => a.mal_id), [2, 3]);
  assert.deepEqual(filterAdult(list, "search", "blur").map(a => a.mal_id), [2, 1, 3], "flouté : le titre reste (c'est l'affiche qui est floutée)");
  assert.deepEqual(filterAdult(list, "search", "show").map(a => a.mal_id), [2, 1, 3]);
  assert.deepEqual(filterAdult(list, "other", "show").map(a => a.mal_id), [2, 3], "ailleurs : jamais");
  assert.deepEqual(filterAdult([{ anime: HENTAI }, { anime: SAFE }], "profile", "hide", r => r.anime).map(r => r.anime.mal_id), [2]);
  assert.deepEqual(filterAdult(null, "search", "show"), [], "pas une liste : liste vide");
});

test("calendrier : jamais de titre adulte, même s'il est dans ma liste", () => {
  assert.equal(isVisibleInCalendar(HENTAI), false);
  assert.equal(isVisibleInCalendar(HENTAI, { 1: "completed" }), false, "plus d'exception pour ma propre liste");
  assert.equal(isVisibleInCalendar(SAFE), true);
});

// ─── Lectures de la base : « refus par défaut » dans sb.query ───────────────────────────────────────────────────────────────
test("isAnimeCacheRead : seulement les LECTURES de anime_cache", () => {
  assert.equal(isAnimeCacheRead("anime_cache?mal_id=eq.1"), true);
  assert.equal(isAnimeCacheRead("anime_cache"), true);
  assert.equal(isAnimeCacheRead("anime_cache?select=title", { method: "GET" }), true);
  assert.equal(isAnimeCacheRead("anime_cache?on_conflict=mal_id", { method: "POST" }), false, "écriture");
  assert.equal(isAnimeCacheRead("anime_cache?mal_id=eq.1", { method: "delete" }), false, "écriture (casse)");
  for (const p of ["profiles?username=eq.bob", "anime_cache_old?x=1", "posts?anime_id=eq.1", "mood_pts_v4?mal_id=eq.1"]) assert.equal(isAnimeCacheRead(p), false, p);
});

test("withAdultColumns : ajoute genres et rating à `select=`, une seule fois, sans toucher au reste", () => {
  assert.deepEqual(ADULT_COLUMNS, ["genres", "rating"]);
  assert.equal(withAdultColumns("anime_cache?mal_id=eq.1&select=mal_id,title"), "anime_cache?mal_id=eq.1&select=mal_id,title,genres,rating");
  assert.equal(withAdultColumns("anime_cache?select=mal_id,genres&limit=5"), "anime_cache?select=mal_id,genres,rating&limit=5", "ajoute seulement ce qui manque");
  assert.equal(withAdultColumns("anime_cache?select=mal_id,rating,genres"), "anime_cache?select=mal_id,rating,genres", "déjà là : inchangé");
  assert.equal(withAdultColumns("anime_cache?select=*"), "anime_cache?select=*", "tout est déjà demandé");
  assert.equal(withAdultColumns("anime_cache?mal_id=eq.1"), "anime_cache?mal_id=eq.1", "sans `select`, tout est déjà demandé");
  assert.equal(withAdultColumns("anime_cache?select=mal_id,studio:studios(name)"), "anime_cache?select=mal_id,studio:studios(name)", "sélection avec liaison : on n'y touche pas");
  assert.equal(withAdultColumns("anime_cache?select=mal_id"), "anime_cache?select=mal_id,genres,rating");
});

test("dropAdult : retire les titres adultes d'une liste de lignes ; autre chose qu'une liste : renvoyé tel quel", () => {
  assert.deepEqual(dropAdult([SAFE, HENTAI]).map(r => r.mal_id), [2]);
  assert.deepEqual(dropAdult([]), []);
  assert.equal(dropAdult(null), null);
  assert.deepEqual(dropAdult({ ok: true }), { ok: true });
});

// ─── Le réglage enregistré dans l'appareil ──────────────────────────────────────────────────────────────────────────────────
test("adultMode : lu depuis localStorage, enregistré par setAdultMode, « masqué » si le stockage est bloqué", async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  try {
    store.set("animood_adult", "blur");
    const { getAdultMode, setAdultMode, adultKept, subscribeAdultMode, ADULT_STORAGE_KEY } = await import("../src/utils/adultMode.js?fresh=1");
    assert.equal(ADULT_STORAGE_KEY, "animood_adult");
    assert.equal(getAdultMode(), "blur", "valeur déjà enregistrée");
    assert.equal(adultKept(), true);
    let calls = 0;
    const off = subscribeAdultMode(() => calls++);
    setAdultMode("hide");
    assert.equal(getAdultMode(), "hide");
    assert.equal(store.get("animood_adult"), "hide", "enregistré dans l'appareil");
    assert.equal(adultKept(), false);
    assert.equal(calls, 1, "les écrans abonnés sont prévenus");
    setAdultMode("pas un réglage");
    assert.equal(getAdultMode(), "hide", "valeur invalide : masqué");
    off();
    setAdultMode("show");
    assert.equal(calls, 2, "plus prévenu après désabonnement");
    // stockage bloqué (navigation privée stricte, cookies refusés) : le réglage marche pour la session, sans erreur
    globalThis.localStorage = { getItem() { throw new Error("bloqué"); }, setItem() { throw new Error("bloqué"); } };
    assert.doesNotThrow(() => setAdultMode("blur"));
    assert.equal(getAdultMode(), "blur");
  } finally { delete globalThis.localStorage; }
});

test("adultMode : sans réglage enregistré, c'est « masqué »", async () => {
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  try {
    const { getAdultMode, adultKept } = await import("../src/utils/adultMode.js?fresh=2");
    assert.equal(getAdultMode(), "hide");
    assert.equal(adultKept(), false);
  } finally { delete globalThis.localStorage; }
});

// ─── Câblage : le code des écrans suit la règle ─────────────────────────────────────────────────────────────────────────────
test("sb.query : refus par défaut des titres adultes sur anime_cache ; seuls la fiche, la recherche et le profil les demandent", () => {
  const sb = read("src", "api", "supabase.js");
  assert.match(sb, /async query\(path, \{ adult = false, \.\.\.opts \} = \{\}\)/, "option `adult`, fausse par défaut");
  assert.match(sb, /isAnimeCacheRead\(path, opts\)/);
  assert.match(sb, /withAdultColumns\(path\)/);
  assert.match(sb, /dropAdult\(/);
  const calls = [...sb.matchAll(/this\.query\([^)]*\{ adult: true \}\)/g)].length;
  assert.equal(calls, 1, "dans supabase.js, seule la lecture d'une fiche (getAnimeFromCache) demande les titres adultes");
  assert.match(sb, /getAnimeFromCache[\s\S]{0,300}\{ adult: true \}/);
  // tout le reste du code : une poignée d'appels seulement, tous identifiés
  const callers = ["src/api/animeLite.js", "src/utils/adultIds.js", "src/api/jikan.js", "src/components/DesktopAnimeSearch.jsx"];
  for (const f of callers) assert.match(read(...f.split("/")), /adult/, `${f} tient compte de l'option`);
});

test("recherche et profil : l'option « adulte » ne part que si le réglage n'est pas « masqué »", () => {
  const search = read("src", "views", "SearchView.jsx");
  assert.match(search, /searchAnime\(trimmed, type, \{ adult: adultKept\(\) \}\)/);
  assert.match(search, /fetchTitleSuggestions\(val, 10, \{ adult: adultKept\(\) \}\)/);
  assert.match(search, /surface="search"/, "la grille de résultats applique le réglage ; les grilles « populaires » et « du moment » ne le font pas");
  assert.equal([...search.matchAll(/surface="search"/g)].length, 1, "une seule grille de la recherche concerne le réglage");
  const profile = read("src", "views", "ProfileView.jsx");
  assert.match(profile, /\{ adult: adultKept\(\) \}/, "la recherche de l'éditeur de listes du profil");
  assert.match(read("src", "api", "animeLite.js"), /\{ adult: true \}/, "le profil lit les titres adultes, ses cartes décident ensuite");
  const api = read("src", "api", "search.js");
  assert.match(api, /sfw:\s*!adult/, "l'API Jikan reçoit sfw=true tant que le réglage est « masqué »");
});

test("calendrier, tierlist : plus d'exception « sauf si c'est dans ma liste »", () => {
  const cal = read("src", "components", "search", "AiringCalendar.jsx");
  assert.match(cal, /isVisibleInCalendar\(a\)/);
  assert.ok(!/isVisibleInCalendar\(a, myStatuses\)/.test(cal));
  const tier = read("src", "components", "Tierlist.jsx");
  assert.ok(!/mineIds\.has\(r\.mal_id\)/.test(tier), "la tierlist ne garde plus un titre adulte parce qu'il est dans ma liste");
  assert.match(tier, /!isAdultAnime\(r\)/);
});

test("posts du fil, sujets du forum, rôles d'une personne : un animé adulte cité n'est ni nommé ni montré", () => {
  const ids = read("src", "utils", "adultIds.js");
  assert.match(ids, /export function useAdultId\(/);
  assert.match(ids, /export function useAdultIdSet\(/);
  assert.match(ids, /export async function findAdultIds\(/);
  assert.match(ids, /\{ adult: true \}/, "la demande de vérification lit aussi les titres adultes (c'est justement pour les reconnaître)");
  const feed = read("src", "views", "FeedView.jsx");
  assert.match(feed, /useAdultId\(post\.anime_id\)/, "carte d'un post");
  assert.match(feed, /post\.anime_title && !adultAnime/, "le titre cité disparaît (le texte du post reste)");
  assert.match(feed, /useAdultIdSet\(feed\.map\(p => p\.anime_id\)\)/, "colonne « Animés dont on parle »");
  assert.match(feed, /!adultAnimeIds\.has\(Number\(p\.anime_id\)\)/);
  assert.match(read("src", "components", "ForumExplorer.jsx"), /useAdultId\(th\.anime_id\)/, "sujet du forum");
  assert.match(read("src", "views", "ProfileView.jsx"), /useAdultId\(post\.anime_id\)/, "mes posts, dans le profil");
  assert.match(read("src", "components", "PersonModal.jsx"), /findAdultIds\(/, "rôles d'une personne (Jikan ne dit pas si l'animé est adulte)");
});

test("la fiche d'un animé suit le réglage, comme la recherche et le profil ; l'aperçu d'un lien partagé ne le montre jamais", () => {
  const modal = read("src", "components", "AnimeDetailModal.jsx");
  assert.match(modal, /adultTreatment\(a, "search", adultMode\)/);
  assert.match(modal, /data-adult-hidden/);
  assert.match(modal, /data-adult-reveal/);
  const share = read("api", "share.js");
  assert.match(share, /isAdultAnime\(a\)\) return null/, "titre adulte : aperçu par défaut du site (pas d'affiche, pas de résumé)");
});

test("réglage : trois boutons dans Paramètres → Préférences, avec leurs textes en français et en anglais", () => {
  const settings = read("src", "views", "SettingsView.jsx");
  assert.match(settings, /ADULT_MODES\.map\(id => \{/, "un bouton par réglage (masqué, flouté, affiché)");
  assert.match(settings, /data-adult-mode=\{id\}/);
  assert.match(settings, /setAdultMode\(id\)/);
  const i18n = read("src", "constants", "settingsI18n.js");
  for (const key of ["adultTitle", "adultHint", "adultHide", "adultHideDesc", "adultBlur", "adultBlurDesc", "adultShow", "adultShowDesc"]) {
    assert.equal([...i18n.matchAll(new RegExp(`\\b${key}\\b`, "g"))].length >= 2, true, `${key} existe en français et en anglais`);
  }
});

test("textes de l'étiquette « 18+ » et du message « contenu masqué » en français et en anglais", async () => {
  const { ADULT_I18N } = await import("../src/constants/adultI18n.js");
  for (const lang of ["fr", "en"]) {
    for (const key of ["badge", "locked", "blurred", "hiddenTitle", "hiddenText", "hiddenButton", "reveal", "hide"]) {
      assert.equal(typeof ADULT_I18N[lang][key], "string", `${lang}.${key}`);
      assert.ok(ADULT_I18N[lang][key].length > 0, `${lang}.${key} vide`);
    }
  }
});

test("la FAQ explique le réglage (français et anglais) au lieu de dire que ces titres n'existent pas", () => {
  const faq = read("src", "constants", "infoModalI18n.js");
  assert.match(faq, /Seules la recherche et les profils peuvent les montrer[\s\S]{0,160}Contenu pour adultes/);
  assert.match(faq, /Only search and profiles can show them[\s\S]{0,160}Adult content/);
});
