// ─── Réordonner une liste par glisser-déposer : les règles, sans écran (tout est testé dans tests/reorder.test.mjs) ───────────────────────
// components/SortableGrid.jsx branche la souris, le doigt et le clavier sur ces fonctions. Ici : ni DOM ni React.
//   · moveItem        : la liste réordonnée (l'originale n'est jamais modifiée) ;
//   · slotOf          : où va chaque élément PENDANT le glissement (les autres s'écartent, l'élément saisi prend la place visée) ;
//   · nearestCell     : quelle place du quadrillage est visée, d'après la position du pointeur ;
//   · autoScrollSpeed : vitesse de défilement quand le pointeur approche du bord de la fenêtre ;
//   · keyMoveTarget   : où va l'élément avec Maj + flèches / Début / Fin ; gridColumns : combien de colonnes (pour Maj + haut / bas) ;
//   · uniqueKeys      : une clé React stable par élément, même si un identifiant apparaît deux fois dans la liste.

/** Déplace l'élément `from` à la place `to` (liste neuve). `to` hors de la liste est ramené au bord ; `from` hors de la liste ne change rien. */
export function moveItem(list, from, to) {
  const out = Array.isArray(list) ? [...list] : [];
  const n = out.length;
  if(!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= n) return out;
  const target = Math.max(0, Math.min(n - 1, to));
  if(target === from) return out;
  const [item] = out.splice(from, 1);
  out.splice(target, 0, item);
  return out;
}

/**
 * Place où s'affiche l'élément d'origine `i` quand `from` est glissé jusqu'à la place `to` : c'est exactement ce que donnerait moveItem,
 * mais sans toucher à la liste (pendant le geste, rien n'est enregistré).
 */
export function slotOf(i, from, to) {
  if(i === from) return to;
  if(from < to && i > from && i <= to) return i - 1;
  if(from > to && i >= to && i < from) return i + 1;
  return i;
}

/**
 * Place du quadrillage visée par le pointeur (x, y). `cells` : [{ left, top, width, height }] dans le même repère que (x, y), une par place.
 * La place qui contient le pointeur ; sinon la plus proche (les creux entre deux cases ne laissent jamais le geste « dans le vide »).
 * À distance égale, la place dont le centre est le plus proche, puis la première. -1 s'il n'y a aucune place.
 */
export function nearestCell(cells, x, y) {
  let best = -1, bestEdge = Infinity, bestCenter = Infinity;
  (cells || []).forEach((c, i) => {
    const dx = Math.max(c.left - x, 0, x - (c.left + c.width));
    const dy = Math.max(c.top - y, 0, y - (c.top + c.height));
    const edge = Math.hypot(dx, dy);
    const center = Math.hypot(x - (c.left + c.width / 2), y - (c.top + c.height / 2));
    if(edge < bestEdge || (edge === bestEdge && center < bestCenter)) { best = i; bestEdge = edge; bestCenter = center; }
  });
  return best;
}

/**
 * Vitesse de défilement (px par image) quand le pointeur est en `pos` et que la zone défilante va de `start` à `end` (même repère).
 * Rien au milieu ; dans les `edge` px du haut (valeur négative) ou du bas (positive), de plus en plus vite jusqu'à `max` ; au-delà du bord, `max`.
 * Sur une zone très petite, la bande de bord ne dépasse jamais le tiers de la zone (le milieu reste calme).
 */
export function autoScrollSpeed(pos, start, end, { edge = 56, max = 18 } = {}) {
  const size = end - start;
  if(!(size > 0) || !Number.isFinite(pos)) return 0;
  const zone = Math.min(edge, size / 3);
  if(pos < start + zone) return -max * Math.min(1, (start + zone - pos) / zone);
  if(pos > end - zone) return max * Math.min(1, (pos - (end - zone)) / zone);
  return 0;
}

/**
 * Nouvelle place d'un élément déplacé au clavier (touche Maj tenue) : ← → d'une place, ↑ ↓ d'une rangée (`cols` colonnes), Début / Fin aux bords.
 * null si la touche ne déplace rien, ou si l'élément ne peut pas aller plus loin (déjà en tête ou en queue).
 */
export function keyMoveTarget(key, index, total, cols = 1) {
  if(!(total > 1) || !Number.isInteger(index) || index < 0 || index >= total) return null;
  const c = Math.max(1, Math.floor(cols) || 1);
  const raw = key === "ArrowLeft" ? index - 1 : key === "ArrowRight" ? index + 1
    : key === "ArrowUp" ? index - c : key === "ArrowDown" ? index + c
    : key === "Home" ? 0 : key === "End" ? total - 1 : null;
  if(raw === null) return null;
  const to = Math.max(0, Math.min(total - 1, raw));
  return to === index ? null : to;
}

/** Nombre de colonnes d'un quadrillage : les cases de la première rangée (même hauteur de départ, à 2 px près). 1 s'il n'y en a pas. */
export function gridColumns(cells) {
  if(!cells?.length) return 1;
  const top = cells[0].top;
  let n = 0;
  for(const c of cells) { if(Math.abs(c.top - top) <= 2) n++; else break; }
  return Math.max(1, n);
}

/** Une clé par élément : l'identifiant lui-même, suivi de « #1 », « #2 »… s'il apparaît plusieurs fois (React exige des clés différentes). */
export function uniqueKeys(ids) {
  const seen = new Map();
  return (ids || []).map((id) => {
    const k = String(id);
    const n = seen.get(k) || 0;
    seen.set(k, n + 1);
    return n ? `${k}#${n}` : k;
  });
}

/** Deux listes contiennent-elles les mêmes éléments dans le même ordre ? */
export const sameOrder = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]);
