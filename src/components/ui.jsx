// ─── SHARED UI PRIMITIVES — glass cards, gradient buttons, chips, tabs ────────
// Reuses the design tokens from constants/theme.js across the whole app so
// every screen reads as one product.
import { useEffect, useRef } from "react";
import { GRADIENT_PRIMARY, GLASS, GLASS_STYLE } from "../constants/theme.js";
import { useApp } from "../context/useApp.js";
import { useLang } from "../context/useLang.js";
import { COMMON_I18N } from "../constants/commonI18n.js";

export function GlassCard({ className = "", style = {}, children, as: Comp = "div", ...rest }) {
  return (
    <Comp className={`${GLASS} ${className}`} style={{ ...GLASS_STYLE, ...style }} {...rest}>
      {children}
    </Comp>
  );
}

export function GradientButton({ className = "", disabled, children, as: Comp = "button", ...rest }) {
  return (
    <Comp
      disabled={disabled}
      className={`rounded-full font-extrabold text-white transition-all duration-300 ${disabled ? "cursor-not-allowed opacity-40" : "hover:-translate-y-0.5 hover:scale-[1.02] hover:shadow-[0_20px_50px_rgba(var(--ac-8b5cf6),0.5)]"} ${className}`}
      style={{ background: disabled ? "rgba(var(--fg-rgb),.06)" : GRADIENT_PRIMARY, boxShadow: disabled ? "none" : "0 12px 34px rgba(var(--ac-6d5bff),0.35)" }}
      {...rest}
    >
      {children}
    </Comp>
  );
}

export function SectionLabel({ children, className = "" }) {
  return <p className={`text-[11px] font-bold uppercase tracking-wider text-slate-500 ${className}`}>{children}</p>;
}

