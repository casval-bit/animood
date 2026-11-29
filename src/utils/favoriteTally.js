// ─── Forum : « Les plus ajoutés en favoris » ────────────────────────────────────────────────────────────────────────────────────────
// Dans la base, deux listes par membre : `favorites` (le top 5 de la page du profil) et `highlights` (la liste « Favoris », le cœur des fiches).
// Les deux comptent, et un membre compte UNE seule fois par animé même s'il l'a dans les deux. Aucun chiffre inventé.

/** Pour chaque animé : le nombre de membres qui l'ont dans leur top 5 ou leurs favoris. Renvoie { [mal_id]: nombre }. */
export function tallyFavorites(profiles) {
  const counts = {};
  for (const p of profiles || []) {
    const ids = new Set([...(p?.favorites || []), ...(p?.highlights || [])].map(Number).filter((n) => n > 0));
    ids.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
  }
  return counts;
}

/** Les `limit` animés les plus présents : [{ id, count }], du plus au moins ajouté (à égalité, le plus petit numéro d'animé d'abord). */
export function topFavorites(profiles, limit = 5) {
  return Object.entries(tallyFavorites(profiles))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id, count]) => ({ id: Number(id), count }));
}
