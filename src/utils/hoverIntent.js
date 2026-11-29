// ─── Intention de survol : quand ouvrir et quand fermer la carte d'un animé ───────────────────────────────────────────────────
// Petite machine à états sans DOM : le composant lui dit ce que fait le pointeur, elle décide quand appeler onShow / onHide.
//   · il faut marquer l'arrêt sur une affiche (dwell, ~380 ms) pour que la carte s'ouvre : traverser une grille ne déclenche rien ;
//   · carte déjà ouverte : passer d'une affiche à l'autre la change après un court délai (switchDelay, ~120 ms), sans la fermer entre les deux ;
//   · quitter l'affiche pour aller sur la carte (ou l'inverse) ne la ferme pas : un délai de grâce (hideDelay, ~180 ms) laisse traverser l'interstice ;
//   · carte écartée par un clic, Échap ou l'ouverture de la fiche (dismiss) : rien ne se rouvre sous un pointeur resté immobile — le navigateur renvoie une
//     « entrée » sur ce qui se trouve désormais sous lui (l'affiche cachée par la carte, ou la page pendant le chargement de la fiche) — tant qu'il n'a pas
//     bougé d'au moins quietDistance (6 px) ;
//   · canShow (facultatif) : appelé au moment d'ouvrir, il peut refuser — l'affiche n'est plus sous le pointeur (une fenêtre s'est ouverte par-dessus).
// `target` est n'importe quelle valeur comparable avec === (en pratique l'élément du DOM de l'affiche : deux affiches du même animé restent distinctes).
// `timers` est injectable (tests) ; par défaut setTimeout / clearTimeout.

const realTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };

export function createHoverIntent({ onShow, onHide, canShow, dwell = 380, switchDelay = 120, hideDelay = 180, quietDistance = 6, timers = realTimers } = {}) {
  let shown = null;          // cible dont la carte est ouverte
  let pending = null;        // cible en attente d'ouverture
  let showTimer = null;
  let hideTimer = null;
  let quiet = null;          // { x, y } : position du pointeur quand la carte a été écartée ; tant qu'il n'a pas bougé de quietDistance, rien ne s'ouvre

  const cancelShow = () => { if (showTimer !== null) { timers.clear(showTimer); showTimer = null; } pending = null; };
  const cancelHide = () => { if (hideTimer !== null) { timers.clear(hideTimer); hideTimer = null; } };
  const close = () => { if (shown !== null) { shown = null; onHide?.(); } };
  const leave = () => {
    cancelShow();
    if (shown !== null && hideTimer === null) hideTimer = timers.set(() => { hideTimer = null; close(); }, hideDelay);
  };
  const hideNow = () => { cancelShow(); cancelHide(); close(); };

  return {
    /** Le pointeur est sur une affiche. */
    overTarget(target) {
      if (quiet) return;
      cancelHide();
      if (target === shown) { cancelShow(); return; }
      if (target === pending) return;
      cancelShow();
      pending = target;
      showTimer = timers.set(() => {
        showTimer = null;
        const t = pending;
        pending = null;
        if (canShow && canShow(t) === false) { leave(); return; }   // l'affiche n'est plus sous le pointeur : rien ne s'ouvre (une carte déjà ouverte se ferme comme si on avait quitté l'affiche)
        shown = t;
        onShow?.(t);
      }, shown !== null ? switchDelay : dwell);
    },
    /** Ouverture immédiate, sans attendre l'arrêt (appui long au doigt) : la carte reste jusqu'à un appui ailleurs, un défilement ou Échap. */
    showNow(target) {
      quiet = null; cancelShow(); cancelHide();
      if (target === shown) return;
      shown = target;
      onShow?.(target);
    },
    /** Le pointeur est sur la carte ouverte : elle reste, rien d'autre ne s'ouvre. */
    overCard() { cancelHide(); cancelShow(); },
    /** Le pointeur n'est ni sur une affiche ni sur la carte (ou a quitté la fenêtre). */
    leave,
    /** Fermeture immédiate (défilement, fenêtre qui perd le focus…). */
    hideNow,
    /** Carte écartée par un geste (clic ailleurs, Échap, ouverture de la fiche) : fermée tout de suite, et rien ne se rouvre sous un pointeur resté immobile en (x, y). */
    dismiss(x, y) {
      hideNow();
      quiet = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;      // position inconnue : pas de mode « calme »
    },
    /** Le pointeur (souris, stylet) est en (x, y). En mode « calme », renvoie true à l'instant où il a assez bougé pour que le survol reprenne. */
    moved(x, y) {
      if (!quiet || Math.hypot(x - quiet.x, y - quiet.y) < quietDistance) return false;
      quiet = null;
      return true;
    },
    isQuiet: () => quiet !== null,
    /** Arrêt définitif (démontage) : plus aucun minuteur, plus d'appel. */
    dispose() { cancelShow(); cancelHide(); shown = null; quiet = null; },
    isOpen: () => shown !== null,
    current: () => shown,
  };
}
