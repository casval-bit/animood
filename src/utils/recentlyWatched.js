// ─── « Derniers vus » du profil : les animés terminés les plus récemment, du plus récent au plus ancien ─────────────────────────────
// Source : `watched`, la liste des animés vus DANS L'ORDRE où ils ont été ajoutés (le dernier ajouté est à la fin).
// Avant, le bloc lisait les statuts « complété » : or les clés numériques d'un objet JavaScript sont toujours rangées par ordre
// CROISSANT, donc « les 5 derniers » étaient en réalité les 5 plus grands numéros d'animé, et regarder ou noter un animé ne changeait rien.

export const RECENT_COUNT = 5;

/**
 * Les identifiants des `limit` derniers animés vus (terminés), le plus récent d'abord.
 *   · un animé « vu » sans statut compte comme terminé (comme dans le journal du profil) ;
 *   · « en cours », « en pause », « abandonné » et « à voir » n'y figurent pas ;
 *   · `hiddenCompleted` : les animés que le membre a masqués de ce bloc ;
 *   · un identifiant en double (ou en texte) n'apparaît qu'une fois.
 */
export function recentlyWatched(me, limit = RECENT_COUNT) {
  const statuses = me?.statuses || {};
  const hidden = new Set((me?.hiddenCompleted || []).map(Number));
  const watched = me?.watched || [];
  const seen = new Set();
  const out = [];
  for (let i = watched.length - 1; i >= 0 && out.length < limit; i--) {
    const id = Number(watched[i]);
    if (!(id > 0) || seen.has(id)) continue;
    seen.add(id);
    if (hidden.has(id)) continue;
    if ((statuses[id] || "completed") !== "completed") continue;
    out.push(id);
  }
  return out;
}
