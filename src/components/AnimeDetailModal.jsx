import { useState, useEffect, useCallback } from "react";
import { useApp } from "../context/useApp.js";
import { useLang } from "../context/useLang.js";
import { useSound } from "../context/SoundContext.jsx";
import { MOODS } from "../constants/moods.js";
import { STREAMING_COLORS } from "../constants/filters.js";
import { ANIME_DETAIL_I18N } from "../constants/animeDetailI18n.js";
import { jikan } from "../api/jikan.js";
import { ptsStore, getPtsForAnime, addUserVote, genreFallbackV2 } from "../api/moods.js";
import { sb, follows } from "../api/supabase.js";
import { fetchThemesForAnime, searchArtists } from "../api/animethemes.js";
import { Spinner } from "./Spinner.jsx";
import { StarRating } from "./StarRating.jsx";
import { MoodOctagon } from "./MoodOctagon.jsx";
import { Modal } from "./Modal.jsx";
import { PersonModal } from "./PersonModal.jsx";
import { StudioModal } from "./StudioModal.jsx";
import { ArtistModal } from "./ArtistModal.jsx";
import { GradientButton, TabBar, BookmarkIcon } from "./ui.jsx";
import { NewThreadModal, ThreadModal, timeAgo } from "./ForumThreadModal.jsx";
import { StreamingBarDesktop } from "./StreamingBarDesktop.jsx";
import { StreamingPanelWeb } from "./StreamingPanelWeb.jsx";
import { StreamingLogo } from "./StreamingLogos.jsx";
import { TrailerPlayerDesktop } from "./TrailerPlayerDesktop.jsx";
import { youtubeIdOf } from "../utils/youtube.js";
import { isDesktopApp, normaliseServiceName } from "../utils/streamingLinks.js";
import { safeWebUrl } from "../utils/safeUrl.js";
import { GuestSignInCard } from "./GuestGate.jsx";
import { useGuestT } from "../hooks/useGuestT.js";
import { ShareButton } from "./ShareButton.jsx";
import { linkPath } from "../utils/shareLinks.js";
import { BANNER_FALLBACK, PERSON_FALLBACK, VOICE_FALLBACK } from "../utils/posterImage.js";
import { withHighlightToggled } from "../utils/quickActions.js";
import { adultTreatment } from "../utils/adultContent.js";
import { useAdultMode } from "../utils/adultMode.js";
import { ADULT_I18N } from "../constants/adultI18n.js";

const FALLBACK = BANNER_FALLBACK;     // images de remplacement dessinées dans l'appli (plus de service extérieur)

