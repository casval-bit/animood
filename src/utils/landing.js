// « Page d'arrivée » des liens partagés.
// Quand l'appli s'ouvre depuis un lien (/anime/5114, /u/pseudo, /forum/12, /post/34 — voir shareLinks.js), le contenu s'affichait comme une
// fenêtre posée sur l'accueil flouté : peu lisible pour quelqu'un qui découvre le site. Pendant que ce premier contenu est ouvert, l'appli
// est donc en « mode page d'arrivée » : la première fenêtre qui a une adresse partagée (components/Modal.jsx) prend la forme d'une PAGE —
// fond plein, barre « AniMood · Ouvrir AniMood » en haut. Dès qu'elle est fermée, l'appli reprend sa forme habituelle, et les fenêtres
// ouvertes ensuite (ou par-dessus) restent de simples fenêtres.
//   · App.jsx : startLanding() quand le lien s'ouvre, endLanding() quand plus aucune fenêtre n'est ouverte (ou si le contenu n'existe pas) ;
//   · Modal.jsx : useLanding() décide, une seule fois à l'ouverture de la fenêtre, de la forme qu'elle prend.
import { useSyncExternalStore } from "react";

let on = false;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export const isLanding = () => on;
export function startLanding() { if (!on) { on = true; emit(); } }
export function endLanding()   { if (on)  { on = false; emit(); } }

const subscribe = (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
/** true tant que le contenu ouvert par un lien partagé est à l'écran. */
export const useLanding = () => useSyncExternalStore(subscribe, isLanding, () => false);
