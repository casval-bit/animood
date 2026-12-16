// ─── Fiches d'animés « légères » pour les affiches d'un profil ───────────────────────────────────────────────────────────
// Avant : chaque affiche d'un profil (Journal, Listes, Favoris, profil d'un autre membre) déclenchait SA requête, qui ramenait la fiche
// COMPLÈTE de l'animé (synopsis, équipe, personnages, plateformes…) alors qu'il ne faut que l'affiche et le titre. Sur un journal de
// 300 animés : 300 requêtes lourdes en parallèle, qui retardaient aussi le téléchargement des images.
// Maintenant : une requête par paquet de 50 animés, uniquement les colonnes utiles (voir utils/batchLoader.js). La fiche complète reste
// chargée à l'ouverture d'un animé (AnimeDetailModal → jikan.getAnime), et ces fiches légères n'entrent JAMAIS dans apiCache de jikan.js
// (sinon jikan.getAnime les prendrait pour des fiches complètes).
import { sb } from "./supabase.js";
import { jikan, supabaseRowToAnime } from "./jikan.js";
import { createBatchLoader } from "../utils/batchLoader.js";
import { liteQuery } from "../utils/animeLiteQuery.js";

async function fetchRows(ids) {
  // `adult: true` : un titre adulte dans la liste d'un profil est lu ; ce sont les cartes (AnimePoster, MiniPoster) qui le masquent ou le floutent
  const rows = await sb.query(liteQuery(ids), { adult: true });
  return new Map((rows || []).map((r) => [r.mal_id, supabaseRowToAnime(r)]));
}

const loader = createBatchLoader({ fetchMany: fetchRows, size: 50, delay: 20, parallel: 3 });
const memo = new Map();                                     // id → fiche : revenir sur le profil ne refait aucune requête
const inFlight = new Map();                                 // id → promesse : la même fiche demandée deux fois en même temps ne part qu'une fois

// Les animés absents de notre base (pas encore synchronisés) ou un paquet en erreur : méthode d'avant, une fiche à la fois via Jikan.
const viaJikan = (id) => jikan.getAnime(id).then((r) => r?.data || null).catch(() => null);

/** Fiche légère d'un animé (ou null si introuvable). Les appels rapprochés partent ensemble dans la même requête. */
export function loadAnimeLite(id) {
  const key = Number(id);
  if(!key) return Promise.resolve(null);
  if(memo.has(key)) return Promise.resolve(memo.get(key));
  if(inFlight.has(key)) return inFlight.get(key);
  const p = loader.load(key)
    .then((a) => a || viaJikan(key))
    .then((a) => { if(a) memo.set(key, a); return a; })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}
