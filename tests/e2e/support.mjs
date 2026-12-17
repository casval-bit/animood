// Outils des tests dans un navigateur (tests/e2e) : le site CONSTRUIT (comme en ligne), servi tel quel, avec une fausse base Supabase
// (tests/helpers/mockDb.mjs). Aucun accès au vrai Supabase ni à Internet : tout ce qui n'est pas local est coupé.
import { chromium } from "playwright";
import { spawn, spawnSync } from "node:child_process";
import net from "node:net";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { MockDb, makeJwt, seedAnime } from "../helpers/mockDb.mjs";

export { chromium, MockDb, seedAnime };
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const OUT = path.join(ROOT, "tests", "e2e", "out");          // captures d'écran des échecs (ignoré par git)
export const REF = "pjkvhhxwjzpmxmhdhwcp";                          // identifiant du projet Supabase, dans l'adresse de son API
const VITE = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Attend qu'une condition devienne vraie (sondée toutes les 100 ms) ; renvoie false si le délai est dépassé. */
export async function until(fn, ms = 6000) {
  const t0 = Date.now();
  for (;;) {
    let v = false;
    try { v = await fn(); } catch { /* pas encore */ }
    if (v) return true;
    if (Date.now() - t0 > ms) return false;
    await sleep(100);
  }
}

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
  s.on("error", reject);
});

