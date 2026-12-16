// Pièces d'affichage du contenu pour adultes (règle : utils/adultContent.js).
//  · AdultBadge       : pastille « 18+ » posée sur une affiche floutée
//  · AdultLockedTile  : case sans affiche ni titre, à la place d'un titre masqué dans un PROFIL (la case garde sa place : ordre des listes, rangs)
import { useLang } from "../context/useLang.js";
import { ADULT_I18N } from "../constants/adultI18n.js";
import { adultTreatment } from "../utils/adultContent.js";
import { useAdultMode } from "../utils/adultMode.js";
import { thumbUrl } from "../utils/posterImage.js";

/** À ajouter à la classe de l'image d'une affiche floutée (le parent de l'image porte `group` : survol = affiche visible). */
export const ADULT_BLUR_CLASS = "scale-110 blur-xl group-hover:blur-0 group-hover:scale-105";

export function AdultBadge({ className = "" }) {
  const { lang } = useLang();
  const t = ADULT_I18N[lang] || ADULT_I18N.en;
  return (
    <span data-adult-badge="" title={t.blurred}
      className={`pointer-events-none absolute left-1.5 top-1.5 z-10 rounded-md bg-rose-600/90 px-1.5 py-0.5 text-[9px] font-black leading-none text-white ${className}`}>{t.badge}</span>
  );
}

export function AdultLockedTile({ className = "aspect-2/3 rounded-xl", style }) {
  const { lang } = useLang();
  const t = ADULT_I18N[lang] || ADULT_I18N.en;
  return (
    <div data-adult-locked="" role="img" aria-label={t.locked} title={t.locked} style={style}
      className={`flex flex-col items-center justify-center gap-0.5 border border-white/8 bg-white/4 text-center ${className}`}>
      <span aria-hidden="true" className="text-base leading-none">🔞</span>
      <span className="text-[9px] font-black text-rose-300">{t.badge}</span>
    </div>
  );
}

/** Petite vignette d'affiche d'un PROFIL (aperçus de listes) : normale, floutée ou case « 18+ » selon le réglage « Contenu pour adultes ». */
export function MiniPoster({ anime, w = 36, h = 54, radius = 6 }) {
  const mode = useAdultMode();
  const treatment = adultTreatment(anime, "profile", mode);
  if(treatment === "hide") return <AdultLockedTile className="shrink-0" style={{ width: w, height: h, borderRadius: radius }} />;
  const src = thumbUrl(anime);
  return (
    <div style={{ width: w, height: h, borderRadius: radius, overflow: "hidden", background: "rgba(var(--fg-rgb),0.05)", border: "1px solid rgba(var(--fg-rgb),0.08)", flexShrink: 0 }}>
      {src && <img loading="lazy" decoding="async" src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", ...(treatment === "blur" ? { filter: "blur(5px)", transform: "scale(1.15)" } : null) }} />}
    </div>
  );
}
