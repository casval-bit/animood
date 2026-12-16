// Contenu pour adultes (hentai, Rx, « doujin »).
//
// RÈGLE (v.16.01) : un titre pour adultes n'est affiché NULLE PART, sauf dans la RECHERCHE et dans un PROFIL, et seulement si le réglage
// « Contenu pour adultes » (Paramètres → Préférences) n'est pas sur « Masqué » (réglage par défaut). Sur « Flouté », l'affiche reste floutée
// tant qu'on ne la survole pas ; sur « Affiché », tout est normal dans ces deux endroits.
//
// Comment c'est tenu :
//  1. api/supabase.js (sb.query) retire les titres adultes de TOUTE lecture de anime_cache, sauf si l'appelant dit { adult: true }
//     (recherche, profil, fiche d'un animé) : un écran oublié ne peut donc pas en laisser passer.
//  2. Les écrans qui reçoivent ces titres appliquent ensuite adultTreatment() : rien, affiche floutée ou affichage normal.
// Ce fichier n'importe rien : il se teste tel quel sous Node (tests/adultContent.test.mjs).

const names = (list) => (Array.isArray(list) ? list : []).map(g => String(g?.name ?? g ?? "").toLowerCase());

export function isAdultAnime(a) {
  if(!a) return false;
  if(/^rx\b/i.test(String(a.rating || ""))) return true; // « Rx - Hentai » (MAL / Jikan)
  const tags = [...names(a.genres), ...names(a.themes)];
  if(tags.some(n => n === "hentai" || n === "erotica" || n === "doujin" || n === "doujinshi")) return true; // AniList met « Hentai » dans les genres
  // anime_cache (title_en, title_jp) ou objet Jikan (title_english, title_japanese)
  return /\bdoujin(shi)?\b|同人/i.test(`${a.title || ""} ${a.title_en || ""} ${a.title_english || ""} ${a.title_jp || ""} ${a.title_japanese || ""}`);
}

// ─── Le réglage ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const ADULT_MODES = ["hide", "blur", "show"];    // masqué · flouté · affiché
export const DEFAULT_ADULT_MODE = "hide";
/** Réglage à utiliser pour une valeur enregistrée : un choix valide est gardé, tout le reste (rien, valeur abîmée) donne « masqué ». */
export const resolveAdultMode = (v) => (ADULT_MODES.includes(v) ? v : DEFAULT_ADULT_MODE);
/** Faut-il garder les titres adultes dans ce que la base renvoie ? Seulement quand le réglage n'est pas « masqué ». */
export const keepsAdult = (mode) => resolveAdultMode(mode) !== "hide";

// ─── Les endroits ────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Les deux seuls endroits où le réglage s'applique (partout ailleurs : jamais de titre adulte). */
export const ADULT_SURFACES = ["search", "profile"];

/** Ce qu'il faut faire de cet animé à cet endroit : "show" (normal), "blur" (affiche floutée) ou "hide" (ne rien montrer). */
export function adultTreatment(anime, surface, mode) {
  if(!isAdultAnime(anime)) return "show";
  return ADULT_SURFACES.includes(surface) ? resolveAdultMode(mode) : "hide";
}

/** La liste sans les animés à masquer à cet endroit. `pick` extrait l'animé d'un élément (ex. une ligne { anime, … }). */
export const filterAdult = (list, surface, mode, pick = (x) => x) =>
  (Array.isArray(list) ? list : []).filter(x => adultTreatment(pick(x), surface, mode) !== "hide");

// ─── Lectures de la base (api/supabase.js) ───────────────────────────────────────────────────────────────────────────────────
/** Colonnes dont isAdultAnime a besoin : ajoutées aux lectures de anime_cache qui ne les demandent pas. */
export const ADULT_COLUMNS = ["genres", "rating"];

/** Est-ce une LECTURE de anime_cache (les écritures ne sont pas touchées) ? */
export const isAnimeCacheRead = (path, opts = {}) =>
  /^anime_cache(\?|$)/.test(String(path)) && (!opts.method || String(opts.method).toUpperCase() === "GET");

/** Ajoute genres et rating à `select=` quand il est présent (sans `select`, ou avec `*`, tout est déjà demandé). */
export function withAdultColumns(path) {
  return String(path).replace(/([?&]select=)([^&]*)/, (all, head, cols) => {
    if(cols === "*" || /[()*]/.test(cols)) return all;           // tout est demandé, ou sélection compliquée (ex. liaison) : on n'y touche pas
    const have = cols.split(",");
    const missing = ADULT_COLUMNS.filter(c => !have.includes(c));
    return missing.length ? `${head}${cols},${missing.join(",")}` : all;
  });
}

/** Les lignes sans les titres adultes (autre chose qu'une liste : renvoyé tel quel). */
export const dropAdult = (rows) => (Array.isArray(rows) ? rows.filter(r => !isAdultAnime(r)) : rows);

// Le calendrier ne montre plus JAMAIS de titre adulte (avant : seulement s'il était dans ma liste)
export const isVisibleInCalendar = (a) => !isAdultAnime(a);