// ─── Anime Discussions ────────────────────────────────────────────────────────
// The thread modals themselves are rendered by AnimeDetailModal, outside its
// <Modal>: that panel is transformed (open animation), which would otherwise
// trap their position:fixed overlay inside the scrolling detail panel.
// `refreshKey` bumps whenever a thread is created or replied to.
function AnimeDiscussions({ malId, onOpenThread, onNewThread, refreshKey }) {
  const [threads, setThreads]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [showAll, setShowAll]         = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await sb.query(
        `forum_threads?anime_id=eq.${malId}&order=created_at.desc&limit=20`
      ).catch(()=>[]);
      setThreads(rows || []);
    } catch { /* ignore */ }
    setLoading(false);
  }, [malId]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const preview = showAll ? threads : threads.slice(0, 2);

  return (
    <div className="mb-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
          💬 Discussions ({threads.length})
        </div>
        {onNewThread && (
          <button onClick={onNewThread}
            className="rounded-lg px-3 py-1 text-[10px] font-bold transition"
            style={{background:"rgba(var(--ac-7c3aed),0.15)",color:"rgb(var(--ac-c084fc))",border:"1px solid rgba(var(--ac-7c3aed),0.25)"}}>
            + Nouvelle discussion
          </button>
        )}
      </div>

      {/* Thread list */}
      {loading ? (
        <div className="py-4 text-center text-[11px] text-slate-500">Chargement…</div>
      ) : threads.length === 0 ? (
        <div className="rounded-xl border border-white/6 bg-white/2 px-4 py-5 text-center">
          <div style={{fontSize:28,marginBottom:6}}>🎌</div>
          <div className="text-[11px] text-slate-500">Aucune discussion pour cet animé.</div>
          <div className="text-[10px] text-slate-600 mt-1">Sois le premier à en ouvrir une !</div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {preview.map(thread => (
            <button key={thread.id} onClick={()=>onOpenThread(thread)}
              className="w-full text-left rounded-xl border border-white/6 bg-white/3 p-3 transition hover:bg-white/5 hover:border-violet-400/20"
              style={{cursor:"pointer"}}>
              <div className="flex items-start gap-3">
                {/* Activity dot */}
                <div style={{width:8,height:8,borderRadius:"50%",background:"rgb(var(--ac-c084fc))",marginTop:4,flexShrink:0,
                  boxShadow:"0 0 6px rgba(var(--ac-c084fc),0.6)"}}/>
                <div className="flex-1 min-w-0">
                  <div className="text-[12px] font-bold text-slate-100 truncate mb-0.5">{thread.title}</div>
                  <div className="text-[10px] text-slate-500 flex items-center gap-2 flex-wrap">
                    <span>@{thread.username}</span>
                    <span>·</span>
                    <span>{timeAgo(thread.last_reply_at || thread.created_at)}</span>
                    <span>·</span>
                    <span>{thread.reply_count || 0} réponse{(thread.reply_count||0)!==1?"s":""}</span>
                  </div>
                </div>
                <div className="text-[9px] text-slate-600 shrink-0 self-center">→</div>
              </div>
            </button>
          ))}
          {threads.length > 2 && !showAll && (
            <button onClick={()=>setShowAll(true)}
              className="text-[10px] text-violet-400 font-bold py-1 hover:text-violet-300 transition">
              Voir toutes les discussions ({threads.length}) ↓
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Weighted score ───────────────────────────────────────────────────────────
function calcWeight(scoredBy) {
  if(!scoredBy || scoredBy <= 0) return 5;
  if(scoredBy < 3000)   return Math.log10(scoredBy) * 10;
  if(scoredBy < 5000) {
    const t    = (scoredBy - 3000) / 2000;
    const wLog = Math.log10(3000) * 10;
    const wDiv = 5000 / 100;
    return wLog + t * (wDiv - wLog);
  }
  if(scoredBy < 50000)   return scoredBy / 100;
  if(scoredBy < 100000)  return scoredBy / 110;
  if(scoredBy < 500000)  return scoredBy / 133;
  if(scoredBy < 1000000) return scoredBy / 167;
  if(scoredBy < 1500000) return scoredBy / 222;
  return scoredBy / 250;
}

function calcAnimoodScore(malScore, scoredBy, userScores) {
  if(!malScore) return null;
  const w = calcWeight(scoredBy);
  const sumUsers = userScores.reduce((acc, s) => acc + s, 0);
  const total = (malScore * w) + sumUsers;
  const count = w + userScores.length;
  return total / count;
}

export function AnimeDetailModal({ malId, seedData, onClose, onOpenDetail, onOpenUser }) {
  const { me, saveMe, myUsername, guest } = useApp();
  const gt = useGuestT();
  const { lang } = useLang();
  const { playSound } = useSound();
  const t = ANIME_DETAIL_I18N[lang] || ANIME_DETAIL_I18N.fr;
  const adultMode = useAdultMode();
  const [coverShown, setCoverShown] = useState(false);   // titre pour adultes flouté : l'affiche du bandeau est dévoilée par un bouton
  const [anime, setAnime]           = useState(null);
  const [staff, setStaff]           = useState([]);
  const [characters, setCharacters] = useState([]);
  const [animePts, setAnimePts]     = useState(null);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState(null);
  const [rating, setRating]         = useState(me.ratings[malId]?.score ?? null);
  const [saveState, setSaveState]   = useState("idle");
  const [selMoods, setSelMoods]     = useState(() => {
    const prevVote = ptsStore[`${malId}_vote`];
    return prevVote?.moods || me.ratings[malId]?.moods || [];
  });
  const [personModal, setPersonModal] = useState(null);
  const [studioModal, setStudioModal] = useState(null);
  const [discussionThread, setDiscussionThread]   = useState(null);
  const [showNewDiscussion, setShowNewDiscussion] = useState(false);
  const [discussionsVersion, setDiscussionsVersion] = useState(0);
  const [themes, setThemes]           = useState([]);
  const [artistModal, setArtistModal] = useState(null);
  const [showTrailer, setShowTrailer] = useState(false);
  const [tab, setTab] = useState("overview"); // site web : « overview » | « watch » (l'appli de bureau garde sa fiche d'une seule page)
  const [artistLoading, setArtistLoading] = useState(null);

  // AniMood score state
  const [animoodScore, setAnimoodScore]     = useState(null);
  const [friendScores, setFriendScores]     = useState([]); // [{username, score}]
  const [allUserScores, setAllUserScores]   = useState([]); // all user scores for this anime

  const desktop = isDesktopApp();
  const isWatched = me.watched.includes(malId);
  const a = anime || seedData;

  useEffect(() => {
    if(!malId) return;
    (async () => {
      try {
        const ad = await jikan.getAnime(malId);
        setAnime(ad.data);
        setLoading(false);

        if(ad.data?._fromCache && ad.data.staff?.length) {
          setStaff(ad.data.staff.slice(0,10).map(s => ({ person:{mal_id:s.mal_id,name:s.name,images:{jpg:{image_url:s.image}}}, positions:s.positions })));
        } else {
          jikan.getStaff(malId).then(sd => setStaff((sd.data||[]).slice(0,10))).catch(()=>{});
        }
        if(ad.data?._fromCache && ad.data.characters?.length) {
          setCharacters(ad.data.characters.slice(0,8).map(c => ({ character:{mal_id:c.mal_id,name:c.name,images:{jpg:{image_url:c.image}}}, role:c.role, voice_actors:c.va?[{language:"Japanese",person:{mal_id:c.va.mal_id,name:c.va.name,images:{jpg:{image_url:c.va.image}}}}]:[] })));
        } else {
          jikan.getCharacters(malId).then(cd => setCharacters((cd.data||[]).slice(0,8))).catch(()=>{});
        }
        if(ptsStore[ad.data.mal_id]) {
          setAnimePts(ptsStore[ad.data.mal_id]);
          // Still fetch community votes to get the combined result
          getPtsForAnime(ad.data).then(pts => setAnimePts(pts)).catch(()=>{});
        } else {
          // Don't show fallback — wait for real data to avoid flash
          getPtsForAnime(ad.data).then(pts => setAnimePts(pts)).catch(()=>{
            // Only use fallback if fetch completely fails
            setAnimePts(genreFallbackV2(ad.data));
          });
        }

        // Fetch all user scores for this anime
        const scoredBy = ad.data?.scored_by || 0;
        const malScore = ad.data?.score;
        try {
          const votes = await sb.query(`user_votes?mal_id=eq.${malId}&score=not.is.null&select=username,score`) || [];
          setAllUserScores(votes);
          const scores = votes.map(v => parseFloat(v.score));
          const computed = calcAnimoodScore(malScore, scoredBy, scores);
          setAnimoodScore(computed);

          // Fetch friend scores
          if(!myUsername) return;
          const following = await follows.getFollowing(myUsername).catch(()=>[]);
          const friendVotes = votes.filter(v => following.includes(v.username) && v.username !== myUsername);
          setFriendScores(friendVotes);
        } catch { /* ignore */ }

      } catch(e) { setError(e.message); setLoading(false); }
    })();
  }, [malId]);

  useEffect(() => {
    if(!malId || !a?.title) return;
    let cancelled = false;
    fetchThemesForAnime(a.title, malId).then(rows => { if(!cancelled) setThemes(rows); }).catch(() => {});
    return () => { cancelled = true; };
  }, [malId, a?.title]);

  const openArtist = async (name) => {
    if(!name || artistLoading) return;
    setArtistLoading(name);
    try {
      const results = await searchArtists(name, 5);
      const exact = results.find(r => r.name.toLowerCase() === name.toLowerCase()) || results[0];
      if(exact) setArtistModal(exact);
    } catch { /* silently ignore — badge just stays clickable */ }
    setArtistLoading(null);
  };

  const save = async () => {
    if(!rating) return;
    playSound("vote");
    setSaveState("saving");
    if(selMoods.length > 0 && animePts) {
      const newPts = await addUserVote(myUsername, malId, selMoods);
      setAnimePts(newPts);
    }
    // Save score to user_votes
    try {
      await sb.query("user_votes?on_conflict=username,mal_id", {
        method: "POST",
        headers: { ...sb.headers, "Prefer": "resolution=merge-duplicates" },
        body: JSON.stringify({ username: myUsername, mal_id: malId, moods: selMoods, score: rating, voted_at: new Date().toISOString() }),
      });
      // Recompute AniMood score
      const malScore = a?.score;
      const scoredBy = a?.scored_by || 0;
      const updatedVotes = allUserScores.filter(v => v.username !== myUsername);
      updatedVotes.push({ username: myUsername, score: rating });
      setAllUserScores(updatedVotes);
      const scores = updatedVotes.map(v => parseFloat(v.score));
      setAnimoodScore(calcAnimoodScore(malScore, scoredBy, scores));
    } catch { /* ignore */ }

    saveMe({
      ...me,
      watched: me.watched.includes(malId) ? me.watched : [...me.watched, malId],
      ratings: { ...me.ratings, [malId]: { score: rating, moods: selMoods } },
    });
    setSaveState("saved");
    playSound("confirm");
    setTimeout(() => setSaveState(s => s === "saved" ? "idle" : s), 2000);
  };

  const toggleWatched = () => {
    playSound("click");
    saveMe({ ...me, watched: isWatched ? me.watched.filter(id => id !== malId) : [...me.watched, malId] });
  };

  // Le cœur ajoute l'animé à la liste « Favoris » du profil (`highlights`, sans limite). Le top 5 de la page du profil (`favorites`) est à part : le cœur n'y touche pas.
  const isFavorite = (me.highlights || []).includes(malId);
  const toggleFavorite = () => {
    playSound("click");
    saveMe(withHighlightToggled(me, malId));
  };

  const isOnWatchlist = (me.statuses||{})[malId] === "watchlist";
  const toggleWatchlist = () => {
    playSound("click");
    const newStatuses = { ...(me.statuses||{}) };
    if(isOnWatchlist) delete newStatuses[malId]; else newStatuses[malId] = "watchlist";
    saveMe({ ...me, statuses: newStatuses });
  };

  const img      = a?.images?.jpg?.large_image_url || a?.img || FALLBACK;
  const title    = a?.title || "—";
  const synopsis = a?.synopsis;
  const year     = a?.year || a?.aired?.prop?.from?.year;
  const eps      = a?.episodes;
  const type     = a?.type;
  const genres   = a?.genres?.map(g => g.name || g) || [];
  const studios  = a?.studios || [];
  const streaming = a?.streaming || seedData?.streaming || [];
  const trailer  = safeWebUrl(a?.trailer?.url);
  const canPlayHere = desktop && !!youtubeIdOf(a?.trailer); // appli de bureau : lecteur intégré
  const userScore = me.ratings[malId]?.score || null;

  // Friend scores summary
  const friendAvg = friendScores.length > 0
    ? (friendScores.reduce((acc, v) => acc + parseFloat(v.score), 0) / friendScores.length).toFixed(1)
    : null;

  // Titre pour adultes (règle : utils/adultContent.js) : la fiche suit le réglage comme la recherche et les profils
  const adultTreat = adultTreatment(a, "search", adultMode);
  const ta = ADULT_I18N[lang] || ADULT_I18N.en;
  if(adultTreat === "hide") {
    return (
      <Modal onClose={onClose} maxWidth="max-w-md" url={linkPath.anime(malId)}>
        {close => (
          <div data-adult-hidden="" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <div className="text-4xl" aria-hidden="true">🔞</div>
            <div className="text-base font-extrabold text-slate-100">{ta.hiddenTitle}</div>
            <div className="text-xs leading-relaxed text-slate-400">{ta.hiddenText}</div>
            <button onClick={close} className="mt-2 rounded-full border border-white/12 bg-white/7 px-5 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/12">OK</button>
          </div>
        )}
      </Modal>
    );
  }
  const coverBlurred = adultTreat === "blur" && !coverShown;

  return (
    <>
      <Modal onClose={onClose} maxWidth={desktop ? "max-w-5xl" : "max-w-4xl"} url={linkPath.anime(malId)}>
        {close => (
          <>
            <div data-keep-bright="" className="relative h-64 w-full overflow-hidden rounded-t-3xl">{/* bandeau d'affiche : reste sombre en thème clair, ses textes restent clairs */}
              <img src={img} alt={title} onError={e=>{e.target.src=FALLBACK;}} className={`h-full w-full object-cover transition duration-300 ${coverBlurred ? "scale-110 blur-2xl" : ""}`} />
              {adultTreat === "blur" && (
                <button data-adult-reveal="" onClick={() => setCoverShown(v => !v)}
                  className="absolute bottom-3 left-4 z-10 rounded-full bg-rose-600/90 px-3 py-1 text-[10px] font-black text-white backdrop-blur hover:bg-rose-600">
                  18+ · {coverBlurred ? ta.reveal : ta.hide}
                </button>
              )}
              <div className="absolute inset-0 bg-linear-to-t from-[rgb(var(--ac-0d0b18))] via-[rgb(var(--ac-0d0b18))]/30 to-transparent" />
              <div className="absolute right-4 top-4 flex items-center gap-2">
                <ShareButton variant="icon" path={linkPath.anime(malId)} title={title} />
                <button onClick={close} className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-slate-200 backdrop-blur hover:bg-black/70">✕</button>
              </div>

              {/* Score circles on banner */}
              {(() => {
                const baseSize = 52;
                const minSize  = Math.round(44 * 1.15); // +15% min = 51
                const maxSize  = Math.round(76 * 1.05); // +5% max = 80
                const scoreToSize = (s) => {
                  if(!s) return baseSize;
                  // Scale: 5.0 → minSize, 10.0 → maxSize
                  return Math.round(minSize + ((s - 5) / 5) * (maxSize - minSize));
                };
                const amSize = animoodScore ? scoreToSize(animoodScore) : baseSize;
                const frSize = friendAvg    ? scoreToSize(parseFloat(friendAvg)) : 0;
                return (
                  <div style={{position:"absolute",top:desktop?58:36,right:12,display:"flex",alignItems:"center",gap:8}}>
                    {/* AniMood score circle */}
                    {animoodScore && (
                      <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:2}}>
                        <div style={{
                          width:amSize, height:amSize, borderRadius:"50%",
                          background:"rgba(var(--ac-7c3aed),0.85)",
                          backdropFilter:"blur(8px)",
                          border:"2px solid rgba(var(--ac-c084fc),0.5)",
                          boxShadow:"0 0 16px rgba(var(--ac-7c3aed),0.5)",
                          display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
                        }}>
                          <span style={{fontSize:amSize*0.28,fontWeight:900,color:"#fff",lineHeight:1}}>{animoodScore.toFixed(1)}</span>
                          <span style={{fontSize:amSize*0.14,color:"rgba(255,255,255,0.65)",fontWeight:700,lineHeight:1}}>AniMood</span>
                        </div>
                      </div>
                    )}
                    {/* Friend score circle */}
                    {friendAvg && (
                      <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:2}}>
                        <div style={{
                          width:frSize, height:frSize, borderRadius:"50%",
                          background:"rgba(251,191,36,0.8)",
                          backdropFilter:"blur(8px)",
                          border:"2px solid rgba(253,230,138,0.5)",
                          boxShadow:"0 0 12px rgba(251,191,36,0.4)",
                          display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
                        }}>
                          <span style={{fontSize:frSize*0.3,fontWeight:900,color:"#1a1100",lineHeight:1}}>{friendAvg}</span>
                          <span style={{fontSize:frSize*0.16,color:"rgba(0,0,0,0.6)",fontWeight:700,lineHeight:1}}>{t.friendsLabel}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
              <div className="absolute inset-x-6 bottom-4">
                <div className="mb-2 text-2xl font-black text-white">{title}</div>
                <div className="flex flex-wrap gap-1.5">
                  {type && <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-slate-300">{type}</span>}
                  {eps  && <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-slate-300">{eps} eps</span>}
                  {year && <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-slate-300">{year}</span>}
                  {userScore && <span className="rounded bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-400">{t.myScoreBadge(userScore)}</span>}
                </div>
              </div>
            </div>

            {!desktop && (
              <TabBar className="px-4" active={tab} onChange={id => { playSound("click"); setTab(id); }}
                tabs={[{ id:"overview", label:t.tabOverview }, { id:"watch", label:t.tabWatch }]} />
            )}

            {!desktop && tab === "watch" && (
              <div className="p-6">
                <StreamingPanelWeb anime={a} streamingNames={streaming.map(s => s.name || s)} lang={lang} />
              </div>
            )}

            {desktop && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/6 px-6 py-3.5">
                <StreamingBarDesktop anime={a} streamingNames={streaming.map(s => s.name || s)} lang={lang} />
                <div className="flex items-center gap-2">
                  {trailer && (canPlayHere ? (
                    <button type="button" onClick={() => { playSound("click"); setShowTrailer(true); }}
                      className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-[12px] font-bold text-slate-300 transition hover:border-white/25 hover:bg-white/5">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[7px] text-white">▶</span>Trailer
                    </button>
                  ) : (
                    <a href={trailer} target="_blank" rel="noopener noreferrer"
                      className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-[12px] font-bold text-slate-300 transition hover:border-white/25 hover:bg-white/5">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[7px] text-white">▶</span>Trailer
                    </a>
                  ))}
                  {!guest && <>
                  <button onClick={toggleWatched}
                    className={`h-9 rounded-xl px-3.5 text-[12px] font-bold transition ${isWatched ? "border border-emerald-400 bg-emerald-400/10 text-emerald-400" : "border border-white/10 text-slate-400 hover:bg-white/5"}`}>
                    {isWatched ? t.watchedBadge : t.markWatched}
                  </button>
                  <button onClick={toggleFavorite} title={lang === "en" ? "Favorite" : "Favori"}
                    className={`h-9 w-9 rounded-xl text-sm transition ${isFavorite ? "border border-pink-400 bg-pink-400/10 text-pink-400" : "border border-white/10 text-slate-500 hover:bg-white/5"}`}>
                    {isFavorite ? "❤️" : "🤍"}
                  </button>
                  <button onClick={toggleWatchlist} title={isOnWatchlist ? t.watchlistRemoveTitle : t.watchlistTitle}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${isOnWatchlist ? "border border-emerald-400/60 bg-emerald-400/12" : "border border-white/10 hover:bg-white/5"}`}>
                    <BookmarkIcon filled={isOnWatchlist} size={15} />
                  </button>
                  </>}
                </div>
              </div>
            )}

            {(desktop || tab === "overview") && (
            <div className="grid gap-6 p-6 md:grid-cols-[1fr_300px]">
              <div className="min-w-0">
                {loading && <Spinner small label={t.loading} />}
                {studios.length > 0 && (
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    {studios.map(s => (
                      <button key={s.mal_id} onClick={() => setStudioModal({ id:s.mal_id, name:s.name })}
                        className="rounded-lg border border-indigo-400/25 bg-indigo-400/10 px-2.5 py-1 text-[11px] font-bold text-indigo-300 transition hover:bg-indigo-400/20">
                        🎬 {s.name}
                      </button>
                    ))}
                  </div>
                )}
                {themes.length > 0 && !desktop && (
                  <div className="mb-3">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">{t.openings}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {themes.map(th => {
                        const artistNames = th.artists.map(ar => ar.name).join(" × ");
                        return (
                          <button key={th.slug} disabled={artistLoading === th.artists[0]?.name}
                            onClick={() => openArtist(th.artists[0]?.name)}
                            className="rounded-lg border border-fuchsia-400/25 bg-fuchsia-400/10 px-2.5 py-1 text-[11px] font-bold text-fuchsia-300 transition hover:bg-fuchsia-400/20 disabled:opacity-50">
                            {th.type === "ED" ? "🔚" : "🎵"} {th.slug} — {artistNames}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div className="mb-4 flex flex-wrap gap-1.5">
                  {genres.map(g => <span key={g} className="rounded-md bg-indigo-400/12 px-2 py-1 text-[11px] font-semibold text-indigo-300">{g}</span>)}
                </div>

                {(() => {
                  const url = trailer || `https://youtube.com/results?search_query=${encodeURIComponent(title + " trailer")}`;
                  const label = trailer ? t.watchTrailer : t.searchTrailer;
                  return (
                    canPlayHere ? (
                      <button type="button" onClick={() => { playSound("click"); setShowTrailer(true); }}
                        className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/3 py-2.5 text-[13px] font-bold text-slate-400">
                        {label}
                      </button>
                    ) : (
                    <a href={url} target="_blank" rel="noopener noreferrer"
                      className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/3 py-2.5 text-[13px] font-bold text-slate-400">
                      {label}
                    </a>
                    )
                  );
                })()}

                {synopsis && (
                  <div className="mb-4">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">{t.synopsis}</div>
                    <p className="text-[13px] leading-relaxed text-slate-400">{synopsis.length > 420 ? synopsis.slice(0,420)+"…" : synopsis}</p>
                  </div>
                )}
                {desktop && guest && <GuestSignInCard title={gt.rateTitle} text={gt.rateText} className="mb-5" />}
                {desktop && !guest && (
                  <div className="mb-5 rounded-2xl border border-white/8 bg-white/3 p-4">
                    <div className="mb-3 flex items-center gap-2">
                      <span className="h-3.5 w-1 rounded-full" style={{ background: "linear-gradient(135deg,rgb(var(--ac-6d5bff)),rgb(var(--ac-8b5cf6)),rgb(var(--ac-ec4899)))" }} />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{t.myRating}</span>
                      <div className="ml-auto"><StarRating value={rating} onChange={setRating} /></div>
                    </div>
                    <div className="mb-2 text-[10px] text-slate-500">{t.moodPrompt}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {MOODS.map(m => {
                        const sel = selMoods.includes(m.id);
                        return (
                          <button key={m.id}
                            onClick={() => { playSound("click"); setSelMoods(p => p.includes(m.id) ? p.filter(x=>x!==m.id) : p.length<3 ? [...p,m.id] : p); }}
                            style={{ border: sel ? `1.5px solid ${m.color}` : "1.5px solid rgba(255,255,255,0.08)", background: sel ? `${m.color}22` : "rgba(255,255,255,0.03)", color: sel ? m.color : "var(--text-3)",
                              borderRadius: 99, padding: "5px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 6, transition: "all .15s" }}>
                            <span style={{fontSize:14}}>{m.emoji}</span><span>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-3.5 flex justify-end">
                      <GradientButton onClick={save} disabled={!rating || saveState==="saving"} className="px-7 py-2 text-[13px]">
                        {saveState === "saving" ? (
                          <span className="flex items-center justify-center gap-1.5"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />{t.saving}</span>
                        ) : saveState === "saved" ? (
                          <span className="flex items-center justify-center gap-1.5 animate-mood-pop">{t.saved}</span>
                        ) : t.save}
                      </GradientButton>
                    </div>
                  </div>
                )}
                {!desktop && streaming.length > 0 && (
                  <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-white/8 bg-white/3 p-3">
                    <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{t.availableOn}</span>
                    {streaming.map(s => {
                      const name = s.name || s, sid = normaliseServiceName(name);
                      return sid
                        ? <span key={name} title={name} className="flex h-7 items-center rounded-lg bg-black/25 px-2"><StreamingLogo id={sid} size={16} /></span>
                        : <span key={name} className="rounded-md px-2 py-1 text-[10px] font-extrabold text-white" style={{ background: STREAMING_COLORS[name] || "#444" }}>{name}</span>;
                    })}
                    <button onClick={() => { playSound("click"); setTab("watch"); }}
                      className="ml-auto rounded-lg px-2.5 py-1 text-[11px] font-bold text-violet-300 transition hover:bg-white/8">{t.seeWhereToWatch}</button>
                  </div>
                )}
                {staff.length > 0 && (
                  <div className="mb-4">
                    <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">{t.staff}</div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {staff.slice(0,6).map((s,i) => (
                        <button key={i} onClick={() => setPersonModal(s.person?.mal_id)}
                          className="flex items-center justify-between rounded-lg border border-white/6 bg-white/3 px-2.5 py-1.5 text-left transition hover:bg-white/6">
                          <span className="flex items-center gap-2">
                            <img src={s.person?.images?.jpg?.image_url || PERSON_FALLBACK} alt={s.person?.name}
                              className="h-7 w-7 rounded-full object-cover" onError={e=>{e.target.src=PERSON_FALLBACK;}} />
                            <span className="text-xs font-semibold text-slate-200">{s.person?.name}</span>
                          </span>
                          <span className="text-[10px] text-slate-500">{s.positions?.slice(0,1).join(", ")}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {characters.length > 0 && (
                  <div className="mb-4">
                    <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">{t.charactersVoice}</div>
                    <div className="flex gap-3 overflow-x-auto pb-1">
                      {characters.slice(0,8).map((c,i) => {
                        const va = c.voice_actors?.find(v => v.language === "Japanese");
                        return (
                          <div key={i} className="w-16 shrink-0 text-center">
                            <img src={c.character?.images?.jpg?.image_url || PERSON_FALLBACK} alt={c.character?.name}
                              className="mx-auto mb-1 h-13 w-13 rounded-full border-2 border-white/10 object-cover" onError={e=>{e.target.src=PERSON_FALLBACK;}} />
                            <div className="mb-1 truncate text-[8px] text-slate-400">{c.character?.name?.split(" ").slice(-1)[0]}</div>
                            {va && (
                              <button onClick={() => setPersonModal(va.person?.mal_id)}>
                                <img src={va.person?.images?.jpg?.image_url || VOICE_FALLBACK} alt={va.person?.name}
                                  className="mx-auto h-9 w-9 rounded-full border-2 border-purple-400/40 object-cover" onError={e=>{e.target.src=VOICE_FALLBACK;}} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ── DISCUSSIONS (invité : lecture seule) ── */}
                <AnimeDiscussions
                  malId={malId}
                  refreshKey={discussionsVersion}
                  onOpenThread={setDiscussionThread}
                  onNewThread={guest ? null : () => setShowNewDiscussion(true)}
                />

                {error && <div className="py-3 text-center text-xs text-red-400">{t.errorPrefix(error)}</div>}
              </div>

              {/* RIGHT COLUMN */}
              <div className="flex flex-col gap-4">
                <div className={desktop ? "order-2" : ""}>
                {animePts
                  ? <MoodOctagon pts={animePts} />
                  : <div className="flex items-center justify-center rounded-2xl border border-white/8 bg-white/3 p-8">
                      <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-violet-400"/>
                    </div>
                }
                </div>

                {/* AniMood Score */}
                <div className={`rounded-2xl border border-violet-400/20 bg-violet-400/6 p-4 ${desktop ? "order-1" : ""}`}>
                  <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-violet-400/70">{t.animoodScore}</div>
                  {animoodScore ? (
                    <div className="flex items-baseline gap-2 mb-3">
                      <span className="text-3xl font-black text-violet-300">{animoodScore.toFixed(2)}</span>
                      {!guest && <span className="text-[10px] text-slate-500">{t.userVotes(allUserScores.length)}</span>}
                    </div>
                  ) : (
                    <div className="flex items-baseline gap-2 mb-3">
                      <span className="text-3xl font-black text-violet-300">—</span>
                      <span className="text-[10px] text-slate-500">{t.notRatedYet}</span>
                    </div>
                  )}

                  {/* Friend scores */}
                  {friendScores.length > 0 && (
                    <div className="border-t border-white/6 pt-3">
                      <div className="mb-1.5 text-[9px] font-bold uppercase tracking-wider text-slate-500">{t.yourFriends}</div>
                      {friendScores.length === 1 ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400">@{friendScores[0].username}</span>
                          <span className="text-[13px] font-black text-amber-400">★ {parseFloat(friendScores[0].score).toFixed(1)}</span>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-baseline gap-2 mb-1">
                            <span className="text-[18px] font-black text-amber-400">★ {friendAvg}</span>
                            <span className="text-[10px] text-slate-500">{t.friendsAvgOf(friendScores.length)}</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {friendScores.map(f => (
                              <span key={f.username} className="text-[9px] text-slate-500">
                                @{f.username} <span className="text-amber-400/70">{parseFloat(f.score).toFixed(1)}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {desktop && themes.length > 0 && (
                  <div className="order-3 rounded-2xl border border-white/8 bg-white/3 p-4">
                    <div className="mb-3 flex items-center gap-2">
                      <span className="h-3.5 w-1 rounded-full" style={{ background: "linear-gradient(135deg,rgb(var(--ac-6d5bff)),rgb(var(--ac-8b5cf6)),rgb(var(--ac-ec4899)))" }} />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{t.openings}</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {themes.map(th => {
                        const artistNames = th.artists.map(ar => ar.name).join(" × ");
                        return (
                          <button key={th.slug} disabled={artistLoading === th.artists[0]?.name}
                            onClick={() => openArtist(th.artists[0]?.name)}
                            className="flex items-center gap-2 rounded-lg border border-white/6 bg-white/3 px-2.5 py-1.5 text-left transition hover:bg-white/6 disabled:opacity-50">
                            <span className="flex h-6 min-w-8 items-center justify-center rounded-md bg-fuchsia-400/12 px-1.5 text-[10px] font-black text-fuchsia-300">{th.slug}</span>
                            <span className="min-w-0 truncate text-[11px] font-semibold text-slate-300">{artistNames}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Rating + Moods */}
                {!desktop && guest && <GuestSignInCard title={gt.rateTitle} text={gt.rateText} />}
                {!desktop && !guest && <div className="rounded-2xl bg-white/3 p-4">
                  <div className="mb-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">{t.myRating}</div>
                  <StarRating value={rating} onChange={setRating} />

                  <div className="my-3 text-[10px] text-slate-500">{t.moodPrompt}</div>

                  {/* Moods grid — 2 columns, bigger buttons */}
                  <div className="mb-3 grid grid-cols-2 gap-2">
                    {MOODS.map(m => {
                      const sel = selMoods.includes(m.id);
                      return (
                        <button key={m.id}
                          onClick={() => { playSound("click"); setSelMoods(p => p.includes(m.id) ? p.filter(x=>x!==m.id) : p.length<3 ? [...p,m.id] : p); }}
                          style={{
                            border: sel ? `1.5px solid ${m.color}` : "1.5px solid rgba(255,255,255,0.08)",
                            background: sel ? `${m.color}22` : "rgba(255,255,255,0.03)",
                            color: sel ? m.color : "var(--text-3)",
                            borderRadius: 10,
                            padding: "8px 10px",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 7,
                            transition: "all 0.15s",
                          }}>
                          <span style={{fontSize:16}}>{m.emoji}</span>
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2">
                    <GradientButton onClick={save} disabled={!rating || saveState==="saving"} className="flex-1 py-2.5 text-[13px]">
                      {saveState === "saving" ? (
                        <span className="flex items-center justify-center gap-1.5">
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                          {t.saving}
                        </span>
                      ) : saveState === "saved" ? (
                        <span className="flex items-center justify-center gap-1.5 animate-mood-pop">{t.saved}</span>
                      ) : t.save}
                    </GradientButton>
                    <button onClick={toggleWatched}
                      className={`rounded-xl px-3 py-2.5 text-[13px] font-bold ${isWatched ? "border border-emerald-400 bg-emerald-400/10 text-emerald-400" : "border border-white/10 text-slate-500"}`}>
                      {isWatched ? t.watchedBadge : t.markWatched}
                    </button>
                    <button onClick={toggleFavorite}
                      className={`rounded-xl px-3 py-2.5 text-sm ${isFavorite ? "border border-pink-400 bg-pink-400/10 text-pink-400" : "border border-white/10 text-slate-500"}`}>
                      {isFavorite ? "❤️" : "🤍"}
                    </button>
                    <button onClick={toggleWatchlist} title={isOnWatchlist ? t.watchlistRemoveTitle : t.watchlistTitle}
                      className={`flex items-center justify-center rounded-xl px-3 py-2.5 ${isOnWatchlist ? "border border-emerald-400/60 bg-emerald-400/12" : "border border-white/10 hover:bg-white/5"}`}>
                      <BookmarkIcon filled={isOnWatchlist} size={16} />
                    </button>
                  </div>
                </div>}
              </div>
            </div>
            )}
          </>
        )}
      </Modal>
      {personModal && (
        <PersonModal personId={personModal} onClose={() => setPersonModal(null)}
          onOpenDetail={a => { setPersonModal(null); onOpenDetail?.(a); }} />
      )}
      {studioModal && (
        <StudioModal studioId={studioModal.id} studioName={studioModal.name} onClose={() => setStudioModal(null)}
          onOpenDetail={a => { setStudioModal(null); onOpenDetail?.(a); }} />
      )}
      {showTrailer && canPlayHere && (
        <TrailerPlayerDesktop trailer={a?.trailer} title={a?.title_english || a?.title} lang={lang} onClose={() => setShowTrailer(false)} />
      )}
      {artistModal && (
        <ArtistModal artist={artistModal} onClose={() => setArtistModal(null)}
          onOpenDetail={a => { setArtistModal(null); onOpenDetail?.(a); }} />
      )}
      {showNewDiscussion && (
        <NewThreadModal username={myUsername} onClose={() => setShowNewDiscussion(false)}
          animeId={malId} animeTitle={a?.title || ""}
          animeImage={a?.images?.jpg?.large_image_url || a?.images?.jpg?.image_url || a?.large_image || a?.image_url || ""}
          onCreated={thread => {
            setShowNewDiscussion(false);
            setDiscussionsVersion(v => v + 1);
            setDiscussionThread(thread);
          }}/>
      )}
      {discussionThread && (
        <ThreadModal thread={discussionThread} username={myUsername}
          onClose={() => setDiscussionThread(null)}
          onOpenUser={onOpenUser ? (u => { setDiscussionThread(null); onOpenUser(u); }) : null}
          onReply={() => setDiscussionsVersion(v => v + 1)}/>
      )}
    </>
  );
}
