import { useState, useRef, useEffect } from "react";
import { MoodFilters } from "../components/MoodFilters.jsx";
import { useApp } from "../context/useApp.js";
import { useLang } from "../context/useLang.js";
import { useSound } from "../context/SoundContext.jsx";
import { MOODS, getMoodObj } from "../constants/moods.js";
import { getDurations, getMediaTypes, getCountries } from "../constants/filters.js";
import { fetchMoodboardCandidates } from "../api/moodboard.js";
import { ptsToPct } from "../api/moods.js";
import { sb, follows } from "../api/supabase.js";
import { Spinner } from "../components/Spinner.jsx";
import { Modal } from "../components/Modal.jsx";
import { GLASS, GLASS_STYLE, GRADIENT_PRIMARY, GRADIENT_TEXT } from "../constants/theme.js";
import { ChipGroup, StatPill, StarRatingDisplay, GradientButton, QuickActionIcons } from "../components/ui.jsx";
import { MOODBOARD_I18N } from "../constants/moodboardI18n.js";
import { isDesktopApp } from "../utils/streamingLinks.js";
import { quickProps } from "../utils/quickActions.js";
import { isWebDesktop } from "../utils/installedApp.js";
import { MoodStage } from "../components/MoodStage.jsx";
import { ChristmasPick } from "../components/ChristmasPick.jsx";
import { MoodboardTour } from "../components/MoodboardTour.jsx";
import { MOODBOARD_TOUR_I18N } from "../constants/moodboardTourI18n.js";
import { isMoodTourPending } from "../utils/moodTour.js";

const MOOD_GENRES = {
  emotional: ["Drama", "Romance", "Slice of Life"],
  happy:     ["Comedy", "Slice of Life", "Parody"],
  hype:      ["Action", "Adventure", "Shounen"],
  dark:      ["Horror", "Psychological", "Seinen"],
  chill:     ["Slice of Life", "Iyashikei", "Comedy"],
  twisted:   ["Mystery", "Psychological", "Thriller"],
  in_love:   ["Romance", "Drama", "Slice of Life"],
  thrills:   ["Thriller", "Mystery", "Action"],
};

const COMPAT_BASE = { emotional:90, happy:88, hype:91, dark:87, chill:85, twisted:89, in_love:92, thrills:90 };

function computeCompatibility(moods) {
  if(!moods.length) return 0;
  const avg = moods.reduce((s,m) => s + (COMPAT_BASE[m]||88), 0) / moods.length;
  return Math.min(98, Math.round(avg + (moods.length > 1 ? 3 : 0)));
}

function dominantGenres(moods) {
  const out = [];
  moods.forEach(m => (MOOD_GENRES[m]||[]).forEach(g => { if(!out.includes(g)) out.push(g); }));
  return out.slice(0, 4);
}

function whyThisPick(anime, selectedMoods, t) {
  const pct = ptsToPct(anime._pts || {});
  const objs = selectedMoods.map(getMoodObj).filter(Boolean);
  if(!objs.length) return t.recommendedForYou;
  // total des moods choisis (c'est ce total que le moteur compare à son palier)
  const total = Math.min(100, selectedMoods.reduce((s, m) => s + (pct[m]||0), 0));
  const label = objs.length === 1 ? objs[0] : { emoji: objs.map(o => o.emoji).join(""), label: objs.map(o => o.label).join(" + ") };
  return t.alignedWithMood(total, label);
}

