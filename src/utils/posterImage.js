// ─── Affiches d'animés : bonne taille selon l'écran, repli dessiné ici ──────────────────────────────────────────────
// Pourquoi ce fichier : jusqu'ici toutes les grilles chargeaient l'affiche en GRAND format (≈ 425 px de large, 3 à 4 fois plus lourde que
// le format moyen ≈ 225 px), même pour une vignette de 36 px, et chaque affiche absente appelait un service extérieur (placehold.co).
//
//   posterSources(anime, { sizes, big })  → { src, srcSet, sizes, candidates } : le navigateur choisit lui-même le fichier utile
//                                           (écran 1× ou petite vignette → moyen ; écran dense ou grande carte → grand)
//   thumbUrl(anime)                       → adresse du format moyen d'abord, pour les vignettes fixes de moins de ~110 px
//   posterImgProps(anime, options)        → attributs prêts pour <img {...} /> (src, srcSet, sizes, chargement différé, repli)
//   onPosterError(event, fallback)        → si le fichier choisi ne charge pas : l'autre taille d'abord, puis la fausse affiche
//   placeholderImage(w, h, couleur)       → fausse affiche dessinée ici (data:image/svg+xml) : aucune requête, jamais en panne
//
// Les adresses viennent de MAL (…/1234.jpg = moyen, …/1234l.jpg = grand) ou d'AniList (une seule taille, la même dans image_url et large_image :
// dans ce cas on ne propose qu'un fichier).

export const MEDIUM_WIDTH = 225;   // largeur d'une affiche MAL « image_url »
export const LARGE_WIDTH = 425;    // … « large_image_url »

// `sizes` : la largeur que prend l'affiche à l'écran, pour que le navigateur choisisse entre les deux fichiers.
export const POSTER_SIZES = {
  card: "(max-width: 639px) 34vw, 200px",    // grilles de cartes (recherche, studios) : 3 colonnes sur téléphone, 4 à 6 sur grand écran
  tile: "(max-width: 639px) 30vw, 130px",    // tuiles d'affiche seule (profil, listes)
  hero: "(max-width: 639px) 45vw, 260px",    // les 3 grandes cartes de résultat de l'accueil (2 colonnes sur téléphone, 3 ensuite)
};

const clean = (u) => (typeof u === "string" && u.trim() && !/\s/.test(u.trim()) ? u.trim() : null);   // une adresse avec un espace casserait data-candidates

/** { medium, large } : les deux adresses connues pour cet animé, qu'il vienne de Jikan (images.jpg…) ou d'une ligne de la base (image_url…). */
export function posterUrls(anime) {
  return {
    medium: clean(anime?.images?.jpg?.image_url) || clean(anime?.image_url),
    large: clean(anime?.images?.jpg?.large_image_url) || clean(anime?.large_image),
  };
}

/** Format moyen d'abord (vignettes de moins de ~110 px de large), le grand si le moyen manque. null s'il n'y a aucune affiche. */
export function thumbUrl(anime) {
  const { medium, large } = posterUrls(anime);
  return medium || large || null;
}

/**
 * Quelle(s) adresse(s) donner à <img> :
 *  - les deux tailles existent et diffèrent → src = moyen + srcSet (225w, 425w) + sizes : le navigateur choisit ;
 *  - une seule taille (ou deux identiques, cas des affiches AniList) → src seul ;
 *  - `big` (grande affiche : bandeau, cadre rempli) → on garde le grand format, le petit serait flou.
 * `candidates` : toutes les adresses à essayer, dans l'ordre, si l'affiche choisie ne charge pas (voir onPosterError).
 */
