// ─── Grille d'affiches réordonnable : glisser-déposer à la souris, au doigt, et au clavier ───────────────────────────────────────────
// Utilisée par les fenêtres des listes du profil (listes perso et Favoris). Les règles de calcul sont dans utils/reorder.js (testées) ;
// ce composant ne fait que brancher les gestes dessus.
//   · souris / stylet : on attrape l'affiche n'importe où et on la tire (au-delà de 6 px ; avant, c'est un clic : la fiche s'ouvre comme avant) ;
//   · doigt : on attrape la BARRE ⠿ sous l'affiche (le reste de l'affiche garde son rôle : faire défiler, appui long = carte de l'animé ; la barre
//     n'existe que sur un écran tactile et ne cache rien de l'affiche) ;
//   · clavier : Maj + flèches déplace l'affiche d'une place (ou d'une rangée), Maj + Début / Fin la met en tête / en queue ;
//   · pendant le geste : l'affiche suit le pointeur, les autres s'écartent en glissant, une case pointillée montre où elle se posera ;
//     près du haut ou du bas de la fenêtre, le défilement se fait tout seul ; Échap annule ; relâcher au-dessus du fond de la fenêtre ne la ferme pas ;
//   · l'ordre n'est transmis (onReorder) qu'au relâchement, une seule fois, avec la liste complète dans son nouvel ordre.
// Le parent affiche chaque élément (renderItem) et enregistre l'ordre ; ici rien n'est écrit nulle part.
import { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import { moveItem, slotOf, nearestCell, autoScrollSpeed, keyMoveTarget, gridColumns, uniqueKeys } from "../utils/reorder.js";

const THRESHOLD = { mouse: 6, pen: 6, touch: 4 };           // distance (px) avant qu'un appui devienne un glissement
const LIFT = "scale(1.06)";
const SLIDE = "transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)";

/** Le plus proche parent qui défile (la fenêtre qui contient la liste), s'il y en a un. */
function scrollParent(el) {
  for(let p = el?.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/**
 * ids        : identifiants dans l'ordre à afficher
 * onReorder  : (nouveauxIds) => void — appelé au relâchement (ou après un déplacement au clavier) si l'ordre a changé
 * renderItem : (id, index, { lifted, sorting }) => nœud — `lifted` : c'est l'affiche tenue ; `sorting` : un geste est en cours (la carte de survol doit se taire)
 * nameOf     : (id) => nom lu par les lecteurs d'écran
 * labels     : { list, handle(nom), picked(nom, place, total), moved(nom, place, total), cancelled } — textes (voir PROFILE_I18N)
 */
export function SortableGrid({ ids, onReorder, renderItem, nameOf, labels, className = "", itemClassName = "", disabled = false }) {
  const n = ids.length;
  const keys = useMemo(() => uniqueKeys(ids), [ids]);
  const rootRef = useRef(null);
  const itemRefs = useRef([]);
  const latest = useRef({ ids, onReorder, labels, nameOf });
  const release = useRef(null);            // { index, dx, dy, at } : petite animation d'arrivée de l'affiche lâchée
  const focusAfter = useRef(null);         // place à refocaliser après un déplacement au clavier
  const gesture = useRef(null);            // geste en cours : { abort }
  const [drag, setDrag] = useState(null);  // pendant le geste : { from, to, tx, ty, cells }
  const [note, setNote] = useState("");    // annonce pour les lecteurs d'écran

  useLayoutEffect(() => { latest.current = { ids, onReorder, labels, nameOf }; });
  useEffect(() => () => gesture.current?.abort(), []);

  // Après un changement d'ordre : l'affiche lâchée glisse de là où elle a été lâchée jusqu'à sa place ; au clavier, le focus suit l'affiche
  useLayoutEffect(() => {
    const r = release.current;
    release.current = null;
    if(r && Date.now() - r.at < 600 && (r.dx || r.dy)) {
      const el = itemRefs.current[r.index];
      if(el) {
        el.style.transition = "none";
        el.style.transform = `translate(${r.dx}px, ${r.dy}px) ${LIFT}`;
        void el.offsetWidth;                                  // fixe le point de départ avant d'animer
        el.style.transition = "transform 170ms cubic-bezier(0.2, 0.8, 0.2, 1)";
        el.style.transform = "";
        setTimeout(() => { if(el.style.transition.startsWith("transform 170ms")) el.style.transition = ""; }, 240);
      }
    }
    if(focusAfter.current !== null) {
      itemRefs.current[focusAfter.current]?.querySelector("button:not([data-sort-handle])")?.focus();
      focusAfter.current = null;
    }
  }, [ids]);

  const begin = (e, index) => {
    if(disabled || n < 2) return;
    if((e.pointerType || "mouse") === "mouse" && e.button !== 0) return;
    if(e.target.closest?.("[data-no-drag]")) return;
    const type = e.pointerType || "mouse";
    // Au doigt (qui fait défiler la page) : seulement par la poignée. Le stylet fait pareil sur un appareil tactile ; sur un PC à tablette graphique
    // (pas d'écran tactile, donc pas de poignée affichée), il se comporte comme la souris.
    const needsHandle = type === "touch" || (type === "pen" && !!window.matchMedia?.("(any-pointer: coarse)").matches);
    if(needsHandle && !e.target.closest?.("[data-sort-handle]")) return;
    gesture.current?.abort();

    const root = rootRef.current;
    const g = { index, pointerId: e.pointerId, type, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY,
      active: false, raf: 0, cells: null, grab: null, scroller: null, last: null };
    const prevSelect = document.body.style.userSelect, prevCursor = document.body.style.cursor;

    const local = () => { const r = root.getBoundingClientRect(); return { px: g.x - r.left - root.clientLeft, py: g.y - r.top - root.clientTop }; };

    const activate = () => {
      const els = itemRefs.current.slice(0, latest.current.ids.length);
      if(els.length !== latest.current.ids.length || els.some(el => !el)) return false;
      g.cells = els.map(el => ({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }));
      g.scroller = scrollParent(root);
      const { px, py } = local();
      g.grab = { x: px - g.cells[index].left, y: py - g.cells[index].top };
      g.active = true;
      document.body.style.userSelect = "none";
      document.body.style.cursor = "grabbing";
      const L = latest.current;
      setNote(L.labels.picked(L.nameOf(L.ids[index]), index + 1, L.ids.length));
      return true;
    };

    // Où est l'affiche tenue et quelle place vise-t-elle, d'après le pointeur (et le défilement automatique si le pointeur est près du bord)
    const compute = (scroll) => {
      let speed = 0;
      if(scroll && g.scroller) {
        const r = g.scroller.getBoundingClientRect();
        speed = autoScrollSpeed(g.y, r.top, r.bottom);
        if(speed) g.scroller.scrollTop += Math.round(speed) || Math.sign(speed);
      }
      const { px, py } = local();
      const c = g.cells[index];
      g.last = { to: Math.max(0, nearestCell(g.cells, px, py)), tx: Math.round(px - g.grab.x - c.left), ty: Math.round(py - g.grab.y - c.top) };
      return speed;
    };

    const frame = () => {
      g.raf = 0;
      if(!g.active) return;
      const speed = compute(true), { to, tx, ty } = g.last;
      setDrag(prev => (prev && prev.to === to && prev.tx === tx && prev.ty === ty ? prev : { from: index, to, tx, ty, cells: g.cells }));
      if(speed) g.raf = requestAnimationFrame(frame);          // pointeur immobile près du bord : le défilement continue
    };

    const finish = (commit) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", lost);
      if(g.raf) cancelAnimationFrame(g.raf);
      gesture.current = null;
      if(!g.active) return;                                       // un simple clic : le clic suit son cours (la fiche s'ouvre)
      document.body.style.userSelect = prevSelect;
      document.body.style.cursor = prevCursor;
      // Le « clic » qui suit le relâchement ne doit rien faire : ni ouvrir la fiche, ni fermer la fenêtre si on a relâché sur le fond
      const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener("click", stop, true);
      setTimeout(() => window.removeEventListener("click", stop, true), 0);
      const L = latest.current;
      if(commit) compute(false);                                 // la place visée à l'instant du relâchement, même si aucune image n'a encore été dessinée
      const last = g.last;
      if(commit && last && last.to !== index) {
        const c = g.cells;
        release.current = { index: last.to, dx: c[index].left + last.tx - c[last.to].left, dy: c[index].top + last.ty - c[last.to].top, at: Date.now() };
        setNote(L.labels.moved(L.nameOf(L.ids[index]), last.to + 1, L.ids.length));
        L.onReorder(moveItem(L.ids, index, last.to));
      } else setNote(commit ? L.labels.moved(L.nameOf(L.ids[index]), index + 1, L.ids.length) : L.labels.cancelled);
      setDrag(null);
    };

    const move = (ev) => {
      if(ev.pointerId !== g.pointerId) return;
      g.x = ev.clientX; g.y = ev.clientY;
      if(!g.active) {
        if(Math.hypot(g.x - g.startX, g.y - g.startY) < (THRESHOLD[g.type] || 6)) return;
        if(!activate()) { finish(false); return; }
      }
      if(!g.raf) g.raf = requestAnimationFrame(frame);
    };
    const up = (ev) => { if(ev.pointerId !== g.pointerId) return; g.x = ev.clientX; g.y = ev.clientY; finish(true); };
    const cancel = (ev) => { if(ev.pointerId === g.pointerId) finish(false); };
    const key = (ev) => { if(ev.key === "Escape" && g.active) { ev.stopPropagation(); ev.preventDefault(); finish(false); } };
    const lost = () => finish(false);                            // la fenêtre du navigateur perd le focus en plein geste

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", lost);
    gesture.current = { abort: () => finish(false) };
  };

  // Clavier : Maj + flèches / Début / Fin
  const onKeyDown = (e, index) => {
    if(disabled || !e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    const cells = itemRefs.current.slice(0, n).filter(Boolean).map(el => ({ left: el.offsetLeft, top: el.offsetTop }));
    const to = keyMoveTarget(e.key, index, n, gridColumns(cells));
    if(to === null) return;
    e.preventDefault();
    e.stopPropagation();
    focusAfter.current = to;
    setNote(labels.moved(nameOf(ids[index]), to + 1, n));
    onReorder(moveItem(ids, index, to));
  };

  const cells = drag?.cells;
  return (
    <>
      <div ref={rootRef} role="list" aria-label={labels.list} className={className} style={{ position: "relative" }}>
        {drag && cells && cells[drag.to] && (
          <span aria-hidden="true" data-sort-slot="" style={{ position: "absolute", left: cells[drag.to].left, top: cells[drag.to].top, width: cells[drag.to].width,
            height: cells[drag.to].height, borderRadius: 12, pointerEvents: "none", border: "2px dashed rgba(var(--ac-a78bfa),0.75)", background: "rgba(var(--ac-8b5cf6),0.14)" }} />
        )}
        {ids.map((id, i) => {
          const lifted = !!drag && drag.from === i;
          let style;
          if(drag && cells) {
            if(lifted) style = { transform: `translate(${drag.tx}px, ${drag.ty}px) ${LIFT}`, transition: "none", zIndex: 30, filter: "drop-shadow(0 14px 16px rgba(0,0,0,0.5))", willChange: "transform" };
            else {
              const s = slotOf(i, drag.from, drag.to);
              style = { transform: `translate(${cells[s].left - cells[i].left}px, ${cells[s].top - cells[i].top}px)`, transition: SLIDE, willChange: "transform" };
            }
          }
          return (
            <div key={keys[i]} ref={el => { itemRefs.current[i] = el; }} role="listitem" data-sort-item="" data-sort-id={id} data-lifted={lifted ? "1" : undefined}
              onPointerDown={e => begin(e, i)} onKeyDown={e => onKeyDown(e, i)} onDragStart={e => e.preventDefault()}
              className={`group relative ${itemClassName}`} style={style}>
              {renderItem(id, i, { lifted, sorting: !!drag })}
              {!disabled && n > 1 && (
                <button type="button" tabIndex={-1} aria-hidden="true" data-sort-handle="" title={labels.handle(nameOf(id))} onContextMenu={e => e.preventDefault()}
                  className="mt-1 hidden h-6 w-full items-center justify-center rounded-lg text-[15px] leading-none [@media(any-pointer:coarse)]:flex"
                  style={{ touchAction: "none", WebkitTouchCallout: "none", userSelect: "none", background: "rgba(var(--fg-rgb),0.1)", color: "rgba(var(--fg-rgb),0.6)" }}>⠿</button>
              )}
            </div>
          );
        })}
      </div>
      <div role="status" aria-live="polite" className="sr-only" data-sort-status="">{note}</div>
    </>
  );
}
