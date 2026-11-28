// ─── Onglet « Stats » du profil (site web et appli de bureau) ───────────────────────────────────────────────────────────────────────────────
// Pensé pour se lire d'un coup d'œil : en haut « En un coup d'œil » (une phrase et quatre chiffres), puis quatre sections — une seule à l'écran à la fois :
//   · Aperçu    : ta liste, les formats regardés, la santé de ta watchlist
//   · Mes notes : comment tu notes, toi face à la communauté, la note moyenne par année
//   · Mes goûts : genres, humeurs, créateurs préférés, grand public ou de niche
//   · Activité  : calendrier des notes, séries de jours, jours préférés
// Chaque carte a un titre, une phrase qui dit ce qu'elle montre, puis son contenu (views/statsUi.jsx). Les calculs sont dans utils/statsView.js (testés),
// les textes dans constants/statsViewI18n.js. Une section n'est construite (et ses données lues) qu'à sa première ouverture.
import { useMemo, useState } from "react";
import { useLang } from "../context/useLang.js";
import { STATUS_COLORS, getStatusLabel } from "../constants/statuses.js";
import { STATS_VIEW_I18N } from "../constants/statsViewI18n.js";
import { formatHours } from "../utils/animeFacts.js";
import { quickProps } from "../utils/quickActions.js";
import { formatNumber, formatPercent, ratingFacts, ratingStyle, sharesOf, rankRows, communityVerdict, bestYear, yearScale } from "../utils/statsView.js";
import { ActivityCard, ObscurityCard, WatchlistCard } from "./ProfileStatsExtras.jsx";
import { StatCard, Figure, Fact, Dot, BarRow, RatingBars, Empty, Note, Chips, SectionNav } from "./statsUi.jsx";
import { INK, SOFT, FAINT, BAR, BAR_HI, GOLD, GREEN, ROSE } from "./statsTheme.js";

const TABS = [{ id: "overview", emoji: "📋" }, { id: "ratings", emoji: "⭐" }, { id: "tastes", emoji: "🎭" }, { id: "activity", emoji: "🔥" }];
const MOOD_META = {
  emotional: { emoji: "💔", color: "#A78BFA" }, happy: { emoji: "✨", color: "#FFD93D" }, hype: { emoji: "⚡", color: "#F97316" }, dark: { emoji: "🩸", color: "#EF4444" },
  chill: { emoji: "🌿", color: "#34D399" }, twisted: { emoji: "🌀", color: "#06B6D4" }, in_love: { emoji: "🌸", color: "#F9A8D4" }, thrills: { emoji: "🎢", color: "#FB923C" },
};
const TYPE_COLORS = { TV: "#8b5cf6", Movie: "#ec4899", OVA: "#22d3ee", ONA: "#34d399", Special: "#fbbf24", Music: "#f97316", TV_Special: "#fbbf24" };
const STATUSES = ["completed", "watching", "onhold", "dropped", "watchlist"];
const CREATORS = { studios: "topStudios", voices: "topVAs", directors: "topDirectors" };
const col = { display: "flex", flexDirection: "column", gap: 16 };

const num = (v) => Number.parseFloat(v);

// ── Classements ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Une liste classée (genres, studios…) : « count » = les plus vus, « avg » = les mieux notés. Le premier est mis en avant. */
function RankedRows({ items, sort, limit, lang, t, empty }) {
  const rows = useMemo(() => rankRows(sort === "avg" ? items.filter((x) => num(x.avg) > 0) : items, { sort, limit }), [items, sort, limit]);
  if (!rows.length) return <Empty data-stats-empty="">{empty}</Empty>;
  return (
    <div data-stats-list="" style={{ display: "flex", flexDirection: "column", gap: 13 }}>
      {rows.map((r) => {
        const stars = num(r.avg) > 0 ? `★ ${formatNumber(num(r.avg), lang, 1)}` : null;
        return <BarRow key={r.name} id={r.name} lead={r.rank} label={r.label || r.name} value={sort === "avg" ? stars : t.animeCount(r.count)} note={sort === "avg" ? t.animeCount(r.count) : stars} ratio={r.ratio} color={r.color || (r.rank === 1 ? BAR_HI : BAR)} />;
      })}
    </div>
  );
}

