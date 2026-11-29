// ─── Carte des affiches : survol à la souris, appui long au doigt — site, appli de bureau et APK ──────────────────────────────────
// Marquer un temps d'arrêt (~0,4 s) sur une affiche (recherche, profil, moodboard…) avec la souris, ou la garder le doigt posé (~0,5 s) sur un écran
// tactile, ouvre une petite carte à côté d'elle : infos de l'animé et actions immédiates — note sur 10 (dix étoiles), vu, favori (cœur), watchlist, statut,
// listes — sans ouvrir la fiche. Un visiteur sans compte (mode invité) voit les infos et une invitation à se connecter, pas les actions. Inspiré de la carte de survol de Millimetre.
//   · une seule instance, montée dans App.jsx (Shell) ; les affiches se signalent avec {...quickProps(id)} (attribut data-quick-anime, utils/quickActions.js) ;
//   · le minutage de la souris (arrêt, passage d'une affiche à l'autre, délai de grâce) est dans utils/hoverIntent.js, celui du doigt (appui long, tolérance de
//     mouvement, « clic » de fin de geste avalé) dans utils/longPress.js, les changements du profil dans utils/quickActions.js : tous trois testés ;
//   · au doigt, la carte reste ouverte jusqu'à un toucher ailleurs, un défilement ou la touche Échap ; une affiche touchée brièvement ouvre sa fiche comme avant ;
//   · à la souris, une carte écartée (clic, Échap, titre de la carte → fiche) ne se rouvre pas sous un pointeur resté immobile — le navigateur lui renvoie une
//     « entrée » sur l'affiche que la carte cachait, et sinon elle réapparaîtrait par-dessus la fiche — ; et elle ne s'ouvre que si l'affiche est vraiment
//     sous le pointeur (pas cachée par une fenêtre ouverte entre-temps) ;
//   · la carte est un îlot sombre (data-keep-bright) : lisible dans les deux thèmes ; elle ne recouvre jamais l'en-tête (84 px dans l'appli de bureau, où c'est
//     aussi la zone « déplacer la fenêtre ») ; sur téléphone elle se cale sur la largeur de l'écran et ses étoiles grossissent (index.css).
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "../context/useApp.js";
import { useLang } from "../context/useLang.js";
import { useSound } from "../context/SoundContext.jsx";
import { sb } from "../api/supabase.js";
import { apiCache, supabaseRowToAnime } from "../api/jikan.js";
import { saveUserScore } from "../api/userVotes.js";
import { overlayProps } from "../utils/desktopWindow.js";
import { createHoverIntent } from "../utils/hoverIntent.js";
import { createLongPress } from "../utils/longPress.js";
import {
  STATUS_CHOICES, hasWatched, isOnWatchlist, isHighlighted, scoreOf, statusOf, listsContaining,
  withWatchedToggled, withWatchlistToggled, withHighlightToggled, withStatus, withRating, withListToggled,
  starFills, placeCard, keepCard,
} from "../utils/quickActions.js";
import { episodeMinutes, genreNames, studioNames, yearOf, popularityRank, posterOf } from "../utils/animeFacts.js";
import { QUICK_CARD_I18N } from "../constants/quickCardI18n.js";
import { COMMON_I18N } from "../constants/commonI18n.js";
import { STATUS_LABELS, STATUS_COLORS } from "../constants/statuses.js";
import { BookmarkIcon, EyeIcon } from "./ui.jsx";
import { useGuestT } from "../hooks/useGuestT.js";
import { GuestSignInCard } from "./GuestGate.jsx";

// 372 px sur un écran large ; sur téléphone, la largeur de l'écran moins une marge de 12 px de chaque côté
const CARD_W = "min(372px, calc(100vw - 24px))";
const GOLD = "#fbbf24";

// ── Données : une ligne de anime_cache par animé et par session (ou ce que la fiche animé a déjà chargé) ─────────────────────────
const rowsById = new Map();        // id → ligne reçue
const missingIds = new Set();      // id absents du cache : on ne les redemande pas à chaque survol
const inFlight = new Map();        // id → requête en cours (partagée)
const knownRow = (id) => apiCache[`anime-${id}`]?.data || rowsById.get(id) || null;

