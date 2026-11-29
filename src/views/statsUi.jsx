// ─── Briques de l'onglet « Stats » du profil : carte, chiffre, rangée de classement, histogramme, pastilles, navigation par sections ──────
// Un style calme : les cartes restent sombres comme le reste du profil (data-hud, lisibles dans les deux thèmes), mais sans balayage lumineux, sans coins
// décorés, sans lueur ni animation ; texte d'au moins 11,5 px ; une seule teinte pour les barres ; chaque carte a un titre, une phrase qui dit ce qu'elle
// montre, puis son contenu. Les couleurs viennent de views/statsTheme.js.
import { HudCard } from "./profileHud.jsx";
import { INK, SOFT, FAINT, TRACK, BAR, GOLD } from "./statsTheme.js";

/** Une carte : titre, phrase d'explication, contenu. `id` repère la carte (data-stats-card). */
export function StatCard({ id, title, hint, right, children }) {
  return (
    <HudCard corners={[]} pad="18px 18px 20px" className="min-w-0">
      <section data-stats-card={id}>
        <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, lineHeight: 1.3, color: INK }}>{title}</h3>
          {right != null && <span style={{ flexShrink: 0, fontSize: 12, fontWeight: 600, color: FAINT }}>{right}</span>}
        </header>
        {hint && <p style={{ margin: "4px 0 0", fontSize: 12.5, lineHeight: 1.5, color: SOFT }}>{hint}</p>}
        <div style={{ marginTop: 16 }}>{children}</div>
      </section>
    </HudCard>
  );
}

/** Un chiffre : la valeur en grand, ce qu'elle mesure dessous, un détail facultatif. */
export function Figure({ id, value, label, sub, color = INK, ...rest }) {
  return (
    <div data-stats-figure={id} {...rest} style={{ minWidth: 0, padding: "14px 8px", textAlign: "center", borderRadius: 12, background: "rgba(255,255,255,.04)", border: "1px solid rgba(255,255,255,.07)" }}>
      <div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1, letterSpacing: -0.5, color }}>{value}</div>
      <div style={{ marginTop: 6, fontSize: 12.5, fontWeight: 600, color: SOFT }}>{label}</div>
      {sub && <div style={{ marginTop: 2, fontSize: 11.5, color: FAINT }}>{sub}</div>}
    </div>
  );
}

/** Une petite information à plat (libellé au-dessus de la valeur) : les faits sous un graphique. */
export function Fact({ id, label, value }) {
  return (
    <div data-stats-fact={id} style={{ minWidth: 0, padding: "10px 12px", borderRadius: 10, background: "rgba(255,255,255,.04)", border: "1px solid rgba(255,255,255,.06)" }}>
      <div style={{ fontSize: 12, color: FAINT }}>{label}</div>
      <div style={{ marginTop: 2, fontSize: 18, fontWeight: 800, color: INK }}>{value}</div>
    </div>
  );
}

/** Repère de couleur d'une rangée (statut, format). */
export const Dot = ({ color }) => <span aria-hidden="true" style={{ display: "block", width: 10, height: 10, borderRadius: 3, background: color }} />;