// ── Toi face à la communauté ────────────────────────────────────────────────────────────────────────────────────────────────────
function GapRow({ r, positive, t, lang, onOpen }) {
  const seed = { mal_id: r.id, title: r.title, title_en: r.title, image_url: r.img, score: r.mal, type: r.type, images: { jpg: { image_url: r.img, large_image_url: r.img } } };
  return (
    <button type="button" {...quickProps(r.id)} data-gap-row={r.id} onClick={() => onOpen?.(seed)} aria-label={t.openAnime(r.title)}
      style={{ display: "grid", gridTemplateColumns: "40px minmax(0,1fr) auto", gap: 10, alignItems: "center", width: "100%", textAlign: "left", cursor: "pointer", padding: 6, borderRadius: 12, border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.03)" }}>
      <span style={{ display: "block", width: 40, height: 56, overflow: "hidden", borderRadius: 6, background: "rgba(0,0,0,.3)" }}>
        {r.img && <img loading="lazy" decoding="async" src={r.img} alt={r.title} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { e.target.style.display = "none"; }} />}
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13.5, fontWeight: 700, color: INK, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.title}</span>
        <span style={{ display: "block", marginTop: 2, fontSize: 12, color: FAINT }}>
          {t.you} <b style={{ color: GOLD }}>★ {r.user}</b> · {t.community} <b style={{ color: SOFT }}>{formatNumber(r.mal, lang, 1)}</b>
        </span>
      </span>
      <span style={{ paddingRight: 4, fontSize: 15, fontWeight: 800, color: positive ? GREEN : ROSE }}>{r.delta > 0 ? "+" : "−"}{formatNumber(Math.abs(r.delta), lang, 1)}</span>
    </button>
  );
}

function GapList({ title, hint, rows, positive, t, lang, onOpen }) {
  return (
    <div data-stats-gaps={positive ? "up" : "down"} style={{ minWidth: 0 }}>
      <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: INK }}>{title}</h4>
      <div style={{ margin: "2px 0 10px", fontSize: 12, color: FAINT }}>{hint}</div>
      {rows?.length
        ? <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{rows.map((r) => <GapRow key={r.id} r={r} positive={positive} t={t} lang={lang} onOpen={onOpen} />)}</div>
        : <Note data-stats-empty="">{t.gapEmpty}</Note>}
    </div>
  );
}

function CommunityCard({ delta, t, lang, onOpenDetail }) {
  const v = communityVerdict(delta.avg);
  return (
    <StatCard id="community" title={`⚖️ ${t.communityTitle}`} hint={t.communityHint} right={delta.n ? t.communityCount(delta.n) : null}>
      {!v ? <Empty data-stats-empty="">{t.communityEmpty}</Empty> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div data-stats-verdict={v.tone} data-stats-delta={delta.avg.toFixed(2)} style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ flexShrink: 0, minWidth: 74, textAlign: "center", fontSize: 32, fontWeight: 800, letterSpacing: -0.5, color: GOLD }}>{v.sign}{formatNumber(v.abs, lang, 1)}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.35, color: INK }}>{v.tone === "same" ? t.communityVerdict.same : t.communityVerdict[v.tone][v.strength]}</div>
              <div style={{ marginTop: 2, fontSize: 12.5, color: FAINT }}>{t.communityUnit(Number(v.abs.toFixed(1)))}</div>
            </div>
          </div>
          <div className="grid gap-6 min-[760px]:grid-cols-2">
            <GapList title={`💚 ${t.gemsTitle}`} hint={t.gemsHint} rows={delta.up} positive t={t} lang={lang} onOpen={onOpenDetail} />
            <GapList title={`💔 ${t.letdownsTitle}`} hint={t.letdownsHint} rows={delta.down} positive={false} t={t} lang={lang} onOpen={onOpenDetail} />
          </div>
        </div>
      )}
    </StatCard>
  );
}

