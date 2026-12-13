export const PROFILE_I18N = {
  fr: {
    // Tabs
    tabProfile: "Profil",
    tabJournal: "Journal",
    tabLists: "Listes",
    tabPosts: "Mes Posts",
    tabStats: "Stats",

    // PersonalMoodRadar
    calculating: "Calcul en cours…",
    moodProfileTitle: "🎭 Ton profil émotionnel",
    basedOn: (count, total) => `Basé sur ${count} animés vus sur ${total}`,

    // TopGenres
    topGenresTitle: "🎨 Genres préférés",
    topGenresLoading: "Calcul en cours…",

    // Distribution des notes (onglet Profil)
    ratingDistribution: "📊 Distribution des notes",

    // Header
    bioPlaceholder: "Ton style d'anime…",
    addBioPlaceholder: "✏️ Ajoute une bio…",
    bioSaved: "Sauvegardé !",
    followerLabel: (n) => `abonné${n!==1?"s":""}`,
    followingLabel: (n) => `abonnement${n!==1?"s":""}`,

    // Profile tab
    topFiveTitle: "⭐ Top 5",
    favoritesListTitle: "Favoris",
    editDone: "Terminé",
    editBtn: "Modifier",
    dragHint: "Glisse pour réordonner · ✕ pour retirer",
    recentlyWatchedTitle: "🕐 Derniers vus",
    seeAllArrow: "Voir tout →",
    pinnedListEmpty: "Liste vide — ajoute des animés depuis l'onglet Listes",
    pinListTitle: "Épingler une liste",
    pinListDesc: "Affiche une liste perso sur ton profil",
    statVus: "Vus",
    statNotes: "Notés",
    statMoy: "Moy.",
    rateToSeeDistribution: "Note des animés pour voir ta distribution",

    // Journal tab
    aniListSubLists: "📋 Sous-listes AniList",
    journalEmptyTitle: "Ton journal est vide",
    notRated: "Non noté",

    // Lists tab
    animeCount: (n) => `${n} animé${n!==1?"s":""}`,
    highlightsSuffix: "Tes coups de cœur ❤️",
    highlightsSuffixModal: "Ajoutés avec le ❤️ d'un animé",
    pinnedBadge: "Épinglée",
    pinBtnActive: "📌 Épinglée",
    pinBtnInactive: "📌 Épingler",
    createListPlaceholder: "Nom de la liste…",
    createBtn: "Créer",
    createListTitle: "Créer une liste",
    createListDesc: "Organise tes animés par thème",
    deleteBtn: "Supprimer",
    searchPlaceholder: "Rechercher…",
    addAnimeTitle: "Ajouter un animé",

    // Favorites list modal
    highlightsEmptyTitle: "Aucun favori",
    highlightsEmptySubtitle: "Ajoute des animés via ❤️ sur leurs fiches",

    // Watchlist modal
    watchlistEmptyTitle: "Watchlist vide",
    watchlistEmptySubtitle: "Ajoute des animés avec le marque-page sur leur fiche",

    // Custom list modal
    listEmptyTitle: "Liste vide",
    listEmptySubtitle: "Recherche des animés à ajouter ci-dessous",

    // Réordonner une liste (listes perso et Favoris) : glisser-déposer, tactile, clavier
    reorderHint: "Glisse les affiches pour changer l'ordre · clavier : Maj + flèches",
    reorderHintTouch: "Glisse la barre ⠿ sous une affiche pour changer l'ordre",
    reorderList: "Animés de la liste, dans l'ordre",
    reorderHandle: (name) => `Déplacer ${name}`,
    reorderPicked: (name, pos, total) => `${name} saisi, place ${pos} sur ${total}`,
    reorderMoved: (name, pos, total) => `${name} : place ${pos} sur ${total}`,
    reorderNoMove: "Déplacement annulé",

    // Posts tab
    loadingPosts: "Chargement des posts…",
    noPostsTitle: "Aucun post pour l'instant",
    postTypeWritten: "✍️ Post",
    postTypeCommented: "💬 Commenté",
    dateLocale: "fr-FR",
    confirmDeletePost: "Supprimer ce post ?",
    commentsLabel: "💬 Commentaires",
    loadingComments: "Chargement…",
    noComments: "Aucun commentaire",

    // Stats tab
    calculatingStats: "Calcul des stats…",
    noStatsTitle: "Aucune donnée disponible",

    // Frame picker modal
    framesUnlockedTitle: "🖼 Cadres débloqués",
    frameCount: (n) => `${n} cadre${n!==1?"s":""} débloqué${n!==1?"s":""}`,
    noFrameTitle: "Aucun cadre",
    noFrameDesc: "Avatar sans cadre",
    frameCatWatched: "📺 Animés vus",
    frameCatContribution: "🗳️ Contribution",
    frameCatFollowers: "👥 Followers",
    frameCatGenre: "🎌 Genre",

    // Badges
    badgeSectionTitle: "🏆 Badges",
    badgeSelectTitle: "Badge actif",
    badgeNone: "Aucun badge",
    badgeNoneDesc: "Pas de badge affiché à côté du pseudo",
    badgeCatWatched: "📺 Animés vus",
    badgeCatContribution: "🗳️ Contribution",
    badgeCatFollowers: "👥 Followers",
    badgeCatGenre: "🎌 Genre",
    badgeCatGames: "🎮 Jeux",
    badgeCatRated: "✍️ Notés",

    // Banner
    bannerTitle: "🖼️ Bannière",

    // Avatar picker modal
    chooseAvatarTitle: "Choisir un avatar",
    avatarUrlDesc: "Colle l'URL d'une image (JPG, PNG, WebP)",
    avatarUrlPreviewBtn: "Aperçu",
    avatarUrlError: "Image non chargeable. Vérifie l'URL.",
    avatarUrlApply: "Utiliser cette image",
    avatarCurrentUrl: "Image actuelle",
  },

  en: {
    // Tabs
    tabProfile: "Profile",
    tabJournal: "Journal",
    tabLists: "Lists",
    tabPosts: "My Posts",
    tabStats: "Stats",

    // PersonalMoodRadar
    calculating: "Calculating…",
    moodProfileTitle: "🎭 Your emotional profile",
    basedOn: (count, total) => `Based on ${count} watched anime out of ${total}`,

    // TopGenres
    topGenresTitle: "🎨 Favorite genres",
    topGenresLoading: "Calculating…",

    // Distribution des notes (onglet Profil)
    ratingDistribution: "📊 Rating distribution",

    // Header
    bioPlaceholder: "Your anime style…",
    addBioPlaceholder: "✏️ Add a bio…",
    bioSaved: "Saved!",
    followerLabel: (n) => `follower${n!==1?"s":""}`,
    followingLabel: () => "following",

    // Profile tab
    topFiveTitle: "⭐ Top 5",
    favoritesListTitle: "Favorites",
    editDone: "Done",
    editBtn: "Edit",
    dragHint: "Drag to reorder · ✕ to remove",
    recentlyWatchedTitle: "🕐 Recently watched",
    seeAllArrow: "See all →",
    pinnedListEmpty: "Empty list — add anime from the Lists tab",
    pinListTitle: "Pin a list",
    pinListDesc: "Show a custom list on your profile",
    statVus: "Watched",
    statNotes: "Rated",
    statMoy: "Avg.",
    rateToSeeDistribution: "Rate anime to see your distribution",

    // Journal tab
    aniListSubLists: "📋 AniList sub-lists",
    journalEmptyTitle: "Your journal is empty",
    notRated: "Not rated",

    // Lists tab
    animeCount: (n) => `${n} anime`,
    highlightsSuffix: "Your ❤️ picks",
    highlightsSuffixModal: "Added with the ❤️ on an anime",
    pinnedBadge: "Pinned",
    pinBtnActive: "📌 Pinned",
    pinBtnInactive: "📌 Pin",
    createListPlaceholder: "List name…",
    createBtn: "Create",
    createListTitle: "Create a list",
    createListDesc: "Organize your anime by theme",
    deleteBtn: "Delete",
    searchPlaceholder: "Search…",
    addAnimeTitle: "Add an anime",

    // Favorites list modal
    highlightsEmptyTitle: "No favorites yet",
    highlightsEmptySubtitle: "Add anime via ❤️ on their pages",

    // Watchlist modal
    watchlistEmptyTitle: "Empty watchlist",
    watchlistEmptySubtitle: "Add anime with the bookmark on their page",

    // Custom list modal
    listEmptyTitle: "Empty list",
    listEmptySubtitle: "Search for anime to add below",

    // Reordering a list (custom lists and Favorites): drag and drop, touch, keyboard
    reorderHint: "Drag the posters to change the order · keyboard: Shift + arrows",
    reorderHintTouch: "Drag the ⠿ bar under a poster to change the order",
    reorderList: "Anime in this list, in order",
    reorderHandle: (name) => `Move ${name}`,
    reorderPicked: (name, pos, total) => `${name} picked up, position ${pos} of ${total}`,
    reorderMoved: (name, pos, total) => `${name}: position ${pos} of ${total}`,
    reorderNoMove: "Move cancelled",

    // Posts tab
    loadingPosts: "Loading posts…",
    noPostsTitle: "No posts yet",
    postTypeWritten: "✍️ Post",
    postTypeCommented: "💬 Commented",
    dateLocale: "en-US",
    confirmDeletePost: "Delete this post?",
    commentsLabel: "💬 Comments",
    loadingComments: "Loading…",
    noComments: "No comments yet",

    // Stats tab
    calculatingStats: "Calculating stats…",
    noStatsTitle: "No data available",

    // Frame picker modal
    framesUnlockedTitle: "🖼 Unlocked frames",
    frameCount: (n) => `${n} frame${n!==1?"s":""} unlocked`,
    noFrameTitle: "No frame",
    noFrameDesc: "Avatar without a frame",
    frameCatWatched: "📺 Watched anime",
    frameCatContribution: "🗳️ Contribution",
    frameCatFollowers: "👥 Followers",
    frameCatGenre: "🎌 Genre",

    // Avatar picker modal
    chooseAvatarTitle: "Choose an avatar",
    avatarUrlDesc: "Paste an image URL (JPG, PNG, WebP)",
    avatarUrlPreviewBtn: "Preview",
    avatarUrlError: "Cannot load image. Check the URL.",
    avatarUrlApply: "Use this image",
    avatarCurrentUrl: "Current image",

    // Badges
    badgeSectionTitle: "🏆 Badges",
    badgeSelectTitle: "Active badge",
    badgeNone: "No badge",
    badgeNoneDesc: "No badge shown next to username",
    badgeCatWatched: "📺 Watched anime",
    badgeCatContribution: "🗳️ Contribution",
    badgeCatFollowers: "👥 Followers",
    badgeCatGenre: "🎌 Genre",
    badgeCatGames: "🎮 Games",
    badgeCatRated: "✍️ Rated",

    // Banner
    bannerTitle: "🖼️ Banner",
  },
};
