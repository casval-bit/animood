// Réglage « Contenu pour adultes » (Paramètres → Préférences) : masqué (par défaut), flouté ou affiché.
// Enregistré dans cet appareil (localStorage), lisible depuis React (useAdultMode) comme depuis le reste du code (getAdultMode).
// La règle (où il s'applique) est dans adultContent.js.
import { useSyncExternalStore } from "react";
import { DEFAULT_ADULT_MODE, resolveAdultMode, keepsAdult } from "./adultContent.js";

export const ADULT_STORAGE_KEY = "animood_adult";

let current = null;                       // lu une seule fois, puis tenu à jour
const listeners = new Set();
const notify = () => listeners.forEach((l) => l());

function readStored() {
  try { return resolveAdultMode(localStorage.getItem(ADULT_STORAGE_KEY)); } catch { return DEFAULT_ADULT_MODE; }   // stockage bloqué : masqué
}

export function getAdultMode() {
  if(current === null) current = readStored();
  return current;
}

export function setAdultMode(next) {
  current = resolveAdultMode(next);
  try { localStorage.setItem(ADULT_STORAGE_KEY, current); } catch { /* stockage bloqué */ }
  notify();
}

/** Les titres adultes doivent-ils être gardés dans ce que la base renvoie à la recherche / au profil ? */
export const adultKept = () => keepsAdult(getAdultMode());

export function subscribeAdultMode(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Un autre onglet change le réglage : celui-ci suit
if(typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("storage", (e) => {
    if(e.key !== ADULT_STORAGE_KEY && e.key !== null) return;
    current = readStored();
    notify();
  });
}

/** Le réglage actuel, qui remet l'écran à jour quand il change. */
export const useAdultMode = () => useSyncExternalStore(subscribeAdultMode, getAdultMode, () => DEFAULT_ADULT_MODE);