export function posterSources(anime, { sizes = POSTER_SIZES.card, big = false } = {}) {
  const { medium, large } = posterUrls(anime);
  if(!medium && !large) return { src: null, candidates: [] };
  if(big) {
    const first = large || medium;
    return { src: first, candidates: [...new Set([first, medium, large].filter(Boolean))] };
  }
  if(!medium || !large || medium === large) {
    const only = medium || large;
    return { src: only, candidates: [only] };
  }
  return { src: medium, srcSet: `${medium} ${MEDIUM_WIDTH}w, ${large} ${LARGE_WIDTH}w`, sizes, candidates: [medium, large] };
}

// ─── Fausse affiche, dessinée ici ─────────────────────────────────────────────────────────────────────────────────────
// Même rendu qu'avant (fond 1a1a2e, point d'interrogation 818cf8) mais sans appeler un service extérieur : plus de requête perdue pour chaque
// affiche manquante, et elle s'affiche aussi sans réseau. Couleurs en chiffres hexadécimaux SANS « # » (comme dans l'ancienne adresse placehold.co) :
// ce sont les couleurs d'une image, pas du thème, et les outils de palette (npm run palettes) ne doivent pas les prendre pour des couleurs de texte.
const drawn = new Map();
export function placeholderImage(w = 300, h = 450, fg = "818cf8", bg = "1a1a2e") {
  const key = [w, h, fg, bg].join("|");
  let uri = drawn.get(key);
  if(!uri) {
    const size = Math.round(Math.min(w, h) * 0.34);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#${bg}"/>`
      + `<text x="${w / 2}" y="${h / 2}" fill="#${fg}" font-family="system-ui,sans-serif" font-size="${size}" font-weight="700" text-anchor="middle" dominant-baseline="central">?</text></svg>`;
    uri = "data:image/svg+xml," + encodeURIComponent(svg);
    drawn.set(key, uri);
  }
  return uri;
}

export const POSTER_FALLBACK = placeholderImage(300, 450);              // affiche (2:3)
export const BANNER_FALLBACK = placeholderImage(700, 300);              // bandeau de la fiche
export const PERSON_FALLBACK = placeholderImage(120, 120);              // personnes, personnages, avatars
export const VOICE_FALLBACK = placeholderImage(36, 36, "c084fc");       // acteurs de doublage (violet)

/**
 * onError d'une affiche : si le fichier choisi est cassé on essaie l'autre taille (une fois chacune), puis la fausse affiche. Jamais de boucle :
 * la fausse affiche est une image intégrée, elle ne peut pas échouer, et une affiche déjà remplacée n'est plus touchée.
 */
export function onPosterError(e, fallback = POSTER_FALLBACK) {
  const img = e?.currentTarget || e?.target;
  if(!img) return;
  const bad = img.currentSrc || img.getAttribute("src") || "";
  if(bad === fallback) return;
  const failed = (img.dataset.failed || "").split(" ").filter(Boolean);
  if(bad && !failed.includes(bad)) failed.push(bad);
  img.dataset.failed = failed.join(" ");
  const next = (img.dataset.candidates || "").split(" ").filter(Boolean).find((u) => !failed.includes(u));
  img.removeAttribute("srcset");               // sinon le navigateur continue de choisir dans srcset et ignore src
  img.removeAttribute("sizes");
  img.src = next || fallback;
}

/** Attributs d'une <img> d'affiche : <img {...posterImgProps(anime)} alt={…} className={…} />. `priority` : image visible tout de suite (haut de page). */
export function posterImgProps(anime, { sizes = POSTER_SIZES.card, big = false, priority = false, fallback = POSTER_FALLBACK } = {}) {
  const s = posterSources(anime, { sizes, big });
  const props = {
    src: s.src || fallback,
    decoding: "async",
    loading: priority ? "eager" : "lazy",
    onError: (e) => onPosterError(e, fallback),
  };
  if(s.srcSet) { props.srcSet = s.srcSet; props.sizes = s.sizes; }
  if(s.candidates.length > 1) props["data-candidates"] = s.candidates.join(" ");
  if(priority) props.fetchPriority = "high";
  return props;
}
