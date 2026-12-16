// ─── Onglet « Listes » du profil — appli de bureau ──────────────────────────────────────────────────────
// Chaque liste est une carte HUD avec un éventail d'affiches ; les fenêtres d'ouverture restent celles de ProfileView.
import { useLang } from "../context/useLang.js";
import { BookmarkIcon } from "../components/ui.jsx";
import { HudCard, HudTitle } from "./profileHud.jsx";
import { useHudCss } from "./hudCss.js";
import { withAlpha } from "../utils/withAlpha.js";
import { thumbUrl } from "../utils/posterImage.js";
import { adultTreatment } from "../utils/adultContent.js";
import { useAdultMode } from "../utils/adultMode.js";
import { AdultLockedTile } from "../components/AdultCover.jsx";

// vignettes de 54 × 78 px : le format moyen suffit (voir utils/posterImage.js)
const posterOf = thumbUrl;

// Éventail d'affiches qui se chevauchent
function Fan({ ids, animeCache, color }) {
  const adultMode = useAdultMode();       // titre pour adultes : case « 18+ », affiche floutée ou normale selon le réglage (utils/adultContent.js)
  const shown = ids.slice(0, 5);
  if (!shown.length) {
    return <div style={{ width: 54, height: 78, borderRadius: 8, border: "2px dashed rgba(var(--ac-8b5cf6),0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, color: "rgba(var(--ac-a78bfa),0.4)" }}>＋</div>;
  }
  return (
    <div style={{ display: "flex", alignItems: "center", paddingLeft: 6 }}>
      {shown.map((id, i) => {
        const img = posterOf(animeCache[id]);
        const treatment = adultTreatment(animeCache[id], "profile", adultMode);
        return (
          <div key={id} style={{
            width: 54, height: 78, borderRadius: 8, overflow: "hidden", flexShrink: 0, marginLeft: i ? -22 : 0,
            transform: `rotate(${(i - (shown.length - 1) / 2) * 3.2}deg)`, transformOrigin: "bottom center",
            zIndex: shown.length - i, background: "rgba(var(--ac-8b5cf6),0.12)",
            border: "1px solid rgba(255,255,255,.14)", boxShadow: `0 6px 14px rgba(0,0,0,.45), 0 0 14px ${withAlpha(color, "22")}`,
          }}>
            {treatment === "hide"
              ? <AdultLockedTile className="h-full w-full" style={{ borderRadius: 0, border: 0 }} />
              : img && <img loading="lazy" decoding="async" src={img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", ...(treatment === "blur" ? { filter: "blur(5px)", transform: "scale(1.15)" } : null) }} />}
          </div>
        );
      })}
    </div>
  );
}

function Tile({ icon, title, subtitle, badge, ids, animeCache, color, onClick, delay }) {
  return (
    <HudCard onClick={onClick} delay={delay} corners={["tl", "br"]} pad="16px 18px"
      style={{ cursor: "pointer", transition: "border-color .15s, box-shadow .15s, transform .15s" }}
      onMouseEnter={e => { const c = e.currentTarget; c.style.borderColor = `${withAlpha(color, "88")}`; c.style.boxShadow = `0 0 22px ${withAlpha(color, "33")}`; c.style.transform = "translateY(-2px)"; }}
      onMouseLeave={e => { const c = e.currentTarget; c.style.borderColor = "rgba(var(--ac-8b5cf6),0.18)"; c.style.boxShadow = "none"; c.style.transform = "none"; }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <Fan ids={ids} animeCache={animeCache} color={color} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ display: "inline-flex", filter: `drop-shadow(0 0 5px ${withAlpha(color, "aa")})` }}>{icon}</span>
            <span style={{ fontSize: 14, fontWeight: 900, color: "#fff", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</span>
            {badge && <span style={{ fontSize: 9, fontWeight: 800, color: "rgb(var(--ac-c4b5fd))", background: "rgba(var(--ac-8b5cf6),0.18)", border: "1px solid rgba(var(--ac-8b5cf6),0.35)", borderRadius: 999, padding: "1px 7px" }}>{badge}</span>}
          </div>
          <div style={{ fontSize: 11, color: "rgba(148,163,184,.8)", marginTop: 4 }}>{subtitle}</div>
        </div>
        <span style={{ fontSize: 20, color: "rgba(var(--ac-a78bfa),0.6)" }}>›</span>
      </div>
    </HudCard>
  );
}

export function ProfileListsDesktop({ t, watchlistIds, highlights, customLists, pinnedListId, animeCache, onOpenList, creatingList, setCreatingList, newListName, setNewListName, createList }) {
  useHudCss();
  const { lang } = useLang();
  const en = lang === "en";
  const total = 2 + customLists.length;
  return (
    <div>
      <HudTitle right={`${total} ${en ? "lists" : "listes"}`}>{en ? "My lists" : "Mes listes"}</HudTitle>
      <div className="grid grid-cols-1 gap-4 min-[560px]:grid-cols-2">
        <Tile delay={0} color="#22c55e" icon={<BookmarkIcon size={15} />} title="Watchlist" subtitle={t.animeCount(watchlistIds.length)}
          ids={watchlistIds} animeCache={animeCache} onClick={() => onOpenList("watchlist")} />
        <Tile delay={60} color="#ef4444"
          icon={<svg width="14" height="14" viewBox="0 0 24 24" fill="#ef4444" stroke="#ef4444" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>}
          title={t.favoritesListTitle} subtitle={`${t.animeCount(highlights.length)} · ${t.highlightsSuffix}`}
          ids={highlights} animeCache={animeCache} onClick={() => onOpenList("highlights")} />
        {customLists.map((list, i) => (
          <Tile key={list.id} delay={120 + i * 50} color="rgb(var(--ac-a78bfa))" icon={<span style={{ fontSize: 14 }}>📋</span>} title={list.name}
            subtitle={t.animeCount(list.animeIds.length)} badge={pinnedListId === list.id ? t.pinnedBadge : null}
            ids={list.animeIds} animeCache={animeCache} onClick={() => onOpenList(list.id)} />
        ))}
        {/* Créer une liste */}
        {creatingList ? (
          <HudCard pad="16px 18px" style={{ display: "flex", alignItems: "center", gap: 10, borderStyle: "dashed", borderColor: "rgba(var(--ac-a78bfa),0.5)" }}>
            <input autoFocus value={newListName} onChange={e => setNewListName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") createList(); if (e.key === "Escape") { setCreatingList(false); setNewListName(""); } }}
              placeholder={t.createListPlaceholder}
              style={{ flex: 1, background: "transparent", border: "none", outline: "none", color: "var(--text-1)", fontSize: 13 }} />
            <button onClick={createList} style={{ borderRadius: 10, background: "linear-gradient(135deg,rgb(var(--ac-7c3aed)),rgb(var(--ac-c026d3)))", color: "#fff", fontSize: 11, fontWeight: 800, padding: "6px 14px", border: "none", cursor: "pointer" }}>{t.createBtn}</button>
            <button onClick={() => { setCreatingList(false); setNewListName(""); }} style={{ background: "none", border: "none", color: "rgba(148,163,184,.7)", cursor: "pointer", fontSize: 14 }}>✕</button>
          </HudCard>
        ) : (
          <button type="button" onClick={() => setCreatingList(true)}
            style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "left", cursor: "pointer", padding: "16px 18px", borderRadius: 16, border: "1px dashed rgba(var(--ac-8b5cf6),0.35)", background: "rgba(var(--ac-8b5cf6),0.04)", transition: "background .15s" }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(var(--ac-8b5cf6),0.1)"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "rgba(var(--ac-8b5cf6),0.04)"; }}>
            <span style={{ fontSize: 22, color: "rgb(var(--ac-c4b5fd))" }}>＋</span>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text-2)" }}>{t.createListTitle}</div>
              <div style={{ fontSize: 10, color: "rgba(148,163,184,.65)" }}>{t.createListDesc}</div>
            </div>
          </button>
        )}
      </div>
    </div>
  );
}
