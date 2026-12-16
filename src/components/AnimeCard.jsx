import { getMoodObj } from "../constants/moods.js";
import { getMoodTags, ptsToPct } from "../api/moods.js";
import { GLASS, GLASS_STYLE } from "../constants/theme.js";
import { StarRatingDisplay, QuickActionIcons } from "./ui.jsx";
import { useLang } from "../context/useLang.js";
import { ANIME_CARD_I18N } from "../constants/animeCardI18n.js";
import { quickProps } from "../utils/quickActions.js";
import { posterImgProps, posterUrls, POSTER_SIZES } from "../utils/posterImage.js";
import { adultTreatment } from "../utils/adultContent.js";
import { useAdultMode } from "../utils/adultMode.js";
import { AdultBadge, AdultLockedTile, ADULT_BLUR_CLASS } from "./AdultCover.jsx";

// Affiche en bonne taille (moyen ou grand selon l'écran, voir utils/posterImage.js) ; fausse affiche dessinée en local si elle ne charge pas.
const hasPoster = (anime) => { const { medium, large } = posterUrls(anime); return !!(medium || large); };

// ─── Full card — poster + title + meta + genres (+ optional mood tags) ────────
// `priority` : carte visible dès l'ouverture de la page (première rangée) → son affiche se charge tout de suite, avant les autres.
// `surface` : où la carte est montrée ("search" pour les résultats d'une recherche ; sinon "other") ; un titre pour adultes n'est montré que
// dans la recherche, et selon le réglage (masqué : pas de carte ; flouté : affiche floutée), voir utils/adultContent.js.
export function AnimeCard({ anime, onClick, statusDot, moodPts, className = "", quickAction = "watched", activity = null, surface = "other", priority = false }) {
  const { lang } = useLang();
  const adultMode = useAdultMode();
  const treatment = adultTreatment(anime, surface, adultMode);
  if(treatment === "hide") return null;
  const blurred = treatment === "blur";
  const t = ANIME_CARD_I18N[lang] || ANIME_CARD_I18N.fr;
  const genres = (anime.genres || []).map(g => g.name || g).slice(0, 2);
  const tags = moodPts ? getMoodTags(moodPts) : [];
  const pct = moodPts ? ptsToPct(moodPts) : {};
  const eps = anime.episodes;

  return (
    <div
      {...quickProps(blurred ? null : anime.mal_id)}
      role="button" tabIndex={0}
      onClick={() => onClick?.(anime)}
      onKeyDown={e => { if(e.key==="Enter"||e.key===" ") { e.preventDefault(); onClick?.(anime); } }}
      className={`group flex cursor-pointer flex-col overflow-hidden text-left transition-all duration-300 hover:-translate-y-1 hover:border-white/15 ${GLASS} ${className}`}
      style={GLASS_STYLE}
    >
      <div className="relative aspect-2/3 w-full overflow-hidden bg-black/20">
        <img {...posterImgProps(anime, { sizes: POSTER_SIZES.card, priority })}
          alt={anime.title}
          className={`h-full w-full object-cover transition duration-300 ${blurred ? ADULT_BLUR_CLASS : "group-hover:scale-105"}`}
        />
        {blurred && <AdultBadge />}
        <QuickActionIcons anime={anime} variant={quickAction} />
        {anime.score && (
          <div className="absolute bottom-1.5 right-1.5 rounded-md bg-black/80 px-1.5 py-0.5">
            <StarRatingDisplay score={anime.score} />
          </div>
        )}
        {statusDot && (
          <div className="absolute bottom-1.5 left-1.5 h-2 w-2 rounded-full" style={{ background: statusDot, boxShadow: `0 0 4px ${statusDot}` }} />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-2.5">
        <div className="line-clamp-2 text-[12.5px] font-extrabold leading-tight text-slate-100">{anime.title}</div>
        <div className="text-[10px] text-slate-500">
          {anime.year || anime.aired?.prop?.from?.year || "?"} · {anime.type || "?"}{eps ? ` · ${eps} ${t.epsSuffix}` : ""}
        </div>
        {activity && <div className="text-[10px] font-semibold text-amber-400">{activity}</div>}
        {genres.length > 0 && (
          <div className="mt-0.5 flex flex-wrap gap-1">
            {genres.map(g => (
              <span key={g} className="rounded bg-indigo-400/10 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-300">{g}</span>
            ))}
          </div>
        )}
        {tags.length > 0 && (
          <div className="mt-auto flex flex-wrap gap-1 pt-1">
            {tags.map(mid => {
              const m = getMoodObj(mid);
              if(!m) return null;
              return (
                <span key={mid} className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ background: `${m.color}18`, color: m.color, border: `1px solid ${m.color}40` }}>
                  {m.emoji} {pct[mid] || 0}%
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Poster-only tile — favorites slots, "derniers complétés", journal grid ───
// `quick` : false coupe la carte de survol / d'appui long sur cette affiche (le temps d'un glisser-déposer de liste, voir components/SortableGrid.jsx).
// `surface` : "profile" (c'est son rôle : listes, favoris, derniers vus). Un titre pour adultes y suit le réglage : masqué → case « 18+ » sans affiche
// ni titre (elle garde sa place : ordre de la liste, rang), flouté → affiche floutée, affiché → normal.
export function AnimePoster({ anime, onClick, statusDot, empty, onEmptyClick, loading, quick = true, surface = "profile" }) {
  const adultMode = useAdultMode();
  if(empty) {
    return (
      <button
        onClick={onEmptyClick}
        className="flex aspect-2/3 items-center justify-center rounded-lg border-2 border-dashed border-white/10 bg-white/3 text-xl text-white/20 transition hover:border-white/20 hover:text-white/40"
      >
        {onEmptyClick ? "+" : ""}
      </button>
    );
  }
  const treatment = adultTreatment(anime, surface, adultMode);
  if(treatment === "hide") return <AdultLockedTile />;
  const blurred = treatment === "blur";
  const img = anime ? hasPoster(anime) : false;
  return (
    <button
      {...quickProps(quick && !blurred ? anime?.mal_id : null)}
      onClick={() => anime && onClick?.(anime)}
      className="group relative aspect-2/3 overflow-hidden rounded-xl border border-white/8 bg-white/4 transition-all duration-300 hover:-translate-y-1 hover:border-white/20 hover:shadow-[0_10px_30px_rgba(0,0,0,.4)]"
    >
      {loading && !img && (
        <div className="flex h-full w-full items-center justify-center"><div className="h-4 w-4 animate-spin rounded-full border-2 border-white/10 border-t-violet-400" /></div>
      )}
      {img && (
        <img {...posterImgProps(anime, { sizes: POSTER_SIZES.tile })} draggable={false} alt={anime?.title} className={`h-full w-full object-cover transition duration-300 ${blurred ? ADULT_BLUR_CLASS : "group-hover:scale-105"}`} />
      )}
      {blurred && <AdultBadge className="left-1 top-1" />}
      {statusDot && <div className="absolute bottom-1 left-1 h-1.5 w-1.5 rounded-full" style={{ background: statusDot, boxShadow: `0 0 4px ${statusDot}` }} />}
    </button>
  );
}
