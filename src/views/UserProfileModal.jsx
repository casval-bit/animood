import { useState, useEffect } from "react";
import { useApp } from "../context/useApp.js";
import { useLang } from "../context/useLang.js";
import { STATUS_COLORS, STATUS_PRIORITY, getStatusLabel } from "../constants/statuses.js";
import { MOOD_KEYS } from "../constants/moods.js";
import { sb, follows, loadProfile } from "../api/supabase.js";
import { loadAnimeLite } from "../api/animeLite.js";
import { FRAMES } from "../frames/frames.js";
import { BADGES, BadgeDisplay } from "../badges/badges.jsx";
import { FrameSVG } from "../frames/FrameSVG.jsx";
import { Spinner } from "../components/Spinner.jsx";
import { AnimePoster } from "../components/AnimeCard.jsx";
import { MoodOctagon } from "../components/MoodOctagon.jsx";
import { ScoreChart } from "../components/ScoreChart.jsx";
import { EmptyState } from "../components/EmptyState.jsx";
import { Modal } from "../components/Modal.jsx";
import { ChatModal } from "../components/ChatModal.jsx";
import { FollowListModal } from "../components/FollowListModal.jsx";
import { TabBar } from "../components/ui.jsx";
import { CompatibilityPanel } from "../components/CompatibilityPanel.jsx";
import { canViewProfile } from "../utils/profilePrivacy.js";
import { GRADIENT_PRIMARY, GRADIENT_TEXT } from "../constants/theme.js";
import { USER_PROFILE_MODAL_I18N } from "../constants/userProfileModalI18n.js";
import { COMMON_I18N } from "../constants/commonI18n.js";
import { COMPAT_I18N } from "../constants/compatI18n.js";
import { linkPath } from "../utils/shareLinks.js";
import { ShareButton } from "../components/ShareButton.jsx";
import { adultTreatment } from "../utils/adultContent.js";
import { useAdultMode } from "../utils/adultMode.js";

const getTabs = (t) => [
  {id:"profile", label:t.tabProfile},
  {id:"journal", label:t.tabJournal},
  {id:"lists",   label:t.tabLists},
];

