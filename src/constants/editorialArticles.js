// ─── Articles AniMood — contenu éditorial mis en avant en haut du Forum ───────
// Chaque animé cité est retrouvé dans anime_cache par `q` (début du titre romaji
// ou anglais). `must` : au moins un de ces fragments doit apparaître dans le titre
// trouvé, sinon pas de lien (mieux vaut pas de lien qu'une mauvaise saison).
// Notes MyAnimeList relevées le 29/11/2026 ; dates Hiver 2027 croisées sur
// anime-calendar.net, anime.digital et nerdsnack.com (voir docs/ARTICLES_RECAP_2026_HIVER_2027.md).

const L = (fr, en) => ({ fr, en });

export const EDITORIAL_ARTICLES = [
  {
    id: "recap-2026",
    emoji: "🏆",
    // Affiché du 29 nov. 2026 au 31 janv. 2027.
    from: "2026-11-29", until: "2027-01-31",
    accent: ["251,191,36", "139,92,246"], // or → violet
    kicker: L("Récap de l'année", "Year in review"),
    title: L("2026 : l'année animé, saison par saison", "2026: the anime year, season by season"),
    teaser: L("Frieren, Re:Zero, Journal with Witch… ce qui a marqué chaque saison.", "Frieren, Re:Zero, Journal with Witch… what defined each season."),
    intro: L(
      "2026 se termine : voici ce qui a marqué chaque saison. Notes MyAnimeList au 29 novembre ; l'automne est encore en cours, ses notes vont bouger.",
      "2026 is wrapping up: here's what defined each season. MyAnimeList scores as of November 29; fall is still airing, so its scores will move."),
    sections: [
      {
        emoji: "❄️", color: "56,189,248", heading: L("Hiver", "Winter"),
        items: [
          { q: "Sousou no Frieren", must: ["2nd", "Season 2"], name: "Frieren S2", score: "8,83",
            note: L("Le retour le plus attendu. Une saison plus calme, qui prépare le prochain arc.", "The most awaited return. A calmer season setting up the next arc.") },
          { q: "Ikoku Nikki", name: "Journal with Witch", score: "8,70",
            note: L("La surprise de l'année : deuil, cohabitation et beaucoup de douceur.", "The surprise of the year: grief, living together and a lot of tenderness.") },
          { q: "Oshi no Ko", must: ["3rd", "Season 3"], name: "[Oshi no Ko] S3", score: "8,67",
            note: L("Une saison saluée comme la plus maîtrisée de la série.", "Hailed as the series' most polished season.") },
          { q: "Jujutsu Kaisen", must: ["Culling", "Shimetsu"], name: "Jujutsu Kaisen : Culling Game", score: "8,58",
            note: L("Partie 1 du Culling Game, pour les combats.", "Culling Game part 1, for the fights.") },
        ],
        extra: L("Aussi : Golden Kamuy saison finale, Medalist S2, Dorohedoro S2.", "Also: Golden Kamuy final season, Medalist S2, Dorohedoro S2."),
      },
      {
        emoji: "🌸", color: "236,72,153", heading: L("Printemps", "Spring"),
        items: [
          { q: "Re:Zero", must: ["4th", "Season 4"], name: "Re:Zero S4", score: "9,05",
            note: L("La meilleure note de l'année.", "The highest score of the year.") },
          { q: "Nippon Sangoku", name: "Nippon Sangoku", score: "8,52",
            note: L("Guerre et politique dans un Japon d'après-catastrophe : la claque de l'année pour beaucoup.", "War and politics in a post-disaster Japan: many people's show of the year.") },
          { q: "Tongari Boushi no Atelier", name: "L'Atelier des sorciers", score: "8,46",
            note: L("Enfin adapté, et à la hauteur. Une saison 2 est annoncée.", "Finally adapted, and worth the wait. Season 2 is announced.") },
          { q: "Yomi no Tsugai", name: "Daemons of the Shadow Realm",
            note: L("La nouvelle série de l'autrice de Fullmetal Alchemist.", "The new series from Fullmetal Alchemist's author.") },
        ],
      },
      {
        emoji: "☀️", color: "251,146,60", heading: L("Été", "Summer"),
        items: [
          { q: "Bleach", must: ["Calamity", "Kashin"], name: "Bleach TYBW : The Calamity", score: "8,79",
            note: L("La toute dernière ligne droite.", "The very last stretch.") },
          { q: "Mushoku Tensei", must: ["III", "Season 3", "3rd"], name: "Mushoku Tensei S3", score: "8,65",
            note: L("Rudeus revient, toujours aussi soigné.", "Rudeus is back, as polished as ever.") },
        ],
        extra: L("Aussi : You and I Are Polar Opposites S2, Jaadugar, Grand Blue S3.", "Also: You and I Are Polar Opposites S2, Jaadugar, Grand Blue S3."),
      },
      {
        emoji: "🍂", color: "234,88,12", heading: L("Automne (en cours)", "Fall (airing)"),
        items: [
          { q: "Black Clover", must: ["2nd", "Season 2"], name: "Black Clover S2", score: "8,89",
            note: L("Le retour d'Asta, en tête pour l'instant.", "Asta's comeback, on top for now.") },
          { q: "Kusuriya no Hitorigoto", must: ["3rd", "Season 3"], name: "Les Carnets de l'apothicaire S3", score: "8,60",
            note: L("La 2e partie reprendra en avril 2027.", "Part 2 resumes in April 2027.") },
          { q: "Ao Ashi", must: ["2nd", "Season 2"], name: "Aoashi S2",
            note: L("Le foot vu depuis le centre de formation.", "Football from inside the youth academy.") },
        ],
      },
    ],
    outro: L(
      "Le fil rouge de l'année : beaucoup de fins (Golden Kamuy, Bleach, Fire Force) et beaucoup de suites très attendues. Et vous, c'est quoi votre animé de l'année ?",
      "The thread running through the year: lots of endings (Golden Kamuy, Bleach, Fire Force) and lots of long-awaited sequels. So, what's your anime of the year?"),
    discuss: L("Mon animé de l'année", "My anime of the year"),
    sources: "MyAnimeList · Collider · IndieWire",
  },
  {
    id: "winter-2027",
    emoji: "❄️",
    from: "2026-11-29", until: "2027-02-28",
    accent: ["56,189,248", "99,102,241"], // bleu glacier → indigo
    kicker: L("Guide de saison", "Season guide"),
    title: L("Hiver 2027 : suites, nouveautés et dates", "Winter 2027: sequels, new shows and dates"),
    teaser: L("Sakamoto Days, Shangri-La Frontier, One-Punch Man… tout ce qui arrive en janvier.", "Sakamoto Days, Shangri-La Frontier, One-Punch Man… everything landing in January."),
    intro: L(
      "La saison d'hiver commence début janvier. Voici les sorties confirmées par plusieurs calendriers (dates japonaises ; la diffusion chez nous suit en général le jour même ou le lendemain).",
      "The winter season starts in early January. Here are the releases confirmed by several calendars (Japanese dates; simulcasts usually follow the same day or the next)."),
    sections: [
      {
        emoji: "🔁", color: "56,189,248", heading: L("Les grosses suites", "Big sequels"),
        items: [
          { q: "Mashle", must: ["Divine Visionary", "Final Exam", "3rd", "Season 3"], name: "Mashle S3", date: L("9 janv.", "Jan 9") },
          { q: "Akane-banashi", must: ["2nd", "Season 2"], name: "Akane-banashi S2", date: L("9 janv.", "Jan 9") },
          { q: "Shangri-La Frontier", must: ["3rd", "Season 3"], name: "Shangri-La Frontier S3", date: L("10 janv.", "Jan 10") },
          { q: "The Fable", must: ["2nd", "Season 2"], name: "The Fable S2", date: L("10 janv.", "Jan 10") },
          { q: "Sakamoto Days", must: ["2nd", "Season 2"], name: "Sakamoto Days S2", date: L("19 janv.", "Jan 19") },
          { q: "One Punch Man", must: ["Part 2", "3 Part"], name: "One-Punch Man S3 partie 2", date: L("Janvier", "January") },
          { q: "Ookami to Koushinryou: Merchant", must: ["2nd", "Season 2"], name: "Spice and Wolf S2", date: L("Janvier", "January") },
          { q: "Sekai Saikou no Ansatsusha", must: ["2nd", "Season 2"], name: "The World's Finest Assassin S2", date: L("Janvier", "January") },
          { q: "Marriagetoxin", must: ["2nd", "Season 2"], name: "Marriagetoxin S2", date: L("Janvier", "January") },
        ],
      },
      {
        emoji: "✨", color: "167,139,250", heading: L("Les nouveautés à surveiller", "New shows to watch"),
        items: [
          { q: "THE ONE PIECE", must: ["the one piece"], name: "THE ONE PIECE", date: L("Février", "February"),
            note: L("Le remake depuis le début par Wit Studio, sur Netflix.", "Wit Studio's remake from the very start, on Netflix.") },
          { q: "Sekiro", name: "Sekiro: No Defeat", date: L("Janvier", "January"),
            note: L("Adaptation du jeu de FromSoftware, 8 épisodes.", "Adaptation of the FromSoftware game, 8 episodes.") },
          { q: "The Guy She Was Interested In", name: "The Guy She Was Interested In Wasn't a Guy at All", date: L("8 janv.", "Jan 8"),
            note: L("Comédie romantique signée CloverWorks.", "A CloverWorks romantic comedy.") },
          { q: "Historie", name: "Historie", date: L("8 janv.", "Jan 8"),
            note: L("Le manga historique d'Iwaaki (Parasyte).", "Iwaaki's historical manga (Parasyte).") },
          { q: "Hirayasumi", name: "Hirayasumi", date: L("Janvier", "January"),
            note: L("Tranche de vie tokyoïte, sur Netflix.", "Tokyo slice of life, on Netflix.") },
          { q: "SSS-Class Revival Hunter", name: "SSS-Class Revival Hunter", date: L("Janvier", "January"),
            note: L("Adaptation du webtoon coréen.", "Adaptation of the Korean webtoon.") },
        ],
      },
      {
        emoji: "🎬", color: "251,191,36", heading: L("Au cinéma (Japon)", "In theaters (Japan)"),
        items: [
          { q: "Medalist", must: ["Movie", "Film"], name: "Medalist, le film", date: L("19 févr.", "Feb 19") },
          { q: "Date A Live", must: ["Last Date"], name: "Date A Live : F Last Date", date: L("26 mars", "Mar 26") },
        ],
      },
    ],
    outro: L(
      "Pas encore de date : Jujutsu Kaisen, la suite du Culling Game. Et Les Carnets de l'apothicaire ne reviennent qu'en avril. Votre top 3 de la saison ?",
      "No date yet: Jujutsu Kaisen, the rest of the Culling Game. And The Apothecary Diaries only returns in April. What's your top 3 for the season?"),
    discuss: L("Mon top 3 de l'hiver", "My winter top 3"),
    sources: "anime-calendar.net · anime.digital · nerdsnack.com",
  },
];

// Articles visibles à une date donnée (YYYY-MM-DD comparées en chaînes : même format).
// `?articles=all` dans l'URL force l'affichage, pour les revoir après leur date de fin.
export function visibleArticles(now = new Date()) {
  let forceAll = false;
  try { forceAll = new URLSearchParams(window.location.search).get("articles") === "all"; } catch { /* hors navigateur */ }
  const day = now.toISOString().slice(0, 10);
  return EDITORIAL_ARTICLES.filter(a => forceAll || (day >= a.from && day <= a.until));
}

export const EDITORIAL_I18N = {
  fr: { sectionTitle: "📰 Articles AniMood", read: "Lire l'article", close: "Fermer", discuss: "💬 En discuter sur le forum", sources: "Sources", openFiche: "Voir la fiche" },
  en: { sectionTitle: "📰 AniMood articles", read: "Read the article", close: "Close", discuss: "💬 Discuss on the forum", sources: "Sources", openFiche: "Open the page" },
};
