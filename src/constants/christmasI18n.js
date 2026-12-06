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
  { mal_id: 4181,  why: { fr: "Un hiver qui serre le cœur : la suite de Clannad, à voir avec des mouchoirs.", en: "A winter that tugs at the heart: Clannad's sequel, tissues recommended." } },
  { mal_id: 2167,  why: { fr: "Neige, lycée et une rencontre qui change tout, doucement.", en: "Snow, high school and a meeting that quietly changes everything." } },
  { mal_id: 918,   why: { fr: "Les épisodes de Noël de Gintama : absurdes, drôles et un peu touchants.", en: "Gintama's Christmas episodes: absurd, funny and a little touching." } },
  { mal_id: 37450, why: { fr: "Un hiver en tête-à-tête, entre mystère et romance.", en: "A winter spent side by side, between mystery and romance." } },
  { mal_id: 42897, why: { fr: "Un Noël à deux, tout en gêne et en tendresse.", en: "A Christmas for two, full of shyness and tenderness." } },
  { mal_id: 14741, why: { fr: "Un Noël de chuuni : fantasmes, rires et sentiments qui s'éveillent.", en: "A chuuni Christmas: fantasies, laughs and awakening feelings." } },
  { mal_id: 22535, why: { fr: "Un hiver nostalgique, entre amitié et premiers amours.", en: "A nostalgic winter of friendship and first loves." } },
  { mal_id: 7054,  why: { fr: "Noël version comédie romantique, avec une présidente qui n'avoue rien.", en: "Christmas, rom-com style, with a president who admits nothing." } },
  { mal_id: 4654,  why: { fr: "Un Noël de la Cité Académique : pouvoirs, chaos et cadeaux inattendus.", en: "An Academy City Christmas: powers, chaos and unexpected gifts." } },
  { mal_id: 11757, why: { fr: "Le Noël dans le jeu : une quête de l'arbre magique avec ses risques.", en: "Christmas in-game: a quest for the magic tree, with real stakes." } },
  { mal_id: 33352, why: { fr: "Des lettres, des larmes et un hiver lumineux à ne pas regarder seul.", en: "Letters, tears and a glowing winter not to be watched alone." } },
  { mal_id: 28851, why: { fr: "Un film d'hiver sensible sur le pardon et la seconde chance.", en: "A sensitive winter film about forgiveness and second chances." } },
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