// ── Note moyenne par année de sortie ─────────────────────────────────────────────────────────────────────────────────────────────
/** Une courbe en HTML (le texte reste lisible quelle que soit la largeur) : survol ou toucher d'un point = le détail de l'année ; flèches du clavier aussi. */
function YearChart({ data, t }) {
  const sc = useMemo(() => yearScale(data), [data]);
  const best = useMemo(() => bestYear(data), [data]);
  const [active, setActive] = useState(null);                       // année survolée ou touchée
  if (!sc) return null;
  const byYear = (y) => sc.points.find((p) => p.year === y) || null;
  const shown = byYear(active) || (best && byYear(best.year)) || null;
  const nearest = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - r.left) / Math.max(1, r.width)) * 100;
    return sc.points.reduce((b, p) => (Math.abs(p.x - at) < Math.abs(b.x - at) ? p : b), sc.points[0]);
  };
  const onKeyDown = (e) => {
    const i = sc.points.findIndex((p) => p.year === (shown?.year ?? -1));
    const to = e.key === "ArrowRight" ? Math.min(sc.points.length - 1, i + 1) : e.key === "ArrowLeft" ? Math.max(0, i - 1) : e.key === "Home" ? 0 : e.key === "End" ? sc.points.length - 1 : null;
    if (to == null) return;
    e.preventDefault();
    setActive(sc.points[to].year);
  };
  const H = 190, LABELS = 24;
  return (
    <div data-stats-year="">
      <div aria-live="polite" data-stats-year-readout={shown?.year ?? ""} style={{ minHeight: 24, marginBottom: 10, fontSize: 14, fontWeight: 800, color: INK }}>
        {shown && <>{t.yearReadout(shown.year, shown.avg, shown.count)}{active == null && <span style={{ marginLeft: 8, fontSize: 12.5, fontWeight: 600, color: FAINT }}>· {t.yearBest}</span>}</>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `${LABELS}px minmax(0,1fr)`, columnGap: 6 }}>
        <div aria-hidden="true" style={{ position: "relative", height: H }}>
          {sc.lines.map((l) => <span key={l.value} style={{ position: "absolute", right: 0, top: `${l.y}%`, transform: "translateY(-50%)", fontSize: 12, color: FAINT }}>{l.value}</span>)}
        </div>
        <div tabIndex={0} role="group" aria-label={t.yearLabel} onKeyDown={onKeyDown}
          onPointerMove={(e) => setActive(nearest(e).year)} onPointerDown={(e) => setActive(nearest(e).year)} onPointerLeave={(e) => { if (e.pointerType === "mouse") setActive(null); }}
          style={{ position: "relative", height: H, touchAction: "pan-y", cursor: "crosshair", borderRadius: 8 }}>
          {sc.lines.map((l) => <span key={l.value} aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: `${l.y}%`, height: 1, background: "rgba(255,255,255,.08)" }} />)}
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible", pointerEvents: "none" }}>
            <polyline points={sc.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={BAR} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          {sc.points.map((p) => {
            const isBest = best?.year === p.year, on = shown?.year === p.year, size = on ? 16 : 11;
            return <span key={p.year} aria-hidden="true" data-year={p.year} data-avg={p.avg} data-count={p.count}
              style={{ position: "absolute", left: `${p.x}%`, top: `${p.y}%`, width: size, height: size, transform: "translate(-50%, -50%)", borderRadius: "50%", pointerEvents: "none",
                background: isBest ? GOLD : "#fff", border: `2.5px solid ${isBest ? "#f59e0b" : on ? BAR_HI : BAR}` }} />;
          })}
        </div>
        <span />
        <div aria-hidden="true" style={{ position: "relative", height: 22, marginTop: 6 }}>
          {sc.ticks.map((tk) => <span key={tk.year} style={{ position: "absolute", left: `${tk.x}%`, transform: "translateX(-50%)", fontSize: 12, color: FAINT }}>{tk.year}</span>)}
        </div>
      </div>
    </div>
  );
}

// ── Sections ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function OverviewPanel({ D, statuses, t, lang, onOpenDetail }) {
  const statusRows = sharesOf(STATUSES.map((k) => ({ key: k, label: getStatusLabel(k, lang), value: Object.values(statuses).filter((s) => s === k).length, color: STATUS_COLORS[k].dot })));
  const typeRows = sharesOf(Object.entries(D.typeCounts || {}).map(([k, v]) => ({ key: k, label: t.types[k] || k, value: v, color: TYPE_COLORS[k] || "#94a3b8" })), { sort: true });
  const sum = (rows) => rows.reduce((a, r) => a + r.value, 0);
  const shares = (rows) => (
    <div data-stats-list="" style={{ display: "flex", flexDirection: "column", gap: 13 }}>
      {rows.map((r) => <BarRow key={r.key} id={r.key} lead={<Dot color={r.color} />} label={r.label} value={formatNumber(r.value, lang)} note={formatPercent(r.ratio, lang)} ratio={r.ratio} color={r.color} />)}
    </div>
  );
  return (
    <>
      <div className="grid gap-4 min-[760px]:grid-cols-2">
        <StatCard id="list" title={`📚 ${t.listTitle}`} hint={t.listHint} right={statusRows.length ? t.listCount(sum(statusRows)) : null}>
          {statusRows.length ? shares(statusRows) : <Empty data-stats-empty="">{t.listEmpty}</Empty>}
        </StatCard>
        <StatCard id="formats" title={`🎞️ ${t.formatsTitle}`} hint={t.formatsHint} right={typeRows.length ? t.formatsCount(sum(typeRows)) : null}>
          {typeRows.length ? shares(typeRows) : <Empty data-stats-empty="">{t.formatsEmpty}</Empty>}
        </StatCard>
      </div>
      <WatchlistCard statuses={statuses} onOpenDetail={onOpenDetail} />
    </>
  );
}

