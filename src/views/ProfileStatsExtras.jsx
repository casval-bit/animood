// ─── Cartes de l'onglet « Stats » du profil qui lisent des données en plus : goût « de niche », watchlist, activité ──────────────────────────
// Dans le style calme de l'onglet (views/statsUi.jsx). Les calculs sont dans utils/statsExtras.js (pur, testé) ; ici : la lecture des données et l'affichage.
//  · ObscurityCard : rangs de popularité déjà lus par l'onglet (statsData.popRows), aucune requête en plus
//  · WatchlistCard : fiches des animés « à voir » (api/animeMeta.js, par lots de 100)
//  · ActivityCard  : dates des notes (api/voteActivity.js, 3 000 au plus), lues quand on ouvre la section « Activité »
import { useEffect, useMemo, useRef, useState } from "react";
import { useLang } from "../context/useLang.js";
import { loadAnimeMeta } from "../api/animeMeta.js";
import { loadVoteTimes, MAX_PAGES, PAGE_SIZE } from "../api/voteActivity.js";
import { STATS_EXTRAS_I18N } from "../constants/statsExtrasI18n.js";
import { obscurityOf, watchlistHealth, formatSpan, activityStats, dayLabel } from "../utils/statsExtras.js";
import { formatHours, formatRuntime } from "../utils/animeFacts.js";
import { formatNumber } from "../utils/statsView.js";
import { quickProps } from "../utils/quickActions.js";
import { StatCard, Figure, Empty, Note } from "./statsUi.jsx";
import { INK, SOFT, FAINT, TRACK, BAR, BAR_HI, GOLD } from "./statsTheme.js";

const useT = () => { const { lang } = useLang(); return { lang, t: STATS_EXTRAS_I18N[lang] || STATS_EXTRAS_I18N.fr }; };
const seedOf = (it) => ({ mal_id: it.id, title: it.title, title_english: it.title, title_en: it.title, image_url: it.img, type: it.type || undefined, score: it.score || undefined, images: { jpg: { image_url: it.img, large_image_url: it.img } } });
const SubTitle = ({ children, hint }) => (
  <div style={{ marginBottom: 10 }}>
    <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: INK }}>{children}</h4>
    {hint && <div style={{ marginTop: 2, fontSize: 12, color: FAINT }}>{hint}</div>}
  </div>
);

