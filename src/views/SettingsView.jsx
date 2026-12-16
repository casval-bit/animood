import { useState, useRef, useEffect } from "react";
import { useApp } from "../context/useApp.js";
import { useTheme } from "../context/useTheme.js";
import { useLang } from "../context/useLang.js";
import { useSound } from "../context/SoundContext.jsx";
import { parseMALXml } from "../constants/mal-import.js";
import { importAniListUser } from "../api/anilist.js";
import { GradientButton, TabBar } from "../components/ui.jsx";
import { sb, follows } from "../api/supabase.js";
import { AVATAR_EMOJIS } from "../constants/avatars.js";
import { uploadToCloudinary } from "../api/cloudinary.js";
import { UserPickerModal } from "../components/UserPickerModal.jsx";
import { GRADIENT_PRIMARY } from "../constants/theme.js";
import { PALETTES } from "../constants/palettes.js";
import { SETTINGS_I18N } from "../constants/settingsI18n.js";
import { getFrameLabel, getFrameDesc } from "../frames/frames.js";
import { getFrameSvg, getExtraFrames, loadFrameFlags, noteNightOwl } from "../frames/framesDesktop.js";
import { BADGES, getUnlockedBadges, getBestBadge, getBadgeLabel } from "../badges/badges.jsx";
import { useModalBack } from "../hooks/useModalBack.js";
import { isDesktopApp } from "../utils/streamingLinks.js";
import { overlayProps, titleBarProps } from "../utils/desktopWindow.js";
import { StreamingSettingsDesktop } from "../components/StreamingSettingsDesktop.jsx";
import { settingsCategories, normalizeSettingsCategory } from "../constants/settingsLayout.js";
import { GuestSignInCard } from "../components/GuestGate.jsx";
import { useGuestT } from "../hooks/useGuestT.js";
import { ADULT_MODES } from "../utils/adultContent.js";
import { useAdultMode, setAdultMode } from "../utils/adultMode.js";

const LANG_OPTIONS = [
  { id: "fr", label: "Français", flag: "🇫🇷" },
  { id: "en", label: "English",  flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿" },
];

function ThemePreview({ id }) {
  const dark = id === "dark";
  return (
    <div
      className="h-14 w-full overflow-hidden rounded-lg"
      style={{
        background: dark ? "rgb(var(--ac-0f172a))" : "rgb(var(--ac-d3cce8))",
        border: `1px solid ${dark ? "rgba(255,255,255,.1)" : "rgba(var(--ac-18122b),0.14)"}`,
      }}
    >
      <div className="h-3 w-full" style={{ background: GRADIENT_PRIMARY }} />
      <div className="flex flex-col gap-1 p-1.5">
        <div className="h-1 w-3/4 rounded-full" style={{ background: dark ? "rgba(255,255,255,.25)" : "rgb(var(--ac-120f24))" }} />
        <div className="h-1 w-1/2 rounded-full" style={{ background: dark ? "rgba(255,255,255,.15)" : "#817a9b" }} />
      </div>
    </div>
  );
}

// Aperçu d'une palette : les couleurs sont écrites en dur (elles ne doivent pas suivre la palette active)
function PalettePreview({ swatch }) {
  return (
    <div className="h-14 w-full overflow-hidden rounded-lg" style={{ background: "#0b0f1c", border: "1px solid rgba(255,255,255,.1)" }}>
      <div className="h-3 w-full" style={{ background: `linear-gradient(135deg,${swatch.join(",")})` }} />
      <div className="flex items-center justify-center gap-2 p-2">
        {/* clé = rang : une palette peut répéter une couleur (Gris / argent : 2 gris identiques) */}
        {swatch.map((c, i) => <span key={i} className="h-5 w-5 rounded-full" style={{ background: c, boxShadow: `0 0 10px ${c}66` }} />)}
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="mb-4">
      <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">{title}</div>
      <div className="rounded-2xl border border-white/6 bg-white/3 p-4">{children}</div>
    </div>
  );
}

// Ligne « interrupteur » : titre + description à gauche, bouton glissant à droite (réglages de notifications)
function ToggleRow({ on, label, desc, onToggle }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onToggle}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/7 bg-white/4 px-4 py-3.5 text-left transition hover:bg-white/6">
      <div className="min-w-0">
        <div className="text-xs font-bold text-slate-100">{label}</div>
        <div className="text-[10px] leading-snug text-slate-500">{desc}</div>
      </div>
      <div className="relative h-6 w-11 shrink-0 rounded-full transition" style={{ background: on ? GRADIENT_PRIMARY : "rgba(255,255,255,0.12)" }}>
        <div className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all" style={{ left: on ? "22px" : "2px" }} />
      </div>
    </button>
  );
}

// Réglages de notifications : clé de réglage (AppProvider) → textes
const NOTIF_ROWS = [
  { kind: "comments", label: "notifCommentsLabel", desc: "notifCommentsDesc" },
  { kind: "mentions", label: "notifMentionsLabel", desc: "notifMentionsDesc" },
  { kind: "invites",  label: "notifInvitesLabel",  desc: "notifInvitesDesc" },
];

