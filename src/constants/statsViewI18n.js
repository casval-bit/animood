// ─── Textes de l'onglet « Stats » du profil (views/ProfileStats.jsx) — français et anglais ─────────────────────────────────────────────────
// Mêmes clés dans les deux langues (tests/statsView.test.mjs le vérifie). Les textes des cartes « activité », « watchlist » et « grand public ou de
// niche » sont dans constants/statsExtrasI18n.js.
const plural = (n, one, many) => (n > 1 ? many : one);
const fmtFr = (n, d = 0) => Number(n).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtEn = (n, d = 0) => Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export const STATS_VIEW_I18N = {
  fr: {
    navLabel: "Sections des statistiques",
    tabs: { overview: "Aperçu", ratings: "Mes notes", tastes: "Mes goûts", activity: "Activité" },
    // ── En un coup d'œil
    glanceTitle: "En un coup d'œil",
    glanceEmpty: "Marque des animés comme « vus » : tes statistiques apparaîtront ici.",
    glance: ({ watched, time, rated, mean }) => {
      const first = `Tu as vu ${fmtFr(watched)} ${plural(watched, "animé", "animés")}${time ? `, soit environ ${time} de visionnage` : ""}`;
      if (!rated) return `${first}. Note-en quelques-uns pour voir comment tu notes.`;
      return `${first}, et tu en as noté ${fmtFr(rated)}${mean != null ? `, avec ${fmtFr(mean, 1)}/10 de moyenne` : ""}.`;
    },
    figWatched: "Animés vus", figWatchedSub: (eps) => (eps > 0 ? `${fmtFr(eps)} épisodes TV` : null),
    figTime: "Temps de visionnage", figTimeSub: "durée estimée",
    figRated: "Animés notés", figRatedSub: "de 1 à 10",
    figMean: "Note moyenne", figMeanSub: "sur 10",
    // ── Aperçu
    listTitle: "Ta liste", listHint: "Où en sont les animés que tu suis.", listCount: (n) => `${fmtFr(n)} ${plural(n, "animé suivi", "animés suivis")}`,
    listEmpty: "Ta liste est vide : ajoute des animés pour voir où ils en sont.",
    formatsTitle: "Formats regardés", formatsHint: "Séries, films, OAV… parmi les animés que tu as vus.", formatsCount: (n) => `${fmtFr(n)} ${plural(n, "vu", "vus")}`,
    formatsEmpty: "Aucun animé vu pour l'instant.",
    types: { TV: "Séries TV", Movie: "Films", OVA: "OVA", ONA: "ONA", Special: "Spéciaux", TV_Special: "Spéciaux TV", Music: "Clips musicaux", "?": "Autres" },
    // ── Mes notes
    ratingsTitle: "Comment tu notes", ratingsHint: "Combien d'animés pour chaque note, de 1 à 10.",
    ratingsCount: (n) => `${fmtFr(n)} ${plural(n, "noté", "notés")}`,
    ratingsEmpty: "Note quelques animés pour voir comment tu notes.",
    histLabel: (n) => `Répartition de tes ${fmtFr(n)} notes de 1 à 10`,
    histColumn: (score, n) => `${fmtFr(n)} ${plural(n, "animé noté", "animés notés")} ${score}`,
    ratingStyle: {
      generous: "Tu notes plutôt généreusement : la plupart de tes notes sont de 8 ou plus.",
      strict: "Tu notes plutôt sévèrement : beaucoup de tes notes sont de 5 ou moins.",
      balanced: "Tu notes de façon plutôt équilibrée : tes notes sont bien réparties.",
    },
    factMode: "Note la plus donnée", factMedian: "Note médiane", factHigh: "Notes de 8 ou plus", factLow: "Notes de 5 ou moins",
    communityTitle: "Toi face à la communauté", communityHint: "Ta note comparée au score moyen des autres sur MyAnimeList.",
    communityCount: (n) => `${fmtFr(n)} ${plural(n, "animé comparé", "animés comparés")}`,
    communityEmpty: "Note des animés pour les comparer à la communauté.",
    communityVerdict: {
      same: "Tu notes comme la communauté.",
      higher: ["", "Tu notes un peu plus haut que la communauté.", "Tu notes plus haut que la communauté.", "Tu notes bien plus haut que la communauté."],
      lower: ["", "Tu notes un peu plus bas que la communauté.", "Tu notes plus bas que la communauté.", "Tu notes bien plus bas que la communauté."],
    },
    communityUnit: (abs) => `${abs >= 2 ? "points" : "point"} d'écart en moyenne`,
    gemsTitle: "Tes coups de cœur", gemsHint: "Tu les as notés bien plus haut que la communauté.",
    letdownsTitle: "Tes déceptions", letdownsHint: "Tu les as notés bien plus bas que la communauté.",
    gapEmpty: "Aucun écart d'au moins 1 point pour l'instant.",
    you: "Toi", community: "MAL",
    yearTitle: "Note moyenne par année de sortie", yearHint: "Chaque point est une année : touche-le ou survole-le pour voir le détail (séries TV).",
    yearBest: "ta meilleure année", yearReadout: (year, avg, n) => `${year} · ★ ${fmtFr(avg, 1)} · ${fmtFr(n)} ${plural(n, "animé", "animés")}`,
    yearEmpty: "Il faut des notes sur au moins deux années de sortie pour tracer la courbe.", yearLabel: "Note moyenne par année de sortie",
    // ── Mes goûts
    tastesNote: "Genres, humeurs et créateurs sont calculés sur les séries TV que tu as vues.",
    sortLabel: "Trier par", sortCount: "Les plus vus", sortAvg: "Les mieux notés",
    animeCount: (n) => `${fmtFr(n)} ${plural(n, "animé", "animés")}`,
    genresTitle: "Tes genres préférés", genresHint: "Les genres les plus présents dans les animés que tu as vus.", genresEmpty: "Pas encore de genre à afficher.",
    moodsTitle: "Tes humeurs", moodsHint: "L'ambiance dominante de chaque animé que tu as vu.", moodsEmpty: "Pas encore de données d'humeur.",
    creatorsTitle: "Tes créateurs préférés", creatorsHint: "Les studios, doubleurs et réalisateurs que tu retrouves le plus.", creatorsEmpty: "Pas encore de données.",
    creatorKinds: { studios: "Studios", voices: "Voix", directors: "Réalisateurs" }, creatorKindLabel: "Catégorie",
    moods: { emotional: "Émouvant", happy: "Joyeux", hype: "Hype", dark: "Sombre", chill: "Chill", twisted: "Tordu", in_love: "Romantique", thrills: "Frissons" },
    openAnime: (title) => `Ouvrir la fiche : ${title}`,
  },
  en: {
    navLabel: "Statistics sections",
    tabs: { overview: "Overview", ratings: "Ratings", tastes: "Tastes", activity: "Activity" },
    glanceTitle: "At a glance",
    glanceEmpty: "Mark anime as “watched” and your stats will show up here.",
    glance: ({ watched, time, rated, mean }) => {
      const first = `You've watched ${fmtEn(watched)} anime${time ? ` (about ${time} of viewing)` : ""}`;
      if (!rated) return `${first}. Rate a few to see how you rate.`;
      return `${first} and rated ${fmtEn(rated)} of them${mean != null ? `, averaging ${fmtEn(mean, 1)}/10` : ""}.`;
    },
    figWatched: "Anime watched", figWatchedSub: (eps) => (eps > 0 ? `${fmtEn(eps)} TV episodes` : null),
    figTime: "Time watched", figTimeSub: "estimated length",
    figRated: "Anime rated", figRatedSub: "from 1 to 10",
    figMean: "Average rating", figMeanSub: "out of 10",
    listTitle: "Your list", listHint: "Where the anime you follow stand.", listCount: (n) => `${fmtEn(n)} tracked`,
    listEmpty: "Your list is empty: add anime to see where they stand.",
    formatsTitle: "Formats watched", formatsHint: "Series, movies, OVAs… among the anime you've watched.", formatsCount: (n) => `${fmtEn(n)} watched`,
    formatsEmpty: "No anime watched yet.",
    types: { TV: "TV series", Movie: "Movies", OVA: "OVA", ONA: "ONA", Special: "Specials", TV_Special: "TV specials", Music: "Music videos", "?": "Other" },
    ratingsTitle: "How you rate", ratingsHint: "How many anime got each rating, from 1 to 10.",
    ratingsCount: (n) => `${fmtEn(n)} rated`,
    ratingsEmpty: "Rate a few anime to see how you rate.",
    histLabel: (n) => `Spread of your ${fmtEn(n)} ratings from 1 to 10`,
    histColumn: (score, n) => `${fmtEn(n)} anime rated ${score}`,
    ratingStyle: {
      generous: "You rate fairly generously: most of your ratings are 8 or higher.",
      strict: "You rate fairly strictly: many of your ratings are 5 or lower.",
      balanced: "You rate in a fairly balanced way: your ratings are well spread out.",
    },
    factMode: "Most given rating", factMedian: "Median rating", factHigh: "Ratings of 8 or more", factLow: "Ratings of 5 or less",
    communityTitle: "You vs the community", communityHint: "Your rating compared with the average score of everyone else on MyAnimeList.",
    communityCount: (n) => `${fmtEn(n)} compared`,
    communityEmpty: "Rate some anime to compare them with the community.",
    communityVerdict: {
      same: "You rate just like the community.",
      higher: ["", "You rate slightly higher than the community.", "You rate higher than the community.", "You rate much higher than the community."],
      lower: ["", "You rate slightly lower than the community.", "You rate lower than the community.", "You rate much lower than the community."],
    },
    communityUnit: (abs) => `${abs === 1 ? "point" : "points"} of difference on average`,
    gemsTitle: "Your hidden gems", gemsHint: "You rated them far higher than the community.",
    letdownsTitle: "Your letdowns", letdownsHint: "You rated them far lower than the community.",
    gapEmpty: "No gap of 1 point or more yet.",
    you: "You", community: "MAL",
    yearTitle: "Average rating by release year", yearHint: "Each dot is a year: tap or hover it for details (TV series).",
    yearBest: "your best year", yearReadout: (year, avg, n) => `${year} · ★ ${fmtEn(avg, 1)} · ${fmtEn(n)} anime`,
    yearEmpty: "You need ratings from at least two release years to draw the curve.", yearLabel: "Average rating by release year",
    tastesNote: "Genres, moods and creators are calculated from the TV series you've watched.",
    sortLabel: "Sort by", sortCount: "Most watched", sortAvg: "Best rated",
    animeCount: (n) => `${fmtEn(n)} anime`,
    genresTitle: "Your favourite genres", genresHint: "The genres that come up most in the anime you've watched.", genresEmpty: "No genre to show yet.",
    moodsTitle: "Your moods", moodsHint: "The dominant mood of each anime you've watched.", moodsEmpty: "No mood data yet.",
    creatorsTitle: "Your favourite creators", creatorsHint: "The studios, voice actors and directors you come back to most.", creatorsEmpty: "No data yet.",
    creatorKinds: { studios: "Studios", voices: "Voices", directors: "Directors" }, creatorKindLabel: "Category",
    moods: { emotional: "Emotional", happy: "Happy", hype: "Hype", dark: "Dark", chill: "Chill", twisted: "Twisted", in_love: "In love", thrills: "Thrills" },
    openAnime: (title) => `Open the page: ${title}`,
  },
};
