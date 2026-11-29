// Textes des pages de secours (components/ErrorBoundary.jsx). Lus hors de tout contexte React : la langue vient de localStorage / du navigateur.
export const CRASH_I18N = {
  fr: {
    pageTitle: "Oups, AniMood a rencontré un problème",
    pageText: "L'erreur nous a été signalée automatiquement. Recharge la page pour reprendre : tes notes et tes listes déjà enregistrées ne sont pas touchées.",
    viewTitle: "Cet écran a rencontré un problème",
    viewText: "Le reste d'AniMood fonctionne : change d'onglet, réessaie ou recharge la page.",
    modalTitle: "Cette fenêtre a rencontré un problème",
    modalText: "L'erreur nous a été signalée automatiquement. Ferme la fenêtre et réessaie.",
    reload: "Recharger la page",
    retry: "Réessayer",
    home: "Retour à l'accueil",
    close: "Fermer",
    details: "Détails techniques",
  },
  en: {
    pageTitle: "Oops, AniMood ran into a problem",
    pageText: "The error was reported to us automatically. Reload the page to carry on: the ratings and lists you already saved are untouched.",
    viewTitle: "This screen ran into a problem",
    viewText: "The rest of AniMood still works: switch tabs, try again or reload the page.",
    modalTitle: "This window ran into a problem",
    modalText: "The error was reported to us automatically. Close the window and try again.",
    reload: "Reload the page",
    retry: "Try again",
    home: "Back to home",
    close: "Close",
    details: "Technical details",
  },
};

/** Langue de la page de secours : celle choisie dans les Paramètres, sinon celle du navigateur (français par défaut). */
export function crashLang() {
  let l = "";
  try { l = localStorage.getItem("animood_lang") || ""; } catch { /* stockage bloqué */ }
  if (!l && typeof navigator !== "undefined") l = navigator.language || "";
  return /^en/i.test(l) ? "en" : "fr";
}