function loadRow(id) {
  const known = knownRow(id);
  if (known) return Promise.resolve(known);
  if (missingIds.has(id)) return Promise.resolve(null);
  if (!inFlight.has(id)) {
    inFlight.set(id, sb.getAnimeFromCache(id)
      .then((r) => { if (r) rowsById.set(id, r); else missingIds.add(id); return r || null; })
      .catch(() => null)                                   // réseau : on réessaiera au prochain survol
      .finally(() => inFlight.delete(id)));
  }
  return inFlight.get(id);
}

/** Titre et affiche lus dans l'élément survolé : de quoi afficher quelque chose avant l'arrivée des données. */
function seedFromElement(el) {
  const img = el.matches?.("img") ? el : el.querySelector?.("img");
  return { title: (img?.getAttribute("alt") || "").trim(), img: img?.currentSrc || img?.getAttribute("src") || "" };
}

// ── Souris : où est le pointeur, et sur quoi ──────────────────────────────────────────────────────────────────────────
const pointer = { x: NaN, y: NaN };                          // dernière position connue de la souris (ou du stylet)
const inCard = (node) => node instanceof Element && !!node.closest("[data-quick-card]");
const posterAt = (node) => (node instanceof Element && !inCard(node) ? node.closest("[data-quick-anime]") : null);
/** L'affiche est-elle bien ce qui se trouve sous le pointeur ? Une fenêtre ouverte par-dessus pendant le temps d'arrêt la cache : alors rien ne s'ouvre. Position inconnue : on ne bloque rien. */
function isUnderPointer(poster) {
  if (!Number.isFinite(pointer.x) || !Number.isFinite(pointer.y)) return true;
  const hit = document.elementFromPoint(pointer.x, pointer.y);
  return !!hit && posterAt(hit) === poster;
}

// ── Petits éléments d'interface ─────────────────────────────────────────────────────────────────────────────────────────────
function StarShape({ color }) {
  return (
    <svg width="100%" height="100%" viewBox="0 0 24 24" aria-hidden="true" style={{ display: "block" }}>
      <path d="M12 2.6l2.8 5.9 6.4.9-4.7 4.5 1.1 6.4L12 17.2l-5.6 3.1 1.1-6.4L2.8 9.4l6.4-.9z" fill={color} />
    </svg>
  );
}

/** Dix étoiles, une par point : chacune est un bouton (1 à 10), comme dans la fiche de l'animé. Les cases se touchent : survoler la rangée ne laisse aucun trou. */
function Stars({ score, preview, onHover, onRate, t }) {
  const fills = starFills(preview || score);
  return (
    <div role="group" aria-label={t.yourRating} onPointerLeave={() => onHover(0)} style={{ display: "flex" }}>
      {fills.map((f, i) => (
        <button key={i} type="button" data-quick-star={i + 1} aria-label={t.rateTitle(i + 1)} title={t.rateTitle(i + 1)} aria-pressed={score === i + 1}
          onPointerEnter={() => onHover(i + 1)} onClick={() => onRate(i + 1)}
          style={{ flex: "1 1 0", minWidth: 0, height: "var(--qc-cell, 30px)", padding: 0, border: 0, background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span aria-hidden="true" style={{ display: "block", width: "min(var(--qc-star, 26px), 100%)", aspectRatio: "1" }}>
            <StarShape color={f ? GOLD : "rgba(var(--fg-rgb),0.22)"} />
          </span>
        </button>
      ))}
    </div>
  );
}

function ActionButton({ active, tint, onClick, label, title, children }) {
  return (
    <button type="button" onClick={onClick} title={title} aria-pressed={!!active}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center", gap: 6, height: 34, borderRadius: 10, cursor: "pointer",
        fontSize: 11.5, fontWeight: 800, whiteSpace: "nowrap",
        color: active ? "var(--text-1)" : "var(--text-2)",
        background: active ? `rgba(${tint},0.22)` : "rgba(var(--fg-rgb),0.06)",
        border: `1px solid ${active ? `rgba(${tint},0.6)` : "rgba(var(--fg-rgb),0.1)"}`,
        boxShadow: active ? `0 0 14px rgba(${tint},0.28)` : "none",
        transition: "background .15s, border-color .15s, box-shadow .15s",
      }}>
      {children}<span>{label}</span>
    </button>
  );
}

