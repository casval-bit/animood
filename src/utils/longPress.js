// ─── Appui long au doigt : l'équivalent du survol pour la carte d'un animé (téléphone, tablette, APK) ──────────────────────────────────────────
// Petite machine à états sans DOM (comme utils/hoverIntent.js) : le composant lui dit ce que fait le doigt, elle décide quand appeler onLongPress.
//   · le doigt reste posé `delay` ms sur une affiche sans bouger de plus de `slop` px : onLongPress(affiche) ;
//   · il bouge davantage (défilement, glissé), se lève ou est repris par le navigateur (pointercancel) avant : rien ne s'ouvre ;
//   · après un appui long, le navigateur peut encore envoyer un « clic » quand le doigt se lève : swallowClick() dit de l'ignorer (une seule fois),
//     sinon la fiche de l'animé s'ouvrirait par-dessus la carte ; recentlyFired() / pending() servent à empêcher le menu « enregistrer l'image ».
// `timers` et `now` sont injectables (tests) ; par défaut setTimeout / clearTimeout / Date.now.

const realTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };

export function createLongPress({ onLongPress, delay = 480, slop = 10, clickGrace = 500, timers = realTimers, now = () => Date.now() } = {}) {
  let timer = null;
  let start = null;          // { x, y } au moment où le doigt se pose
  let target = null;
  let fired = false;         // l'appui long a eu lieu (et son « clic » n'a pas encore été avalé)
  let liftedAt = null;       // quand le doigt s'est levé après l'appui long

  const cancelTimer = () => { if (timer !== null) { timers.clear(timer); timer = null; } start = null; target = null; };
  const afterLift = (grace) => liftedAt === null || now() - liftedAt <= grace;

  return {
    /** Un doigt se pose sur une affiche (`target`) en (x, y). */
    down(x, y, el) {
      cancelTimer(); fired = false; liftedAt = null;
      start = { x, y }; target = el;
      timer = timers.set(() => {
        timer = null;
        fired = true;
        const t = target;
        start = null; target = null;
        onLongPress?.(t);
      }, delay);
    },
    /** Le doigt bouge : au-delà de `slop` px, ce n'est plus un appui long. */
    move(x, y) { if (start && Math.hypot(x - start.x, y - start.y) > slop) cancelTimer(); },
    /** Le doigt se lève, ou le navigateur reprend le geste (défilement). */
    up() { cancelTimer(); if (fired && liftedAt === null) liftedAt = now(); },
    /** Un nouveau toucher qui ne démarre rien (ailleurs que sur une affiche) : on oublie l'appui long précédent. */
    clear() { cancelTimer(); fired = false; liftedAt = null; },
    /** Vrai une seule fois après un appui long : le « clic » de fin de geste doit être ignoré. */
    swallowClick() {
      if (!fired) return false;
      const yes = afterLift(clickGrace);
      fired = false; liftedAt = null;
      return yes;
    },
    /** Un appui long est en cours d'attente. */
    pending: () => timer !== null,
    /** Un appui long vient d'avoir lieu (doigt encore posé, ou levé depuis moins de 1,5 s) : pas de menu contextuel du navigateur. */
    recentlyFired: () => fired && afterLift(1500),
    dispose() { cancelTimer(); fired = false; liftedAt = null; },
  };
}
