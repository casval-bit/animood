// ─── NOËL — « Le cadeau du Père Noël » (Moodboard) ───────────────────────────
// Affiché du 29 novembre au 6 janvier. Sélection d'animés qui se passent à Noël ou en plein hiver ;
// la raison affichée sous l'affiche dit pourquoi ils ont leur place sous le sapin.
export const CHRISTMAS_PICKS = [
  { mal_id: 759,   why: { fr: "Un film entier qui se passe la nuit de Noël, dans les rues de Tokyo.", en: "A whole film set on Christmas night, in the streets of Tokyo." } },
  { mal_id: 4224,  why: { fr: "Son arc de Noël est un des plus marquants de la romance en animé.", en: "Its Christmas arc is one of the most memorable in anime romance." } },
  { mal_id: 34798, why: { fr: "Un camping de Noël entre amies, sous les étoiles d'hiver.", en: "A Christmas camping trip with friends, under winter stars." } },
  { mal_id: 5680,  why: { fr: "La fête de Noël du club de musique : chocolat chaud garanti.", en: "The music club's Christmas party: hot cocoa guaranteed." } },
  { mal_id: 40591, why: { fr: "Noël, ou l'art de ne surtout pas avouer ses sentiments.", en: "Christmas, or the art of never confessing your feelings." } },
  { mal_id: 6045,  why: { fr: "Une première fête de Noël entre amis, toute en douceur.", en: "A first Christmas party with friends, gentle and sweet." } },
  { mal_id: 18245, why: { fr: "Un triangle amoureux qui se joue en plein hiver, autour de Noël.", en: "A love triangle playing out in deep winter, around Christmas." } },
  { mal_id: 1530,  why: { fr: "Neige, souvenirs d'enfance et petits miracles d'hiver.", en: "Snow, childhood memories and small winter miracles." } },
];

// Période d'affichage (mois 0-indexés) : 29 novembre → 6 janvier inclus.
// « ?noel » dans l'adresse force l'affichage, pour tester hors saison.
export function isChristmasSeason(d = new Date()) {
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("noel")) return true;
  return (d.getMonth() === 10 && d.getDate() >= 29) || d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
}

export const CHRISTMAS_I18N = {
  fr: {
    kicker: "🎄 Spécial fêtes",
    title: "Le cadeau du Père Noël",
    text: "Pas d'idée pour les vacances ? Le Père Noël d'AniMood a glissé un animé de saison sous le sapin.",
    open: "🎁 Ouvrir mon cadeau",
    another: "Un autre cadeau",
    seeSheet: "Voir la fiche →",
    yourGift: "Ton cadeau",
  },
  en: {
    kicker: "🎄 Holiday special",
    title: "Santa's gift",
    text: "No idea what to watch over the holidays? AniMood's Santa slipped a seasonal anime under the tree.",
    open: "🎁 Open my gift",
    another: "Another gift",
    seeSheet: "See details →",
    yourGift: "Your gift",
  },
};
