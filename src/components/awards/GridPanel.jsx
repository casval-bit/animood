// ─── Onglet « Grille » : la grille « AniMood Awards 2026 » (meilleurs animés de 2026, façon cérémonie d'awards) ─────────────────────────────────────
// 21 cases au départ : l'anime de l'année dans une GRANDE case dorée (2 colonnes × 2 rangées), à côté les grands prix (nouvelle série, suite, film,
// donghua), puis l'image et le son, les personnages, les génériques, les genres et le ressenti. Chaque case se renomme, se déplace ou se supprime ;
// on ajoute des catégories du catalogue (CategoryCatalog, inspiré des Crunchyroll Anime Awards) ou ses propres cases (33 au plus) ; le même animé peut
// remplir plusieurs cases. Les cases Film, Donghua, ONA et OVA ouvrent le sélecteur déjà filtré (CATEGORY_FILTERS dans utils/awards2026.js).
// Colonnes : 3 jusqu'à 9 cases, 4 jusqu'à 16, 6 au-delà sur grand écran ; 3 sur téléphone (affiches et noms restent lisibles).
// Deux tailles, mêmes choix : la grande (toutes les cases, à personnaliser) et la petite, « l'essentiel » (l'anime de l'année et les 8 grands prix, 4 colonnes × 3 rangées).
// La petite n'est qu'une vue de la grande (gridView) : on y remplit, vide et renomme les cases, mais on n'y ajoute, retire ni déplace rien (cela se fait dans la grande).
// Sauvegarde automatique sur l'appareil ; image PNG à télécharger, copier ou partager (la partie « édition » n'apparaît pas sur l'image) : celle de la taille affichée.
import { useState, useEffect, useRef, useMemo } from "react";
import { useApp } from "../../context/useApp.js";
import { useLang } from "../../context/useLang.js";
import { awardsText } from "../../constants/awardsI18n.js";
import {
  readGrid, writeGrid, defaultGrid, setCellAnime, clearCell, renameCell, addCell, addCategory, usedCategories, removeCell, moveCell, setGridTitle, cellLabel,
  gridView, viewColumns, readGridSize, writeGridSize, isHeroCell, categoryFilter, animeName, MAX_GRID_CELLS, MAX_LABEL_LENGTH, MAX_TITLE_LENGTH,
} from "../../utils/awards2026.js";
import { renderToCanvas, downloadCanvas, copyCanvas, canShareImages, shareCanvas, safeFileName } from "../../utils/posterExport.js";
import { Poster } from "../Poster.jsx";
import { CategoryCatalog } from "./CategoryCatalog.jsx";

const safeLocal = () => { try { return window.localStorage; } catch { return null; } };
const ink = "#f5f3ff";             // texte clair sur la carte sombre (l'image exportée est identique en thème clair et sombre)
const muted = "rgba(245,243,255,0.62)";

// Largeur de la carte et colonnes selon le nombre de colonnes voulu (écrits en entier : Tailwind ne repère que les classes qu'il lit telles quelles).
// À l'écran, en dessous de 560 px (téléphone) : toujours 3 colonnes. L'IMAGE exportée, elle, a toujours la mise en page « grand écran » (exportLayout) :
// la même image sur un téléphone et sur un ordinateur, et pas une bande de 6 rangées de 3 pour 16 cases.
const CARD_MAX = { 3: 560, 4: 680, 6: 960 };
const COLUMNS_CLASS = {
  3: "grid-cols-3",
  4: "grid-cols-3 min-[560px]:grid-cols-4",
  6: "grid-cols-3 min-[560px]:grid-cols-4 min-[900px]:grid-cols-6",
};
const exportLayout = (cols) => ({ cols, width: CARD_MAX[cols] });

