// ─── Chargement par lots ───────────────────────────────────────────────────────────────────────────────────────────────
// Rassemble les demandes `load(id)` faites à quelques millisecondes d'écart et les envoie par paquets : UNE requête pour 50 animés au lieu
// d'une requête par animé. Sur un profil de 300 animés, c'est 6 requêtes légères au lieu de 300 requêtes lourdes qui se faisaient aussi
// concurrence avec le téléchargement des affiches.
//
//   fetchMany(ids)  → Map (ou objet) id → valeur ; un id absent du résultat donne `null`. Une erreur donne `null` pour tout le paquet
//                     (l'appelant décide quoi faire d'un null : ici il retombe sur la méthode d'avant).
//   size            ids par paquet          delay  attente (ms) pour laisser les demandes s'accumuler
//   parallel        paquets en vol en même temps : les premiers arrivent vite, au lieu que tout arrive à la fin en se partageant le débit
//
// Une même demande faite deux fois (avant ou pendant l'envoi) ne part qu'une fois : les deux reçoivent la même réponse.
export function createBatchLoader({ fetchMany, size = 50, delay = 20, parallel = 3 }) {
  const waiting = new Map();    // id → [resolve…] : demandé, pas encore répondu (en file ou en vol)
  const queue = [];             // ids à envoyer, dans l'ordre des demandes
  let timer = null, running = 0;

  const run = async (ids) => {
    let got;
    try { got = await fetchMany(ids); } catch { got = null; }
    for(const id of ids) {
      const resolvers = waiting.get(id) || [];
      waiting.delete(id);
      const value = got instanceof Map ? got.get(id) : got?.[id];
      for(const resolve of resolvers) resolve(value ?? null);
    }
  };

  const pump = () => {
    while(running < parallel && queue.length) {
      const ids = queue.splice(0, size);
      running++;
      run(ids).finally(() => { running--; pump(); });
    }
  };

  const load = (id) => new Promise((resolve) => {
    const resolvers = waiting.get(id);
    if(resolvers) { resolvers.push(resolve); return; }
    waiting.set(id, [resolve]);
    queue.push(id);
    if(!timer) timer = setTimeout(() => { timer = null; pump(); }, delay);
  });

  return { load, pending: () => waiting.size };
}