export function SettingsView({ onClose, initialCategory = null }) {
  // Pushes a history entry on mount so the browser/device back button
  // closes this screen instead of navigating away from the page underneath.
  // Échap ferme aussi ; la fermeture se fait même si le navigateur ne renvoie pas l'événement « retour » (voir useModalBack)
  const requestClose = useModalBack(onClose, undefined, { escape: true });
  const { me, saveMe, logout, myUsername, blockedUsers, unblockUser, notifPrefs, setNotifPref, setAllNotifPrefs, guest } = useApp();
  const gt = useGuestT();
  const { theme, setTheme, palette, setPalette } = useTheme();
  const { lang, setLang } = useLang();
  const adultMode = useAdultMode();
  const { playSound, playAlert, alertsEnabled, setAlertsEnabled, alertVolume, setAlertVolume, soundEnabled, setSoundEnabled, volume, setVolume, pack, setPack, packs } = useSound();
  const t = SETTINGS_I18N[lang] || SETTINGS_I18N.fr;
  const fileRef   = useRef(null);
  const avatarRef = useRef(null);

  const desktop = isDesktopApp();
  const [category, setCategory] = useState(() => (guest ? "preferences" : normalizeSettingsCategory(initialCategory, desktop)));
  // Invité : seulement l'apparence, la langue (et les sons sur l'appli de bureau), plus un encart de connexion.
  // Sinon : mêmes onglets, même ordre partout (constants/settingsLayout.js) ; Sons et Streaming seulement sur le bureau
  const CATEGORY_TABS = guest ? [
    { id: "preferences", label: t.catPreferences },
    ...(desktop ? [{ id: "sound", label: t.catSound }] : []),
    { id: "guest",       label: gt.settingsAccount },
  ] : settingsCategories(desktop).map(c => ({ id: c.id, label: t[c.label] }));

  const [usernameInput, setUsernameInput] = useState(me.name || "");
  const [usernameSaved, setUsernameSaved] = useState(false);
  const [showPrivacyPicker, setShowPrivacyPicker] = useState(false);
  const visibility = me.visibility || "everyone";
  const visibilityAllowed = me.visibilityAllowed || [];
  const setVisibility = (v) => saveMe({ ...me, visibility: v });
  const addAllowedUser = (username) => saveMe({ ...me, visibilityAllowed: [...new Set([...visibilityAllowed, username])] });
  const removeAllowedUser = (username) => saveMe({ ...me, visibilityAllowed: visibilityAllowed.filter(u => u !== username) });

  const [deleteNotice, setDeleteNotice] = useState(false);

  const [importStatus, setImportStatus] = useState(null);
  const [importStats,  setImportStats]  = useState(null);
  const [importError,  setImportError]  = useState(null);

  const [alUsername, setAlUsername] = useState("");
  const [alStatus,   setAlStatus]   = useState(null);
  const [alStats,    setAlStats]    = useState(null);
  const [alError,    setAlError]    = useState(null);

  const [avatarError,     setAvatarError]     = useState(null);
  const [avatarUrlInput,  setAvatarUrlInput]  = useState("");
  const [avatarUploading, setAvatarUploading] = useState(false);

  const [unlockedFrames, setUnlockedFrames] = useState([]);
  const [allFrames, setAllFrames]           = useState([]);
  const [activeFrame,    setActiveFrame]    = useState(null);
  const [framesLoading,  setFramesLoading]  = useState(!guest); // invité : pas de cadres à charger

  // Banner
  const bannerRef = useRef(null);
  const [bannerError, setBannerError] = useState(null);
  const [bannerUploading, setBannerUploading] = useState(false);

  // Badges
  const [unlockedBadges, setUnlockedBadges] = useState([]);
  const [activeBadge, setActiveBadge] = useState(null);
  const [badgesLoading, setBadgesLoading] = useState(true);

  // Ouvert depuis le crayon du profil : on descend jusqu'à la section « Cadre de profil » (après le chargement des cadres)
  useEffect(() => {
    if(initialCategory !== "profile" || framesLoading) return;
    const id = setTimeout(() => document.getElementById("settings-frame")?.scrollIntoView({ block: "start" }), 150);
    return () => clearTimeout(id);
  }, [framesLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if(!myUsername) return; // invité : pas de cadres
    (async () => {
      try {
        const { FRAMES, getUnlockedFrames, getBestFrame } = await import("../frames/frames.js");
        noteNightOwl(myUsername); // avant de lire les drapeaux : l'ouverture de nuit compte tout de suite
        const [followerRows, voteRows, gameEloRows, followingRows, frameFlags] = await Promise.all([
          follows.getFollowers(myUsername).catch(()=>[]),
          sb.query(`user_votes?username=eq.${encodeURIComponent(myUsername)}&select=pts_added&limit=1000`).catch(()=>[]),
          sb.query(`game_elo?username=eq.${encodeURIComponent(myUsername)}&select=points_total&limit=1`).catch(()=>[]),
          follows.getFollowing(myUsername).catch(()=>[]),
          loadFrameFlags(myUsername).catch(()=>({})),
        ]);
        const gamePoints = gameEloRows?.[0]?.points_total || 0;
        const genreCounts = {};
        const chunks = [];
        for(let i=0;i<me.watched.length;i+=100) chunks.push(me.watched.slice(i,i+100));
        for(const chunk of chunks) {
          try {
            const rows = await sb.query(`anime_cache?mal_id=in.(${chunk.join(",")})&select=genres`);
            (rows||[]).forEach(r => { (r.genres||[]).forEach(g => { const n=g.name||g; genreCounts[n]=(genreCounts[n]||0)+1; }); });
          } catch { /* ignore */ }
        }
        const unlocked = [
          ...getUnlockedFrames({ watchedCount:me.watched.length, genreCounts, followerCount:(followerRows||[]).length, userVotes:voteRows||[], gamePoints }),
          ...getExtraFrames({ me, followerCount:(followerRows||[]).length, followingCount:(followingRows||[]).length, flags:frameFlags }),
        ];
        setUnlockedFrames(unlocked);
        // Also store all frames for display
        setAllFrames(Object.values(FRAMES));
        if(me.activeFrame) {
          const saved = FRAMES[me.activeFrame];
          if(saved && unlocked.find(f=>f.id===me.activeFrame)) setActiveFrame(saved);
        } else {
          const best = getBestFrame(unlocked);
          if(best) setActiveFrame(best);
        }
      } catch(e) { console.error("frames error", e); }
      setFramesLoading(false);
    })();
  }, []);

  // Load badges
  useEffect(() => {
    if(!myUsername) return; // invité : pas de badges
    (async () => {
      try {
        const [followerRows, voteRows, gameEloRows] = await Promise.all([
          follows.getFollowers(myUsername).catch(()=>[]),
          sb.query(`user_votes?username=eq.${encodeURIComponent(myUsername)}&select=pts_added&limit=1000`).catch(()=>[]),
          sb.query(`game_elo?username=eq.${encodeURIComponent(myUsername)}&select=points_total&limit=1`).catch(()=>[]),
        ]);
        const gamePoints = gameEloRows?.[0]?.points_total || 0;
        const genreCounts = {};
        const chunks = [];
        for(let i=0;i<me.watched.length;i+=100) chunks.push(me.watched.slice(i,i+100));
        for(const chunk of chunks) {
          try {
            const rows = await sb.query(`anime_cache?mal_id=in.(${chunk.join(",")})&select=genres`);
            (rows||[]).forEach(r => { (r.genres||[]).forEach(g => { const n=g.name||g; genreCounts[n]=(genreCounts[n]||0)+1; }); });
          } catch { /* ignore */ }
        }
        const unlocked = getUnlockedBadges({
          watchedCount: me.watched.length,
          genreCounts,
          followerCount: (followerRows||[]).length,
          userVotes: voteRows||[],
          gamePoints,
          ratedCount: Object.keys(me.ratings).length,
        });
        setUnlockedBadges(unlocked);
        const savedBadgeId = me.activeBadge;
        const savedBadge = savedBadgeId ? BADGES[savedBadgeId] : null;
        const bestBadge = getBestBadge(unlocked);
        setActiveBadge(savedBadge && unlocked.find(b=>b.id===savedBadgeId) ? savedBadge : bestBadge);
      } catch(e) { console.error("badges error", e); }
      setBadgesLoading(false);
    })();
  }, []);

  const applyFrame = async (frame) => {
    playSound("click");
    setActiveFrame(frame);
    saveMe({ ...me, activeFrame: frame?.id || null });
  };

  const applyBadge = (badge) => {
    playSound("click");
    setActiveBadge(badge);
    saveMe({ ...me, activeBadge: badge?.id || null });
  };

  const handleBannerUpload = async (e) => {
    const file = e.target.files?.[0];
    if(!file) return;
    setBannerError(null);
    setBannerUploading(true);
    try {
      const url = await uploadToCloudinary(file, "avatar", lang);
      saveMe({ ...me, banner: url });
    } catch(err) {
      setBannerError(err.message);
    }
    setBannerUploading(false);
    e.target.value = "";
  };

  const removeBanner = () => {
    saveMe({ ...me, banner: null });
  };

  const handleSaveUsername = () => {
    const name = usernameInput.trim();
    if(!name || name === me.name) return;
    playSound("confirm");
    saveMe({ ...me, name });
    setUsernameSaved(true);
    setTimeout(() => setUsernameSaved(false), 2000);
  };

  const handleDeleteAccount = () => {
    setDeleteNotice(true);
    setTimeout(() => setDeleteNotice(false), 3000);
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if(!file) return;
    setAvatarError(null);
    setAvatarUploading(true);
    try {
      const url = await uploadToCloudinary(file, "avatar", lang);
      saveMe({ ...me, avatar: url, avatar_base64: null });
    } catch(err) {
      setAvatarError(err.message);
    }
    setAvatarUploading(false);
    e.target.value = "";
  };

  const mergeImport = ({ watched, ratings, statuses }) => {
    saveMe({
      ...me,
      watched:  [...new Set([...me.watched, ...watched])],
      ratings:  { ...me.ratings,            ...ratings  },
      statuses: { ...(me.statuses||{}),     ...statuses },
    });
  };

  const handleXmlImportFixed = (e) => {
    const file = e.target.files?.[0]; if(!file) return;
    setImportStatus("importing"); setImportError(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const { watched, ratings, statuses } = parseMALXml(ev.target.result);
        mergeImport({ watched, ratings, statuses });
        setImportStats({ watched: watched.length, rated: Object.keys(ratings).length });
        setImportStatus("done");
      } catch(err) { setImportError(err.message); setImportStatus("error"); }
    };
    reader.readAsText(file);
  };

  const handleAniListImport = async () => {
    setAlStatus("importing"); setAlError(null);
    try {
      // ── Pass myUsername so imported ratings sync to user_votes ──
      const { watched, ratings, statuses, skipped } = await importAniListUser(alUsername, myUsername, lang);
      mergeImport({ watched, ratings, statuses });
      setAlStats({ watched: Object.keys(statuses).length, rated: Object.keys(ratings).length, skipped });
      setAlStatus("done");
    } catch(err) { setAlError(err.message); setAlStatus("error"); }
  };

  const currentAvatar = me.avatar?.startsWith?.("http") ? me.avatar : null;

  return (
    <div {...overlayProps()} role="dialog" aria-modal="true" aria-label={t.title}
      className="fixed inset-0 z-400 flex flex-col backdrop-blur-2xl" style={{ background:"var(--overlay)" }}>
      {/* Barre de titre : « ← » (grande zone à toucher) à gauche ; sur le site et l'APK, une croix à droite en plus.
          Sur le bureau, pas de croix : les boutons de la fenêtre (réduire / agrandir / fermer l'appli) occupent déjà le coin droit. */}
      <div {...titleBarProps()} className="flex items-center gap-1 border-b border-white/6 px-3 py-2.5 sm:px-5">
        <button type="button" onClick={requestClose} aria-label={t.backLabel} title={t.backLabel}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl leading-none text-slate-300 transition hover:bg-white/8 active:bg-white/12">←</button>
        <span className="min-w-0 flex-1 truncate pl-1 text-base font-black text-slate-100">{t.title}</span>
        {!desktop && (
          <button type="button" onClick={requestClose} aria-label={t.closeLabel} title={t.closeLabel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl leading-none text-slate-300 transition hover:bg-white/8 active:bg-white/12">✕</button>
        )}
      </div>

      <div className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-4 py-6 sm:px-6">

        <TabBar tabs={CATEGORY_TABS} active={category} onChange={id => { playSound("tab"); setCategory(id); }} className="mb-6" scrollable />

        {/* ─── PRÉFÉRENCES ─── */}
        {category === "preferences" && <>
        <Section title={t.appearance}>
          <div className="grid grid-cols-2 gap-3">
            {["dark","light"].map(id => {
              const active = theme === id;
              const label = id === "dark" ? t.themeDark : t.themeLight;
              const desc  = id === "dark" ? t.themeDarkDesc : t.themeLightDesc;
              return (
                <button key={id} onClick={() => { playSound("click"); setTheme(id); }}
                  className="flex flex-col items-center gap-2 rounded-xl p-2.5 text-center transition"
                  style={{ border: active ? "2px solid rgb(var(--ac-7c3aed))" : "2px solid transparent", background: active ? "rgba(var(--ac-7c3aed),0.1)" : "rgba(var(--fg-rgb),0.03)" }}>
                  <ThemePreview id={id} />
                  <div>
                    <div className="text-xs font-bold text-slate-100">{label}</div>
                    <div className="text-[10px] text-slate-500">{desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </Section>

        <Section title={t.palette}>
          <div className="mb-3 text-[11px] text-slate-500">{t.paletteHint}</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {PALETTES.map(({ id, swatch }) => {
              const active = palette === id;
              return (
                <button key={id} onClick={() => { playSound("click"); setPalette(id); }}
                  className="flex flex-col items-center gap-2 rounded-xl p-2.5 text-center transition"
                  style={{ border: active ? "2px solid rgb(var(--ac-7c3aed))" : "2px solid transparent", background: active ? "rgba(var(--ac-7c3aed),0.1)" : "rgba(var(--fg-rgb),0.03)" }}>
                  <PalettePreview swatch={swatch} />
                  <div>
                    <div className="text-xs font-bold text-slate-100">{t.paletteNames[id]}</div>
                    {id === "default" && <div className="text-[10px] text-slate-500">{t.paletteDefaultHint}</div>}
                  </div>
                </button>
              );
            })}
          </div>
        </Section>

        <Section title={t.language}>
          <div className="grid grid-cols-2 gap-3">
            {LANG_OPTIONS.map(opt => {
              const active = lang === opt.id;
              return (
                <button key={opt.id} onClick={() => { playSound("click"); setLang(opt.id); }}
                  className="flex items-center justify-center gap-2 rounded-xl p-3 text-center transition"
                  style={{ border: active ? "2px solid rgb(var(--ac-7c3aed))" : "2px solid transparent", background: active ? "rgba(var(--ac-7c3aed),0.1)" : "rgba(var(--fg-rgb),0.03)" }}>
                  <span className="text-xl">{opt.flag}</span>
                  <span className="text-xs font-bold text-slate-100">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </Section>

        <Section title={t.adultTitle}>
          <div className="mb-3 text-[11px] text-slate-500">{t.adultHint}</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" role="radiogroup" aria-label={t.adultTitle}>
            {ADULT_MODES.map(id => {
              const active = adultMode === id;
              const name = { hide: t.adultHide, blur: t.adultBlur, show: t.adultShow }[id];
              const desc = { hide: t.adultHideDesc, blur: t.adultBlurDesc, show: t.adultShowDesc }[id];
              return (
                <button key={id} role="radio" aria-checked={active} data-adult-mode={id} onClick={() => { playSound("click"); setAdultMode(id); }}
                  className="flex flex-col items-center gap-1 rounded-xl p-3 text-center transition"
                  style={{ border: active ? "2px solid rgb(var(--ac-7c3aed))" : "2px solid transparent", background: active ? "rgba(var(--ac-7c3aed),0.1)" : "rgba(var(--fg-rgb),0.03)" }}>
                  <span className="text-xs font-bold text-slate-100">{name}</span>
                  <span className="text-[10px] leading-snug text-slate-500">{desc}</span>
                </button>
              );
            })}
          </div>
        </Section>
        </>}

        {/* ─── PROFIL ─── */}
        {category === "profile" && <>
        <Section title={t.avatar}>
          <div className="flex items-center gap-5 mb-3">
            <div style={{width:72,height:72,borderRadius:"50%",overflow:"hidden",flexShrink:0,
              background:"linear-gradient(135deg,rgb(var(--ac-7c3aed)),rgb(var(--ac-4f46e5)))",display:"flex",alignItems:"center",justifyContent:"center",fontSize:32}}>
              {currentAvatar
                ? <img src={currentAvatar} alt="avatar" style={{width:"100%",height:"100%",objectFit:"cover"}}/>
                : (me.avatar && !me.avatar.startsWith("http") ? me.avatar : "👤")}
            </div>
            <div className="flex flex-col gap-2 flex-1">
              <input ref={avatarRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarUpload} className="hidden"/>
              <button onClick={()=>avatarRef.current?.click()} disabled={avatarUploading}
                className="w-full rounded-xl border-2 border-dashed border-violet-400/40 bg-violet-400/6 py-2.5 text-sm font-bold text-violet-300 disabled:opacity-50">
                {avatarUploading ? t.avatarUploading : t.avatarUpload}
              </button>
              <p className="text-[10px] text-slate-600 text-center">{t.avatarHint}</p>
              {me.avatar?.startsWith?.("http") && !me.avatar?.includes?.("googleusercontent") && (
                <button onClick={()=>saveMe({...me, avatar: null})}
                  className="w-full rounded-xl border border-red-400/20 bg-red-400/6 py-2 text-xs font-bold text-red-400">
                  {t.avatarRemove}
                </button>
              )}
              {me.avatar?.startsWith?.("http") && me.avatar?.includes?.("googleusercontent") && (
                <p className="text-[10px] text-slate-500 text-center">{t.avatarGoogle}</p>
              )}
            </div>
          </div>
          {avatarError && <p className="text-xs text-red-400">{avatarError}</p>}

          {/* Emoji / URL : auparavant dans le sélecteur du profil, désormais ici uniquement */}
          <div className="mt-4 border-t border-white/6 pt-4">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-600">{lang==="en" ? "Or pick an emoji" : "Ou choisis un emoji"}</div>
            <div className="flex flex-wrap gap-2">
              {AVATAR_EMOJIS.map(e => (
                <button key={e} onClick={()=>{ playSound("click"); saveMe({...me, avatar:e}); }}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-xl transition hover:scale-110"
                  style={{background: me.avatar===e?"rgba(var(--ac-7c3aed),0.3)":"rgba(255,255,255,0.05)", border: me.avatar===e?"2px solid rgb(var(--ac-7c3aed))":"2px solid transparent"}}>
                  {e}
                </button>
              ))}
            </div>
            <div className="mb-2 mt-4 text-[10px] font-bold uppercase tracking-wider text-slate-600">{lang==="en" ? "Or paste an image URL" : "Ou colle l'URL d'une image"}</div>
            <div className="flex gap-2">
              <input value={avatarUrlInput} onChange={e=>setAvatarUrlInput(e.target.value)} placeholder="https://..."
                onKeyDown={e=>{ if(e.key==="Enter" && /^https?:\/\//i.test(avatarUrlInput.trim())) { saveMe({...me, avatar:avatarUrlInput.trim()}); setAvatarUrlInput(""); } }}
                className="flex-1 rounded-xl border border-white/10 bg-white/6 px-3.5 py-2.5 text-[12px] text-slate-100 outline-none placeholder:text-slate-600"/>
              <button disabled={!/^https?:\/\//i.test(avatarUrlInput.trim())}
                onClick={()=>{ playSound("unlock"); saveMe({...me, avatar:avatarUrlInput.trim()}); setAvatarUrlInput(""); }}
                className="shrink-0 rounded-xl bg-white/8 px-4 py-2.5 text-[12px] font-bold text-slate-200 transition hover:bg-white/14 disabled:opacity-40">
                {lang==="en" ? "Use" : "Utiliser"}
              </button>
            </div>
          </div>
        </Section>

        <Section title={t.username}>
          <p className="mb-3 text-xs leading-relaxed text-slate-500">{t.usernameDesc}</p>
          <div className="flex gap-2">
            <input value={usernameInput} onChange={e=>setUsernameInput(e.target.value)}
              onKeyDown={e=>e.key==="Enter"&&handleSaveUsername()}
              placeholder={t.usernamePlaceholder} maxLength={30}
              className="flex-1 rounded-xl border border-white/10 bg-white/6 px-3.5 py-3 text-sm text-slate-100 outline-none"/>
            <GradientButton onClick={handleSaveUsername} disabled={!usernameInput.trim()||usernameInput.trim()===me.name} className="shrink-0 px-4 py-3 text-[13px]">
              {t.usernameSaveBtn}
            </GradientButton>
          </div>
          {usernameSaved && (
            <div className="mt-2.5 rounded-lg border border-emerald-400/20 bg-emerald-400/8 px-3 py-2.5 text-xs text-emerald-400">
              {t.usernameSaved}
            </div>
          )}
        </Section>

        <div id="settings-frame"><Section title={t.frame}>
          {framesLoading ? (
            <p className="text-xs text-slate-500 text-center py-2">{t.framesLoading}</p>
          ) : (
            <>
              <button onClick={()=>applyFrame(null)}
                className="mb-3 flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition"
                style={{border:!activeFrame?"2px solid rgb(var(--ac-7c3aed))":"2px solid transparent",background:!activeFrame?"rgba(var(--ac-7c3aed),0.1)":"transparent"}}>
                <div style={{width:44,height:44,borderRadius:"50%",background:"rgba(255,255,255,0.05)",
                  border:"2px dashed rgba(255,255,255,0.15)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:20}}>🚫</div>
                <div>
                  <div className="text-xs font-bold text-slate-100">{t.frameNone}</div>
                  <div className="text-[10px] text-slate-500">{t.frameNoneDesc}</div>
                </div>
              </button>
              {["watched","contribution","followers","genre","games","fun"].map(cat => {
                const catAllFrames = allFrames.filter(f=>f.category===cat);
                if(!catAllFrames.length) return null;
                const catLabels = {watched:t.frameCatWatched,contribution:t.frameCatContribution,followers:t.frameCatFollowers,genre:t.frameCatGenre,games:t.frameCatGames,fun:lang==="en"?"Effects & special":"Effets & spéciaux"};
                return (
                  <div key={cat} className="mb-4">
                    <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-600">{catLabels[cat]}</div>
                    <div className="flex flex-wrap gap-x-3 gap-y-2">
                      {catAllFrames.map(frame => {
                        const isUnlocked = unlockedFrames.some(f=>f.id===frame.id);
                        const isActive = activeFrame?.id === frame.id;
                        const sz = 44;
                        return (
                          <button key={frame.id}
                            onClick={()=>isUnlocked && applyFrame(frame)}
                            title={(isUnlocked ? getFrameLabel(frame, lang) : t.frameLocked(getFrameLabel(frame, lang))) + " — " + getFrameDesc(frame, lang)}
                            style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,padding:8,borderRadius:12,
                              cursor:isUnlocked?"pointer":"not-allowed",
                              border:isActive?"2px solid rgb(var(--ac-7c3aed))":"2px solid transparent",
                              background:isActive?"rgba(var(--ac-7c3aed),0.1)":"rgba(255,255,255,0.03)",
                              opacity:isUnlocked?1:0.4,
                              filter:isUnlocked?"none":"grayscale(1)"}}>
                            <div style={{position:"relative",width:sz,height:sz}}>
                              <div style={{width:sz,height:sz,borderRadius:"50%",overflow:"hidden",
                                background:"linear-gradient(135deg,rgb(var(--ac-7c3aed)),rgb(var(--ac-4f46e5)))",display:"flex",alignItems:"center",justifyContent:"center",fontSize:20}}>
                                {currentAvatar ? <img src={currentAvatar} alt="" style={{width:"100%",height:"100%",objectFit:"cover"}}/> : "👤"}
                              </div>
                              <svg style={{position:"absolute",inset:0,width:"100%",height:"100%",overflow:"visible",pointerEvents:"none"}}
                                viewBox={`0 0 ${sz} ${sz}`} dangerouslySetInnerHTML={{__html:getFrameSvg(frame,sz)}}/>
                              {!isUnlocked && (
                                <div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",
                                  fontSize:16,background:"rgba(0,0,0,0.3)",borderRadius:"50%"}}>🔒</div>
                              )}
                            </div>
                            <span style={{fontSize:9,fontWeight:700,color:isUnlocked?frame.color:"rgba(148,163,184,0.5)",textAlign:"center",maxWidth:56,lineHeight:1.2}}>
                              {getFrameLabel(frame, lang)}
                            </span>
                            {!isUnlocked && <span style={{fontSize:8,color:"rgba(148,163,184,0.7)",textAlign:"center",maxWidth:72,lineHeight:1.2}}>{getFrameDesc(frame, lang)}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </Section></div>

        <Section title={t.banner}>
          {me.banner ? (
            <div className="mb-3">
              <div className="relative w-full h-28 rounded-xl overflow-hidden" style={{background:"rgba(255,255,255,0.03)"}}>
                <img src={me.banner} alt="banner" className="w-full h-full object-cover"/>
              </div>
              <button onClick={removeBanner}
                className="mt-2 w-full rounded-xl border border-red-400/20 bg-red-400/6 py-2 text-xs font-bold text-red-400">
                {t.bannerRemove}
              </button>
            </div>
          ) : (
            <div className="mb-3">
              <input ref={bannerRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleBannerUpload} className="hidden"/>
              <button onClick={()=>bannerRef.current?.click()} disabled={bannerUploading}
                className="w-full rounded-xl border-2 border-dashed border-violet-400/40 bg-violet-400/6 py-3.5 text-sm font-bold text-violet-300 disabled:opacity-50">
                {bannerUploading ? t.bannerUploading : t.bannerUpload}
              </button>
              <p className="mt-1.5 text-[10px] text-slate-600 text-center">{t.bannerHint}</p>
            </div>
          )}
          {bannerError && <p className="text-xs text-red-400">{bannerError}</p>}
        </Section>

        <Section title={t.badge}>
          {badgesLoading ? (
            <p className="text-xs text-slate-500 text-center py-2">{t.badgeLoading}</p>
          ) : (
            <>
              <button onClick={()=>applyBadge(null)}
                className="mb-3 flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition"
                style={{border:!activeBadge?"2px solid rgb(var(--ac-7c3aed))":"2px solid transparent",background:!activeBadge?"rgba(var(--ac-7c3aed),0.1)":"transparent"}}>
                <div style={{width:40,height:40,borderRadius:"50%",background:"rgba(255,255,255,0.05)",
                  border:"2px dashed rgba(255,255,255,0.15)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18}}>🚫</div>
                <div>
                  <div className="text-xs font-bold text-slate-100">{t.badgeNone}</div>
                  <div className="text-[10px] text-slate-500">{t.badgeNoneDesc}</div>
                </div>
              </button>
              {["watched","contribution","followers","genre","games","rated"].map(cat => {
                const catBadges = Object.values(BADGES).filter(b=>b.category===cat);
                if(!catBadges.length) return null;
                const catLabels = {watched:t.badgeCatWatched,contribution:t.badgeCatContribution,followers:t.badgeCatFollowers,genre:t.badgeCatGenre,games:t.badgeCatGames,rated:t.badgeCatRated};
                return (
                  <div key={cat} className="mb-4">
                    <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-600">{catLabels[cat]}</div>
                    <div className="flex flex-wrap gap-2">
                      {catBadges.map(badge => {
                        const isUnlocked = unlockedBadges.some(b=>b.id===badge.id);
                        const isActive = activeBadge?.id === badge.id;
                        return (
                          <button key={badge.id}
                            onClick={()=>isUnlocked && applyBadge(badge)}
                            title={isUnlocked ? getBadgeLabel(badge, lang) : t.badgeLocked(getBadgeLabel(badge, lang))}
                            style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,padding:8,borderRadius:12,
                              cursor:isUnlocked?"pointer":"not-allowed",
                              border:isActive?"2px solid rgb(var(--ac-7c3aed))":"2px solid transparent",
                              background:isActive?"rgba(var(--ac-7c3aed),0.1)":"rgba(255,255,255,0.03)",
                              opacity:isUnlocked?1:0.4,
                              filter:isUnlocked?"none":"grayscale(1)"}}>
                            <span style={{fontSize:28, lineHeight:1,
                              filter: isUnlocked ? `drop-shadow(0 0 6px ${badge.color}60)` : "none"}}>
                              {badge.emoji}
                            </span>
                            <span style={{fontSize:9,fontWeight:700,color:isUnlocked?badge.color:"rgba(148,163,184,0.5)",textAlign:"center",maxWidth:56,lineHeight:1.2}}>
                              {getBadgeLabel(badge, lang)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </Section>
        </>}

        {/* ─── CONFIDENTIALITÉ ─── */}
        {category === "privacy" && <>
        <Section title={t.privacyTitle}>
          <p className="mb-3 text-xs leading-relaxed text-slate-500">{t.privacyDesc}</p>
          <div className="flex flex-col gap-2">
            {[
              { id: "everyone", label: t.privacyEveryone, desc: t.privacyEveryoneDesc },
              { id: "friends",  label: t.privacyFriends,  desc: t.privacyFriendsDesc },
              { id: "custom",   label: t.privacyCustom,   desc: t.privacyCustomDesc },
            ].map(opt => {
              const active = visibility === opt.id;
              return (
                <button key={opt.id} onClick={() => setVisibility(opt.id)}
                  className="flex items-center justify-between rounded-xl p-3 text-left transition"
                  style={{ border: active ? "2px solid rgb(var(--ac-7c3aed))" : "2px solid transparent", background: active ? "rgba(var(--ac-7c3aed),0.1)" : "rgba(var(--fg-rgb),0.03)" }}>
                  <div>
                    <div className="text-xs font-bold text-slate-100">{opt.label}</div>
                    <div className="text-[10px] text-slate-500">{opt.desc}</div>
                  </div>
                  {active && <span className="shrink-0 text-violet-400">✓</span>}
                </button>
              );
            })}
          </div>

          {visibility === "custom" && (
            <div className="mt-3 flex flex-col gap-2">
              {visibilityAllowed.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-2">{t.privacyCustomListEmpty}</p>
              ) : (
                visibilityAllowed.map(u => (
                  <div key={u} className="flex items-center justify-between rounded-xl border border-white/7 bg-white/4 px-3 py-2.5">
                    <span className="text-xs font-bold text-slate-200">@{u}</span>
                    <button onClick={() => removeAllowedUser(u)}
                      className="rounded-full border border-white/10 px-3 py-1 text-[11px] font-bold text-slate-300 transition hover:bg-white/5">
                      {t.privacyCustomRemoveBtn}
                    </button>
                  </div>
                ))
              )}
              <button onClick={() => setShowPrivacyPicker(true)}
                className="w-full rounded-xl border-2 border-dashed border-violet-400/40 bg-violet-400/6 py-2.5 text-sm font-bold text-violet-300">
                {t.privacyCustomAddBtn}
              </button>
            </div>
          )}
        </Section>

        <Section title={t.blockedUsers}>
          {!blockedUsers?.size ? (
            <p className="text-xs text-slate-500 text-center py-2">{t.blockedUsersEmpty}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {[...blockedUsers].map(u => (
                <div key={u} className="flex items-center justify-between rounded-xl border border-white/7 bg-white/4 px-3 py-2.5">
                  <span className="text-xs font-bold text-slate-200">@{u}</span>
                  <button onClick={()=>unblockUser(u)}
                    className="rounded-full border border-white/10 px-3 py-1 text-[11px] font-bold text-slate-300 transition hover:bg-white/5">
                    {t.unblockBtn}
                  </button>
                </div>
              ))}
            </div>
          )}
        </Section>
        </>}

        {/* ─── NOTIFICATIONS ─── */}
        {category === "notifications" && <>
        <Section title={t.notificationsTitle}>
          <p className="mb-3 text-xs leading-relaxed text-slate-500">{t.notificationsDesc}</p>
          <div className="flex flex-col gap-2">
            {NOTIF_ROWS.map(r => (
              <ToggleRow key={r.kind} on={!!notifPrefs?.[r.kind]} label={t[r.label]} desc={t[r.desc]}
                onToggle={() => { playSound("click"); setNotifPref(r.kind, !notifPrefs?.[r.kind]); }} />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => { playSound("click"); setAllNotifPrefs(true); }}
              className="rounded-full border border-white/10 px-3 py-1.5 text-[11px] font-bold text-slate-300 transition hover:bg-white/5">{t.notifAllOn}</button>
            <button type="button" onClick={() => { playSound("click"); setAllNotifPrefs(false); }}
              className="rounded-full border border-white/10 px-3 py-1.5 text-[11px] font-bold text-slate-300 transition hover:bg-white/5">{t.notifAllOff}</button>
            <span className="text-[10px] text-slate-600">{t.notifSaved}</span>
          </div>
        </Section>
        {/* Son des notifications et des messages : rangé ici, avec les autres réglages de notification (site et appli de bureau ; l'invité n'a pas cet onglet) */}
        {!guest && (
        <Section title={t.alertSoundTitle}>
          <button onClick={() => { const v = !alertsEnabled; setAlertsEnabled(v); if(v) setTimeout(() => playAlert("notify"), 80); }}
            className="mb-2 flex w-full items-center justify-between rounded-xl border border-white/7 bg-white/4 px-4 py-3.5 text-left transition hover:bg-white/6">
            <div>
              <div className="text-xs font-bold text-slate-100">{alertsEnabled ? t.alertSoundOn : t.alertSoundOff}</div>
              <div className="text-[10px] text-slate-500">{t.alertSoundDesc}</div>
            </div>
            <div className="relative h-6 w-11 shrink-0 rounded-full transition"
              style={{ background: alertsEnabled ? GRADIENT_PRIMARY : "rgba(255,255,255,0.12)" }}>
              <div className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all"
                style={{ left: alertsEnabled ? "22px" : "2px" }} />
            </div>
          </button>
          {alertsEnabled && (
            <div className="mb-3">
              <div className="mb-1.5 flex items-center justify-between">
                <div className="text-[11px] font-bold text-slate-400">{t.alertSoundVolume}</div>
                <div className="text-[11px] font-bold text-violet-300">{Math.round(alertVolume * 100)}%</div>
              </div>
              <input type="range" min="0.1" max="1" step="0.05" value={alertVolume}
                onChange={e => setAlertVolume(Number(e.target.value))}
                onPointerUp={() => playAlert("notify")} onKeyUp={() => playAlert("notify")}
                aria-label={t.alertSoundVolume}
                className="w-full accent-violet-500" />
            </div>
          )}
          {alertsEnabled && (
            <div className="flex gap-2">
              <button onClick={() => playAlert("notify")}
                className="rounded-full border border-white/10 px-3 py-1.5 text-[11px] font-bold text-slate-400 transition hover:bg-white/8">
                🔔 {t.alertSoundTestNotif}
              </button>
              <button onClick={() => playAlert("message")}
                className="rounded-full border border-white/10 px-3 py-1.5 text-[11px] font-bold text-slate-400 transition hover:bg-white/8">
                ✉️ {t.alertSoundTestMsg}
              </button>
            </div>
          )}
        </Section>
        )}
        </>}

        {/* ─── SONS ─── */}
        {category === "sound" && desktop && <>
        <Section title={t.soundTitle}>
          <p className="mb-3 text-xs leading-relaxed text-slate-500">{t.soundDesc}</p>
          {/* Enable / Disable toggle */}
          <button onClick={() => { const v = !soundEnabled; setSoundEnabled(v); if(v) setTimeout(()=>playSound("confirm"),80); }}
            className="flex w-full items-center justify-between rounded-xl border border-white/7 bg-white/4 px-4 py-3.5 text-left transition hover:bg-white/6 mb-3">
            <div>
              <div className="text-xs font-bold text-slate-100">
                {soundEnabled ? t.soundEnabledLabel : t.soundDisabledLabel}
              </div>
              <div className="text-[10px] text-slate-500">
                {soundEnabled ? t.soundEnabledDesc : t.soundDisabledDesc}
              </div>
            </div>
            <div className="relative h-6 w-11 shrink-0 rounded-full transition"
              style={{ background: soundEnabled ? GRADIENT_PRIMARY : "rgba(255,255,255,0.12)" }}>
              <div className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all"
                style={{ left: soundEnabled ? "22px" : "2px" }} />
            </div>
          </button>

          {/* Volume slider */}
          <div className="mb-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[11px] font-bold text-slate-400">{t.soundVolume}</div>
              <div className="text-[11px] font-bold text-violet-300">{Math.round(volume * 100)}%</div>
            </div>
            <input type="range" min="0" max="1" step="0.05" value={volume}
              onChange={e => setVolume(Number(e.target.value))}
              className="w-full accent-violet-500"
              disabled={!soundEnabled}
            />
          </div>

          {/* Sound pack picker */}
          <div>
            <div className="mb-2 text-[11px] font-bold text-slate-400">{t.soundPack}</div>
            <div className="flex flex-col gap-2">
              {packs.map(p => {
                const active = pack === p.id;
                return (
                  <button key={p.id} onClick={() => { setPack(p.id); setTimeout(()=>playSound("tab"),40); }}
                    className="flex items-center justify-between rounded-xl p-3 text-left transition"
                    style={{ border: active ? "2px solid rgb(var(--ac-7c3aed))" : "2px solid transparent", background: active ? "rgba(var(--ac-7c3aed),0.1)" : "rgba(var(--fg-rgb),0.03)", opacity: soundEnabled ? 1 : 0.5 }}
                    disabled={!soundEnabled}>
                    <div>
                      <div className="text-xs font-bold text-slate-100">{p.label[lang] || p.label.en}</div>
                      <div className="text-[10px] text-slate-500">{p.desc[lang] || p.desc.en}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      {active && <span className="text-violet-400">✓</span>}
                      <button onClick={e => { e.stopPropagation(); playSound("confirm"); }}
                        className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] font-bold text-slate-400 hover:bg-white/8 transition"
                        disabled={!soundEnabled}>
                        {t.soundTestBtn}
                      </button>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </Section>
        </>}

        {/* ─── STREAMING (desktop uniquement) ─── */}
        {category === "streaming" && desktop && <>
        <StreamingSettingsDesktop lang={lang} Section={Section} playSound={playSound} />
        </>}

        {/* ─── DONNÉES ─── */}
        {category === "data" && <>
        <Section title={t.importAnilist}>
          <p className="mb-3 text-xs leading-relaxed text-slate-500">
            {t.importAnilistDesc}
          </p>
          <label htmlFor="anilist-username" className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            {t.importAnilistLabel}
          </label>
          <div className="flex gap-2">
            <input id="anilist-username" value={alUsername} onChange={e=>setAlUsername(e.target.value)}
              onKeyDown={e=>e.key==="Enter"&&alUsername.trim()&&handleAniListImport()}
              placeholder={t.importAnilistPlaceholder} disabled={alStatus==="importing"}
              className="flex-1 rounded-xl border-2 border-violet-400/30 bg-white/6 px-3.5 py-3 text-sm text-slate-100 outline-none transition focus:border-violet-400/70 disabled:opacity-50"/>
            <GradientButton onClick={handleAniListImport} disabled={alStatus==="importing"||!alUsername.trim()} className="shrink-0 px-4 py-3 text-[13px]">
              {alStatus==="importing" ? "…" : (alStatus==="done" ? t.importBtnReimport : t.importBtn)}
            </GradientButton>
          </div>
          {alStatus==="done" && alStats && (
            <div className="mt-2.5 rounded-lg border border-emerald-400/20 bg-emerald-400/8 px-3 py-2.5 text-xs text-emerald-400">
              {t.importAnilistSuccess(alStats)}
            </div>
          )}
          {alStatus==="error" && (
            <div className="mt-2.5 rounded-lg border border-red-400/20 bg-red-400/8 px-3 py-2.5 text-xs text-red-400">❌ {alError}</div>
          )}
        </Section>

        <Section title={t.importXml}>
          <p className="mb-3 text-xs leading-relaxed text-slate-500">{t.importXmlDesc}</p>
          <input ref={fileRef} type="file" accept=".xml" onChange={handleXmlImportFixed} className="hidden"/>
          <button onClick={()=>fileRef.current?.click()}
            className="w-full rounded-xl border-2 border-dashed border-indigo-400/40 bg-indigo-400/6 py-3.5 text-sm font-bold text-indigo-300">
            {importStatus==="importing" ? t.importXmlBtnLoading : t.importXmlBtn}
          </button>
          {importStatus==="done" && importStats && (
            <div className="mt-2.5 rounded-lg border border-emerald-400/20 bg-emerald-400/8 px-3 py-2.5 text-xs text-emerald-400">
              {t.importXmlSuccess(importStats)}
            </div>
          )}
          {importStatus==="error" && (
            <div className="mt-2.5 rounded-lg border border-red-400/20 bg-red-400/8 px-3 py-2.5 text-xs text-red-400">❌ {importError}</div>
          )}
        </Section>
        </>}

        {/* ─── INVITÉ ─── */}
        {category === "guest" && <GuestSignInCard text={gt.settingsGuestText} />}

        {/* ─── COMPTE ─── */}
        {category === "account" && <>
        <Section title={t.logoutTitle}>
          {myUsername && <p className="mb-3 text-xs text-slate-500">{t.loggedInAs(myUsername)}</p>}
          <button onClick={logout} className="w-full rounded-xl border border-red-400/30 bg-red-400/6 py-3.5 text-sm font-bold text-red-400">
            {t.logoutBtn}
          </button>
        </Section>

        <Section title={t.deleteAccountTitle}>
          <p className="mb-3 text-xs leading-relaxed text-slate-500">{t.deleteAccountDesc}</p>
          <button onClick={handleDeleteAccount}
            className="w-full rounded-xl border border-red-500/40 bg-red-500/10 py-3.5 text-sm font-bold text-red-400">
            {t.deleteAccountBtn}
          </button>
          {deleteNotice && (
            <div className="mt-2.5 rounded-lg border border-white/10 bg-white/6 px-3 py-2.5 text-xs text-slate-400">
              {t.deleteAccountNotReady}
            </div>
          )}
        </Section>
        </>}

      </div>

      {showPrivacyPicker && (
        <UserPickerModal
          myUsername={myUsername}
          excludeUsernames={visibilityAllowed}
          onSelect={addAllowedUser}
          onClose={() => setShowPrivacyPicker(false)}
        />
      )}
    </div>
  );
}