const iconBtn = (disabled) => ({
  width: 34, height: 34, borderRadius: 9, fontSize: 14, fontWeight: 800, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.4 : 1,
  border: "1px solid rgba(255,255,255,0.18)", background: "rgba(255,255,255,0.08)", color: ink, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0,
});
const toolBtn = (disabled) => ({
  minHeight: 36, padding: "7px 14px", borderRadius: 10, fontSize: 12, fontWeight: 800, cursor: disabled ? "default" : "pointer", whiteSpace: "nowrap", opacity: disabled ? 0.55 : 1,
  border: "1px solid rgba(var(--ac-8b5cf6),0.28)", background: "rgba(var(--ac-8b5cf6),0.1)", color: "rgb(var(--ac-c4b5fd))",
});

// Bouton de taille (Petite / Grande) : doré quand c'est la taille affichée, comme le bouton « Télécharger ».
const sizeBtn = (active) => ({
  flex: "1 1 0", minHeight: 38, padding: "7px 12px", borderRadius: 10, fontSize: 13, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap",
  border: active ? "1px solid rgba(251,191,36,0.9)" : "1px solid rgba(var(--ac-8b5cf6),0.28)",
  background: active ? "linear-gradient(135deg,#fbbf24,#f59e0b)" : "rgba(var(--ac-8b5cf6),0.1)",
  color: active ? "#1f1300" : "rgb(var(--ac-c4b5fd))",
});

// La grande case (anime de l'année) : 2 colonnes × 2 rangées, cadre doré. Les styles sont écrits en ligne (pas de classes) : html2canvas les reprend tels quels dans l'image.
const HERO_FRAME = {
  gridColumn: "span 2", gridRow: "span 2", boxSizing: "border-box", padding: 8, borderRadius: 16, border: "2px solid #fbbf24",
  background: "linear-gradient(165deg, rgba(251,191,36,0.28) 0%, rgba(251,191,36,0.09) 55%, rgba(139,92,246,0.16) 100%)",
  boxShadow: "0 0 22px rgba(251,191,36,0.32)",
};