/** Construit le site dans `outDir` (comme « npm run build », mais ailleurs que dans dist/). */
export function buildSite(outDir) {
  const r = spawnSync(process.execPath, [VITE, "build", "--outDir", outDir, "--emptyOutDir"], { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) throw new Error("la construction du site a échoué :\n" + (r.stdout || "") + (r.stderr || ""));
}

/** Vrai si l'adresse répond « 200 ». Connexion locale directe (ni fetch ni proxy), sans rien laisser ouvert. */
const answers = (url) => new Promise((resolve) => {
  const req = http.get(url, { agent: false, timeout: 2000 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
  req.on("timeout", () => req.destroy());
  req.on("error", () => resolve(false));
});

/**
 * Sert le site construit (vite preview : toute adresse inconnue renvoie l'appli, comme /anime/7 en ligne).
 * On ne lit PAS le texte de vite pour savoir s'il est prêt : sur GitHub (variable CI) il est coloré, « Local » y est coupé par des codes de
 * couleur, et un test sur ce mot n'aboutissait jamais (60 s perdues, puis le contrôle restait bloqué jusqu'à la limite de 20 min). On interroge
 * l'adresse jusqu'à ce qu'elle réponde. Si vite s'arrête ou ne répond pas à temps, on l'éteint et on le dit : sinon le test ne se termine jamais.
 */
export async function serve(outDir) {
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const env = { ...process.env, BROWSER: "none", NO_COLOR: "1" };   // NO_COLOR : messages de vite lisibles dans le journal
  delete env.FORCE_COLOR;
  const proc = spawn(process.execPath, [VITE, "preview", "--outDir", outDir, "--port", String(port), "--strictPort", "--host", "127.0.0.1"], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], env });
  let out = "", exited = null;
  proc.stdout.on("data", (d) => { out += d; }); proc.stderr.on("data", (d) => { out += d; });
  proc.on("exit", (code, signal) => { exited = code ?? signal ?? "?"; });
  const up = await until(async () => exited !== null || (await answers(url + "/")), 60000);
  if (exited !== null || !up) {
    proc.kill();
    throw new Error(exited !== null ? `vite preview s'est arrêté (${exited})\n${out}` : `vite preview ne répond pas sur ${url}\n${out}`);
  }
  return { url, stop: () => proc.kill() };
}

/**
 * Ouvre l'appli dans un nouveau contexte de navigateur.
 *   user  : pseudo du membre connecté (session Supabase injectée) ; `guest: true` : visiteur sans compte (mode invité)
 *   path  : adresse à ouvrir (ex. "/anime/7")        desktop : simule l'appli de bureau       touch : téléphone (pas de survol)
 *   lang  : langue enregistrée dans les Paramètres ("fr" par défaut ; `null` = rien d'enregistré, comme à la toute première visite)
 *   locale: langue du navigateur (par défaut celle de `lang`) ; sert à vérifier que l'appli ne la devine pas
 *   adult : réglage « Contenu pour adultes » enregistré dans les Paramètres ("hide" | "blur" | "show") ; rien d'enregistré par défaut (= « masqué »)
 *   dpr   : densité de pixels de l'écran (2 = écran « retina » / téléphone récent) ; 1 par défaut
 *   now   : fige la date de la page (Date, millisecondes ou texte) : pour un écran qui dépend du jour (le bloc de fin d'année s'arrête le 15 janvier 2027) ; les minuteries continuent de tourner
 * Renvoie { page, ctx, errors } ; `errors` collecte les erreurs de la page (pageerror et console.error hors réseau).
 */
export async function openApp(browser, db, { url, user = "alice", guest = false, lang = "fr", locale, theme = "dark", path: startPath = "/", viewport = { width: 1280, height: 860 }, touch = false, desktop = false, now, dpr, adult } = {}) {
  const ctx = await browser.newContext({
    viewport, locale: locale || (lang === "fr" ? "fr-FR" : "en-US"), serviceWorkers: "block",
    ...(dpr ? { deviceScaleFactor: dpr } : {}),
    ...(touch ? { hasTouch: true, isMobile: true } : {}),
  });
  if (now !== undefined) await ctx.clock.setFixedTime(now);
  const email = `${user}@animood.me`;
  const session = guest ? null : {
    access_token: makeJwt(email), refresh_token: "r-" + user, token_type: "bearer", expires_in: 864000, expires_at: Math.floor(Date.now() / 1000) + 864000,
    user: { id: "u-" + user, aud: "authenticated", role: "authenticated", email, user_metadata: { full_name: user }, app_metadata: {}, created_at: new Date().toISOString() },
  };
  await ctx.addInitScript(({ key, session, guest, lang, theme, desktop, adult }) => {
    try {
      if (session) localStorage.setItem(key, JSON.stringify(session));
      if (guest) localStorage.setItem("animood_guest", "1");
      if (lang) localStorage.setItem("animood_lang", lang);
      if (adult) localStorage.setItem("animood_adult", adult);
      localStorage.setItem("animood_theme", theme);
    } catch { /* stockage bloqué */ }
    if (desktop) window.animood = new Proxy({ isDesktop: true }, { get: (t, p) => (p in t ? t[p] : typeof p === "string" && /^on[A-Z]/.test(p) ? () => () => {} : () => Promise.resolve(null)) });
  }, { key: `sb-${REF}-auth-token`, session, guest, lang, theme, desktop, adult });

  await ctx.route(`https://${REF}.supabase.co/**`, async (route) => {
    const req = route.request();
    const res = db.handle({ method: req.method(), url: req.url(), headers: req.headers(), body: req.postData() });
    await route.fulfill({ status: res.status, headers: res.headers, body: res.body });
  });
  // Tout le reste d'Internet (polices, affiches, jeux d'API…) est coupé : les tests ne dépendent de rien d'extérieur
  await ctx.route((u) => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) && u.protocol.startsWith("http") && !u.hostname.endsWith(".supabase.co"), (route) => route.abort());

  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR|WebSocket|favicon/.test(m.text())) errors.push("console: " + m.text().slice(0, 300)); });
  await page.goto(url + startPath, { waitUntil: "domcontentloaded" });
  return { page, ctx, errors };
}

/** Capture d'écran d'un échec : tests/e2e/out/<scénario>-<n>.png */
export async function shot(page, name) {
  try { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, name.replace(/[^\w-]+/g, "_") + ".png") }); } catch { /* la page est peut-être déjà fermée */ }
}
