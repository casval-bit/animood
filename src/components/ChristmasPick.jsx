import { useEffect, useState } from "react";
import { sb } from "../api/supabase.js";
import { supabaseRowToAnime } from "../api/jikan.js";
import { useSound } from "../context/SoundContext.jsx";
import { GLASS, GLASS_STYLE } from "../constants/theme.js";
import { thumbUrl } from "../utils/posterImage.js";
import { CHRISTMAS_PICKS, CHRISTMAS_I18N, isChristmasSeason } from "../constants/christmasI18n.js";

const COLS = "mal_id,title,title_en,score,year,episodes,duration,type,status,image_url,large_image,genres,themes,studios";
const RED = "#E11D48", GREEN = "#22C55E";

// ─── « LE CADEAU DU PÈRE NOËL » ──────────────────────────────────────────────
// Encart de saison en haut du Moodboard (29 nov. → 6 janv.) : un clic tire au sort un animé de Noël.
// Si la base ne répond pas, l'encart ne s'affiche pas (rien ne casse sur la page).
export function ChristmasPick({ lang, onOpenDetail }) {
  const t = CHRISTMAS_I18N[lang] || CHRISTMAS_I18N.fr;
  const { playSound } = useSound();
  const [season] = useState(() => isChristmasSeason());
  const [animes, setAnimes] = useState([]);
  const [gift, setGift] = useState(null);

  useEffect(() => {
    if (!season) return;
    let alive = true;
    sb.query(`anime_cache?select=${COLS}&mal_id=in.(${CHRISTMAS_PICKS.map(p => p.mal_id).join(",")})`)
      .then(rows => {
        if (!alive || !Array.isArray(rows)) return;
        const byId = Object.fromEntries(rows.map(r => [r.mal_id, r]));
        // garde l'ordre de la sélection et ignore un titre absent de la base
        setAnimes(CHRISTMAS_PICKS.filter(p => byId[p.mal_id]).map(p => ({ ...supabaseRowToAnime(byId[p.mal_id]), title_en: byId[p.mal_id].title_en, why: p.why })));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [season]);

  if (!season || animes.length === 0) return null;

  const openGift = () => {
    playSound("click");
    const pool = animes.filter(a => a.mal_id !== gift?.mal_id);
    setGift(pool[Math.floor(Math.random() * pool.length)]);
  };
  const title = (a) => (lang === "en" && a.title_en) || a.title;
  const img = thumbUrl;                       // 96 à 112 px de large : le format moyen suffit

  return (
    <div className={`relative mb-8 overflow-hidden p-5 animate-slide-up sm:p-6 ${GLASS}`}
      style={{ ...GLASS_STYLE, borderColor: `${RED}40`, backgroundImage: `radial-gradient(circle at 0% 0%, ${RED}26, transparent 45%), radial-gradient(circle at 100% 100%, ${GREEN}1f, transparent 45%)` }}>
      {/* Flocons (décor) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} className="xmas-snow absolute top-0 rounded-full bg-white/70"
            style={{ left: `${(i * 37) % 100}%`, width: 3 + (i % 3), height: 3 + (i % 3), animationDuration: `${7 + (i % 5) * 1.6}s`, animationDelay: `${-(i * 1.3)}s` }} />
        ))}
      </div>

      <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:gap-8">
        <div className="md:max-w-sm">
          <p className="mb-1 text-[11px] font-black uppercase tracking-[0.18em]" style={{ color: RED }}>{t.kicker}</p>
          <h2 className="text-2xl font-black tracking-tight text-slate-100">🎅 {t.title}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{t.text}</p>
          <button onClick={openGift}
            className="mt-4 rounded-full px-5 py-2.5 text-sm font-extrabold text-white transition hover:-translate-y-0.5"
            style={{ background: `linear-gradient(135deg, ${RED}, #BE123C)`, boxShadow: `0 8px 22px ${RED}55` }}>
            {gift ? `🎁 ${t.another}` : t.open}
          </button>
        </div>

        {gift ? (
          // key = cadeau : relance l'animation à chaque nouveau tirage
          <div key={gift.mal_id} className="flex flex-1 items-center gap-4 animate-mood-pop">
            <button onClick={() => onOpenDetail(gift)} className="w-24 shrink-0 sm:w-28">
              <img src={img(gift)} alt={title(gift)} className="aspect-[2/3] w-full rounded-xl object-cover ring-2"
                style={{ "--tw-ring-color": `${GREEN}99`, boxShadow: `0 12px 30px ${GREEN}40` }} />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-wider" style={{ color: GREEN }}>{t.yourGift}</p>
              <p className="mt-0.5 text-lg font-black leading-tight text-slate-100">{title(gift)}</p>
              <p className="mt-1 text-xs text-slate-500">{[gift.type, gift.year, gift.episodes && `${gift.episodes} ep.`].filter(Boolean).join(" · ")}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{gift.why[lang] || gift.why.fr}</p>
              <button onClick={() => onOpenDetail(gift)} className="mt-2 text-sm font-bold transition hover:translate-x-1" style={{ color: GREEN }}>{t.seeSheet}</button>
            </div>
          </div>
        ) : (
          // Avant ouverture : 8 affiches sur une ligne (le tirage pioche dans toute la liste), floutées comme des paquets pas encore déballés
          <div className="grid flex-1 grid-cols-4 gap-2 sm:grid-cols-8">
            {animes.slice(0, 8).map(a => (
              <button key={a.mal_id} onClick={openGift} aria-label={t.open} className="overflow-hidden rounded-lg">
                <img src={img(a)} alt="" className="aspect-[2/3] w-full scale-110 object-cover opacity-70 blur-[3px] transition hover:opacity-100 hover:blur-0" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