/** Une rangée de classement : repère (rang, pastille ou emoji), nom, valeur, détail, barre de 0 à 1. */
export function BarRow({ id, lead, label, value, note, ratio, color = BAR }) {
  return (
    <div data-stats-row={id} style={{ display: "grid", gridTemplateColumns: lead != null ? "22px minmax(0,1fr)" : "minmax(0,1fr)", columnGap: 8, alignItems: "center" }}>
      {lead != null && <div style={{ display: "flex", justifyContent: "center", fontSize: 13, fontWeight: 700, color: FAINT }}>{lead}</div>}
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBottom: 5 }}>
          <span style={{ minWidth: 0, fontSize: 13.5, fontWeight: 600, color: INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
          <span style={{ flexShrink: 0, fontSize: 12.5, fontWeight: 700, color: SOFT }}>
            {value}{note != null && <>{" "}<span style={{ marginLeft: 4, fontWeight: 600, color: FAINT }}>{note}</span></>}
          </span>
        </div>
        <div style={{ height: 8, borderRadius: 999, background: TRACK, overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${Math.max(0, Math.min(1, ratio)) * 100}%`, borderRadius: 999, background: color }} />
        </div>
      </div>
    </div>
  );
}

/** Histogramme des notes : une colonne par note de 1 à 10 (le nombre d'animés au-dessus, la note en dessous) ; la note la plus donnée est en or. */
export function RatingBars({ counts, mode, label, titleOf }) {
  const max = Math.max(...counts, 1);
  return (
    <div data-stats-histogram="" role="img" aria-label={label} style={{ display: "grid", gridTemplateColumns: "repeat(10, minmax(0, 1fr))", gap: 6 }}>
      {counts.map((c, i) => {
        const top = mode === i + 1;
        return (
          <div key={i} data-score={i + 1} data-count={c} title={titleOf ? titleOf(i + 1, c) : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minWidth: 0 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: top ? GOLD : c ? SOFT : FAINT }}>{c}</span>
            <div style={{ display: "flex", alignItems: "flex-end", width: "100%", height: 110 }}>
              <div style={{ width: "100%", height: c ? `${Math.max(4, (c / max) * 100)}%` : 2, borderRadius: "5px 5px 0 0", background: top ? GOLD : BAR, opacity: c ? 1 : 0.35 }} />
            </div>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: top ? GOLD : FAINT }}>{i + 1}</span>
          </div>
        );
      })}
    </div>
  );
}

export const Empty = ({ children, style, ...rest }) => <div {...rest} style={{ padding: "22px 8px", textAlign: "center", fontSize: 13, lineHeight: 1.5, color: FAINT, ...style }}>{children}</div>;
export const Note = ({ children, style, ...rest }) => <div {...rest} style={{ fontSize: 12.5, lineHeight: 1.5, color: FAINT, ...style }}>{children}</div>;

/** Pastilles de choix (tri, catégorie) : `options` = [{ id, label }]. */
export function Chips({ label, value, options, onChange }) {
  return (
    <div role="group" aria-label={label} style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button key={o.id} type="button" aria-pressed={on} data-chip={o.id} onClick={() => onChange(o.id)}
            style={{ cursor: "pointer", padding: "6px 12px", borderRadius: 999, fontSize: 12.5, fontWeight: 700, color: on ? INK : SOFT,
              background: on ? "rgba(var(--ac-8b5cf6),0.3)" : "rgba(255,255,255,.04)", border: `1px solid ${on ? "rgba(var(--ac-a78bfa),0.7)" : "rgba(255,255,255,.1)"}` }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Les sections de l'onglet : un onglet par section (flèches gauche / droite pour passer de l'une à l'autre). `tabs` = [{ id, emoji, label }]. */
export function SectionNav({ label, tabs, value, onChange }) {
  const onKeyDown = (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === value);
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    onChange(next.id);
    document.getElementById(`stats-tab-${next.id}`)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} data-hud="" data-stats-nav="" onKeyDown={onKeyDown}
      style={{ display: "grid", gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`, gap: 4, padding: 4, borderRadius: 16, border: "1px solid rgba(var(--ac-8b5cf6),0.22)",
        background: "linear-gradient(135deg, rgba(var(--ac-0a061e),0.85) 0%, rgba(var(--ac-0f0928),0.75) 100%)" }}>
      {tabs.map((tab) => {
        const on = tab.id === value;
        return (
          <button key={tab.id} id={`stats-tab-${tab.id}`} type="button" role="tab" aria-selected={on} aria-controls={`stats-panel-${tab.id}`} tabIndex={on ? 0 : -1}
            data-stats-tab={tab.id} onClick={() => onChange(tab.id)}
            className="flex min-w-0 flex-col items-center justify-center gap-0.5 min-[560px]:flex-row min-[560px]:gap-2"
            style={{ cursor: "pointer", padding: "9px 4px", borderRadius: 12, fontSize: 13, fontWeight: 800, color: on ? "#fff" : SOFT,
              background: on ? "rgba(var(--ac-8b5cf6),0.36)" : "transparent", border: `1px solid ${on ? "rgba(var(--ac-a78bfa),0.65)" : "transparent"}` }}>
            <span aria-hidden="true" style={{ fontSize: 15, lineHeight: 1 }}>{tab.emoji}</span>
            <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