function PanelButton({ open, onClick, children, label }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={open} title={label}
      style={{
        display: "flex", alignItems: "center", gap: 7, minWidth: 0, height: 34, padding: "0 10px", borderRadius: 10, cursor: "pointer",
        fontSize: 11.5, fontWeight: 700, color: "var(--text-1)", textAlign: "left",
        background: open ? "rgba(var(--fg-rgb),0.12)" : "rgba(var(--fg-rgb),0.06)",
        border: `1px solid ${open ? "rgba(var(--ac-8b5cf6),0.6)" : "rgba(var(--fg-rgb),0.1)"}`,
      }}>
      {children}
      <span aria-hidden="true" style={{ marginLeft: "auto", fontSize: 9, opacity: 0.6 }}>{open ? "▲" : "▼"}</span>
    </button>
  );
}

// ── La carte ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function QuickCard({ el, id, onClose, onDismiss, onOpenDetail }) {
  const { me, saveMe, myUsername, guest } = useApp();
  const gt = useGuestT();
  const { lang } = useLang();
  const { playSound } = useSound();
  const t = QUICK_CARD_I18N[lang] || QUICK_CARD_I18N.fr;
  const c = COMMON_I18N[lang] || COMMON_I18N.fr;
  const statusLabels = STATUS_LABELS[lang] || STATUS_LABELS.fr;
  const [row, setRow] = useState(() => knownRow(id));
  const [seed] = useState(() => seedFromElement(el));
  const [panel, setPanel] = useState(null);                 // « status » | « lists » | null
  const [hover, setHover] = useState(0);                    // note survolée (aperçu des étoiles)
  const [failed, setFailed] = useState(false);              // la requête a abouti sans rien trouver (ou a échoué)
  const ref = useRef(null);
  const hasRow = !!row;

  // Données : si la fiche n'est pas déjà en mémoire, une requête (partagée et mémorisée pour la session)
  useEffect(() => {
    if (hasRow) return undefined;
    let alive = true;
    loadRow(id).then((r) => { if (!alive) return; if (r) setRow(r); else setFailed(true); });
    return () => { alive = false; };
  }, [id, hasRow]);

  // Position : à côté de l'affiche, mesurée avant l'affichage ; puis, si la hauteur change (données qui arrivent, volet ouvert), elle ne saute pas : elle reste en place
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    let placed = null;
    const place = () => {
      const size = { w: node.offsetWidth, h: node.offsetHeight }, view = { w: window.innerWidth, h: window.innerHeight };
      const p = placed ? keepCard(placed, size, view) : placeCard(el.getBoundingClientRect(), size, view);
      placed = p;
      node.style.left = `${Math.round(p.x)}px`;
      node.style.top = `${Math.round(p.y)}px`;
      node.dataset.side = p.side;
    };
    place();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    ro?.observe(node);
    return () => ro?.disconnect();
  }, [el]);

  // L'affiche a disparu de la page (changement d'onglet, liste mise à jour) : la carte part avec elle
  useEffect(() => {
    const timer = setInterval(() => { if (!el.isConnected) onClose(); }, 300);
    return () => clearInterval(timer);
  }, [el, onClose]);

  const title = row?.title || seed.title || "";
  const poster = posterOf(row) || seed.img || "";
  const year = yearOf(row);
  const epMin = episodeMinutes(row);
  const eps = row?.type === "Movie" ? 0 : row?.episodes;
  const meta = [year, row?.type, eps ? `${eps} ${t.epsShort}` : null, epMin ? `${epMin} ${t.minShort}` : null].filter(Boolean).join(" · ");
  const genres = genreNames(row).slice(0, 3);
  const studio = studioNames(row)[0];
  const rank = popularityRank(row);
  const mal = Number(row?.score) > 0 ? Number(row.score) : null;

  const watched = hasWatched(me, id), onList = isOnWatchlist(me, id), heart = isHighlighted(me, id);
  const score = scoreOf(me, id) || 0;
  const status = statusOf(me, id);
  const lists = me.customLists || [];
  const inLists = listsContaining(me, id);

  const apply = (next) => { playSound("click"); saveMe(next); };
  const rate = (s) => {
    const next = score === s ? 0 : s;                       // re-cliquer la même note la retire
    playSound(next ? "vote" : "click");
    saveMe(withRating(me, id, next));
    saveUserScore(myUsername, id, next, me.ratings?.[id]?.moods ?? []);   // friends / communauté : comme « Enregistrer » dans la fiche
    setHover(0);
  };
  const openSheet = () => {
    const anime = row ? (row.images ? row : supabaseRowToAnime(row)) : { mal_id: id, title, images: { jpg: { image_url: poster, large_image_url: poster } } };
    onDismiss();                                            // la fiche s'ouvre : la carte part, et ne se rouvre pas sous le pointeur resté sur place
    onOpenDetail?.({ ...anime, mal_id: id });
  };

  const shown = hover || score;

  return (
    <div ref={ref} {...overlayProps()} data-quick-card="" data-keep-bright="" role="group" aria-label={t.region} className="quick-card"
      style={{ position: "fixed", zIndex: 400, width: CARD_W, borderRadius: 18, overflow: "hidden", color: "var(--text-1)", background: "rgba(var(--ac-0d0b18),0.98)", border: "1px solid rgba(var(--ac-8b5cf6),0.4)", boxShadow: "0 18px 60px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04), 0 0 40px rgba(var(--ac-6d28d9),0.18)" }}>
      {/* ── Identité de l'animé ── */}
      <div style={{ display: "flex", gap: 12, padding: 12 }}>
        <button type="button" onClick={openSheet} title={t.openSheet} aria-label={t.openSheet}
          style={{ flexShrink: 0, width: 88, height: 132, padding: 0, border: 0, borderRadius: 10, overflow: "hidden", cursor: "pointer", background: "rgba(var(--fg-rgb),0.06)" }}>
          {poster && <img src={poster} alt="" draggable={false} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} />}
        </button>
        <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          <button type="button" onClick={openSheet} title={t.openSheet}
            style={{ padding: 0, border: 0, background: "none", cursor: "pointer", textAlign: "left", color: "var(--text-1)", fontSize: 14.5, fontWeight: 800, lineHeight: 1.2, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
            {title || t.loading}
          </button>
          {meta
            ? <div style={{ fontSize: 11, color: "var(--text-2)" }}>{meta}</div>
            : <div style={{ fontSize: 11, color: "var(--text-3)" }}>{failed ? t.unknown : ""}</div>}
          {(mal || rank) && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: "var(--text-2)" }}>
              {mal && <span title={t.malScore} style={{ color: GOLD, fontWeight: 800 }}>★ {mal.toFixed(2)}</span>}
              {rank && <span>{t.popularity(rank)}</span>}
            </div>
          )}
          {genres.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {genres.map((g) => <span key={g} style={{ padding: "2px 7px", borderRadius: 999, fontSize: 10, fontWeight: 700, color: "rgb(var(--ac-818cf8))", background: "rgba(var(--ac-818cf8),0.14)" }}>{g}</span>)}
            </div>
          )}
          {studio && <div style={{ fontSize: 10.5, color: "var(--text-3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{studio}</div>}
        </div>
      </div>

      {/* ── Actions (invité : invitation à se connecter) ── */}
      {guest ? (
        <div style={{ padding: "10px 12px 12px", borderTop: "1px solid rgba(var(--fg-rgb),0.08)" }}>
          <GuestSignInCard title={gt.rateTitle} text={gt.rateText} />
        </div>
      ) : (
      <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "10px 12px 12px", borderTop: "1px solid rgba(var(--fg-rgb),0.08)" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 22 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text-2)" }}>{t.yourRating}</span>
            <span data-quick-score="" style={{ marginLeft: "auto", fontSize: 12, fontWeight: 800, color: shown ? GOLD : "var(--text-3)" }}>{shown ? t.ratingOf(shown) : "—"}</span>
            {score > 0 && (
              <button type="button" onClick={() => rate(score)} title={t.clearRating} aria-label={t.clearRating}
                style={{ width: 22, height: 22, borderRadius: 999, border: "1px solid rgba(var(--fg-rgb),0.12)", background: "rgba(var(--fg-rgb),0.06)", color: "var(--text-2)", cursor: "pointer", fontSize: 12, lineHeight: 1 }}>×</button>
            )}
          </div>
          <Stars score={score} preview={hover} onHover={setHover} onRate={rate} t={t} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
          <ActionButton active={watched} tint="var(--ac-818cf8)" label={t.seen} title={watched ? c.markUnwatched : c.markWatched} onClick={() => apply(withWatchedToggled(me, id))}>
            <EyeIcon filled={watched} size={15} />
          </ActionButton>
          <ActionButton active={heart} tint="var(--ac-ec4899)" label={t.heart} title={heart ? c.removeFromHighlights : c.addToHighlights} onClick={() => apply(withHighlightToggled(me, id))}>
            <span aria-hidden="true" style={{ fontSize: 13 }}>{heart ? "❤️" : "🤍"}</span>
          </ActionButton>
          <ActionButton active={onList} tint="34,197,94" label={t.watchlist} title={onList ? c.removeFromWatchlist : c.addToWatchlist} onClick={() => apply(withWatchlistToggled(me, id))}>
            <BookmarkIcon filled={onList} size={15} />
          </ActionButton>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          <PanelButton open={panel === "status"} label={t.status} onClick={() => setPanel(panel === "status" ? null : "status")}>
            <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, flexShrink: 0, background: status ? STATUS_COLORS[status]?.dot : "rgba(var(--fg-rgb),0.3)" }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{status ? statusLabels[status] : t.noStatus}</span>
          </PanelButton>
          <PanelButton open={panel === "lists"} label={t.lists} onClick={() => setPanel(panel === "lists" ? null : "lists")}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{inLists.length ? t.inLists(inLists.length) : t.addToList}</span>
          </PanelButton>
        </div>

        {panel === "status" && (
          <div role="group" aria-label={t.status} style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {STATUS_CHOICES.map((s) => {
              const on = (me.statuses || {})[id] === s;
              return (
                <button key={s} type="button" data-quick-status={s} aria-pressed={on} onClick={() => apply(withStatus(me, id, s))}
                  style={{ display: "flex", alignItems: "center", gap: 6, height: 28, padding: "0 10px", borderRadius: 999, cursor: "pointer", fontSize: 11, fontWeight: 700, color: "var(--text-1)",
                    background: on ? STATUS_COLORS[s].bg : "rgba(var(--fg-rgb),0.05)", border: `1px solid ${on ? STATUS_COLORS[s].dot : "rgba(var(--fg-rgb),0.1)"}` }}>
                  <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, background: STATUS_COLORS[s].dot }} />{statusLabels[s]}
                </button>
              );
            })}
          </div>
        )}

        {panel === "lists" && (
          lists.length === 0
            ? <div style={{ fontSize: 11, color: "var(--text-3)" }}>{t.noLists}</div>
            : (
              <div role="group" aria-label={t.lists} style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 156, overflowY: "auto" }}>
                {lists.map((l) => {
                  const on = (l.animeIds || []).includes(id);
                  return (
                    <button key={l.id} type="button" data-quick-list={l.id} aria-pressed={on} onClick={() => apply(withListToggled(me, l.id, id))}
                      style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 30, padding: "0 10px", borderRadius: 10, cursor: "pointer", fontSize: 11.5, fontWeight: 700, textAlign: "left", color: "var(--text-1)",
                        background: on ? "rgba(var(--ac-8b5cf6),0.2)" : "rgba(var(--fg-rgb),0.05)", border: `1px solid ${on ? "rgba(var(--ac-8b5cf6),0.6)" : "rgba(var(--fg-rgb),0.1)"}` }}>
                      <span aria-hidden="true" style={{ width: 14, textAlign: "center", color: on ? GOLD : "var(--text-3)" }}>{on ? "✓" : "+"}</span>
                      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.name}</span>
                      <span style={{ fontSize: 10, color: "var(--text-3)" }}>{(l.animeIds || []).length}</span>
                    </button>
                  );
                })}
              </div>
            )
        )}
      </div>
      )}
    </div>
  );
}

