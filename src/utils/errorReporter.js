// ─── Rapport d'erreurs ───────────────────────────────────────────────────────────────────────────────────────────────
// Quand l'appli plante chez quelqu'un (page blanche, fenêtre qui se ferme toute seule…), personne n'en savait rien. Désormais, une ligne
// par erreur différente part vers la table « client_errors » de Supabase (voir supabase/client_errors_schema.sql) : le message, le début de la pile
// d'appels, la page, l'appareil. Rien de personnel : ni notes, ni messages, ni adresse e-mail.
//
// Garde-fous : jamais plus de MAX_REPORTS rapports par chargement de page, une seule fois par erreur identique, bruit connu ignoré
// (réseau coupé, extensions du navigateur…) et un rapport qui échoue ne dérange JAMAIS l'appli (tout est avalé).
// Ce fichier n'importe rien : il se teste tel quel sous Node (tests/errorReporter.test.mjs).

export const MAX_REPORTS = 5;
const MESSAGE_MAX = 400, STACK_MAX = 3000, UA_MAX = 250, PATH_MAX = 200, EXTRA_MAX = 1500;

// Ce qui n'est pas un bug de l'appli : réseau coupé, extension du navigateur, avertissements inoffensifs
const NOISE = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /Non-Error promise rejection/i,
  /^(TypeError: )?(Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?)$/i,   // « Failed to fetch dynamically imported module » reste signalé
  /\bAbortError\b|The operation was aborted|signal is aborted/i,
  /(chrome|moz|safari-web)-extension:\/\//i,
];

/** Vrai si l'erreur est du « bruit » à ne pas signaler. */
export const isNoise = (message, stack = "") => NOISE.some((re) => re.test(message) || re.test(stack));

/** Empreinte courte : la même erreur donne la même empreinte d'une version à l'autre (on retire le hash des fichiers compilés, les lignes, les identifiants). */
export function fingerprint(message, stack = "") {
  const top = String(stack).split("\n").find((l) => /\bat\b|@/.test(l)) || "";
  const text = `${message}|${top}`
    .replace(/https?:\/\/[^\s)]*?\/assets\/([A-Za-z0-9_]+?)(?:-[A-Za-z0-9_-]{6,})?\.js/g, "$1.js")
    .replace(/:\d+:\d+/g, "")
    .replace(/\d{3,}/g, "#");
  let h = 5381;
  for (const ch of text) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  return h.toString(36);
}

const clip = (s, n) => String(s ?? "").slice(0, n);

// Rien de personnel dans un rapport : une adresse e-mail ou un jeton de connexion (JWT) est masqué où qu'il apparaisse (message, pile d'appels, détails)
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const JWT = /eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/g;
export const scrub = (s) => String(s ?? "").replace(JWT, "[jeton]").replace(EMAIL, "[e-mail]");

/** La page où l'erreur est arrivée, sans le pseudo d'un profil : « /u/bob » devient « /u/* » (les numéros d'animé, de sujet ou de post restent). */
export const anonymisePath = (p) => scrub(p).replace(/^\/u\/[^/?#]*/, "/u/*");

/** La ligne envoyée à Supabase. `err` peut être une Error, un texte, ou n'importe quoi (une promesse rejetée avec un objet…). */
export function buildReport(err, { source = "app", extra } = {}, env = {}) {
  const message = clip(scrub(err?.message ?? (typeof err === "string" ? err : safeJson(err)) ?? "erreur inconnue"), MESSAGE_MAX) || "erreur inconnue";
  const stack = clip(scrub(err?.stack), STACK_MAX) || null;
  return {
    fingerprint: fingerprint(message, stack || ""),
    message,
    stack,
    source: clip(source, 40),
    path: clip(anonymisePath(env.path), PATH_MAX) || null,
    user_agent: clip(env.ua, UA_MAX) || null,
    platform: clip(env.platform, 20) || null,
    app_version: clip(env.version, 40) || null,
    lang: clip(env.lang, 8) || null,
    extra: extra ? safeJson(extra, EXTRA_MAX, true) : null,
  };
}

function safeJson(v, max = MESSAGE_MAX, parse = false) {
  try {
    const raw = JSON.stringify(v);
    if (raw == null) return undefined;
    const s = scrub(raw);
    return parse ? JSON.parse(s.length > max ? JSON.stringify({ tronque: s.slice(0, max) }) : s) : s.slice(0, max);
  } catch { return parse ? null : String(v).slice(0, max); }
}

/**
 * Fabrique un rapporteur. `send(row)` envoie la ligne (peut échouer : on avale), `getEnv()` donne { path, ua, platform, version, lang }.
 * `report()` renvoie « sent », « ignored » (bruit), « duplicate » (déjà signalée pendant cette visite) ou « limit » (trop de rapports).
 */
export function createReporter({ send, getEnv = () => ({}), max = MAX_REPORTS }) {
  const seen = new Set();
  let count = 0;
  return {
    report(err, opts = {}) {
      try {
        const raw = buildReport(err, opts, getEnv());
        if (isNoise(raw.message, raw.stack || "")) return "ignored";
        if (seen.has(raw.fingerprint)) return "duplicate";
        if (count >= max) return "limit";
        seen.add(raw.fingerprint);
        count++;
        Promise.resolve(send(raw)).catch(() => {});
        return "sent";
      } catch { return "ignored"; }     // un rapport ne doit jamais faire planter l'appli
    },
  };
}

// ─── Branchement dans le navigateur ──────────────────────────────────────────────────────────────────────────────────
let reporter = null;

/** À appeler une fois au démarrage (main.jsx) : écoute les erreurs de la page et envoie les rapports à Supabase. Sans configuration, ne fait rien. */
export function initErrorReporting({ url, key, version, platform } = {}) {
  if (reporter || !url || !key || typeof window === "undefined") return;
  const endpoint = `${url}/rest/v1/client_errors`;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" };
  reporter = createReporter({
    send: (row) => fetch(endpoint, { method: "POST", headers, body: JSON.stringify(row), keepalive: true }),
    getEnv: () => ({
      path: window.location.pathname,
      ua: navigator.userAgent,
      platform: typeof platform === "function" ? platform() : platform,
      version,
      lang: (() => { try { return localStorage.getItem("animood_lang") || navigator.language; } catch { return navigator.language; } })(),
    }),
  });
  window.addEventListener("error", (e) => reportClientError(e.error || e.message, { source: "window.error" }));
  window.addEventListener("unhandledrejection", (e) => reportClientError(e.reason, { source: "promise" }));
}

/** Signale une erreur (utilisé par les pages de secours et par les écouteurs ci-dessus). Renvoie « off » tant que le rapport n'est pas branché. */
export const reportClientError = (err, opts) => (reporter ? reporter.report(err, opts) : "off");