function RatingsPanel({ R, D, t, lang, onOpenDetail }) {
  const style = ratingStyle(R);
  const delta = D.deltas || { n: 0, avg: null, up: [], down: [] };
  return (
    <>
      <StatCard id="ratings" title={`⭐ ${t.ratingsTitle}`} hint={t.ratingsHint} right={R.n ? t.ratingsCount(R.n) : null}>
        {R.n === 0 ? <Empty data-stats-empty="">{t.ratingsEmpty}</Empty> : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <RatingBars counts={R.counts} mode={R.mode} label={t.histLabel(R.n)} titleOf={t.histColumn} />
            {style && <p data-stats-style={style} style={{ margin: 0, fontSize: 14, fontWeight: 700, lineHeight: 1.45, color: INK }}>{t.ratingStyle[style]}</p>}
            <div className="grid grid-cols-2 gap-3 min-[640px]:grid-cols-4">
              <Fact id="mode" label={t.factMode} value={R.mode != null ? `★ ${R.mode}` : "—"} />
              <Fact id="median" label={t.factMedian} value={R.median != null ? formatNumber(R.median, lang, Number.isInteger(R.median) ? 0 : 1) : "—"} />
              <Fact id="high" label={t.factHigh} value={formatPercent(R.high, lang)} />
              <Fact id="low" label={t.factLow} value={formatPercent(R.low, lang)} />
            </div>
          </div>
        )}
      </StatCard>
      <CommunityCard delta={delta} t={t} lang={lang} onOpenDetail={onOpenDetail} />
      <StatCard id="years" title={`📅 ${t.yearTitle}`} hint={t.yearHint}>
        {(D.yearCurve?.length || 0) > 1 ? <YearChart data={D.yearCurve} t={t} /> : <Empty data-stats-empty="">{t.yearEmpty}</Empty>}
      </StatCard>
    </>
  );
}

function TastesPanel({ D, t, lang, onOpenDetail }) {
  const [sort, setSort] = useState("count");                        // tri commun aux genres, humeurs et créateurs
  const [kind, setKind] = useState("studios");
  const kinds = Object.keys(CREATORS).filter((k) => (D[CREATORS[k]] || []).length > 0);
  const activeKind = kinds.includes(kind) ? kind : kinds[0];
  const moods = (D.moodAvgData || []).filter((m) => m.count > 0).map((m) => ({ name: t.moods[m.key] || m.key, count: m.count, avg: m.avg, color: MOOD_META[m.key]?.color, emoji: MOOD_META[m.key]?.emoji }));
  const sortOptions = [{ id: "count", label: t.sortCount }, { id: "avg", label: `★ ${t.sortAvg}` }];
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px 16px" }}>
        <Note data-stats-note="" style={{ flex: "1 1 260px" }}>{t.tastesNote}</Note>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: FAINT }}>{t.sortLabel}</span>
          <Chips label={t.sortLabel} value={sort} options={sortOptions} onChange={setSort} />
        </div>
      </div>
      <div className="grid gap-4 min-[760px]:grid-cols-2">
        <StatCard id="genres" title={`🎌 ${t.genresTitle}`} hint={t.genresHint}>
          <RankedRows items={D.topGenres || []} sort={sort} limit={10} lang={lang} t={t} empty={t.genresEmpty} />
        </StatCard>
        <StatCard id="moods" title={`🎭 ${t.moodsTitle}`} hint={t.moodsHint}>
          <MoodRows moods={moods} sort={sort} lang={lang} t={t} />
        </StatCard>
      </div>
      <StatCard id="creators" title={`🎬 ${t.creatorsTitle}`} hint={t.creatorsHint}>
        {activeKind ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Chips label={t.creatorKindLabel} value={activeKind} options={kinds.map((k) => ({ id: k, label: t.creatorKinds[k] }))} onChange={setKind} />
            <RankedRows items={D[CREATORS[activeKind]] || []} sort={sort} limit={8} lang={lang} t={t} empty={t.creatorsEmpty} />
          </div>
        ) : <Empty data-stats-empty="">{t.creatorsEmpty}</Empty>}
      </StatCard>
      <ObscurityCard rows={D.popRows} onOpenDetail={onOpenDetail} />
    </>
  );
}