export function Chip({ label, emoji, selected, onClick }) {
  return (
    <button onClick={onClick}
      className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${selected ? "text-white" : "text-slate-400 hover:text-slate-200"}`}
      style={{
        background: selected ? GRADIENT_PRIMARY : "rgba(var(--fg-rgb),0.04)",
        border: selected ? "1px solid transparent" : "1px solid rgba(var(--fg-rgb),0.08)",
        boxShadow: selected ? "0 6px 20px rgba(var(--ac-6d5bff),0.35)" : "none",
      }}>
      {emoji && <span>{emoji}</span>}{label}
    </button>
  );
}

export function ChipGroup({ items, value, onToggle }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(item => (
        <Chip key={item.id} label={item.label} emoji={item.emoji} selected={value.includes(item.id)} onClick={() => onToggle(item.id)} />
      ))}
    </div>
  );
}

// Underline-style tabs — used by Profile / UserProfileModal / Search category switchers.
// `scrollable` : une seule ligne qu'on fait défiler du doigt / à la molette quand les onglets ne tiennent pas (Paramètres : 6 à 8 onglets sur un téléphone) ;
// l'onglet actif est ramené dans la vue. Sans cette option, rien ne change (les autres pages gardent leur barre d'origine).
export function TabBar({ tabs, active, onChange, className = "", scrollable = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if(!scrollable) return;
    ref.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [active, scrollable]);
  return (
    <div ref={ref} role={scrollable ? "tablist" : undefined}
      className={`flex gap-1 border-b border-white/6 ${scrollable ? "overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" : ""} ${className}`}>
      {tabs.map(t => {
        const isActive = active === t.id;
        return (
          <button key={t.id} onClick={() => onChange(t.id)} data-active={isActive ? "true" : undefined} role={scrollable ? "tab" : undefined} aria-selected={scrollable ? isActive : undefined}
            className={`relative flex items-center gap-1.5 py-2.5 text-[13px] font-bold transition ${scrollable ? "shrink-0 whitespace-nowrap px-3" : "px-4"}`}
            style={{ color: isActive ? "var(--text-1)" : "var(--text-4)" }}>
            {t.emoji && <span className={isActive ? "" : "opacity-50 grayscale"}>{t.emoji}</span>}
            {t.label}
            {isActive && <div className="absolute inset-x-1 bottom-0 h-0.5 rounded-full" style={{ background: GRADIENT_PRIMARY }} />}
          </button>
        );
      })}
    </div>
  );
}

export function StatPill({ label, emoji = "⭐" }) {
  return (
    <div className="flex items-center gap-1.5 rounded-full border border-white/8 bg-white/4 px-3.5 py-1.5 text-xs font-semibold text-slate-300">
      <span className="text-amber-400">{emoji}</span>{label}
    </div>
  );
}

// Bookmark SVG icon (watchlist) — icône unique de la watchlist partout (cartes, fiches animé, profil), site et appli de bureau
export function BookmarkIcon({ filled, color = "#22c55e", size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : "none"} stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
    </svg>
  );
}

// Eye icon for watched (aussi utilisée par la carte de survol, components/QuickCardHost.jsx)
export function EyeIcon({ filled, color = "rgb(var(--ac-818cf8))", size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
      <circle cx="12" cy="12" r="3" fill={filled ? color : "none"}/>
    </svg>
  );
}

// Quick-tap watchlist/watched + highlight toggles overlaid on a poster — always
// visible (not hover-only) so it works as well on mobile taps as on desktop clicks.
// Highlights reuse the profile's 5-slot favorites showcase (first 5 auto-synced).
export function QuickActionIcons({ anime, variant = "watched" }) {
  const { me, saveMe, guest } = useApp();
  const { lang } = useLang();
  const t = COMMON_I18N[lang] || COMMON_I18N.fr;
  if(guest) return null; // invité : rien n'est enregistré, pas de raccourcis vu / à voir / favori
  const malId = anime.mal_id;
  const isWatched = me.watched.includes(malId);
  const isOnWatchlist = (me.statuses||{})[malId] === "watchlist";
  const highlights = me.highlights || [];
  const isHighlighted = highlights.includes(malId);

  const toggleWatched = (e) => {
    e.stopPropagation();
    saveMe({ ...me, watched: isWatched ? me.watched.filter(id => id !== malId) : [...me.watched, malId] });
  };

  const toggleWatchlist = (e) => {
    e.stopPropagation();
    const newStatuses = { ...(me.statuses||{}) };
    if(isOnWatchlist) delete newStatuses[malId];
    else newStatuses[malId] = "watchlist";
    saveMe({ ...me, statuses: newStatuses });
  };

  const toggleHighlight = (e) => {
    e.stopPropagation();
    const newHighlights = isHighlighted
      ? highlights.filter(id => id !== malId)
      : [...highlights, malId];
    // Sync first 5 highlights into favorites slots
    const newFavs = [null,null,null,null,null];
    newHighlights.slice(0,5).forEach((id,i) => { newFavs[i] = id; });
    saveMe({ ...me, highlights: newHighlights, favorites: newFavs });
  };

  return (
    <>
      {/* Left — watchlist bookmark OR watched eye */}
      {variant === "watchlist" ? (
        <button onClick={toggleWatchlist}
          title={isOnWatchlist ? t.removeFromWatchlist : t.addToWatchlist}
          className="absolute left-1.5 top-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full backdrop-blur transition hover:scale-110"
          style={{ background: isOnWatchlist ? "rgba(34,197,94,.85)" : "rgba(var(--ac-0f172a),0.65)", boxShadow: isOnWatchlist ? "0 0 12px rgba(34,197,94,.5)" : "none" }}>
          <BookmarkIcon filled={isOnWatchlist}/>
        </button>
      ) : (
        <button onClick={toggleWatched}
          title={isWatched ? t.markUnwatched : t.markWatched}
          className="absolute left-1.5 top-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full backdrop-blur transition hover:scale-110"
          style={{ background: isWatched ? "rgba(var(--ac-818cf8),0.85)" : "rgba(var(--ac-0f172a),0.65)", boxShadow: isWatched ? "0 0 12px rgba(var(--ac-818cf8),0.5)" : "none" }}>
          <EyeIcon filled={isWatched}/>
        </button>
      )}

      {/* Right — Highlight heart (emoji, original style) */}
      <button onClick={toggleHighlight}
        title={isHighlighted ? t.removeFromHighlights : t.addToHighlights}
        className="absolute right-1.5 top-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs backdrop-blur transition hover:scale-110"
        style={{ background: isHighlighted ? "rgba(var(--ac-ec4899),0.85)" : "rgba(var(--ac-0f172a),0.65)", boxShadow: isHighlighted ? "0 0 12px rgba(var(--ac-ec4899),0.5)" : "none" }}>
        {isHighlighted ? "❤️" : "🤍"}
      </button>
    </>
  );
}

// Note de la communauté (MyAnimeList) sur une affiche : « ★ 8.9 », sur 10 comme partout dans le site (jamais 5 étoiles). Rien si l'animé n'a pas de note.
export function StarRatingDisplay({ score }) {
  const n = Number(score);
  if (!(n > 0)) return null;
  return <span className="text-xs font-extrabold tracking-tight text-amber-400" title={`${n.toFixed(1)}/10`}>★ {n.toFixed(1)}</span>;
}
