// ─── Onglet « Classement » : la liste « Anime 2026 AniMood » — le classement COMPLET de la communauté, en lecture seule ─────────────────────
// Tous les animés de 2026 placés dans au moins un top 3, du plus au moins plébiscité (utils/awards2026.js : buildFullRanking, le même calcul que le
// podium du bloc de fin d'année et que le classement « Points » de l'onglet Top 3 : les trois premières lignes sont toujours le podium).
// Ce n'est PAS une liste personnelle : ni poignée, ni glisser-déposer, ni bouton qui change l'ordre ou le contenu. La liste ne bouge que quand la
// communauté vote. Le seul bouton, « Mon top 3 », ouvre l'onglet du vote (il ne modifie rien ici). `data` vient de useAwardsData (une seule lecture).
import { useMemo } from "react";
import { useLang } from "../../context/useLang.js";
import { awardsText } from "../../constants/awardsI18n.js";
import { animeName } from "../../utils/awards2026.js";
import { Poster } from "../Poster.jsx";

const GOLD = "251,191,36";
const MEDALS = ["🥇", "🥈", "🥉"];
const MEDAL_EDGE = [`rgba(${GOLD},0.6)`, "rgba(203,213,225,0.55)", "rgba(251,146,60,0.55)"];

const smallBtn = { minHeight: 32, padding: "5px 12px", borderRadius: 9, fontSize: 11.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap",
  border: "1px solid rgba(var(--ac-8b5cf6),0.25)", background: "rgba(var(--ac-8b5cf6),0.08)", color: "rgb(var(--ac-c4b5fd))" };

function Row({ rank, row, anime, maxPoints, mineRank, t }) {
  const podium = rank <= 3;
  const width = Math.max(4, Math.round((row.points / maxPoints) * 100));
  return (
    <li data-testid="ranking-row" data-id={row.id} data-rank={rank}
      style={{ display: "flex", alignItems: "center", gap: 10, padding: podium ? "7px 10px" : "5px 10px", borderRadius: 12,
        background: podium ? `rgba(${GOLD},0.09)` : "rgba(var(--fg-rgb),0.04)", border: `1px solid ${podium ? MEDAL_EDGE[rank - 1] : "transparent"}` }}>
      <span aria-hidden="true" style={{ width: 28, flexShrink: 0, textAlign: "center", fontSize: podium ? 20 : 12.5, fontWeight: 900, lineHeight: 1, color: podium ? undefined : "var(--text-4)" }}>
        {podium ? MEDALS[rank - 1] : rank}
      </span>
      <span style={{ width: 40, height: 60, borderRadius: 7, overflow: "hidden", flexShrink: 0, background: "rgb(var(--ac-1a1030))" }}>
        <Poster anime={anime} name={animeName(anime)} w={40} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: 13, fontWeight: 800, lineHeight: 1.25, color: "var(--text-1)" }}>{animeName(anime)}</span>
        <span style={{ display: "block", marginTop: 2, fontSize: 11, color: "var(--text-4)" }}>{t.mentionsCount(row.mentions)} · {t.firstsCount(row.firsts)}</span>
        <span aria-hidden="true" style={{ display: "block", height: 4, marginTop: 5, borderRadius: 3, overflow: "hidden", background: "rgba(var(--fg-rgb),0.08)" }}>
          <span style={{ display: "block", height: "100%", width: `${width}%`, borderRadius: 3, background: `linear-gradient(90deg, rgba(${GOLD},0.5), rgb(${GOLD}))` }} />
        </span>
      </span>
      <span style={{ flexShrink: 0, textAlign: "right" }}>
        <span style={{ display: "block", fontSize: 14, fontWeight: 900, color: `rgb(${GOLD})` }}>{row.points} {t.pts}</span>
        {mineRank && (
          <span data-testid="ranking-mine" style={{ display: "inline-block", marginTop: 3, padding: "1px 8px", borderRadius: 999, fontSize: 10, fontWeight: 800,
            color: "rgb(var(--ac-ddd6fe))", background: "rgba(var(--ac-8b5cf6),0.28)", border: "1px solid rgba(var(--ac-a78bfa),0.55)" }}>{t.rankingMine(mineRank)}</span>
        )}
      </span>
    </li>
  );
}

export function RankingPanel({ data, onOpenTop3 }) {
  const { lang } = useLang();
  const t = awardsText(lang);
  const full = data.fullRanking;
  const list = full?.list || [];
  const mine = useMemo(() => new Map((data.myPicks || []).map((id, i) => [id, i + 1])), [data.myPicks]);
  const maxPoints = list[0]?.points || 1;
  const emptyText = data.missing ? t.resultsMissing : !full || full.voters === 0 ? t.noVotes : list.length === 0 ? t.noRanked : "";

  return (
    <div data-testid="ranking-panel" style={{ padding: "14px 14px 22px" }}>
      <section aria-label={t.rankingTitle} aria-busy={data.loading || undefined} style={{ maxWidth: 640 }}>
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px 10px" }}>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: "var(--text-1)" }}>{t.rankingTitle}</h3>
          <span data-testid="ranking-readonly" style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 800,
            color: "var(--text-3)", border: "1px solid rgba(var(--fg-rgb),0.18)", background: "rgba(var(--fg-rgb),0.05)" }}>
            <span aria-hidden="true">🔒</span>{t.rankingReadOnly}
          </span>
        </div>
        <p style={{ margin: "6px 0 0", fontSize: 12, lineHeight: 1.5, color: "var(--text-3)" }}>{t.rankingIntro}</p>
        <p style={{ margin: "4px 0 0", fontSize: 11.5, lineHeight: 1.45, color: "var(--text-4)" }}>{t.rankingHow}</p>

        {data.loading ? (
          <div style={{ padding: "26px 0", textAlign: "center", fontSize: 12, color: "var(--text-4)" }}>{t.loading}</div>
        ) : data.error ? (
          <div style={{ padding: "22px 0", textAlign: "center", fontSize: 12, color: "var(--text-3)" }}>
            {t.resultsError} <button type="button" onClick={data.refresh} style={{ ...smallBtn, marginLeft: 8 }}>{t.retry}</button>
          </div>
        ) : emptyText ? (
          <div data-testid="ranking-empty" style={{ padding: "26px 8px", textAlign: "center", fontSize: 12.5, lineHeight: 1.5, color: "var(--text-3)" }}>{emptyText}</div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "6px 10px", margin: "12px 0 10px" }}>
              <span data-testid="ranking-count" style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text-4)" }}>{t.rankingCount(list.length, full.voters)}</span>
              {onOpenTop3 && <button type="button" onClick={onOpenTop3} data-testid="ranking-to-top3" style={smallBtn}>{t.rankingCta}</button>}
            </div>
            <ol data-testid="ranking-list" aria-label={t.rankingTitle} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              {list.map((row, i) => (
                <Row key={row.id} rank={i + 1} row={row} anime={data.details.get(row.id)} maxPoints={maxPoints} mineRank={mine.get(row.id)} t={t} />
              ))}
            </ol>
          </>
        )}
      </section>
    </div>
  );
}
