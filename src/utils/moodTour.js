// ─── Explication du Moodboard : « à montrer » / « déjà vue », par compte ───────
// AppProvider marque le compte « pending » quand il crée un profil qui n'existait pas
// (= inscription). Le Moodboard l'ouvre alors une fois ; la fermer la marque « done ».

const tourKey = (username) => `animood_moodtour:${username}`;
const store = () => { try { return window.localStorage; } catch { return null; } };

export function markMoodTourPending(username) {
  if(username) store()?.setItem(tourKey(username), "pending");
}
export function isMoodTourPending(username) {
  return !!username && store()?.getItem(tourKey(username)) === "pending";
}
export function markMoodTourDone(username) {
  if(username) store()?.setItem(tourKey(username), "done");
}
