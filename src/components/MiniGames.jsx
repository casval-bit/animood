import { useState, useEffect, useRef } from "react";
import { sb } from "../api/supabase.js";
import { useApp } from "../context/useApp.js";
import { MOOD_KEYS } from "../constants/moods.js";
import { useLang } from "../context/useLang.js";
import { MINI_GAMES_I18N } from "../constants/miniGamesI18n.js";
import { awardSoloPoints, awardOpQuizPoints } from "../utils/awardSoloPoints.js";
import { bumpDesktopStat } from "../frames/framesDesktop.js";
import { ANIME_OPENINGS } from "../constants/animeOpenings.js";
import { attachCommunityDifficulty, getUserStats, recordOpQuizAttempt, pickAdaptiveRounds, hashSeed } from "../utils/opquizStats.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getDayIndex() {
  const start = new Date("2026-01-01").getTime();
  return Math.floor((Date.now() - start) / 86400000);
}

function seededRand(seed) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0xffffffff; };
}

function pickAnimeOfDay(pool, dayOffset = 0) {
  const day = getDayIndex() + dayOffset;
  const rand = seededRand(day * 2654435761);
  const idx = Math.floor(rand() * pool.length);
  return pool[idx];
}

// Silent looping WAV used to steal OS "now playing" media-session focus away from the
// YouTube iframe during the blind phase, so the OS volume overlay can't leak the anime title.
let _silentAudioUrl = null;
function getSilentAudioUrl() {
  if (_silentAudioUrl) return _silentAudioUrl;
  const sampleRate = 8000, numSamples = sampleRate;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);
  _silentAudioUrl = URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
  return _silentAudioUrl;
}

const MOOD_META = {
  emotional:{emoji:"💔",label:"Emotional"},
  happy:    {emoji:"✨",label:"Happy"},
  hype:     {emoji:"⚡",label:"Hype"},
  dark:     {emoji:"🩸",label:"Dark"},
  chill:    {emoji:"🌿",label:"Chill"},
  twisted:  {emoji:"🌀",label:"Twisted"},
  in_love:  {emoji:"🌸",label:"In Love"},
  thrills:  {emoji:"🎢",label:"Thrills"},
};

// Color helpers
const GREEN  = "#22c55e";
const ORANGE = "#f97316";
const RED    = "#ef4444";

function CellResult({ label, status, hint }) {
  const bg = status === "correct" ? "rgba(34,197,94,0.15)" : status === "close" ? "rgba(249,115,22,0.15)" : "rgba(239,68,68,0.1)";
  const border = status === "correct" ? GREEN : status === "close" ? ORANGE : RED;
  const color  = status === "correct" ? GREEN : status === "close" ? ORANGE : RED;
  return (
    <div style={{background:bg, border:`1.5px solid ${border}`, borderRadius:8, padding:"4px 8px",
      textAlign:"center", minWidth:60, fontSize:11, fontWeight:700, color, display:"flex",
      flexDirection:"column", alignItems:"center", gap:2}}>
      <span style={{fontSize:9, opacity:0.7, fontWeight:600}}>{label}</span>
      <span>{hint}</span>
    </div>
  );
}