// ── L'hôte : écoute la souris et le doigt sur toute la page (délégation sur data-quick-anime) et affiche la carte ──────────────────────
let showCount = 0;

export function QuickCardHost({ onOpenDetail }) {
  const [active, setActive] = useState(null);                // { el, id, n }
  const [intent] = useState(() => createHoverIntent({
    onShow: (el) => setActive({ el, id: Number(el.getAttribute("data-quick-anime")), n: ++showCount }),
    onHide: () => setActive(null),
    canShow: isUnderPointer,
  }));
  // Appui long (doigt) : la carte s'ouvre d'un coup, sans attendre l'arrêt de la souris
  const [press] = useState(() => createLongPress({ onLongPress: (el) => { if (el?.isConnected) intent.showNow(el); } }));

  useEffect(() => {
    const mouseLike = (e) => !e.pointerType || e.pointerType === "mouse" || e.pointerType === "pen";   // souris et stylet : survol
    const touchLike = (e) => e.pointerType === "touch";                                                // doigt : appui long
    const hover = (node) => {
      if (inCard(node)) { intent.overCard(); return; }
      const poster = node.closest("[data-quick-anime]");
      if (poster) intent.overTarget(poster); else intent.leave();
    };
    const onOver = (e) => {
      if (!mouseLike(e) || !(e.target instanceof Element)) return;
      pointer.x = e.clientX; pointer.y = e.clientY;
      if (intent.isQuiet() && !intent.moved(e.clientX, e.clientY)) return;               // carte écartée et pointeur immobile : l'« entrée » renvoyée par le navigateur ne compte pas
      hover(e.target);
    };
    const onOut = (e) => { if (mouseLike(e) && !e.relatedTarget) intent.leave(); };   // la souris sort de la fenêtre (un doigt qui se lève ne ferme rien)
    const onDown = (e) => {
      if (!inCard(e.target)) { if (mouseLike(e)) intent.dismiss(e.clientX, e.clientY); else intent.hideNow(); }   // clic ou toucher ailleurs (l'affiche elle-même ouvre sa fiche)
      const poster = touchLike(e) ? posterAt(e.target) : null;
      if (poster) press.down(e.clientX, e.clientY, poster); else press.clear();
    };
    const onMove = (e) => {
      if (touchLike(e)) { press.move(e.clientX, e.clientY); return; }
      if (!mouseLike(e) || !(e.target instanceof Element)) return;
      pointer.x = e.clientX; pointer.y = e.clientY;
      if (intent.isQuiet() && intent.moved(e.clientX, e.clientY)) hover(e.target);       // le pointeur repart : le survol reprend, même sans nouvelle « entrée » sur une affiche
    };
    const onUp = (e) => { if (touchLike(e)) press.up(); };                             // doigt levé, ou geste repris par le défilement (pointercancel)
    // Après un appui long, le navigateur peut envoyer un « clic » à la levée du doigt : il n'ouvrirait que la fiche, par-dessus la carte
    const onClick = (e) => { if (press.swallowClick()) { e.preventDefault(); e.stopPropagation(); } };
    // …et un menu contextuel (« enregistrer l'image », sélection de texte) : pas sur une affiche qu'on est en train d'appuyer longuement
    const onContext = (e) => { if ((press.pending() || press.recentlyFired()) && posterAt(e.target)) e.preventDefault(); };
    const onKey = (e) => { if (e.key === "Escape" && intent.isOpen()) { e.stopPropagation(); intent.dismiss(pointer.x, pointer.y); } };
    const hide = () => intent.hideNow();
    const onScroll = (e) => { if (!inCard(e.target)) intent.hideNow(); };             // défilement de la page ou d'une liste ; pas celui de la liste de la carte
    const onVisibility = () => { if (document.hidden) intent.hideNow(); };
    document.addEventListener("pointerover", onOver, true);
    document.addEventListener("pointerout", onOut, true);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointermove", onMove, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onUp, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("contextmenu", onContext, true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", hide);
    window.addEventListener("blur", hide);
    return () => {
      document.removeEventListener("pointerover", onOver, true);
      document.removeEventListener("pointerout", onOut, true);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onUp, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("contextmenu", onContext, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", hide);
      window.removeEventListener("blur", hide);
      intent.dispose();
      press.dispose();
    };
  }, [intent, press]);

  if (!active || !(active.id > 0) || typeof document === "undefined") return null;
  return createPortal(<QuickCard key={active.n} el={active.el} id={active.id} onClose={intent.hideNow} onDismiss={() => intent.dismiss(pointer.x, pointer.y)} onOpenDetail={onOpenDetail} />, document.body);
}
