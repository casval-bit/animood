// ─── Mesure d'audience (Vercel Web Analytics) ───────────────────────────────────────────────────────────────────────
// Combien de personnes viennent, de quel pays, sur quel appareil, et par quel lien. Les chiffres se lisent dans le tableau de bord
// Vercel (projet → Analytics), où la mesure doit être activée. Aucun cookie.
// Uniquement sur le site en ligne (les applis bureau et Android l'affichent, elles sont donc comptées) : rien en local ni sur les aperçus.
// Ce fichier n'importe rien : il se teste tel quel sous Node (tests/audience.test.mjs).

const HOSTS = ["animood.me", "www.animood.me", "animood-rho.vercel.app"];

/** L'adresse envoyée à Vercel : sans paramètres ni « # » (codes et jetons de connexion), et sans le pseudo d'un profil. */
export function anonymiseUrl(url) {
  return String(url).replace(/[?#].*$/, "").replace(/\/u\/[^/]+/, "/u/*");
}

export function initAudience(win = window, doc = document) {
  if (!HOSTS.includes(win.location.hostname)) return false;
  // File d'attente lue par le script de Vercel une fois chargé
  win.va = win.va || function va(...args) { (win.vaq = win.vaq || []).push(args); };
  win.va("beforeSend", (event) => ({ ...event, url: anonymiseUrl(event.url) }));
  const script = doc.createElement("script");
  script.defer = true;
  script.src = "/_vercel/insights/script.js";
  doc.head.appendChild(script);
  return true;
}