// ─── GAME 1 — Wordle Animé ─────────────────────────────────────────────────
export function WordleGame() {
  const { lang } = useLang();
  const t = (MINI_GAMES_I18N[lang] || MINI_GAMES_I18N.fr).wordle;
  const { myUsername } = useApp();
  const MAX_TRIES = 10;
  const [, setPool]            = useState([]);
  const [target, setTarget]     = useState(null);
  const [targetMoods, setTargetMoods] = useState(null);
  const [query, setQuery]       = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [guesses, setGuesses]   = useState([]);
  const [status, setStatus]     = useState("playing"); // playing | won | lost
  const [loading, setLoading]   = useState(true);
  const timer = useRef(null);

  // Load saved state from localStorage
  useEffect(() => {
    const key = `animood_wordle_${getDayIndex()}`;
    const saved = JSON.parse(localStorage.getItem(key)||"null");
    if(saved) {
      setGuesses(saved.guesses||[]);
      setStatus(saved.status||"playing");
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        // Pool: TV anime with score >= 7 and enough scored_by
        const rows = await sb.query("anime_cache?type=eq.TV&score=gte.7&scored_by=gte.5000&select=mal_id,title,year,studios,genres,source,score,scored_by,image_url&order=scored_by.desc&limit=2000");
        setPool(rows||[]);
        const t = pickAnimeOfDay(rows||[], 0);
        setTarget(t);
        // Fetch moods
        if(t) {
          const moodRow = await sb.query(`mood_pts_v4?mal_id=eq.${t.mal_id}&limit=1`);
          setTargetMoods(moodRow?.[0] || null);
        }
      } catch(e) { console.error(e); }
      setLoading(false);
    })();
  }, []);

  const saveState = (g, s) => {
    const key = `animood_wordle_${getDayIndex()}`;
    localStorage.setItem(key, JSON.stringify({guesses:g, status:s}));
  };

  const search = (q) => {
    setQuery(q);
    clearTimeout(timer.current);
    if(!q.trim()) { setSuggestions([]); return; }
    timer.current = setTimeout(async () => {
      try {
        const rows = await sb.query(`anime_cache?title=ilike.*${encodeURIComponent(q)}*&type=eq.TV&order=score.desc.nullslast&limit=8&select=mal_id,title,year,studios,genres,source,score,scored_by,image_url`);
        setSuggestions(rows||[]);
      } catch { /* ignore */ }
    }, 300);
  };

  const getMoodRank = (moodRow) => {
    if(!moodRow) return [];
    return MOOD_KEYS
      .map(k => ({key:k, val:moodRow[k]||0}))
      .sort((a,b)=>b.val-a.val)
      .map((m,i) => ({...m, rank:i}));
  };

  const evaluateGuess = async (anime) => {
    if(!target) return;
    // Fetch guess moods
    let guessMoods = null;
    try {
      const r = await sb.query(`mood_pts_v4?mal_id=eq.${anime.mal_id}&limit=1`);
      guessMoods = r?.[0] || null;
    } catch { /* ignore */ }

    const tMoodRanks = getMoodRank(targetMoods);
    const gMoodRanks = getMoodRank(guessMoods);

    // Studios
    const tStudios = (target.studios||[]).map(s=>s.name||s);
    const gStudios = (anime.studios||[]).map(s=>s.name||s);
    const studioMatch = gStudios.some(s => tStudios.includes(s)) ? "correct" : "wrong";

    // Genres
    const tGenres = (target.genres||[]).map(g=>g.name||g);
    const gGenres = (anime.genres||[]).map(g=>g.name||g);
    const matchingGenres = gGenres.filter(g => tGenres.includes(g));
    const genreStatus = matchingGenres.length === tGenres.length && gGenres.length === tGenres.length ? "correct"
      : matchingGenres.length > 0 ? "close" : "wrong";

    // Year
    const yearDiff = Math.abs((anime.year||0) - (target.year||0));
    const yearStatus = yearDiff === 0 ? "correct" : yearDiff <= 3 ? "close" : "wrong";
    const yearHint = yearDiff === 0 ? anime.year
      : (anime.year||0) < (target.year||0) ? `${anime.year} ↑` : `${anime.year} ↓`;

    // Score
    const scoreDiff = Math.abs((anime.score||0) - (target.score||0));
    const scoreStatus = scoreDiff === 0 ? "correct" : scoreDiff <= 0.5 ? "close" : "wrong";
    const scoreHint = scoreDiff === 0 ? anime.score?.toFixed(2)
      : (anime.score||0) < (target.score||0) ? `${anime.score?.toFixed(2)} ↑` : `${anime.score?.toFixed(2)} ↓`;

    // Source
    const sourceStatus = anime.source === target.source ? "correct" : "wrong";

    // Moods — compare top mood ranks
    const tTop1 = tMoodRanks[0]?.key;
    const tTop3 = tMoodRanks.slice(0,3).map(m=>m.key);
    const gTop1 = gMoodRanks[0]?.key;
    const gTop3 = gMoodRanks.slice(0,3).map(m=>m.key);
    let moodStatus = "wrong";
    if(gTop1 === tTop1) moodStatus = "correct";
    else if(tTop3.includes(gTop1) || gTop3.includes(tTop1)) moodStatus = "close";
    const moodHint = gMoodRanks[0] ? `${MOOD_META[gMoodRanks[0].key]?.emoji} ${MOOD_META[gMoodRanks[0].key]?.label}` : "?";

    const guess = {
      anime,
      cells: [
        { label:t.colStudio,  status:studioMatch,  hint:gStudios[0]||"?" },
        { label:t.colGenres,  status:genreStatus,  hint:gGenres.slice(0,2).join(", ")||"?" },
        { label:t.colYear,    status:yearStatus,   hint:yearHint },
        { label:t.colScore,   status:scoreStatus,  hint:scoreHint },
        { label:t.colSource,  status:sourceStatus, hint:anime.source||"?" },
        { label:t.colMood,    status:moodStatus,   hint:moodHint },
      ],
      correct: anime.mal_id === target.mal_id,
    };

    const newGuesses = [...guesses, guess];
    setGuesses(newGuesses);
    setQuery(""); setSuggestions([]);

    const newStatus = guess.correct ? "won" : newGuesses.length >= MAX_TRIES ? "lost" : "playing";
    setStatus(newStatus);
    saveState(newGuesses, newStatus);
    if(newStatus === "won") {
      awardSoloPoints(myUsername, "wordle", newGuesses.length, true).catch(()=>{});
    }
    if(newStatus === "lost") bumpDesktopStat(myUsername, "wordle_lost"); // desktop uniquement (cadre « Mot de trop »)
  };

  const tryGuess = async (anime) => {
    if(status !== "playing") return;
    if(guesses.some(g=>g.anime.mal_id===anime.mal_id)) return;
    await evaluateGuess(anime);
  };

  // Partage façon Wordle : une ligne de carrés par essai, sans dévoiler l'animé.
  const [shared, setShared] = useState(false);
  const shareResult = async () => {
    const emoji = { correct:"🟩", close:"🟧", wrong:"🟥" };
    const rows = guesses.map(g => g.cells.map(c => emoji[c.status] || "⬛").join("")).join("\n");
    const text = `${t.shareTitle} #${getDayIndex() + 1} · ${status === "won" ? guesses.length : "X"}/${MAX_TRIES}\n\n${rows}\n\nhttps://animood.me`;
    // Sur mobile : feuille de partage native. Ailleurs (PC, appli de bureau) : presse-papiers.
    if(navigator.share && window.matchMedia?.("(pointer: coarse)").matches) {
      try { await navigator.share({ text }); return; }
      catch(e) { if(e?.name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(text);
      setShared(true); setTimeout(() => setShared(false), 2500);
    } catch(e) { console.error(e); }
  };

  if(loading) return (
    <div style={{padding:32,textAlign:"center",color:"var(--text-3)"}}>
      <div style={{fontSize:32,marginBottom:8}}>🎮</div>
      <p>{t.loading}</p>
    </div>
  );

  return (
    <div style={{padding:20,maxWidth:640,margin:"0 auto"}}>
      <div style={{textAlign:"center",marginBottom:16}}>
        <div style={{fontSize:24,marginBottom:4}}>{t.title}</div>
        <div style={{fontSize:11,color:"var(--text-4)"}}>{t.subtitle(guesses.length, MAX_TRIES)}</div>
      </div>

      {/* Result */}
      {status === "won" && (
        <div style={{textAlign:"center",padding:16,marginBottom:16,background:"rgba(34,197,94,0.1)",
          border:"1px solid rgba(34,197,94,0.3)",borderRadius:12}}>
          <div style={{fontSize:20,marginBottom:4}}>{t.wonTitle}</div>
          <div style={{fontSize:13,color:GREEN,fontWeight:700}}>{target?.title}</div>
          <div style={{fontSize:11,color:"var(--text-4)",marginTop:4}}>{t.wonFoundIn(guesses.length)}</div>
        </div>
      )}
      {status === "lost" && (
        <div style={{textAlign:"center",padding:16,marginBottom:16,background:"rgba(239,68,68,0.1)",
          border:"1px solid rgba(239,68,68,0.3)",borderRadius:12}}>
          <div style={{fontSize:16,marginBottom:4,color:RED}}>{t.lostTitle}</div>
          <div style={{fontSize:13,fontWeight:700,color:"var(--text-1)"}}>{target?.title}</div>
          <div style={{fontSize:11,color:"var(--text-4)",marginTop:4}}>{target?.year} · {(target?.studios||[]).map(s=>s.name||s).join(", ")}</div>
        </div>
      )}
      {status !== "playing" && guesses.length > 0 && (
        <div style={{textAlign:"center",marginTop:-6,marginBottom:16}}>
          <button type="button" onClick={shareResult}
            style={{padding:"9px 18px",borderRadius:999,border:"none",cursor:"pointer",fontSize:12,fontWeight:800,
              color:"#fff",background:shared?GREEN:"linear-gradient(135deg,rgb(var(--ac-7c3aed)),rgb(var(--ac-c026d3)))",
              boxShadow:"0 4px 16px rgba(var(--ac-7c3aed),0.35)"}}>
            {shared ? t.shareCopied : `📤 ${t.share}`}
          </button>
        </div>
      )}

      {/* Search */}
      {status === "playing" && (
        <div style={{position:"relative",marginBottom:16}}>
          <input value={query} onChange={e=>search(e.target.value)}
            placeholder={t.searchPlaceholder}
            style={{width:"100%",boxSizing:"border-box",padding:"10px 14px",borderRadius:12,
              background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",
              color:"var(--text-1)",fontSize:13,outline:"none"}}/>
          {suggestions.length > 0 && (
            <div style={{position:"absolute",top:"calc(100%+4px)",left:0,right:0,zIndex:50,
              background:"rgb(var(--ac-161226))",border:"1px solid rgba(255,255,255,0.1)",borderRadius:12,
              boxShadow:"0 8px 32px rgba(0,0,0,0.5)",maxHeight:240,overflowY:"auto"}}>
              {suggestions.map(a=>(
                <button key={a.mal_id} onClick={()=>tryGuess(a)}
                  disabled={guesses.some(g=>g.anime.mal_id===a.mal_id)}
                  style={{display:"flex",alignItems:"center",gap:10,width:"100%",padding:"8px 12px",
                    background:"none",border:"none",cursor:"pointer",textAlign:"left",
                    opacity:guesses.some(g=>g.anime.mal_id===a.mal_id)?0.4:1}}
                  onMouseEnter={e=>e.currentTarget.style.background="rgba(255,255,255,0.05)"}
                  onMouseLeave={e=>e.currentTarget.style.background="none"}>
                  <img src={a.image_url} alt="" style={{width:28,height:40,objectFit:"cover",borderRadius:4,flexShrink:0}}
                    onError={e=>{e.target.style.display="none";}}/>
                  <div>
                    <div style={{fontSize:12,fontWeight:700,color:"var(--text-1)"}}>{a.title}</div>
                    <div style={{fontSize:10,color:"var(--text-4)"}}>{a.year} · {(a.studios||[]).map(s=>s.name||s).join(", ")}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Column headers */}
      {guesses.length > 0 && (
        <div style={{display:"flex",gap:4,marginBottom:6,paddingLeft:144}}>
          {[t.colStudio,t.colGenres,t.colYear,t.colScore,t.colSource,t.colMood].map(h=>(
            <div key={h} style={{fontSize:8,color:"var(--text-4)",fontWeight:700,minWidth:60,textAlign:"center"}}>{h}</div>
          ))}
        </div>
      )}

      {/* Guesses */}
      <div style={{display:"flex",flexDirection:"column",gap:6}}>
        {guesses.map((g,i)=>(
          <div key={i} style={{display:"flex",alignItems:"center",gap:6}}>
            {/* Anime info */}
            <div style={{display:"flex",alignItems:"center",gap:8,width:140,flexShrink:0}}>
              <img src={g.anime.image_url} alt="" style={{width:28,height:40,objectFit:"cover",borderRadius:4,flexShrink:0}}
                onError={e=>{e.target.style.display="none";}}/>
              <div style={{fontSize:10,fontWeight:700,color:"var(--text-2)",lineHeight:1.3,overflow:"hidden"}}>
                <div style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:100}}>{g.anime.title}</div>
              </div>
            </div>
            {/* Cells */}
            {g.cells.map((cell,j)=>(
              <CellResult key={j} label={cell.label} status={cell.status} hint={cell.hint}/>
            ))}
            {g.correct && <span style={{fontSize:16}}>✅</span>}
          </div>
        ))}
      </div>

      {/* Empty slots */}
      {status === "playing" && Array.from({length: MAX_TRIES - guesses.length}).map((_,i)=>(
        <div key={i} style={{height:48,borderRadius:8,background:"rgba(255,255,255,0.02)",
          border:"1px dashed rgba(255,255,255,0.05)",marginTop:6}}/>
      ))}
    </div>
  );
}

// ─── GAME 2 — Poster Pixelisé ─────────────────────────────────────────────
const PIXEL_LEVELS = [32, 24, 16, 12, 8, 6, 4, 2]; // pixel size at each step (big=pixelated)

function PixelatedImage({ src, pixelSize }) {
  const canvasRef = useRef(null);
  const imgRef = useRef(null);

  useEffect(() => {
    if(!src) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imgRef.current = img;
      render();
    };
    img.src = src;
  }, [src]);

  useEffect(() => { render(); }, [pixelSize]);

  const render = () => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if(!canvas || !img) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width, H = canvas.height;
    const ps = pixelSize;
    // Draw small then scale up = pixelated effect
    ctx.imageSmoothingEnabled = false;
    const sw = Math.ceil(W/ps), sh = Math.ceil(H/ps);
    const off = document.createElement("canvas");
    off.width = sw; off.height = sh;
    const octx = off.getContext("2d");
    octx.drawImage(img, 0, 0, sw, sh);
    ctx.clearRect(0,0,W,H);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, W, H);
  };

  return <canvas ref={canvasRef} width={280} height={400}
    style={{borderRadius:12,display:"block",margin:"0 auto",maxWidth:"100%"}}/>;
}

export function PosterGame() {
  const { lang } = useLang();
  const t = (MINI_GAMES_I18N[lang] || MINI_GAMES_I18N.fr).poster;
  const { myUsername } = useApp();
  const MAX_TRIES = 8;
  const [, setPool]          = useState([]);
  const [target, setTarget]   = useState(null);
  const [query, setQuery]     = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [guesses, setGuesses] = useState([]);
  const [status, setStatus]   = useState("playing");
  const [loading, setLoading] = useState(true);
  const timer = useRef(null);
  const step = Math.min(guesses.length, PIXEL_LEVELS.length - 1);
  const pixelSize = PIXEL_LEVELS[step];

  useEffect(() => {
    const key = `animood_poster_${getDayIndex()}`;
    const saved = JSON.parse(localStorage.getItem(key)||"null");
    if(saved) { setGuesses(saved.guesses||[]); setStatus(saved.status||"playing"); }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const rows = await sb.query("anime_cache?type=eq.TV&score=gte.7.5&scored_by=gte.10000&select=mal_id,title,year,studios,image_url&order=scored_by.desc&limit=2000");
        setPool(rows||[]);
        // Game 2 uses dayOffset=1 so it's a different anime than game 1
        setTarget(pickAnimeOfDay(rows||[], 1));
      } catch { /* ignore */ }
      setLoading(false);
    })();
  }, []);

  const saveState = (g,s) => {
    localStorage.setItem(`animood_poster_${getDayIndex()}`, JSON.stringify({guesses:g,status:s}));
  };

  const search = (q) => {
    setQuery(q);
    clearTimeout(timer.current);
    if(!q.trim()) { setSuggestions([]); return; }
    timer.current = setTimeout(async () => {
      try {
        const rows = await sb.query(`anime_cache?title=ilike.*${encodeURIComponent(q)}*&type=eq.TV&order=score.desc.nullslast&limit=8&select=mal_id,title,year,studios,image_url`);
        setSuggestions(rows||[]);
      } catch { /* ignore */ }
    }, 300);
  };

  const tryGuess = async (anime) => {
    if(status !== "playing") return;
    if(guesses.some(g=>g.mal_id===anime.mal_id)) return;
    const correct = anime.mal_id === target?.mal_id;
    const newGuesses = [...guesses, {...anime, correct}];
    setGuesses(newGuesses);
    setQuery(""); setSuggestions([]);
    const newStatus = correct ? "won" : newGuesses.length >= MAX_TRIES ? "lost" : "playing";
    setStatus(newStatus);
    saveState(newGuesses, newStatus);
    if(newStatus === "won") {
      awardSoloPoints(myUsername, "poster", newGuesses.length, true).catch(()=>{});
    }
    if(newStatus === "lost") bumpDesktopStat(myUsername, "poster_lost"); // desktop uniquement (cadre « Poster nul »)
  };

  if(loading) return (
    <div style={{padding:32,textAlign:"center",color:"var(--text-3)"}}>
      <div style={{fontSize:32,marginBottom:8}}>🖼</div><p>{t.loading}</p>
    </div>
  );

  return (
    <div style={{padding:20,maxWidth:500,margin:"0 auto"}}>
      <div style={{textAlign:"center",marginBottom:16}}>
        <div style={{fontSize:24,marginBottom:4}}>{t.title}</div>
        <div style={{fontSize:11,color:"var(--text-4)"}}>
          {status==="playing"
            ? t.statusPlaying(guesses.length+1, MAX_TRIES, pixelSize)
            : status==="won" ? t.statusWon : t.statusLost}
        </div>
      </div>

      {/* Pixelated poster */}
      <div style={{marginBottom:16,position:"relative"}}>
        {target?.image_url && (
          <PixelatedImage
            src={target.image_url}
            pixelSize={status==="playing" ? pixelSize : 1}
          />
        )}
        {/* Pixel level indicator */}
        <div style={{display:"flex",gap:3,justifyContent:"center",marginTop:8}}>
          {PIXEL_LEVELS.map((_, i) => (
            <div key={i} style={{width:20,height:4,borderRadius:2,
              background: i < guesses.length ? (guesses[i]?.correct ? GREEN : RED)
                : i === guesses.length ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.1)"}}/>
          ))}
        </div>
      </div>

      {/* Result */}
      {status !== "playing" && (
        <div style={{textAlign:"center",padding:12,marginBottom:12,borderRadius:12,
          background:status==="won"?"rgba(34,197,94,0.1)":"rgba(239,68,68,0.1)",
          border:`1px solid ${status==="won"?"rgba(34,197,94,0.3)":"rgba(239,68,68,0.3)"}`}}>
          <div style={{fontSize:13,fontWeight:800,color:"var(--text-1)"}}>{target?.title}</div>
          <div style={{fontSize:11,color:"var(--text-4)",marginTop:4}}>
            {target?.year} · {(target?.studios||[]).map(s=>s.name||s).join(", ")}
          </div>
        </div>
      )}

      {/* Search */}
      {status === "playing" && (
        <div style={{position:"relative",marginBottom:12}}>
          <input value={query} onChange={e=>search(e.target.value)}
            placeholder={t.searchPlaceholder}
            style={{width:"100%",boxSizing:"border-box",padding:"10px 14px",borderRadius:12,
              background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",
              color:"var(--text-1)",fontSize:13,outline:"none"}}/>
          {suggestions.length > 0 && (
            <div style={{position:"absolute",top:"calc(100%+4px)",left:0,right:0,zIndex:50,
              background:"rgb(var(--ac-161226))",border:"1px solid rgba(255,255,255,0.1)",borderRadius:12,
              boxShadow:"0 8px 32px rgba(0,0,0,0.5)",maxHeight:200,overflowY:"auto"}}>
              {suggestions.map(a=>(
                <button key={a.mal_id} onClick={()=>tryGuess(a)}
                  disabled={guesses.some(g=>g.mal_id===a.mal_id)}
                  style={{display:"flex",alignItems:"center",gap:10,width:"100%",padding:"8px 12px",
                    background:"none",border:"none",cursor:"pointer",textAlign:"left",
                    opacity:guesses.some(g=>g.mal_id===a.mal_id)?0.4:1}}
                  onMouseEnter={e=>e.currentTarget.style.background="rgba(255,255,255,0.05)"}
                  onMouseLeave={e=>e.currentTarget.style.background="none"}>
                  <img src={a.image_url} alt="" style={{width:28,height:40,objectFit:"cover",borderRadius:4}}
                    onError={e=>{e.target.style.display="none";}}/>
                  <div>
                    <div style={{fontSize:12,fontWeight:700,color:"var(--text-1)"}}>{a.title}</div>
                    <div style={{fontSize:10,color:"var(--text-4)"}}>{a.year}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Guesses history */}
      <div style={{display:"flex",flexDirection:"column",gap:4}}>
        {guesses.map((g,i)=>(
          <div key={i} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 10px",
            borderRadius:8,background:g.correct?"rgba(34,197,94,0.08)":"rgba(239,68,68,0.06)",
            border:`1px solid ${g.correct?"rgba(34,197,94,0.2)":"rgba(239,68,68,0.15)"}`}}>
            <span style={{fontSize:12}}>{g.correct?"✅":"❌"}</span>
            <img src={g.image_url} alt="" style={{width:20,height:28,objectFit:"cover",borderRadius:3}}
              onError={e=>{e.target.style.display="none";}}/>
            <span style={{fontSize:11,fontWeight:700,color:"var(--text-2)"}}>{g.title}</span>
            <span style={{fontSize:10,color:"var(--text-4)",marginLeft:"auto"}}>{g.year}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── GAME 3 — Quiz OP ──────────────────────────────────────────────────────
const OPQUIZ_TOTAL = 5;
const DIFF_COLOR = { easy: GREEN, medium: ORANGE, hard: RED };

// Curated (youtubeId) entries always count toward the pool so the game never
// runs dry — the Supabase opquiz_pool table (filled by
// scripts/sync_opquiz_pool.mjs, resolved via AnimeThemes) adds on top of that.
// The whole pool (every difficulty) is loaded and re-bucketed by
// attachCommunityDifficulty before filtering to the tier the player picked, so
// an opening the community keeps missing can graduate from "easy" to "hard"
// (and vice versa) instead of staying pinned to its hand-picked tag forever —
// see src/utils/opquizStats.js.
async function loadFullOpeningsPool() {
  const curated = ANIME_OPENINGS
    .map(o => ({ mal_id: o.mal_id, title: o.title, difficulty: o.difficulty, youtubeId: o.youtubeId }));

  let fromDb = [];
  try {
    const rows = await sb.query(`opquiz_pool?select=mal_id,title,difficulty,audio_url,video_url&limit=1000`);
    fromDb = (rows||[]).map(r => ({ mal_id: r.mal_id, title: r.title, difficulty: r.difficulty, audioUrl: r.audio_url, videoUrl: r.video_url }));
  } catch { /* Supabase pool unavailable — curated list still covers us */ }

  const byId = new Map();
  curated.forEach(o => byId.set(o.mal_id, o));
  fromDb.forEach(o => byId.set(o.mal_id, o));
  return [...byId.values()];
}

async function loadOpeningsPool(difficulty) {
  const full = await loadFullOpeningsPool();
  const withStats = await attachCommunityDifficulty(full);
  return withStats.filter(o => (o.communityDifficulty || o.difficulty) === difficulty);
}

export function OpQuizGame() {
  const { lang } = useLang();
  const t = (MINI_GAMES_I18N[lang] || MINI_GAMES_I18N.fr).opquiz;
  const { myUsername } = useApp();
  const TOTAL = OPQUIZ_TOTAL;

  const [difficulty, setDifficulty] = useState(null);
  const [poolLoading, setPoolLoading] = useState(false);
  const [rounds, setRounds]     = useState(null);
  const [roundIdx, setRoundIdx] = useState(0);
  const [results, setResults]   = useState([]);
  const [revealed, setRevealed] = useState(null); // {correct, targetImage}
  const [playing, setPlaying]   = useState(false);
  const [query, setQuery]       = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [done, setDone]         = useState(false);
  const [awardedPts, setAwardedPts] = useState(null);
  const [userStats, setUserStats] = useState(new Map()); // mal_id -> {attempts, correct}, this player's history for the current pool
  const [progress, setProgress] = useState(null); // {recognized, total} for the current pool
  const timer = useRef(null);
  const awardedRef = useRef(false);
  const guardAudioRef = useRef(null);
  const openingAudioRef = useRef(null);
  const roundStartRef = useRef(null);

  // Claim the OS media-session focus with fake metadata while the blind phase is active,
  // so pressing volume keys / the speaker icon shows "???" instead of the real anime title.
  useEffect(() => {
    const audio = guardAudioRef.current;
    const hasMediaSession = typeof navigator !== "undefined" && "mediaSession" in navigator;
    if (playing && !revealed) {
      if (audio) { audio.volume = 0.01; audio.play().catch(() => {}); }
      if (hasMediaSession) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: "???", artist: t.title || "AniMood" });
        navigator.mediaSession.setActionHandler("play", () => {});
        navigator.mediaSession.setActionHandler("pause", () => {});
      }
    } else {
      audio?.pause();
      if (hasMediaSession) navigator.mediaSession.metadata = null;
    }
  }, [playing, revealed]);

  useEffect(() => () => {
    guardAudioRef.current?.pause();
    openingAudioRef.current?.pause();
    if (typeof navigator !== "undefined" && "mediaSession" in navigator) navigator.mediaSession.metadata = null;
  }, []);

  // AnimeThemes-sourced rounds play through a real <audio> element (see player
  // below) — kick it off explicitly rather than relying on autoPlay, and reset
  // it to the start of the clip each time a new round begins.
  useEffect(() => {
    const current = rounds ? rounds[roundIdx] : null;
    const el = openingAudioRef.current;
    if(playing && current?.audioUrl && el) {
      el.currentTime = 0;
      el.play().catch(() => {});
    }
  }, [playing, rounds, roundIdx]);

  useEffect(() => {
    const key = `animood_opquiz_${getDayIndex()}`;
    const saved = JSON.parse(localStorage.getItem(key)||"null");
    if(saved && saved.difficulty && saved.rounds?.length) {
      setDifficulty(saved.difficulty);
      setRounds(saved.rounds);
      setResults(saved.results||[]);
      setRoundIdx(saved.roundIdx||0);
      setDone(saved.done||false);
      setAwardedPts(saved.awardedPts ?? null);
      awardedRef.current = !!saved.done;
      // Re-derive this player's stats + pool-wide progress after a reload, so the
      // "seen before" reveal copy and the finish-screen progress line still work.
      loadOpeningsPool(saved.difficulty).then(async pool => {
        const stats = await getUserStats(myUsername, pool.map(o => o.mal_id));
        setUserStats(stats);
        setProgress({ recognized: pool.filter(o => (stats.get(o.mal_id)?.correct||0) > 0).length, total: pool.length });
      }).catch(()=>{});
    }
  }, []);

  const saveState = (r, idx, isDone, pts, diff = difficulty, rnds = rounds) => {
    localStorage.setItem(`animood_opquiz_${getDayIndex()}`, JSON.stringify({
      results: r, roundIdx: idx, done: isDone, awardedPts: pts, difficulty: diff, rounds: rnds,
    }));
  };

  const startDifficulty = async (diff) => {
    setPoolLoading(true);
    const pool = await loadOpeningsPool(diff);
    const stats = await getUserStats(myUsername, pool.map(o => o.mal_id));
    setUserStats(stats);
    setProgress({ recognized: pool.filter(o => (stats.get(o.mal_id)?.correct||0) > 0).length, total: pool.length });
    const seed = getDayIndex() * 2654435761 + hashSeed(myUsername || "anon") * 97;
    const picked = pickAdaptiveRounds(pool, stats, seed, OPQUIZ_TOTAL);
    setDifficulty(diff);
    setRounds(picked);
    setPoolLoading(false);
    saveState([], 0, false, null, diff, picked);
  };

  const current = rounds ? rounds[roundIdx] : null;

  const search = (q) => {
    setQuery(q);
    clearTimeout(timer.current);
    if(!q.trim()) { setSuggestions([]); return; }
    timer.current = setTimeout(async () => {
      try {
        const enc = encodeURIComponent(q);
        const rows = await sb.query(`anime_cache?or=(title.ilike.*${enc}*,title_en.ilike.*${enc}*)&order=score.desc.nullslast&limit=8&select=mal_id,title,title_en,year,image_url`);
        setSuggestions(rows||[]);
      } catch { /* ignore */ }
    }, 300);
  };

  const submitGuess = async (anime) => {
    if(revealed) return;
    const correct = anime.mal_id === current.mal_id;
    const responseMs = roundStartRef.current ? Date.now() - roundStartRef.current : 0;
    const prior = userStats.get(current.mal_id);
    const seenBefore = prior?.attempts || 0;
    const priorRate = seenBefore > 0 ? Math.round((prior.correct / prior.attempts) * 100) : null;
    let targetImage = null;
    try {
      const rows = await sb.query(`anime_cache?mal_id=eq.${current.mal_id}&select=image_url&limit=1`);
      targetImage = rows?.[0]?.image_url || null;
    } catch { /* ignore */ }
    setRevealed({ correct, targetImage, seenBefore, priorRate });
    setQuery(""); setSuggestions([]);
    const newResults = [...results, { correct }];
    setResults(newResults);
    saveState(newResults, roundIdx, false, null);
    setUserStats(prev => {
      const next = new Map(prev);
      next.set(current.mal_id, { attempts: seenBefore + 1, correct: (prior?.correct || 0) + (correct ? 1 : 0) });
      return next;
    });
    recordOpQuizAttempt(myUsername, current.mal_id, correct, responseMs).catch(()=>{});
  };

  const nextRound = () => {
    const nextIdx = roundIdx + 1;
    setRevealed(null);
    setPlaying(false);
    if(nextIdx >= TOTAL) {
      setDone(true);
      if(!awardedRef.current) {
        awardedRef.current = true;
        const score = results.filter(r=>r.correct).length;
        awardOpQuizPoints(myUsername, score).then(pts => {
          setAwardedPts(pts);
          saveState(results, nextIdx, true, pts);
        });
      }
    } else {
      setRoundIdx(nextIdx);
      saveState(results, nextIdx, false, null);
    }
  };

  if(difficulty === null) {
    return (
      <div style={{padding:32,textAlign:"center",maxWidth:400,margin:"0 auto"}}>
        <div style={{fontSize:22,marginBottom:4}}>{t.title}</div>
        <div style={{fontSize:13,color:"var(--text-4)",marginBottom:20}}>{t.chooseDifficulty}</div>
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          {["easy","medium","hard"].map(diff => (
            <button key={diff} onClick={()=>startDifficulty(diff)}
              style={{padding:"14px 16px",borderRadius:14,cursor:"pointer",textAlign:"left",
                background:`${DIFF_COLOR[diff]}18`,border:`1px solid ${DIFF_COLOR[diff]}55`}}>
              <div style={{fontSize:15,fontWeight:800,color:DIFF_COLOR[diff]}}>{t.difficulty[diff]}</div>
              <div style={{fontSize:11,color:"var(--text-4)"}}>{t.difficultyHint[diff]}</div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if(poolLoading || !rounds) {
    return <div style={{padding:32,textAlign:"center",color:"var(--text-4)"}}>{t.loading}</div>;
  }

  if(done) {
    const score = results.filter(r=>r.correct).length;
    return (
      <div style={{padding:32,textAlign:"center",maxWidth:400,margin:"0 auto"}}>
        <div style={{fontSize:28,marginBottom:8}}>{t.finishTitle}</div>
        <div style={{fontSize:16,fontWeight:700,color:"var(--text-1)",marginBottom:6}}>{t.finishScore(score, TOTAL)}</div>
        {awardedPts != null && <div style={{fontSize:13,color:GREEN,fontWeight:700,marginBottom:12}}>{t.finishPoints(awardedPts)}</div>}
        {progress && <div style={{fontSize:11,color:"var(--text-3)",marginBottom:8}}>{t.progress(progress.recognized, progress.total)}</div>}
        <div style={{fontSize:11,color:"var(--text-4)"}}>{t.comeBackTomorrow}</div>
      </div>
    );
  }

  return (
    <div style={{padding:20,maxWidth:520,margin:"0 auto"}}>
      <audio ref={guardAudioRef} src={getSilentAudioUrl()} loop style={{display:"none"}} />
      <div style={{textAlign:"center",marginBottom:12}}>
        <div style={{fontSize:22,marginBottom:4}}>{t.title}</div>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,fontSize:11,color:"var(--text-4)"}}>
          <span>{t.round(roundIdx+1, TOTAL)}</span>
          <span style={{padding:"2px 8px",borderRadius:20,fontWeight:700,fontSize:10,
            color:DIFF_COLOR[current.difficulty],
            background:`${DIFF_COLOR[current.difficulty]}22`,
            border:`1px solid ${DIFF_COLOR[current.difficulty]}55`}}>
            {t.difficulty[current.difficulty]}
          </span>
        </div>
      </div>

      {/* Player — video/audio stays hidden behind an opaque cover while guessing, and only reveals once the round is answered */}
      <div style={{position:"relative",width:"100%",aspectRatio:"16/9",borderRadius:12,overflow:"hidden",
        background:"rgb(var(--ac-0a0a12))",marginBottom:16,display:"flex",alignItems:"center",justifyContent:"center"}}>
        {playing ? (
          current.audioUrl ? (
            <>
              <span style={{fontSize:40,opacity:0.5}}>🎵</span>
              <audio ref={openingAudioRef} key={current.audioUrl} src={current.audioUrl}
                controls={!!revealed}
                style={{position:"absolute",bottom:10,left:10,right:10,height:32,
                  opacity:revealed?1:0,pointerEvents:revealed?"auto":"none"}}
              />
            </>
          ) : (
            <iframe
              key={current.youtubeId}
              src={`https://www.youtube.com/embed/${current.youtubeId}?autoplay=1&start=3&rel=0&modestbranding=1&controls=0&disablekb=1`}
              title="opening"
              allow="autoplay; encrypted-media"
              tabIndex={revealed ? 0 : -1}
              style={{width:"100%",height:"100%",border:"none",
                pointerEvents:revealed?"auto":"none"}}
            />
          )
        ) : (
          <button onClick={()=>{ setPlaying(true); roundStartRef.current = Date.now(); }}
            style={{background:"rgba(var(--ac-7c3aed),0.15)",border:"2px solid rgba(var(--ac-7c3aed),0.4)",
              borderRadius:"50%",width:64,height:64,cursor:"pointer",fontSize:24,color:"rgb(var(--ac-c084fc))"}}>
            ▶
          </button>
        )}
        {playing && !revealed && (
          <div style={{position:"absolute",inset:0,zIndex:2,background:"rgb(var(--ac-0a0a12))",display:"flex",flexDirection:"column",
            alignItems:"center",justifyContent:"center",gap:8,pointerEvents:"none"}}>
            <span style={{fontSize:32}}>🎧</span>
            <span style={{fontSize:12,color:"var(--text-4)",fontWeight:700}}>{t.listening}</span>
          </div>
        )}
      </div>

      {/* Reveal */}
      {revealed && (
        <div style={{textAlign:"center",padding:12,marginBottom:12,borderRadius:12,
          background:revealed.correct?"rgba(34,197,94,0.1)":"rgba(239,68,68,0.1)",
          border:`1px solid ${revealed.correct?"rgba(34,197,94,0.3)":"rgba(239,68,68,0.3)"}`,
          display:"flex",alignItems:"center",gap:10}}>
          {revealed.targetImage && (
            <img src={revealed.targetImage} alt="" style={{width:36,height:52,objectFit:"cover",borderRadius:6}}
              onError={e=>{e.target.style.display="none";}}/>
          )}
          <div style={{textAlign:"left"}}>
            <div style={{fontSize:13,fontWeight:800,color:revealed.correct?GREEN:RED}}>
              {revealed.correct ? t.correct : t.wrong(current.title)}
            </div>
            <div style={{fontSize:10,color:"var(--text-4)",marginTop:2}}>
              {revealed.seenBefore > 0 ? t.seenBefore(revealed.seenBefore, revealed.priorRate) : t.neverSeen}
            </div>
          </div>
        </div>
      )}

      {/* Search / guess */}
      {!revealed && (
        <div style={{position:"relative",marginBottom:12}}>
          <input value={query} onChange={e=>search(e.target.value)}
            placeholder={t.searchPlaceholder}
            style={{width:"100%",boxSizing:"border-box",padding:"10px 14px",borderRadius:12,
              background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.1)",
              color:"var(--text-1)",fontSize:13,outline:"none"}}/>
          {suggestions.length > 0 && (
            <div style={{position:"absolute",top:"calc(100%+4px)",left:0,right:0,zIndex:50,
              background:"rgb(var(--ac-161226))",border:"1px solid rgba(255,255,255,0.1)",borderRadius:12,
              boxShadow:"0 8px 32px rgba(0,0,0,0.5)",maxHeight:240,overflowY:"auto"}}>
              {suggestions.map(a=>(
                <button key={a.mal_id} onClick={()=>submitGuess(a)}
                  style={{display:"flex",alignItems:"center",gap:10,width:"100%",padding:"8px 12px",
                    background:"none",border:"none",cursor:"pointer",textAlign:"left"}}
                  onMouseEnter={e=>e.currentTarget.style.background="rgba(255,255,255,0.05)"}
                  onMouseLeave={e=>e.currentTarget.style.background="none"}>
                  <img src={a.image_url} alt="" style={{width:28,height:40,objectFit:"cover",borderRadius:4,flexShrink:0}}
                    onError={e=>{e.target.style.display="none";}}/>
                  <div>
                    <div style={{fontSize:12,fontWeight:700,color:"var(--text-1)"}}>{a.title_en || a.title}</div>
                    <div style={{fontSize:10,color:"var(--text-4)"}}>{a.year}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {revealed && (
        <button onClick={nextRound}
          style={{width:"100%",padding:"10px 0",borderRadius:12,border:"none",cursor:"pointer",
            background:"linear-gradient(135deg,rgb(var(--ac-7c3aed)),rgb(var(--ac-c026d3)))",color:"#fff",fontWeight:800,fontSize:13}}>
          {t.next}
        </button>
      )}
    </div>
  );
}
