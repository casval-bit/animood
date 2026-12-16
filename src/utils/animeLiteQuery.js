// ─── Requête groupée des fiches « légères » d'animés (voir api/animeLite.js) ─────────────────────────────────────────────
// Fichier à part, sans dépendance : les tests le lisent directement.

// Ce qu'une vignette, une carte ou le haut de la fiche ouverte ont besoin de montrer tout de suite (la fiche complète arrive juste après).
// Volontairement ABSENT : synopsis, staff, characters, streaming, producers, themes, demographics, trailer_url (les colonnes lourdes).
export const LITE_COLUMNS = "mal_id,title,title_en,title_jp,image_url,large_image,score,scored_by,rank,popularity,year,episodes,duration,type,status,genres,studios,rating";

/** Adresse PostgREST de la requête groupée pour ces ids (un seul appel pour tout le paquet). */
export const liteQuery = (ids) => `anime_cache?mal_id=in.(${ids.join(",")})&select=${LITE_COLUMNS}&limit=${ids.length}`;