export function UserProfileModal({ username, onClose, onOpenDetail, onOpenUser }) {
  const { myUsername, blockedUsers, blockUser, unblockUser } = useApp();
  const { lang } = useLang();
  const t = USER_PROFILE_MODAL_I18N[lang] || USER_PROFILE_MODAL_I18N.fr;
  const tc = COMMON_I18N[lang] || COMMON_I18N.fr;
  const tcompat = COMPAT_I18N[lang] || COMPAT_I18N.fr;
  const TABS = getTabs(t);
  const isOwnProfile = myUsername === username.toLowerCase();
  const isBlocked = blockedUsers?.has(username);
  const [blockLoading, setBlockLoading] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showCompat, setShowCompat] = useState(false);

  const [profile, setProfile]         = useState(null);
  const [tab, setTab]                 = useState("profile");
  const [loading, setLoading]         = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [isFriend, setIsFriend] = useState(false);
  const [followListMode, setFollowListMode] = useState(null); // "followers" | "following" | null
  const adultMode = useAdultMode();
  const [animeCache, setAnimeCache]   = useState({});
  const [showChat, setShowChat]       = useState(false);
  const [moodAvg, setMoodAvg]         = useState(null);
  const [activeBadge, setActiveBadge] = useState(null);
  const [mutualFollowers, setMutualFollowers] = useState([]);
  const [mutualProfiles, setMutualProfiles]   = useState({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        let prof = await loadProfile(username);
        if(!prof) {
          const rows = await sb.query(`profiles?username=eq.${encodeURIComponent(username)}&limit=1`);
          if(rows?.[0]) prof = {
            ...rows[0],
            hiddenCompleted: rows[0].hidden_completed||[],
            highlights: rows[0].highlights||[],
            customLists: rows[0].custom_lists||[],
            pinnedList: rows[0].pinned_list||null,
            visibility: rows[0].visibility||"everyone",
            visibilityAllowed: rows[0].visibility_allowed||[],
          };
        }
        const [isF, followers, following, myFollowers] = await Promise.all([
          isOwnProfile ? Promise.resolve(false) : follows.isFollowing(myUsername, username),
          follows.getFollowers(username),
          follows.getFollowing(username),
          isOwnProfile ? Promise.resolve([]) : follows.getFollowers(myUsername),
        ]);
        if(cancelled) return;
        setProfile(prof);
        setIsFollowing(isF);
        setFollowerCount(followers.length);
        setFollowingCount(following.length);
        setIsFriend(isF && following.includes(myUsername));

        // Amis d'amis — abonnés en commun entre ce profil et le mien
        if(!isOwnProfile) {
          const mutual = followers.filter(u => myFollowers.includes(u) && u !== myUsername && u !== username);
          setMutualFollowers(mutual);
          if(mutual.length) {
            sb.query(`profiles?username=in.(${mutual.map(u=>encodeURIComponent(u)).join(",")})&select=username,name,avatar,avatar_base64`)
              .then(rows => {
                if(cancelled) return;
                const cache = {};
                (rows||[]).forEach(r => { cache[r.username] = r; });
                setMutualProfiles(cache);
              }).catch(()=>{});
          }
        }

        // Compute mood radar
        const watchedIds = prof?.watched||[];
        if(watchedIds.length > 0) {
          const totals = {}; MOOD_KEYS.forEach(k=>{totals[k]=0;});
          let cnt = 0;
          const chunks = [];
          for(let i=0;i<watchedIds.length;i+=100) chunks.push(watchedIds.slice(i,i+100));
          for(const chunk of chunks) {
            try {
              const rows = await sb.query(`mood_pts_v4?mal_id=in.(${chunk.join(",")})&select=${MOOD_KEYS.join(",")}&limit=${chunk.length}`);
              (rows||[]).forEach(row => {
                const hasData = MOOD_KEYS.some(k=>(row[k]||0)>0);
                if(hasData) { MOOD_KEYS.forEach(k=>{totals[k]+=(row[k]||0);}); cnt++; }
              });
            } catch { /* ignore */ }
          }
          if(cnt>0) {
            const avg={}; MOOD_KEYS.forEach(k=>{avg[k]=Math.round(totals[k]/cnt);});
            if(!cancelled) setMoodAvg(avg);
          }
        }

        // Badge actif
        const badgeId = prof?.activeBadge || prof?.active_badge || null;
        if(badgeId && BADGES[badgeId]) {
          setActiveBadge(BADGES[badgeId]);
        }
      } catch(e) { console.error(e); }
      finally { if(!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [username]); // eslint-disable-line react-hooks/exhaustive-deps

  // Prefetch anime when profile loads
  useEffect(() => {
    if(!profile) return;
    const favIds = (profile.favorites||[]).filter(Boolean);
    const highlightIds = (profile.highlights||[]).slice(0,10);
    const journalIds = [...(profile.watched||[])].slice(-20).reverse();
    const pinnedListId = profile.pinnedList||profile.pinned_list||null;
    const pinnedList = (profile.customLists||profile.custom_lists||[]).find(l=>l.id===pinnedListId);
    const pinnedIds = pinnedList ? pinnedList.animeIds.slice(0,5) : [];
    const ids = [...new Set([...favIds, ...highlightIds, ...pinnedIds, ...journalIds])];
    // une seule requête légère pour tous ces animés (api/animeLite.js), au lieu d'une fiche complète par animé
    ids.forEach(id => {
      if(animeCache[id]) return;
      loadAnimeLite(id).then(a => { if(a) setAnimeCache(p => p[id] ? p : ({...p,[id]:a})); });
    });
  }, [profile]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleBlock = async () => {
    setBlockLoading(true);
    try {
      if(isBlocked) await unblockUser(username);
      else { await blockUser(username); if(isFollowing) { await follows.unfollow(myUsername, username); setIsFollowing(false); } }
    } catch(e) { console.error(e); }
    finally { setBlockLoading(false); setShowMoreMenu(false); }
  };

  const handleFollow = async () => {
    setFollowLoading(true);
    try {
      if(isFollowing) { await follows.unfollow(myUsername, username); setIsFollowing(false); setFollowerCount(c=>c-1); }
      else { await follows.follow(myUsername, username); setIsFollowing(true); setFollowerCount(c=>c+1); }
    } catch(e) { console.error(e); }
    finally { setFollowLoading(false); }
  };

  const getAnime = id => animeCache[id] || { mal_id:id, title:`#${id}`, images:{jpg:{}} };
  const rated = Object.keys(profile?.ratings||{}).map(Number);

  const journalIds = profile
    ? [...(profile.watched||[])].sort((a,b) =>
        (STATUS_PRIORITY[(profile.statuses||{})[a]||"completed"]??5) -
        (STATUS_PRIORITY[(profile.statuses||{})[b]||"completed"]??5)
      ).slice(0,100)
    : [];

  const pinnedListId = profile?.pinnedList || profile?.pinned_list || null;
  const customLists  = profile?.customLists || profile?.custom_lists || [];
  const pinnedList   = customLists.find(l=>l.id===pinnedListId) || null;
  const highlights   = profile?.highlights || [];
  const canView = profile ? canViewProfile(profile, { isOwnProfile, isFriend, viewerUsername: myUsername }) : true;

  return (
    <>
    <Modal onClose={onClose} maxWidth="max-w-3xl" url={linkPath.user(username)}>
      {loading ? <div className="p-8 flex justify-center"><Spinner label={t.loading}/></div> : !profile ? (
        <EmptyState emoji="😶" title={t.notFound} />
      ) : (
        <div className="p-6">
          {/* Banner */}
          {canView && profile.banner && (
            <div className="-mx-6 -mt-6 mb-4 relative h-24 sm:h-32 overflow-hidden">
              <img loading="lazy" decoding="async" src={profile.banner} alt="" className="w-full h-full object-cover" />
              <div className="absolute inset-0" style={{
                background: "linear-gradient(to bottom, transparent 50%, rgba(var(--ac-020617),0.85) 100%)",
              }}/>
            </div>
          )}

          {/* Header (téléphone : les boutons passent sous le nom, sinon le nom est écrasé — surtout sur une page d'arrivée de lien partagé) */}
          <div className="mb-5 flex flex-wrap items-start gap-4 sm:flex-nowrap">
            <FrameSVG frame={profile.activeFrame ? FRAMES[profile.activeFrame] : null} size={72}>
              <div className="flex h-18 w-18 items-center justify-center overflow-hidden rounded-full text-3xl"
                style={{background:GRADIENT_PRIMARY, width:72, height:72}}>
                {(profile.avatar_base64 || (profile.avatar?.startsWith?.("http") ? profile.avatar : null))
                  ? <img loading="lazy" decoding="async" src={profile.avatar_base64 || profile.avatar} alt={profile.name} className="h-full w-full object-cover"/>
                  : (profile.avatar||"👤")}
              </div>
            </FrameSVG>
            <div className="flex-1 min-w-0">
              <div className={`text-xl font-black ${GRADIENT_TEXT}`}>
                {profile.name||username}
                {activeBadge && (
                  <span className="inline-flex ml-1 align-middle" title={`${activeBadge.label} — ${activeBadge.desc}`}>
                    <BadgeDisplay badge={activeBadge} size={20} />
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 mb-1">@{username}</div>
              {profile.bio && <div className="text-xs italic text-slate-400 mb-2">{profile.bio}</div>}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                <button onClick={()=>canView && setFollowListMode("followers")} disabled={!canView}
                  className={`transition ${canView ? "hover:opacity-75" : "cursor-default"}`}>
                  <span className="font-black text-slate-100">{followerCount}</span> <span className="text-slate-500">{t.followers}</span>
                </button>
                <button onClick={()=>canView && setFollowListMode("following")} disabled={!canView}
                  className={`transition ${canView ? "hover:opacity-75" : "cursor-default"}`}>
                  <span className="font-black text-slate-100">{followingCount}</span> <span className="text-slate-500">{t.following}</span>
                </button>
                <ShareButton path={linkPath.user(username)} title={profile.name||username} style={{ fontSize: 11, whiteSpace: "nowrap" }} />
              </div>
            </div>
            {!isOwnProfile && (
              <div className="flex w-full shrink-0 items-start gap-1.5 sm:w-auto">
                {!isBlocked && (
                  <div className="flex flex-1 flex-wrap gap-2 sm:flex-none sm:flex-col">
                    <button onClick={handleFollow} disabled={followLoading}
                      className="rounded-full px-4 py-2 text-[13px] font-bold transition"
                      style={{border:isFollowing?"1px solid rgba(var(--fg-rgb),0.15)":"none",
                        background:isFollowing?"transparent":GRADIENT_PRIMARY,
                        color:isFollowing?"var(--text-2)":"#fff",
                        boxShadow:isFollowing?"none":"0 8px 24px rgba(var(--ac-6d5bff),0.35)"}}>
                      {followLoading?"…":isFollowing?t.followingBtn:t.followBtn}
                    </button>
                    <button onClick={()=>setShowChat(true)}
                      className="rounded-full border border-white/15 px-4 py-2 text-[13px] font-bold text-slate-300 transition hover:bg-white/5">
                      {t.messageBtn}
                    </button>
                    {canView && (
                      <button type="button" onClick={()=>setShowCompat(p=>!p)} aria-pressed={showCompat} data-compat-toggle=""
                        className="rounded-full border px-4 py-2 text-[13px] font-bold transition hover:bg-white/5"
                        style={{borderColor:showCompat?"rgba(var(--ac-8b5cf6),0.6)":"rgba(var(--fg-rgb),0.15)",
                          color:showCompat?"rgb(var(--ac-a78bfa))":"var(--text-2)",
                          background:showCompat?"rgba(var(--ac-8b5cf6),0.12)":"transparent"}}>
                        🤝 {tcompat.button}
                      </button>
                    )}
                  </div>
                )}
                <div className="relative">
                  <button onClick={()=>setShowMoreMenu(p=>!p)} title={t.moreOptions}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-white/8 hover:text-slate-300">
                    ⋯
                  </button>
                  {showMoreMenu && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={()=>setShowMoreMenu(false)}/>
                      <div className="absolute right-0 top-9 z-20 min-w-[150px] overflow-hidden rounded-xl border border-white/10 py-1 shadow-xl"
                        style={{background:"var(--surface-1-strong)"}}>
                        <button onClick={handleBlock} disabled={blockLoading}
                          className="block w-full px-3.5 py-2 text-left text-[12.5px] font-semibold text-slate-400 transition hover:bg-white/6 hover:text-red-400">
                          {blockLoading?"…":isBlocked?t.unblockBtn:t.blockBtn(username)}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {!canView ? (
            <EmptyState emoji="🔒" title={t.privateProfileTitle} subtitle={t.privateProfileDesc} />
          ) : (
          <>
          {!isOwnProfile && showCompat && (
            <CompatibilityPanel profile={profile} username={username} onOpenDetail={onOpenDetail} onClose={()=>setShowCompat(false)} />
          )}
          {/* Stats row */}
          <div className="mb-5 grid grid-cols-4 gap-2">
            {[
              {l:t.statWatched,   v:(profile.watched||[]).length},
              {l:t.statRated,     v:rated.length},
              {l:t.statAvg,       v:rated.length?(rated.reduce((a,id)=>a+(profile.ratings?.[id]?.score||0),0)/rated.length).toFixed(1):"—"},
              {l:t.statFollowers, v:followerCount},
            ].map(s=>(
              <div key={s.l} className="rounded-xl border border-white/6 bg-white/3 py-2 text-center">
                <div className="text-sm font-black text-purple-300">{s.v}</div>
                <div className="mt-0.5 text-[9px] text-slate-500">{s.l}</div>
              </div>
            ))}
          </div>

          {/* Amis d'amis — abonnés en commun */}
          {!isOwnProfile && mutualFollowers.length > 0 && (
            <div className="mb-5">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {t.mutualFollowersTitle(mutualFollowers.length)}
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {mutualFollowers.map(u => {
                  const p = mutualProfiles[u];
                  return (
                    <button key={u} onClick={()=>onOpenUser?.(u)}
                      className="flex shrink-0 flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-center transition hover:bg-white/5"
                      style={{cursor:onOpenUser?"pointer":"default"}}>
                      <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full text-base"
                        style={{background:GRADIENT_PRIMARY}}>
                        {(p?.avatar_base64 || (p?.avatar?.startsWith?.("http") ? p.avatar : null))
                          ? <img loading="lazy" decoding="async" src={p.avatar_base64 || p.avatar} alt="" className="h-full w-full object-cover"/>
                          : (p?.avatar || "👤")}
                      </div>
                      <span className="max-w-[64px] truncate text-[9px] font-semibold text-slate-400">@{u}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <TabBar tabs={TABS} active={tab} onChange={setTab} className="mb-5"/>

          {/* ── PROFIL TAB ── */}
          {tab === "profile" && (
            <div className="flex flex-col gap-6">
              {/* Top 5 */}
              {(profile.favorites||[]).some(Boolean) && (
                <div>
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.topFive}</div>
                  <div className="grid grid-cols-5 gap-2">
                    {(profile.favorites||[null,null,null,null,null]).slice(0,5).map((favId,i)=>(
                      <AnimePoster key={i} anime={favId?getAnime(favId):null} empty={!favId} loading={!!favId} onClick={onOpenDetail}/>
                    ))}
                  </div>
                </div>
              )}

              {/* Favoris (liste du cœur) */}
              {highlights.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.favoritesTitle}</div>
                  <div className="grid grid-cols-5 gap-2">
                    {highlights.slice(0,10).map(id=>(
                      <AnimePoster key={id} anime={getAnime(id)} loading onClick={onOpenDetail}/>
                    ))}
                  </div>
                </div>
              )}

              {/* Pinned list */}
              {pinnedList && (
                <div>
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">📌 {pinnedList.name}</div>
                  <div className="grid grid-cols-5 gap-2">
                    {pinnedList.animeIds.slice(0,5).map(id=>(
                      <AnimePoster key={id} anime={getAnime(id)} loading onClick={onOpenDetail}/>
                    ))}
                    {pinnedList.animeIds.length===0 && (
                      <div className="col-span-5 text-center text-[11px] text-slate-600 py-4">{t.emptyList}</div>
                    )}
                  </div>
                </div>
              )}

              {/* Mood radar */}
              {moodAvg && (
                <div>
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.moodRadar}</div>
                  <MoodOctagon pts={moodAvg}/>
                </div>
              )}

              {/* Score distribution */}
              {rated.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.scoreDistribution}</div>
                  <div className="rounded-2xl border border-white/6 bg-white/3 p-4">
                    <ScoreChart ratings={profile.ratings||{}}/>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── JOURNAL TAB ── */}
          {tab === "journal" && (
            journalIds.length===0 ? <EmptyState emoji="📖" title={t.journalEmpty}/> : (
              <div className="flex flex-col gap-2 max-h-[60vh] overflow-y-auto pr-1">
                {journalIds.map(id=>{
                  const status=(profile.statuses||{})[id]||"completed";
                  const sc=STATUS_COLORS[status]||STATUS_COLORS.completed;
                  const a=getAnime(id); const r=profile.ratings?.[id];
                  const adultTreat=adultTreatment(a,"profile",adultMode);   // titre pour adultes : masqué (ligne absente), flouté ou normal
                  if(adultTreat==="hide") return null;
                  const img=a?.images?.jpg?.image_url||a?.images?.jpg?.large_image_url;
                  return (
                    <button key={id} onClick={()=>onOpenDetail(a)}
                      className="flex gap-3 overflow-hidden rounded-xl text-left"
                      style={{border:`1px solid ${sc.border}`,background:sc.bg}}>
                      <div className="relative h-16 w-11 shrink-0 bg-black/20">
                        {img&&<img loading="lazy" decoding="async" src={img} alt={a.title} className={`h-full w-full object-cover ${adultTreat==="blur"?"blur-md scale-110":""}`} onError={e=>{e.target.style.display="none";}}/>}
                        <div className="absolute bottom-1 left-1 h-1.5 w-1.5 rounded-full" style={{background:sc.dot}}/>
                      </div>
                      <div className="flex flex-1 flex-col justify-between py-2 pr-3">
                        <div className="text-xs font-extrabold leading-tight text-slate-100">{a.title}</div>
                        <div className="flex items-center justify-between">
                          <span className="text-[9px] font-bold" style={{color:sc.dot}}>{getStatusLabel(status, lang)}</span>
                          {r&&<span className="text-[11px] font-extrabold text-amber-400">★{r.score}</span>}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          )}

          {/* ── LISTES TAB ── */}
          {tab === "lists" && (
            customLists.length===0 ? <EmptyState emoji="📋" title={t.listsEmpty}/> : (
              <div className="flex flex-col gap-4">
                {customLists.map(list=>(
                  <div key={list.id}>
                    <div className="mb-2 flex items-center gap-2">
                      <div className="text-[11px] font-bold text-slate-300">{list.name}</div>
                      {list.id===pinnedListId&&<span className="text-[9px] text-slate-500">📌</span>}
                      <span className="text-[9px] text-slate-600">{tc.animeCount(list.animeIds.length)}</span>
                    </div>
                    {list.animeIds.length>0 ? (
                      <div className="grid grid-cols-5 gap-2">
                        {list.animeIds.slice(0,5).map(id=>(
                          <AnimePoster key={id} anime={getAnime(id)} loading onClick={onOpenDetail}/>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-600 py-2">{t.emptyList}</div>
                    )}
                  </div>
                ))}
              </div>
            )
          )}
          </>
          )}
        </div>
      )}
    </Modal>
    {showChat && <ChatModal username={myUsername} peer={username} onClose={()=>setShowChat(false)}/>}
    {followListMode && (
      <FollowListModal username={username} mode={followListMode} onClose={()=>setFollowListMode(null)} onOpenUser={onOpenUser}/>
    )}
    </>
  );
}