function Cell({ cell, index, count, labels, t, hero, structure = true, editing, onEdit, onDone, onPick, onClear, onRename, onMove, onRemove }) {
  const label = cellLabel(cell, labels) || t.newCellLabel;
  const baseLabel = cellLabel({ key: cell.key, label: null }, labels);        // nom d'origine de la catégorie ("" pour une case ajoutée)
  const [draft, setDraft] = useState(cell.label ?? baseLabel);
  // Le nom d'origine laissé tel quel ne devient pas un nom « choisi » (il suivrait alors mal un changement de langue)
  const saveName = () => onRename(draft.trim() === baseLabel ? "" : draft);
  const commit = () => { saveName(); onDone(); };
  return (
    <div data-testid="grid-cell" data-cell-id={cell.id} data-key={cell.key || ""} data-hero={hero ? "1" : undefined}
      style={{ display: "flex", flexDirection: "column", gap: 5, minWidth: 0, ...(hero ? HERO_FRAME : null) }}>
      {editing ? (
        <div data-no-export="1" style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <input autoFocus value={draft} maxLength={MAX_LABEL_LENGTH} aria-label={t.renameCell} data-testid="grid-cell-input"
            onChange={e => setDraft(e.target.value)} onKeyDown={e => { if(e.key === "Enter") commit(); if(e.key === "Escape") { e.stopPropagation(); onDone(); } }}
            style={{ width: "100%", boxSizing: "border-box", minHeight: 34, padding: "5px 8px", borderRadius: 8, fontSize: 12, fontWeight: 800, color: ink,
              border: "1px solid rgba(251,191,36,0.6)", background: "rgba(255,255,255,0.08)", outline: "none" }} />
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {structure && (
              <>
                <button type="button" onClick={() => { saveName(); onMove(-1); }} disabled={index === 0} aria-label={t.moveBefore} title={t.moveBefore} style={iconBtn(index === 0)}>‹</button>
                <button type="button" onClick={() => { saveName(); onMove(1); }} disabled={index === count - 1} aria-label={t.moveAfter} title={t.moveAfter} style={iconBtn(index === count - 1)}>›</button>
                <button type="button" onClick={onRemove} disabled={count <= 1} aria-label={t.removeCell} title={t.removeCell} data-testid="grid-cell-remove" style={{ ...iconBtn(count <= 1), color: "#fb7185" }}>🗑</button>
              </>
            )}
            <button type="button" onClick={commit} aria-label="OK" data-testid="grid-cell-done" style={{ ...iconBtn(false), background: "rgba(34,197,94,0.25)", borderColor: "rgba(34,197,94,0.6)" }}>✓</button>
          </div>
        </div>
      ) : (
        // Zone du nom : elle prend toute la hauteur libre de la rangée (les affiches restent alignées d'une case à l'autre, même quand un nom passe
        // sur 3 lignes dans une colonne étroite : « Meilleur perso masculin » à 320 px) et le texte reste collé à l'affiche. 3 lignes au plus.
        // Grande case : le nom garde sa hauteur, c'est le titre de l'animé (en dessous) qui prend la place restante.
        <div style={{ flex: hero ? "0 0 auto" : "1 1 auto", display: "flex", alignItems: "flex-end", minHeight: hero ? 18 : 26 }}>
          <button type="button" onClick={() => { setDraft(cell.label ?? baseLabel); onEdit(); }} title={t.renameCell} aria-label={`${t.renameCell} : ${label}`} data-testid="grid-cell-label"
            style={{ display: "block", width: "100%", textAlign: "left", padding: 0, background: "none", border: "none", cursor: "text",
              fontSize: hero ? 13 : 10, fontWeight: 900, letterSpacing: hero ? 1.2 : 0.6, textTransform: "uppercase", lineHeight: 1.25, color: "#fbbf24", overflow: "hidden", maxHeight: "3.75em" }}>
            {hero && <span aria-hidden="true">🏆 </span>}{label}<span data-no-export="1" aria-hidden="true" style={{ marginLeft: 4, opacity: 0.55 }}>✎</span>
          </button>
        </div>
      )}
      <div style={{ position: "relative" }}>
        <button type="button" onClick={onPick} aria-label={`${label} — ${cell.anime ? animeName(cell.anime) : t.emptyCell}`} data-testid="grid-cell-poster"
          style={{ display: "block", width: "100%", aspectRatio: "2 / 3", padding: 0, borderRadius: hero ? 12 : 10, overflow: "hidden", cursor: "pointer", position: "relative",
            border: cell.anime ? (hero ? "2px solid #fde68a" : "1px solid rgba(251,191,36,0.55)") : (hero ? "2px dashed rgba(253,230,138,0.8)" : "1.5px dashed rgba(255,255,255,0.28)"),
            background: cell.anime ? "#1a1030" : "rgba(255,255,255,0.05)", boxShadow: hero && cell.anime ? "0 8px 22px rgba(0,0,0,0.5)" : "none" }}>
          {cell.anime
            ? <Poster anime={cell.anime} name={animeName(cell.anime)} w={hero ? 150 : 100} big={hero} />
            : <span data-no-export="1" style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, color: muted, fontSize: hero ? 13 : 11, fontWeight: 800 }}>
                <span aria-hidden="true" style={{ fontSize: hero ? 44 : 24, lineHeight: 1 }}>{hero ? "🏆" : "+"}</span>{t.emptyCell}
              </span>}
        </button>
        {cell.anime && (
          <button type="button" data-no-export="1" onClick={onClear} aria-label={`${t.clearCell} : ${label}`} title={t.clearCell} data-testid="grid-cell-clear"
            style={{ position: "absolute", top: 4, right: 4, width: 26, height: 26, borderRadius: "50%", border: "1px solid rgba(255,255,255,0.3)", background: "rgba(0,0,0,0.65)", color: "#fff", cursor: "pointer", fontSize: 12, lineHeight: 1, padding: 0 }}>✕</button>
        )}
      </div>
      {hero ? (
        <div style={{ flex: "1 1 auto", display: "flex", alignItems: "center", justifyContent: "center", minHeight: "2.6em" }}>
          <div data-testid="grid-cell-title" style={{ maxHeight: "3.9em", overflow: "hidden", textAlign: "center", fontSize: 16, fontWeight: 900, lineHeight: 1.3, color: "#fff7d6" }}>{cell.anime ? animeName(cell.anime) : ""}</div>
          {!cell.anime && <span data-no-export="1" style={{ textAlign: "center", fontSize: 12, fontWeight: 700, lineHeight: 1.35, color: muted }}>{t.heroHint}</span>}
        </div>
      ) : (
        <div data-testid="grid-cell-title" style={{ height: "2.5em", overflow: "hidden", fontSize: 10.5, fontWeight: 700, lineHeight: 1.25, color: ink }}>{cell.anime ? animeName(cell.anime) : ""}</div>
      )}
    </div>
  );
}

