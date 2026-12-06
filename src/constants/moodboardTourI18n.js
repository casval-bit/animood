// ─── Explication du Moodboard — montrée une fois juste après l'inscription ─────
// (et à tout moment via « Comment ça marche ? » sous le titre du Moodboard).

export const MOODBOARD_TOUR_I18N = {
  fr: {
    kicker: "Le Moodboard en 30 secondes",
    welcome: "Bienvenue sur AniMood 👋",
    helpBtn: "❓ Comment ça marche ?",
    prev: "← Retour",
    next: "Suivant →",
    done: "C'est parti ✨",
    skip: "Passer",
    stepOf: (i, n) => `${i} / ${n}`,
    steps: [
      {
        icon: "🎭",
        title: "Choisis ton humeur",
        text: "Sélectionne jusqu'à 3 moods parmi les 8. Pas sûr de ce qu'un mood veut dire ? Le bouton « ? » et la case Guide les expliquent.",
      },
      {
        icon: "🎚️",
        title: "Affine si tu veux",
        text: "Durée, pays d'origine et type (série, film…) sont facultatifs. Avec « Coups de cœur amis », tu vois aussi les animés que les gens que tu suis ont aimés.",
      },
      {
        icon: "✨",
        title: "Trouve ton anime",
        text: "Clique sur « Trouver mon anime » : chaque suggestion indique à quel point elle colle à ton mood. Pas convaincu ? « Autres suggestions » relance deux fois, ensuite change de moods.",
      },
      {
        icon: "🗳️",
        title: "Plus tu l'utilises, mieux il te connaît",
        text: "Les animés que tu marques Terminé, En cours ou Abandonné ne te sont plus proposés. Et sur chaque fiche, tu peux noter un animé et voter son mood : c'est ce qui rend les recommandations plus justes pour tout le monde.",
      },
    ],
  },
  en: {
    kicker: "The Moodboard in 30 seconds",
    welcome: "Welcome to AniMood 👋",
    helpBtn: "❓ How does it work?",
    prev: "← Back",
    next: "Next →",
    done: "Let's go ✨",
    skip: "Skip",
    stepOf: (i, n) => `${i} / ${n}`,
    steps: [
      {
        icon: "🎭",
        title: "Pick your mood",
        text: "Select up to 3 of the 8 moods. Not sure what a mood means? The \"?\" button and the Guide tile explain them.",
      },
      {
        icon: "🎚️",
        title: "Fine-tune if you like",
        text: "Length, country of origin and type (series, movie…) are optional. With \"Friends' favorites\" you also see the anime the people you follow loved.",
      },
      {
        icon: "✨",
        title: "Find your anime",
        text: "Click \"Find my anime\": each suggestion shows how well it matches your mood. Not convinced? \"Other suggestions\" rerolls twice, then change your moods.",
      },
      {
        icon: "🗳️",
        title: "The more you use it, the better it knows you",
        text: "Anime you mark Completed, Watching or Dropped are no longer suggested. And on every anime page you can rate it and vote its mood: that's what makes recommendations better for everyone.",
      },
    ],
  },
};