/** Une rangée d'affiches cliquables (ouvre la fiche ; la carte de survol et l'appui long marchent dessus) avec une légende dessous. */
function Shelf({ shelf, title, hint, items, caption, onOpen }) {
  if (!items.length) return null;
  return (
    <section data-extras-shelf={shelf} style={{ minWidth: 0 }}>
      <SubTitle hint={hint}>{title}</SubTitle>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(84px, 1fr))", gap: 12 }}>
        {items.map((it) => (
          <div key={it.id} style={{ minWidth: 0 }}>
            <button type="button" {...quickProps(it.id)} onClick={() => onOpen?.(seedOf(it))} title={it.title} data-extras-poster={it.id}
              style={{ display: "block", width: "100%", aspectRatio: "2 / 3", padding: 0, cursor: "pointer", overflow: "hidden", borderRadius: 9, border: "1px solid rgba(255,255,255,.14)", background: "rgba(0,0,0,.3)" }}>
              {it.img && <img loading="lazy" decoding="async" src={it.img} alt={it.title} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { e.target.style.display = "none"; }} />}
            </button>
            <div style={{ marginTop: 5, textAlign: "center", fontSize: 12, fontWeight: 700, lineHeight: 1.25, color: SOFT }}>{caption(it)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

// ── 1. Grand public ou de niche ─────────────────────────────────────────────────────────────────────────────────────────────
function SpectrumBar({ score, ends }) {
  return (
    <div>
      <div style={{ position: "relative", height: 10, borderRadius: 999, background: TRACK }}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${score}%`, borderRadius: 999, background: BAR }} />
        <span data-obscurity-marker={score} style={{ position: "absolute", top: "50%", left: `${score}%`, width: 20, height: 20, marginLeft: -10, marginTop: -10, borderRadius: "50%", background: "#fff", border: "3px solid rgb(var(--ac-6d28d9))" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 9, fontSize: 12, fontWeight: 600, color: FAINT }}><span>{ends[0]}</span><span>{ends[1]}</span></div>
    </div>
  );
}

export function ObscurityCard({ rows, onOpenDetail }) {
  const { t } = useT();
  const o = useMemo(() => obscurityOf(rows), [rows]);
  return (
    <StatCard id="obscurity" title={`🧭 ${t.obscTitle}`} hint={t.obscHint} right={o.n ? t.obscCount(o.n) : null}>
      <div data-extras="obscurity" data-obscurity-score={o.score ?? ""} data-obscurity-level={o.level ?? ""}>
        {o.score == null ? <Empty data-extras-empty="">{t.obscEmpty}</Empty> : (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
                <span data-obscurity-label="" style={{ fontSize: 24, fontWeight: 800, color: INK }}>{t.obscLevels[o.level]}</span>
                <span style={{ fontSize: 13, fontWeight: 800, color: GOLD }}>{t.obscScore(o.score)}</span>
              </div>
              <p style={{ margin: "4px 0 16px", fontSize: 13, lineHeight: 1.5, color: SOFT }}>{t.obscSentences[o.level]}</p>
              <SpectrumBar score={o.score} ends={t.obscEnds} />
              <div style={{ marginTop: 10, fontSize: 12, color: FAINT }}>{t.obscMedian(o.median)}</div>
              {!o.reliable && <div data-obscurity-indicative=""><Note>{t.obscIndicative}</Note></div>}
            </div>
            {(o.mostPopular.length > 0 || o.mostObscure.length > 0) && (
              <div className="grid gap-6 min-[760px]:grid-cols-2">
                <Shelf shelf="popular" title={t.obscMostPopular} items={o.mostPopular} caption={(it) => t.obscRank(it.pop)} onOpen={onOpenDetail} />
                <Shelf shelf="obscure" title={t.obscMostObscure} items={o.mostObscure} caption={(it) => t.obscRank(it.pop)} onOpen={onOpenDetail} />
              </div>
            )}
          </div>
        )}
      </div>
    </StatCard>
  );
}

// ── 2. Ta watchlist ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const idsOfKey = (key) => (key ? key.split(",").map(Number) : []);

export function WatchlistCard({ statuses, onOpenDetail }) {
  const { lang, t } = useT();
  // identifiants des animés « à voir », en une chaîne : ne change que si la watchlist change (pas à chaque note ou statut d'un autre animé)
  const key = useMemo(() => Object.entries(statuses || {}).filter(([, s]) => s === "watchlist").map(([id]) => Number(id)).filter((n) => n > 0).sort((a, b) => a - b).join(","), [statuses]);
  const [loaded, setLoaded] = useState(null);                       // { key, rows, failed } — null tant que rien n'est lu
  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    loadAnimeMeta(idsOfKey(key)).then(({ rows, failed }) => { if (!cancelled) setLoaded({ key, rows, failed }); });
    return () => { cancelled = true; };
  }, [key]);
  const count = idsOfKey(key).length;
  const ready = !key || loaded?.key === key;
  const h = useMemo(() => (key && ready ? watchlistHealth(idsOfKey(key).map((id) => loaded.rows[id]).filter(Boolean)) : null), [key, ready, loaded]);
  const notCounted = h ? count - h.knownCount : 0;
  const duration = (min) => formatRuntime(min, lang) || "—";

  return (
    <StatCard id="watchlist" title={`⏳ ${t.wlTitle}`} hint={t.wlHint}>
      <div data-extras="watchlist" data-watchlist-count={count} data-watchlist-minutes={h ? h.minutes : ""}>
        {!key ? <Empty data-extras-empty="">{t.wlEmpty}</Empty>
          : !ready ? <Empty>{t.loading}</Empty>
          : loaded.failed && !h.knownCount ? <Empty data-extras-failed="">{t.wlFailed}</Empty> : (
            <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
              <div className="grid grid-cols-2 gap-3">
                <Figure id="wl-count" data-extras-tile="count" value={formatNumber(count, lang)} label={t.wlCount} />
                <Figure id="wl-hours" data-extras-tile="hours" value={formatHours(h.minutes, lang)} label={t.wlHours} />
              </div>

              {h.minutes > 0 && (
                <div data-extras-clear="">
                  <SubTitle>{t.wlClear}</SubTitle>
                  <div>
                    {h.clear.map((c) => (
                      <div key={c.perDay} data-extras-pace={c.perDay} data-days={c.days}
                        style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "10px 0", borderTop: "1px solid rgba(255,255,255,.08)", fontSize: 13.5 }}>
                        <span style={{ color: SOFT }}>{t.wlPace(c.perDay)}</span>
                        <span style={{ fontWeight: 800, color: INK }}>{formatSpan(c.days, lang)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {h.quick.length > 0
                ? <Shelf shelf="quick" title={t.wlQuick} hint={t.wlQuickHint} items={h.quick} caption={(it) => duration(it.minutes)} onOpen={onOpenDetail} />
                : <Note>{t.wlNoQuick}</Note>}
              <Shelf shelf="marathons" title={t.wlMarathons} hint={t.wlMarathonsHint} items={h.marathons} caption={(it) => formatHours(it.minutes, lang)} onOpen={onOpenDetail} />
              {notCounted > 0 && <div data-extras-uncounted={notCounted}><Note>{t.wlUnknown(notCounted)}</Note></div>}
              {loaded.failed && <div data-extras-partial=""><Note>{t.wlPartial}</Note></div>}
            </div>
          )}
      </div>
    </StatCard>
  );
}

// ── 3. Activité ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const CELL = 12, PITCH = 15, LEFT = 30, TOP = 18;
const LEVEL_FILL = ["rgba(255,255,255,.07)", "rgba(var(--ac-8b5cf6),0.38)", "rgba(var(--ac-8b5cf6),0.62)", "rgba(var(--ac-a78bfa),0.85)", BAR_HI];

/** Le calendrier : 53 semaines. Sur un petit écran il garde une largeur lisible et se fait défiler (il s'ouvre sur les semaines les plus récentes). */
function Heatmap({ a, t, lang }) {
  const W = LEFT + a.cols.length * PITCH, H = TOP + 7 * PITCH;
  const scroller = useRef(null);
  useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = el.scrollWidth; }, [a]);
  return (
    <div ref={scroller} data-activity-scroll="" style={{ overflowX: "auto", paddingBottom: 2 }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.actTitle} data-activity-grid="" style={{ display: "block", width: "100%", minWidth: W, height: "auto" }}>
        {a.months.map((m) => <text key={m.col} x={LEFT + m.col * PITCH} y={11} fontSize="11" fontWeight="700" fill="rgba(203,213,225,0.85)">{t.actMonths[m.month]}</text>)}
        {[0, 2, 4].map((row) => <text key={row} x={0} y={TOP + row * PITCH + 10} fontSize="11" fontWeight="700" fill="rgba(203,213,225,0.8)">{t.actWeekdays[row]}</text>)}
        {a.cols.map((col, w) => col.map((cell, i) => cell.future ? null : (
          <rect key={cell.day} x={LEFT + w * PITCH} y={TOP + i * PITCH} width={CELL} height={CELL} rx="3" data-activity-cell={cell.day} data-count={cell.count} data-level={cell.level}
            style={{ fill: LEVEL_FILL[cell.level], stroke: cell.day === a.today ? "rgba(255,255,255,0.9)" : "none", strokeWidth: 1.4 }}>
            <title>{t.actCell(dayLabel(cell.day, lang), cell.count)}</title>
          </rect>
        )))}
      </svg>
    </div>
  );
}

function WeekdayBars({ a, t }) {
  const max = Math.max(...a.weekdays, 1), top = a.weekdays.indexOf(Math.max(...a.weekdays));
  return (
    <div data-activity-weekdays="">
      <SubTitle>{t.actWeekdaysTitle}</SubTitle>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 8 }}>
        {a.weekdays.map((c, i) => (
          <div key={i} title={`${t.actWeekdaysFull[i]} · ${c}`} data-weekday={i} data-count={c} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: i === top ? GOLD : SOFT }}>{c}</span>
            <div style={{ display: "flex", alignItems: "flex-end", height: 56, width: "100%", maxWidth: 34, borderBottom: "1px solid rgba(255,255,255,.14)" }}>
              <div style={{ width: "100%", height: `${Math.max(3, (c / max) * 56)}px`, borderRadius: "4px 4px 0 0", background: i === top ? GOLD : BAR, opacity: c ? 1 : 0.3 }} />
            </div>
            <span style={{ fontSize: 12, fontWeight: 600, color: i === top ? GOLD : FAINT }}>{t.actWeekdays[i]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ActivityCard({ username }) {
  const { lang, t } = useT();
  const [today] = useState(() => new Date());
  const [state, setState] = useState(null);                         // { username, times, failed, truncated } — null tant que rien n'est lu
  useEffect(() => {
    let cancelled = false;
    loadVoteTimes(username).then((r) => { if (!cancelled) setState({ username, ...r }); });
    return () => { cancelled = true; };
  }, [username]);
  const ready = state?.username === username;
  const a = useMemo(() => (ready ? activityStats(state.times, { today }) : null), [ready, state, today]);
  const favorite = a && a.total >= 10 ? a.weekdays.indexOf(Math.max(...a.weekdays)) : -1;

  return (
    <StatCard id="activity" title={`🔥 ${t.actTitle}`} hint={t.actHint}>
      <div data-extras="activity" data-activity-total={a ? a.total : ""} data-activity-current={a ? a.current : ""} data-activity-longest={a ? a.longest : ""}>
        {!ready ? <Empty>{t.loading}</Empty>
          : state.failed && !a.total ? <Empty data-extras-failed="">{t.actFailed}</Empty>
          : a.total === 0 ? <Empty data-extras-empty="">{t.actEmpty}</Empty> : (
            <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
              <div className="grid grid-cols-3 gap-3">
                <Figure id="act-current" data-extras-tile="current" value={formatNumber(a.current, lang)} label={t.actCurrent} sub={t.actUnitStreak(a.current)} />
                <Figure id="act-longest" data-extras-tile="longest" value={formatNumber(a.longest, lang)} label={t.actLongest} sub={t.actUnitStreak(a.longest)} />
                <Figure id="act-active" data-extras-tile="active" value={formatNumber(a.activeDays, lang)} label={t.actActive} sub={t.actUnitActive(a.activeDays)} />
              </div>
              <div>
                <Heatmap a={a} t={t} lang={lang} />
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "6px 12px", marginTop: 8, fontSize: 12, color: FAINT }}>
                  <span data-activity-year={a.inGrid}>{t.actYear(a.inGrid)}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    {t.actLess}{LEVEL_FILL.map((fill, i) => <i key={i} style={{ display: "inline-block", width: 11, height: 11, borderRadius: 3, background: fill }} />)}{t.actMore}
                  </span>
                </div>
              </div>
              <div className="grid items-start gap-6 min-[700px]:grid-cols-2">
                <WeekdayBars a={a} t={t} />
                <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13, lineHeight: 1.5, color: SOFT }}>
                  {favorite >= 0 && <div data-activity-favorite={favorite} style={{ fontWeight: 800, color: INK }}>{t.actFavoriteDay(t.actWeekdaysFull[favorite])}</div>}
                  <div data-activity-best="" style={{ fontSize: 12.5, color: FAINT }}>{t.actBestDay(a.best.count, dayLabel(a.best.day, lang))}</div>
                  <div style={{ fontSize: 12.5, color: FAINT }}>{t.actStreakHint}</div>
                  {state.truncated && <div data-activity-truncated=""><Note>{t.actTruncated(MAX_PAGES * PAGE_SIZE)}</Note></div>}
                  {state.failed && <div data-activity-partial=""><Note>{t.actFailed}</Note></div>}
                </div>
              </div>
            </div>
          )}
      </div>
    </StatCard>
  );
}
