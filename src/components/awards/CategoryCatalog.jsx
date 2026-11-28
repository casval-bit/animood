// ─── Catalogue de catégories de la grille AniMood 2026 : panneau « Ajouter une catégorie » ───────────────────────────────────────────
// Les catégories (inspirées des Crunchyroll Anime Awards et des grilles « le meilleur de l'année » qu'on partage) sont rangées par groupe.
// Toucher une catégorie l'ajoute à la fin de la grille ; celles qui y sont déjà sont cochées et grisées (aria-disabled : elles gardent le focus du clavier). Le panneau reste ouvert pour en
// ajouter plusieurs d'un coup (Échap, « Terminé » ou la croix le ferment) ; « Créer ma propre catégorie » ajoute une case libre à nommer.
// Îlot sombre (data-keep-bright) : même rendu en thème clair et sombre, comme la carte de la grille. Il n'est pas dans l'image exportée.
import { GRID_CATALOG } from "../../utils/awards2026.js";

const ink = "#f5f3ff";
const muted = "rgba(245,243,255,0.66)";
const gold = "#fbbf24";

const pill = (used, blocked) => ({
  minHeight: 36, padding: "7px 12px", borderRadius: 999, fontSize: 12.5, fontWeight: 700, lineHeight: 1.2, textAlign: "left",
  cursor: used || blocked ? "default" : "pointer",
  color: used ? "rgba(245,243,255,0.55)" : ink,
  border: `1px solid ${used ? "rgba(255,255,255,0.1)" : "rgba(251,191,36,0.45)"}`,
  background: used ? "rgba(255,255,255,0.04)" : "rgba(251,191,36,0.1)",
  opacity: blocked && !used ? 0.5 : 1,
});
const action = (primary, disabled) => ({
  minHeight: 38, padding: "8px 16px", borderRadius: 10, fontSize: 12.5, fontWeight: 800, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1,
  ...(primary
    ? { border: "none", color: "#1f1300", background: "linear-gradient(135deg,#fbbf24,#f59e0b)" }
    : { border: "1px dashed rgba(255,255,255,0.35)", color: ink, background: "rgba(255,255,255,0.06)" }),
});

/**
 * `used` : Set des catégories déjà dans la grille ; `count` / `max` : cases actuelles et maximum ; `lastAdded` : nom de la dernière catégorie ajoutée
 * (annoncé aux lecteurs d'écran). `onAdd(key)` ajoute une catégorie ; `onCustom()` ajoute une case libre ; `onClose()` ferme le panneau.
 */
export function CategoryCatalog({ t, used, count, max, lastAdded, maxWidth, panelRef, onAdd, onCustom, onClose }) {
  const full = count >= max;
  const onKeyDown = (e) => { if(e.key === "Escape") { e.stopPropagation(); onClose(); } };
  return (
    <section ref={panelRef} id="grid-catalog" tabIndex={-1} data-testid="grid-catalog" data-keep-bright="" aria-labelledby="grid-catalog-title" onKeyDown={onKeyDown}
      style={{ width: "100%", maxWidth, boxSizing: "border-box", padding: 16, borderRadius: 16, color: ink, outline: "none",
        background: "linear-gradient(160deg,#1c1140 0%,#0f0a1e 100%)", border: "1px solid rgba(251,191,36,0.35)" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <h3 id="grid-catalog-title" style={{ margin: 0, fontSize: 15, fontWeight: 900, lineHeight: 1.3, color: gold }}>{t.catalogTitle}</h3>
        <span data-testid="grid-catalog-count" style={{ marginLeft: "auto", fontSize: 12, fontWeight: 800, color: muted, whiteSpace: "nowrap" }}>{t.catalogCount(count, max)}</span>
        <button type="button" onClick={onClose} aria-label={t.catalogClose} title={t.catalogClose} data-testid="grid-catalog-close"
          style={{ width: 34, height: 34, flexShrink: 0, borderRadius: 9, fontSize: 14, fontWeight: 800, cursor: "pointer", padding: 0, color: ink,
            border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)" }}>✕</button>
      </header>
      <p style={{ margin: "6px 0 0", fontSize: 12.5, lineHeight: 1.5, color: muted }}>{t.catalogHint}</p>
      <p role="status" data-testid="grid-catalog-status" style={{ margin: "4px 0 0", minHeight: "1.5em", fontSize: 12.5, fontWeight: 700, lineHeight: 1.5, color: full ? "#fda4af" : "#86efac" }}>
        {full ? t.gridFull(max) : lastAdded ? t.catalogAdded(lastAdded) : ""}
      </p>
      {GRID_CATALOG.map(group => (
        <div key={group.id} role="group" aria-label={t.catalogGroups[group.id]} data-catalog-group={group.id} style={{ marginTop: 12 }}>
          <div style={{ marginBottom: 7, fontSize: 11, fontWeight: 900, letterSpacing: 1.4, textTransform: "uppercase", color: gold }}>{t.catalogGroups[group.id]}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {group.keys.map(key => {
              const isUsed = used.has(key), name = t.cellLabels[key];
              return (
                // aria-disabled (et non « disabled ») : le bouton garde le focus du clavier après l'ajout, Échap continue donc de fonctionner
                <button key={key} type="button" data-testid="catalog-item" data-key={key} data-used={isUsed ? "1" : "0"} aria-disabled={isUsed || full ? "true" : undefined}
                  aria-label={isUsed ? `${name} — ${t.catalogUsed}` : name} onClick={() => { if(!isUsed && !full) onAdd(key); }} style={pill(isUsed, full)}>
                  <span aria-hidden="true">{isUsed ? "✓ " : "+ "}</span>{name}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
        <button type="button" onClick={() => { if(!full) onCustom(); }} aria-disabled={full ? "true" : undefined} data-testid="grid-catalog-custom" style={action(false, full)}>{t.catalogCustom}</button>
        <span style={{ flex: 1 }} />
        <button type="button" onClick={onClose} data-testid="grid-catalog-done" style={action(true, false)}>{t.catalogDone}</button>
      </div>
    </section>
  );
}