/** Les humeurs : comme RankedRows, avec l'emoji de l'humeur devant et sa couleur. */
function MoodRows({ moods, sort, lang, t }) {
  const rows = useMemo(() => rankRows(sort === "avg" ? moods.filter((m) => num(m.avg) > 0) : moods, { sort, limit: 8 }), [moods, sort]);
  if (!rows.length) return <Empty data-stats-empty="">{t.moodsEmpty}</Empty>;
  return (
    <div data-stats-list="" style={{ display: "flex", flexDirection: "column", gap: 13 }}>
      {rows.map((r) => {
        const stars = num(r.avg) > 0 ? `★ ${formatNumber(num(r.avg), lang, 1)}` : null;
        return <BarRow key={r.name} id={r.name} lead={<span aria-hidden="true" style={{ fontSize: 16 }}>{r.emoji}</span>} label={r.name} value={sort === "avg" ? stars : t.animeCount(r.count)} note={sort === "avg" ? t.animeCount(r.count) : stars} ratio={r.ratio} color={r.color || BAR} />;
      })}
    </div>
  );
}

// ── L'onglet ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export function ProfileStats({ statsData, ratings, watched, statuses, onOpenDetail, username }) {
  const { lang } = useLang();
  const t = STATS_VIEW_I18N[lang] || STATS_VIEW_I18N.fr;
  const [section, setSection] = useState("overview");
  const [seen, setSeen] = useState(() => new Set(["overview"]));     // sections déjà ouvertes : elles restent construites (leurs données ne sont pas relues)
  const go = (id) => { setSection(id); setSeen((s) => (s.has(id) ? s : new Set(s).add(id))); };

  const D = statsData || {};
  const st = statuses || {};
  const R = useMemo(() => ratingFacts(ratings), [ratings]);
  const watchedN = (watched || []).length;
  const time = D.totalMinutes > 0 ? formatHours(D.totalMinutes, lang) : null;

  return (
    <div data-stats-root="" style={col}>
      <StatCard id="glance" title={`🧾 ${t.glanceTitle}`}
        hint={watchedN ? t.glance({ watched: watchedN, time, rated: R.n, mean: R.mean }) : t.glanceEmpty}>
        <div className="grid grid-cols-2 gap-3 min-[640px]:grid-cols-4">
          <Figure id="watched" value={formatNumber(watchedN, lang)} label={t.figWatched} sub={t.figWatchedSub(D.totalEpisodes || 0)} />
          <Figure id="time" value={time || "—"} label={t.figTime} sub={t.figTimeSub} />
          <Figure id="rated" value={formatNumber(R.n, lang)} label={t.figRated} sub={t.figRatedSub} />
          <Figure id="mean" value={R.mean != null ? formatNumber(R.mean, lang, 1) : "—"} label={t.figMean} sub={t.figMeanSub} color={GOLD} />
        </div>
      </StatCard>

      <SectionNav label={t.navLabel} value={section} onChange={go} tabs={TABS.map((x) => ({ ...x, label: t.tabs[x.id] }))} />

      {TABS.map(({ id }) => seen.has(id) && (
        <div key={id} role="tabpanel" id={`stats-panel-${id}`} aria-labelledby={`stats-tab-${id}`} hidden={id !== section} data-stats-panel={id}
          style={{ ...col, display: id === section ? "flex" : "none" }}>
          {id === "overview" && <OverviewPanel D={D} statuses={st} t={t} lang={lang} onOpenDetail={onOpenDetail} />}
          {id === "ratings" && <RatingsPanel R={R} D={D} t={t} lang={lang} onOpenDetail={onOpenDetail} />}
          {id === "tastes" && <TastesPanel D={D} t={t} lang={lang} onOpenDetail={onOpenDetail} />}
          {id === "activity" && (username ? <ActivityCard username={username} /> : null)}
        </div>
      ))}
    </div>
  );
}