export function GridPanel({ pickAnime }) {
  const { myUsername } = useApp();
  const { lang } = useLang();
  const t = awardsText(lang);
  const [grid, setGrid] = useState(() => readGrid(safeLocal(), myUsername));
  const [size, setSize] = useState(() => readGridSize(safeLocal(), myUsername));     // "small" | "large" : la taille affichée (les choix sont les mêmes dans les deux)
  const [editing, setEditing] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(null);                 // "png" | "copied"
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [lastAdded, setLastAdded] = useState("");           // nom de la dernière catégorie ajoutée depuis le catalogue (annoncé aux lecteurs d'écran)
  const exportRef = useRef(null);
  const catalogRef = useRef(null);
  const addBtnRef = useRef(null);
  const canShare = useMemo(() => canShareImages(), []);

  useEffect(() => { writeGrid(safeLocal(), myUsername, grid); }, [grid, myUsername]);
  useEffect(() => { writeGridSize(safeLocal(), myUsername, size); }, [size, myUsername]);

  // Cases affichées : toutes (grande) ou l'essentiel (petite), chacune avec sa place dans la grille complète. Les actions passent par l'identifiant de la case, jamais par sa place.
  const small = size === "small";
  const view = useMemo(() => gridView(grid, size), [grid, size]);
  const smallCount = useMemo(() => gridView(grid, "small").length, [grid]);
  const viewGrid = useMemo(() => ({ cells: view.map(v => v.cell) }), [view]);          // la grande case se repère sur les cases affichées
  const viewFilled = view.filter(v => v.cell.anime).length;
  const cols = viewColumns(size, view.length, isHeroCell(viewGrid, 0));
  const cardMax = CARD_MAX[cols];
  const changeSize = (next) => {
    if(next === size) return;
    setSize(next); setEditing(null); setConfirmReset(false); setCatalogOpen(false); setLastAdded("");      // l'édition, le catalogue et la remise à zéro ne concernent que la grande
  };

  // À l'ouverture du catalogue : on l'amène à l'écran et le clavier y entre
  useEffect(() => {
    if(!catalogOpen) return;
    catalogRef.current?.focus({ preventScroll: true });
    catalogRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [catalogOpen]);

  const pick = async (cell) => {
    // Film, Donghua, ONA, OVA : le sélecteur s'ouvre déjà sur le bon format / la bonne origine (la personne peut le changer)
    const row = await pickAnime({ title: cellLabel(cell, t.cellLabels) || t.newCellLabel, ...categoryFilter(cell.key) });
    if(row) setGrid(g => setCellAnime(g, cell.id, row));
  };
  const openCatalog = () => { setEditing(null); setLastAdded(""); setCatalogOpen(true); };
  const closeCatalog = () => {
    setCatalogOpen(false); setLastAdded("");
    addBtnRef.current?.focus({ preventScroll: true });
    addBtnRef.current?.scrollIntoView({ block: "nearest" });
  };
  const addFromCatalog = (key) => {
    if(grid.cells.length >= MAX_GRID_CELLS || usedCategories(grid).has(key)) return;
    setGrid(g => addCategory(g, key));
    setLastAdded(t.cellLabels[key]);
  };
  const addOwn = () => {                                          // « Créer ma propre catégorie » : case libre, ouverte directement en renommage
    if(grid.cells.length >= MAX_GRID_CELLS) return;
    const next = addCell(grid, "");
    setGrid(next);
    setCatalogOpen(false); setLastAdded("");
    setEditing(next.cells[next.cells.length - 1].id);
  };
  const reset = () => {
    if(!confirmReset) { setConfirmReset(true); setTimeout(() => setConfirmReset(false), 4000); return; }
    setConfirmReset(false); setEditing(null); setGrid(defaultGrid());
  };

  // ── Export ── (l'image montre la taille affichée)
  const fileName = `animood-grille-2026${small ? "-essentiel" : ""}${grid.title ? `-${safeFileName(grid.title, "")}` : ""}.png`;
  const render = () => {
    const { cols: exportCols, width } = exportLayout(cols);
    return renderToCanvas(exportRef.current, {
      backgroundColor: "#0f0a1e", scale: Math.min(4, Math.max(2, 1080 / width)),
      adjustClone: (doc) => {                           // la copie dessinée prend la mise en page « grand écran », la carte affichée ne bouge pas
        const card = doc.querySelector("[data-export-card]"), cells = doc.querySelector("[data-export-cells]");
        if(!card || !cells) return;
        card.style.width = `${width}px`; card.style.maxWidth = `${width}px`;
        cells.style.gridTemplateColumns = `repeat(${exportCols}, minmax(0, 1fr))`;
      },
    });
  };
  const run = async (kind) => {
    if(!exportRef.current || busy) return;
    setBusy("png"); setEditing(null);
    try {
      const canvas = await render();
      if(kind === "download") downloadCanvas(canvas, fileName);
      else if(kind === "copy") { await copyCanvas(canvas); setBusy("copied"); setTimeout(() => setBusy(null), 1600); return; }
      else await shareCanvas(canvas, { fileName, title: grid.title || t.gridTitlePh, text: t.shareText });
    } catch(e) { console.error(e); alert(t.exportError); }
    setBusy(null);
  };

  const full = grid.cells.length >= MAX_GRID_CELLS;

  return (
    <div style={{ padding: "14px 14px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      <div style={{ width: "100%", maxWidth: cardMax }}>
        <div role="group" aria-label={t.gridSizeLabel} data-testid="grid-size" style={{ display: "flex", gap: 8, width: "100%", maxWidth: 380 }}>
          {[["small", t.gridSizeSmall, t.gridSizeSmallDesc, smallCount], ["large", t.gridSizeLarge, t.gridSizeLargeDesc, grid.cells.length]].map(([id, label, desc, n]) => (
            <button key={id} type="button" onClick={() => changeSize(id)} aria-pressed={size === id} title={desc} data-testid={`grid-size-${id}`} style={sizeBtn(size === id)}>{label} · {n}</button>
          ))}
        </div>
      </div>
      <p style={{ margin: 0, maxWidth: cardMax, width: "100%", fontSize: 12, lineHeight: 1.5, color: "var(--text-3)" }}>{small ? t.gridHintSmall : t.gridHint(MAX_GRID_CELLS)}</p>

      <div ref={exportRef} data-keep-bright="" data-testid="grid-card" data-export-card="" data-columns={cols} data-size={size}
        style={{ width: "100%", maxWidth: cardMax, boxSizing: "border-box", padding: 16, borderRadius: 18, color: ink,
          background: "linear-gradient(160deg,#1c1140 0%,#0f0a1e 55%,#1f1336 100%)", border: "1px solid rgba(251,191,36,0.35)", boxShadow: "0 10px 34px rgba(0,0,0,0.35)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 10, fontWeight: 900, letterSpacing: 2.2, textTransform: "uppercase", color: "#fbbf24" }}>
          <span aria-hidden="true">🏆</span><span>AniMood Awards 2026</span>
        </div>
        <input value={grid.title} maxLength={MAX_TITLE_LENGTH} onChange={e => setGrid(g => ({ ...g, title: e.target.value }))} onBlur={() => setGrid(g => setGridTitle(g, g.title))}
          placeholder={t.gridTitlePh} aria-label={t.gridTitleLabel} data-testid="grid-title"
          style={{ width: "100%", boxSizing: "border-box", margin: "4px 0 12px", padding: "2px 0", background: "none", border: "none", outline: "none", fontSize: 21, fontWeight: 900, letterSpacing: -0.4, color: ink }} />
        <div className={COLUMNS_CLASS[cols]} data-export-cells="" style={{ display: "grid", gap: 10 }}>
          {view.map(({ cell }, i) => (
            <Cell key={cell.id} cell={cell} index={i} count={view.length} labels={t.cellLabels} t={t} hero={isHeroCell(viewGrid, i)} structure={!small}
              editing={editing === cell.id} onEdit={() => setEditing(cell.id)} onDone={() => setEditing(null)}
              onPick={() => pick(cell)} onClear={() => setGrid(g => clearCell(g, cell.id))}
              onRename={(v) => setGrid(g => renameCell(g, cell.id, v))} onMove={(d) => setGrid(g => moveCell(g, cell.id, d))}
              onRemove={() => { setEditing(null); setGrid(g => removeCell(g, cell.id)); }} />
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, fontSize: 9, letterSpacing: 1.8, fontWeight: 800, textTransform: "uppercase", color: muted }}>
          <span>{t.gridFilled(viewFilled, view.length)}</span><span>animood.me</span>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, width: "100%", maxWidth: cardMax, alignItems: "center" }}>
        {!small && (
          <>
            <button ref={addBtnRef} type="button" onClick={() => { if(catalogOpen) closeCatalog(); else if(!full) openCatalog(); }} aria-disabled={full && !catalogOpen ? "true" : undefined}
              aria-expanded={catalogOpen} aria-controls="grid-catalog" data-testid="grid-add" style={{ ...toolBtn(full && !catalogOpen), borderStyle: "dashed" }}>{t.addCell}</button>
            {full && !catalogOpen && <span data-testid="grid-full" style={{ fontSize: 12, color: "var(--text-3)" }}>{t.gridFull(MAX_GRID_CELLS)}</span>}
            <button type="button" onClick={reset} data-testid="grid-reset" style={{ ...toolBtn(false), color: confirmReset ? "#fb7185" : "var(--text-4)" }}>{confirmReset ? t.resetGridSure : t.resetGrid}</button>
          </>
        )}
        <span style={{ flex: 1 }} />
        <button type="button" onClick={() => run("copy")} disabled={!!busy} data-testid="grid-copy" style={toolBtn(!!busy)}>{busy === "copied" ? t.copied : `⧉ ${t.copy}`}</button>
        {canShare && <button type="button" onClick={() => run("share")} disabled={!!busy} data-testid="grid-share" style={toolBtn(!!busy)}>↗ {t.share}</button>}
        <button type="button" onClick={() => run("download")} disabled={!!busy} data-testid="grid-download"
          style={{ ...toolBtn(!!busy), border: "none", color: "#1f1300", background: "linear-gradient(135deg,#fbbf24,#f59e0b)" }}>{busy === "png" ? t.exporting : `⬇ ${t.download}`}</button>
      </div>

      {catalogOpen && (
        <CategoryCatalog t={t} used={usedCategories(grid)} count={grid.cells.length} max={MAX_GRID_CELLS} lastAdded={lastAdded} maxWidth={cardMax}
          panelRef={catalogRef} onAdd={addFromCatalog} onCustom={addOwn} onClose={closeCatalog} />
      )}
    </div>
  );
}
