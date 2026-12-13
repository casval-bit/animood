/* global __APP_COMMIT__ */
import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import AniMoodApp from "./App.jsx";
import { isDesktopApp } from "./utils/streamingLinks.js";
import { captureInstallPrompt } from "./utils/installPrompt.js";
import { DesktopWindowControls } from "./components/DesktopWindowControls.jsx";
import { applyPalette, applyThemeColor, readStoredPalette } from "./constants/palettes.js";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";
import { initErrorReporting } from "./utils/errorReporter.js";
import { SUPABASE_URL, SUPABASE_ANON } from "./api/supabase.js";
import { initAudience } from "./utils/audience.js";

// Mesure d'audience (visiteurs, pays, appareil) : tableau de bord Vercel → Analytics. Seulement sur le site en ligne.
initAudience();

// Avant le rendu : Chrome peut proposer l'installation dès le chargement de la page
captureInstallPrompt();

// Rapport d'erreurs : ce qui plante chez les visiteurs arrive dans la table client_errors de Supabase (src/utils/errorReporter.js,
// supabase/client_errors_schema.sql). Sans la table, l'envoi échoue en silence et l'appli n'en sait rien.
initErrorReporting({ url: SUPABASE_URL, key: SUPABASE_ANON, version: __APP_COMMIT__, platform: () => (isDesktopApp() ? "desktop" : "web") });

// ─── Palette de couleurs choisie dans les Paramètres (site, APK et appli de bureau) ─
// Posée avant le premier rendu : pas de flash aux couleurs d'origine.
{
  const palette = readStoredPalette();
  applyPalette(palette);
  applyThemeColor(palette);
}

// ─── Appli de bureau uniquement : police Inter + variables propres au desktop ─
// (le site web n'est pas concerné : rien n'est posé ni chargé hors Electron)
if (isDesktopApp()) {
  document.documentElement.dataset.app = "desktop";
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap";
  document.head.appendChild(link);
}

// ─── Écran tactile (site mobile + APK) : l'appui long sur une image n'ouvre pas
// le menu « Télécharger l'image » du navigateur. Les onContextMenu de React
// (ex. « En boucle » du profil) continuent de se déclencher.
if (window.matchMedia?.("(hover: none)").matches) {
  document.addEventListener("contextmenu", (e) => {
    if (e.target.closest?.("img")) e.preventDefault();
  });
}

// ─── Register Service Worker (PWA) ────────────────────────────────────────
// Prod only — in dev its cache-first rule would pin stale Vite modules
// (index.html unregisters any leftover one).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
    // Silently fail — SW is a progressive enhancement
  });
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {/* Page de secours : si quelque chose plante en dehors des écrans protégés, un message clair à la place d'une page blanche */}
    <ErrorBoundary variant="page">
      <AniMoodApp />
    </ErrorBoundary>
    <DesktopWindowControls />
  </React.StrictMode>
);