// Desktop only — very light "pop" on click: one soft ring + a few tiny sparks in the mood colour.
function ClickBurst({ color, strong }) {
  const run = (el) => {
    if (!el || el.__ran || !el.animate) return;
    el.__ran = true;
    el.animate(
      [{ transform: "scale(.55)", opacity: strong ? 0.75 : 0.5 }, { transform: "scale(1.28)", opacity: 0 }],
      { duration: 560, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" }
    );
  };
  const spark = (el, i) => {
    if (!el || el.__ran || !el.animate) return;
    el.__ran = true;
    const a = (i / 6) * Math.PI * 2 + 0.4;
    el.animate(
      [{ transform: "translate(-50%,-50%) scale(1)", opacity: 0.9 },
       { transform: `translate(calc(-50% + ${Math.cos(a) * 34}px), calc(-50% + ${Math.sin(a) * 34}px)) scale(.2)`, opacity: 0 }],
      { duration: 520, easing: "ease-out", fill: "forwards" }
    );
  };
  return (
    <span className="pointer-events-none absolute inset-0" aria-hidden="true">
      <span ref={run} className="absolute inset-0 rounded-2xl" style={{ border: `2px solid ${color}`, boxShadow: `0 0 14px ${color}80`, opacity: 0 }} />
      {strong && [0, 1, 2, 3, 4, 5].map(i => (
        <span key={i} ref={el => spark(el, i)} className="absolute left-1/2 top-1/2 h-1 w-1 rounded-full"
          style={{ background: color, boxShadow: `0 0 6px ${color}`, opacity: 0 }} />
      ))}
    </span>
  );
}

function DesktopMoodCard({ mood, selected, onClick }) {
  const desktop = isDesktopApp() || isWebDesktop();
  const [burst, setBurst] = useState(0);
  const handle = (e) => {
    if (desktop) setBurst(k => k + 1);
    onClick?.(e);
  };
  return (
    <button onClick={handle}
      className={`group relative flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl px-1.5 text-center transition-all duration-300 ${selected ? "animate-mood-pop" : "hover:-translate-y-1 hover:scale-[1.03]"}`}
      style={{
        background: selected
          ? `linear-gradient(135deg, ${mood.color}30 0%, ${mood.color}15 50%, ${mood.color}25 100%)`
          : "rgba(var(--fg-rgb),0.03)",
        border: selected ? `2px solid ${mood.color}cc` : "1.5px solid rgba(var(--fg-rgb),0.07)",
        boxShadow: selected
          ? `0 0 20px ${mood.color}60, 0 0 40px ${mood.color}25, inset 0 1px 0 rgba(255,255,255,0.15)`
          : `0 0 0px ${mood.color}00`,
        transition: "all 0.3s cubic-bezier(.34,1.56,.64,1)",
      }}>
      {/* shimmer overlay when selected */}
      {selected && (
        <div style={{
          position:"absolute",inset:0,borderRadius:"inherit",
          background:`linear-gradient(135deg, rgba(255,255,255,0.08) 0%, transparent 50%, rgba(255,255,255,0.04) 100%)`,
          pointerEvents:"none",
        }}/>
      )}
      {/* checkmark badge */}
      {selected && (
        <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black text-white"
          style={{ background: mood.color, boxShadow: `0 0 12px ${mood.color}cc, 0 2px 4px rgba(0,0,0,0.3)` }}>✓</span>
      )}
      {/* emoji — larger + float on hover/selected */}
      <div className={`transition-transform duration-300 ${selected ? "scale-110" : "group-hover:scale-110 group-hover:-translate-y-0.5"}`}
        style={{fontSize: selected ? "2rem" : "1.75rem", filter: selected ? `drop-shadow(0 0 8px ${mood.color}aa)` : "none"}}>
        {mood.emoji}
      </div>
      {/* label */}
      <div className="text-[11px] font-bold tracking-wide transition-colors duration-200"
        style={{ color: selected ? mood.color : "var(--text-3)", textShadow: selected ? `0 0 12px ${mood.color}80` : "none" }}>
        {mood.label}
      </div>
      {desktop && burst > 0 && <ClickBurst key={burst} color={mood.color} strong={selected} />}
      {/* hover glow ring */}
      {!selected && (
        <div className="absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{boxShadow:`inset 0 0 0 1.5px ${mood.color}40, 0 4px 20px ${mood.color}20`}}/>
      )}
    </button>
  );
}

function WebMoodCard({ mood, selected, onClick }) {
  return (
    <button onClick={onClick}
      className={`group relative flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl px-1.5 text-center transition-all duration-300 hover:-translate-y-1 hover:scale-[1.02] hover:shadow-[0_10px_30px_rgba(var(--ac-8b5cf6),0.25)] ${selected ? "animate-mood-pop" : ""}`}
      style={{
        background: selected ? `linear-gradient(135deg, ${mood.color}2A, rgba(var(--ac-6d5bff),.2) 60%, rgba(var(--ac-ec4899),.2))` : "rgba(var(--fg-rgb),0.03)",
        border: selected ? `2px solid ${mood.color}` : "1.5px solid rgba(var(--fg-rgb),0.07)",
        boxShadow: selected ? "0 0 35px rgba(var(--ac-8b5cf6),0.35)" : "none",
      }}>
      {selected && (
        <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black text-white" style={{ background: mood.color, boxShadow: `0 0 10px ${mood.color}` }}>✓</span>
      )}
      <div className="text-2xl">{mood.emoji}</div>
      <div className="text-[11px] font-bold" style={{ color: selected ? mood.color : "var(--text-1)" }}>{mood.label}</div>
    </button>
  );
}

// Carte adaptative : appli de bureau ou grand écran web (PC) → DesktopMoodCard animée,
// téléphone → WebMoodCard légère.
// isWebDesktop détecte un écran large avec souris (PC/tablette paysage) sur le site web.
function MoodCard(props) {
  return (isDesktopApp() || isWebDesktop()) ? <DesktopMoodCard {...props} /> : <WebMoodCard {...props} />;
}

function MoodGuideTile({ onClick, t }) {
  return (
    <button onClick={onClick}
      className="group flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl px-1.5 text-center transition-all duration-300 hover:-translate-y-1 hover:scale-[1.02]"
      style={{ background: "linear-gradient(135deg, rgba(var(--ac-6d5bff),0.2), rgba(var(--ac-ec4899),0.2))", border: "1.5px solid rgba(var(--ac-8b5cf6),0.4)" }}>
      <div className="text-2xl font-black text-violet-300">?</div>
      <div className="text-[11px] font-bold text-violet-300">{t.guideLabel}</div>
    </button>
  );
}

function MoodResultCard({ anime, selectedMoods, onClick, friendUsers, friendStat, t }) {
  const img = anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || anime.image_url || anime.large_image;
  const genres = (anime.genres || []).map(g => g.name || g).slice(0, 2);
  const hasFriendHighlight = (friendUsers && friendUsers.length > 0) || !!friendStat;
  return (
    <div role="button" tabIndex={0} {...quickProps(anime.mal_id)}
      onClick={() => onClick?.(anime)}
      onKeyDown={e => { if(e.key==="Enter"||e.key===" ") { e.preventDefault(); onClick?.(anime); } }}
      className={`group flex cursor-pointer flex-col overflow-hidden text-left transition-all duration-300 hover:-translate-y-1 ${GLASS}`}
      style={{...GLASS_STYLE, border: hasFriendHighlight ? "2px solid #ef4444" : undefined,
        boxShadow: hasFriendHighlight ? "0 0 16px rgba(239,68,68,0.3)" : undefined}}>
      <div className="relative aspect-2/3 w-full overflow-hidden bg-black/20">
        <img
          src={img || "https://placehold.co/300x450/1a1a2e/818cf8?text=?"}
          alt={anime.title}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          onError={e => { e.target.src = "https://placehold.co/300x450/1a1a2e/818cf8?text=?"; }}
        />
        <QuickActionIcons anime={anime} />
        {hasFriendHighlight && (
          <div style={{position:"absolute",top:6,left:6,background:"rgba(239,68,68,0.9)",borderRadius:20,
            padding:"2px 8px",fontSize:10,fontWeight:800,color:"#fff",display:"flex",alignItems:"center",gap:4,zIndex:10}}>
            ❤️ {friendStat
              ? t.friendRated(friendStat.avg.toFixed(1), friendStat.count)
              : friendUsers.length === 1
              ? t.friendLikedOne(friendUsers[0])
              : friendUsers.length <= 4
              ? t.friendLikedFew(friendUsers.length)
              : t.friendLikedMany}
          </div>
        )}
        {Number(anime.score) > 0 && (
          <div className="absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-extrabold">
            <StarRatingDisplay score={anime.score} />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="line-clamp-2 text-[14px] font-extrabold leading-tight text-slate-50">{anime.title}</div>
        <div className="flex flex-wrap gap-1">
          {genres.map(g => <span key={g} className="rounded-full bg-indigo-400/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">{g}</span>)}
        </div>
        <div className="text-[11px] text-slate-500">{anime.episodes ? t.episodes(anime.episodes) : anime.type || "?"}</div>
        <div className="mt-auto flex flex-col gap-2 pt-1.5">
          <span className="text-[10.5px] font-semibold leading-snug text-violet-300">{whyThisPick(anime, selectedMoods, t)}</span>
          <span className="w-full rounded-full py-1.5 text-center text-[11px] font-bold text-white" style={{ background: GRADIENT_PRIMARY }}>{t.viewBtn}</span>
        </div>
      </div>
    </div>
  );
}

export function MoodboardView({ onOpenDetail }) {
  const { me, myUsername, profileReady } = useApp();
  // Explication du Moodboard : ouverte une fois après l'inscription, puis via « Comment ça marche ? »
  const [tourOpen, setTourOpen] = useState(false); // ouverte à la main
  const [tourSeen, setTourSeen] = useState(false); // fermée pendant cette visite
  const showTour = tourOpen || (!tourSeen && profileReady && isMoodTourPending(myUsername));
  const closeTour = () => { setTourOpen(false); setTourSeen(true); };
  const { lang } = useLang();
  const { playSound } = useSound();
  const t = MOODBOARD_I18N[lang] || MOODBOARD_I18N.fr;
  const tourT = MOODBOARD_TOUR_I18N[lang] || MOODBOARD_TOUR_I18N.fr;
  const [selectedMoods, setSelectedMoods] = useState([]);
  const [showMoodInfo, setShowMoodInfo]   = useState(false);
  const [duration, setDuration]           = useState("all");
  const [countries, setCountries]         = useState(["all"]);
  const [mediaTypes, setMediaTypes]       = useState(["all"]);
  const [showFriendHighlights, setShowFriendHighlights] = useState(true);
  const [friendHighlights, setFriendHighlights] = useState({}); // mal_id → [username,...]
  const [friendStats, setFriendStats]           = useState({}); // mal_id → { avg, count } (notes des amis)
  const [info, setInfo]                         = useState({}); // remarques du moteur (ex. durée élargie)
  const [results, setResults]             = useState([]);
  const [cursor, setCursor]               = useState(null);
  const [rerollCount, setRerollCount]     = useState(0);
  const [generating, setGenerating]       = useState(false);
  const [hasSearched, setHasSearched]     = useState(false);
  const [burst, setBurst]               = useState(false); // desktop : POOF de fin d'invocation
  const resultsRef = useRef(null);
  const stageRef   = useRef(null);

  // Coups de cœur + notes des amis (chargés une fois)
  useEffect(() => {
    if(!myUsername) return;
    (async () => {
      try {
        const following = await follows.getFollowing(myUsername).catch(()=>[]);
        if(!following.length) return;
        const list = following.map(u=>encodeURIComponent(u)).join(",");
        const [rows, votes] = await Promise.all([
          sb.query(`profiles?username=in.(${list})&select=username,highlights`).catch(()=>[]),
          sb.query(`user_votes?username=in.(${list})&score=not.is.null&select=username,mal_id,score&limit=5000`).catch(()=>[]),
        ]);
        const map = {};
        const sums = {}; // mal_id → { total, users:Set }
        const addScore = (malId, user, score) => {
          const e = sums[malId] || (sums[malId] = { total: 0, users: new Set() });
          if(e.users.has(user)) return;
          e.users.add(user); e.total += score;
        };
        (votes||[]).forEach(v => { const sc = parseFloat(v.score); if(sc > 0) addScore(v.mal_id, v.username, sc); });
        (rows||[]).forEach(p => {
          (p.highlights||[]).forEach(malId => {
            if(!map[malId]) map[malId] = [];
            map[malId].push(p.username);
            addScore(malId, p.username, 9); // un coup de cœur sans note compte pour un 9
          });
        });
        setFriendHighlights(map);
        const stats = {};
        Object.entries(sums).forEach(([id, e]) => { stats[id] = { avg: e.total / e.users.size, count: e.users.size }; });
        setFriendStats(stats);
      } catch { /* ignore */ }
    })();
  }, [myUsername]);

  // Tout changement de filtre repart de zéro (sinon les « autres suggestions » réutiliseraient l'ancien lot)
  const resetSearch = () => { setHasSearched(false); setCursor(null); setRerollCount(0); };
  const pickDuration = (v) => { resetSearch(); setDuration(v); };
  const toggleFriends = () => { resetSearch(); setShowFriendHighlights(p => !p); };

  const toggleMood = id => {
    playSound("click");
    setHasSearched(false);
    setCursor(null);
    setRerollCount(0);
    setSelectedMoods(prev => prev.includes(id) ? prev.filter(m=>m!==id) : prev.length<3 ? [...prev,id] : prev);
  };
  const toggleMulti = (val, state, setState) => {
    resetSearch();
    if(val === "all") { setState(["all"]); return; }
    setState(prev => {
      const w = prev.filter(x=>x!=="all");
      if(w.includes(val)) { const n=w.filter(x=>x!==val); return n.length?n:["all"]; }
      return [...w, val];
    });
  };

  const generate = async (reroll=false) => {
    playSound(reroll ? "click" : "confirm");
    setGenerating(true); setHasSearched(true);
    const desktop = isDesktopApp() || isWebDesktop(); // grand écran : même scène que l'appli de bureau
    const startedAt = Date.now();
    (desktop ? stageRef.current : resultsRef.current)?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      const { results: picked, cursor: nextCursor, info: nextInfo } = await fetchMoodboardCandidates(
        selectedMoods, duration, mediaTypes, countries, me,
        reroll ? cursor : null,
        reroll ? rerollCount : 0,
        { friendStats, friendBoost: showFriendHighlights },
      );
      setInfo(nextInfo || {});
      setResults(picked);
      setCursor(nextCursor);
      setRerollCount(c => reroll ? c+1 : 1);
    } catch(e) {
      console.error(e);
      setResults([]);
    } finally {
      if (desktop) {
        // Desktop : l'invocation dure au moins 2,6 s, puis flash + nuage (POOF) avant les résultats
        const wait = Math.max(0, 2600 - (Date.now() - startedAt));
        if (wait) await new Promise(r => setTimeout(r, wait));
        setBurst(true);
        await new Promise(r => setTimeout(r, 650));
        setBurst(false);
      }
      setGenerating(false);
    }
  };

  const excludedCount = Object.keys(me.statuses||{}).filter(id => ["completed","watching","dropped"].includes((me.statuses||{})[id])).length;
  const compat = computeCompatibility(selectedMoods);

  // ── MOOD GUIDE MODAL (shared between web & desktop) ──────────────────────────
  const MoodInfoModal = showMoodInfo && (
    <Modal onClose={() => setShowMoodInfo(false)} maxWidth="max-w-lg">
      {close => (
        <div className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-[15px] font-black text-slate-100">{t.guideTitle}</div>
            <button onClick={close} className="flex h-7 w-7 items-center justify-center rounded-full bg-white/8 text-sm text-slate-400">✕</button>
          </div>
          <div className="flex flex-col gap-3">
            {MOODS.map(m => (
              <div key={m.id} className="flex items-start gap-3 rounded-xl p-2.5" style={{ background:`${m.color}08`, border:`1px solid ${m.color}22` }}>
                <span className="shrink-0 text-xl">{m.emoji}</span>
                <div>
                  <div className="mb-0.5 text-xs font-black" style={{ color:m.color }}>{m.label}</div>
                  <div className="text-[11px] leading-relaxed text-slate-400">{t.moodDescriptions[m.id]}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );

  // ── « Autres suggestions » : à côté du bouton « Trouver mon anime » ────────────
  const OtherSuggestionsBtn = (!generating && hasSearched && results.length > 0) ? (() => {
    const locked = rerollCount >= 3;
    const label = rerollCount <= 1 ? t.otherSuggestions
                : rerollCount === 2 ? t.moreSuggestions
                : t.lockedSuggestions;
    return locked ? (
      <div className="flex flex-col items-center gap-1">
        <button disabled className="cursor-not-allowed rounded-full border-2 border-white/8 px-8 py-3.5 text-base font-extrabold text-slate-600">{label}</button>
        <span className="text-[10px] text-slate-600">{t.lockedHint}</span>
      </div>
    ) : (
      <button onClick={() => generate(true)} className="rounded-full border-2 border-indigo-400/30 px-8 py-3.5 text-base font-extrabold text-indigo-400 transition hover:border-indigo-400/60">{label}</button>
    );
  })() : null;

  // ── RESULTS PANEL (shared between web & desktop) ─────────────────────────────
  const ResultsPanel = (
    <div ref={resultsRef} className="min-h-[420px] animate-slide-up" style={{ scrollMarginTop: "96px" }}>
      {generating && (
        <div className={`flex min-h-[420px] items-center justify-center p-10 ${GLASS}`} style={GLASS_STYLE}>
          <Spinner label={t.analyzing} />
        </div>
      )}

      {!generating && hasSearched && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {selectedMoods.map(mid => { const m = getMoodObj(mid); return m && (
                <span key={mid} className="rounded-full px-2.5 py-1 text-xs font-bold" style={{ background:`${m.color}22`, border:`1px solid ${m.color}44`, color:m.color }}>{m.emoji} {m.label}</span>
              ); })}
            </div>
          </div>
          {results.length > 0 && info.durationRelaxed && (
            <div className="rounded-xl border border-amber-400/20 bg-amber-400/6 px-3 py-2 text-[11px] text-amber-300">{t.durationRelaxed}</div>
          )}
          {results.length > 0 ? (
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
              {results.map(a => (
                <MoodResultCard key={a.mal_id} anime={a} selectedMoods={selectedMoods} onClick={onOpenDetail}
                  friendUsers={showFriendHighlights ? (friendHighlights[a.mal_id]||[]) : []}
                  friendStat={showFriendHighlights && a._friend ? a._friend : null} t={t}/>
              ))}
            </div>
          ) : (
            <div className={`flex flex-col items-center gap-2 py-16 text-center ${GLASS}`} style={GLASS_STYLE}>
              <div className="text-4xl">😶</div>
              <p className="font-bold text-slate-400">{t.noResultsTitle}</p>
              <p className="text-xs text-slate-600">{t.noResultsSubtitle}</p>
            </div>
          )}
        </div>
      )}

      {!generating && !hasSearched && selectedMoods.length === 0 && (
        <div className={`flex min-h-[420px] flex-col items-center justify-center gap-6 p-10 text-center ${GLASS}`} style={GLASS_STYLE}>
          <div className="text-7xl">🎭</div>
          <div>
            <p className="text-lg font-bold text-slate-100">{t.emptyTitle}</p>
            <p className="text-sm text-slate-500">{t.emptySubtitle}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <StatPill label={t.statMoods} />
            <StatPill label={t.statAiRecs} />
            <StatPill label={t.statFriends} />
          </div>
        </div>
      )}

      {!generating && !hasSearched && selectedMoods.length > 0 && (
        <div className={`flex min-h-[420px] flex-col gap-8 p-8 ${GLASS}`} style={GLASS_STYLE}>
          <div>
            <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.currentMood}</p>
            <div className="flex flex-wrap gap-2">
              {selectedMoods.map(mid => { const m = getMoodObj(mid); return m && (
                <span key={mid} className="rounded-full px-3 py-1.5 text-sm font-bold" style={{ background:`${m.color}18`, border:`1px solid ${m.color}55`, color:m.color }}>{m.emoji} {m.label}</span>
              ); })}
            </div>
          </div>
          <div>
            <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.dominantGenres}</p>
            <div className="flex flex-wrap gap-2">
              {dominantGenres(selectedMoods).map(g => (
                <span key={g} className="rounded-full border border-white/8 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300">{g}</span>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.compatibility}</p>
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${compat}%`, background: GRADIENT_PRIMARY }} />
              </div>
              <span className="text-sm font-extrabold text-violet-300">{compat}%</span>
            </div>
          </div>
          <p className="mt-auto text-xs text-slate-600">{t.previewHint}</p>
        </div>
      )}
    </div>
  );

  // ── WEB VERSION — responsive : s'adapte à la largeur de l'écran ──────────────
  // Sur téléphone : présentation classique (panneau gauche + panel droit empilés).
  // Sur grand écran web (PC/tablette) : mêmes composants que la version desktop
  // (grille 3×3, MoodStage, ClickBurst…) pour une expérience optimale sans Electron.
  const isLargeScreen = isDesktopApp() || isWebDesktop();
  if (!isLargeScreen) {
    // ── VERSION TÉLÉPHONE (web mobile) ──────────────────────────────────
    return (
      <div className="min-h-screen w-full px-6 py-10 md:px-10">
        <div className="mx-auto max-w-7xl">
          {/* ── HEADER ── */}
          <div className="mb-10 animate-slide-up">
            <div className="mb-2 flex items-center gap-3">
              <span className="text-5xl">🎭</span>
              <div>
                <h1 className={`text-[40px] font-bold leading-tight tracking-tight md:text-[48px] ${GRADIENT_TEXT}`}>
                  {t.title}
                </h1>
              </div>
            </div>
            <p className="text-lg text-slate-400">{t.subtitle}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-sm text-slate-600">{t.tagline}</p>
            {myUsername && (
              <button onClick={() => setTourOpen(true)}
                className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-400 transition hover:bg-white/10 hover:text-slate-200">
                {tourT.helpBtn}
              </button>
            )}
          </div>
          </div>

          <ChristmasPick lang={lang} onOpenDetail={onOpenDetail} />

          {/* ── DASHBOARD ── */}
          <div className="grid gap-8 lg:grid-cols-[420px_1fr] lg:items-start">
            {/* LEFT — controls */}
            <div className={`flex flex-col gap-8 p-5 ${GLASS}`} style={GLASS_STYLE}>
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.moodLabel} <span className="font-normal normal-case text-slate-600">{t.moodMax}</span></p>
                  <button onClick={() => setShowMoodInfo(true)} className="flex h-5.5 w-5.5 items-center justify-center rounded-full border border-white/15 bg-white/6 text-xs font-black text-slate-400 transition hover:bg-white/12">?</button>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {[...MOODS.slice(0,4), null, ...MOODS.slice(4)].map(m => m
                    ? <MoodCard key={m.id} mood={m} selected={selectedMoods.includes(m.id)} onClick={() => toggleMood(m.id)} />
                    : <MoodGuideTile key="guide" onClick={() => setShowMoodInfo(true)} t={t} />
                  )}
                </div>
              </div>

              <div>
                <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.duration}</p>
                <ChipGroup items={getDurations(lang)} value={[duration]} onToggle={pickDuration} />
              </div>
              <div>
                <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.country}</p>
                <ChipGroup items={getCountries(lang)} value={countries} onToggle={v => toggleMulti(v, countries, setCountries)} />
              </div>
              <div>
                <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.type}</p>
                <ChipGroup items={getMediaTypes(lang)} value={mediaTypes} onToggle={v => toggleMulti(v, mediaTypes, setMediaTypes)} />
              </div>

              <div>
                <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.friendRecs}</p>
                <button onClick={toggleFriends}
                  className="flex items-center justify-between w-full rounded-xl px-3 py-2 text-[11px] font-bold transition border border-white/8 bg-white/3">
                  <span className="text-slate-300">{t.friendToggle}</span>
                  <div className={`relative w-9 h-5 rounded-full transition-colors duration-200 ${showFriendHighlights ? "bg-violet-500" : "bg-white/15"}`}>
                    <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 ${showFriendHighlights ? "translate-x-4" : "translate-x-0.5"}`}/>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1.5 rounded-xl border border-emerald-400/15 bg-emerald-400/6 px-3 py-2 text-[11px] text-emerald-400">
                {t.excludedCount(excludedCount)}
              </div>
            </div>

            {/* RIGHT — preview / results */}
            {ResultsPanel}
          </div>

          {/* ── CTA ── */}
          <div className="mt-10 flex flex-wrap items-start justify-center gap-3">
            <GradientButton onClick={() => generate(false)} disabled={selectedMoods.length===0} className="px-10 py-4 text-base">
              {selectedMoods.length>0 ? t.findBtn : t.pickMoodBtn}
            </GradientButton>
            {OtherSuggestionsBtn}
          </div>
        </div>

        {MoodInfoModal}
        {showTour && <MoodboardTour username={myUsername} lang={lang} onClose={closeTour} />}
      </div>
    );
  }

  // ── VERSION GRAND ÉCRAN (desktop Electron + web PC/tablette) ─────────────
  return (
    <div className="min-h-screen w-full px-6 py-8 md:px-10">
      <div className="mx-auto max-w-7xl">
        {/* ── HEADER ── */}
        <div className="mb-8 animate-slide-up">
          <div className="mb-2 flex items-center gap-3">
            <span className="text-5xl">🎭</span>
            <div>
              <h1 className={`text-[40px] font-bold leading-tight tracking-tight md:text-[48px] ${GRADIENT_TEXT}`}>
                {t.title}
              </h1>
            </div>
          </div>
          <p className="text-lg text-slate-400">{t.subtitle}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-sm text-slate-600">{t.tagline}</p>
            {myUsername && (
              <button onClick={() => setTourOpen(true)}
                className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-400 transition hover:bg-white/10 hover:text-slate-200">
                {tourT.helpBtn}
              </button>
            )}
          </div>
        </div>

        <ChristmasPick lang={lang} onOpenDetail={onOpenDetail} />

        {/* ── DASHBOARD ── */}
        <div className="grid gap-8 lg:grid-cols-[420px_1fr] lg:items-start">
          {/* LEFT — grille 3×3 + filtres */}
          <div className={`flex flex-col gap-8 p-5 ${GLASS}`} style={GLASS_STYLE}>
            <div>
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.moodLabel} <span className="font-normal normal-case text-slate-600">{t.moodMax}</span></p>
                <button onClick={() => setShowMoodInfo(true)} className="flex h-5.5 w-5.5 items-center justify-center rounded-full border border-white/15 bg-white/6 text-xs font-black text-slate-400 transition hover:bg-white/12">?</button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[...MOODS.slice(0,4), null, ...MOODS.slice(4)].map(m => m
                  ? <MoodCard key={m.id} mood={m} selected={selectedMoods.includes(m.id)} onClick={() => toggleMood(m.id)} />
                  : <MoodGuideTile key="guide" onClick={() => setShowMoodInfo(true)} t={t} />
                )}
              </div>
            </div>

            <MoodFilters
              lang={lang} t={t}
              durations={getDurations(lang)} countries={getCountries(lang)} mediaTypes={getMediaTypes(lang)}
              duration={duration} onDuration={pickDuration}
              selCountries={countries} onCountry={v => toggleMulti(v, countries, setCountries)}
              selTypes={mediaTypes} onType={v => toggleMulti(v, mediaTypes, setMediaTypes)}
              friendOn={showFriendHighlights} onFriendToggle={toggleFriends}
              excludedCount={excludedCount}
            />
          </div>

          {/* RIGHT — scène : moods choisis → invocation → résultats */}
          <div className="flex flex-col gap-6">
            <MoodStage
              selectedMoods={selectedMoods}
              generating={generating}
              burst={burst}
              hasSearched={hasSearched}
              onToggle={toggleMood}
              lang={lang}
              t={t}
              stageRef={stageRef}
            >
              {ResultsPanel}
            </MoodStage>

            <div className="flex flex-wrap items-start justify-center gap-3">
              <GradientButton onClick={() => generate(false)} disabled={selectedMoods.length===0 || generating} className="px-10 py-4 text-base">
                {selectedMoods.length>0 ? t.findBtn : t.pickMoodBtn}
              </GradientButton>
              {OtherSuggestionsBtn}
            </div>
          </div>
        </div>
      </div>

      {MoodInfoModal}
        {showTour && <MoodboardTour username={myUsername} lang={lang} onClose={closeTour} />}
    </div>
  );
}
