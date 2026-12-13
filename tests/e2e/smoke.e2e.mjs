// Tests dans un VRAI navigateur (Chromium) : le site construit tourne comme en ligne, branché sur une fausse base Supabase (aucun accès
// à Internet, aucune donnée réelle). Ils attrapent ce que les tests unitaires ne voient pas : page blanche au démarrage, onglet qui ne
// s'ouvre plus, lien partagé cassé, mode invité qui laisse passer une action réservée aux membres, plantage qui emporte toute l'appli.
//
//   npm run e2e                          tous les scénarios (construit le site, puis le teste ; ~2 min)
//   E2E_ONLY=liens npm run e2e           un seul scénario (mot contenu dans son nom)
//   E2E_URL=http://localhost:5173 npm run e2e    tester un site déjà lancé (npm run dev) au lieu de le construire
// Première fois sur un ordinateur : npx playwright install chromium     En cas d'échec : une capture d'écran dans tests/e2e/out/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, MockDb, seedAnime, buildSite, serve, openApp, shot, until, OUT } from "./support.mjs";
import { EDITORIAL_ARTICLES } from "../../src/constants/editorialArticles.js";

let browser, site, tmp, baseUrl;

before(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  if (process.env.E2E_URL) baseUrl = process.env.E2E_URL;
  else {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "animood-e2e-"));
    buildSite(tmp);
    site = await serve(tmp);
    baseUrl = site.url;
  }
  browser = await chromium.launch();
}, { timeout: 240_000 });

after(async () => {
  await browser?.close();
  site?.stop();
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
});

// ─── Données de test : 60 animés, deux membres (alice, qui est connectée, et bob), un sujet de forum, un post ────────────────────────
const day = (n) => new Date(Date.UTC(2026, 10, 20 - n, 12, 0, 0)).toISOString();

function makeDb() {
  const db = new MockDb();
  seedAnime(db, 60);
  const a7 = db.t.anime_cache.find((r) => r.mal_id === 7);
  Object.assign(a7, { score: 9.91, popularity: 7, episodes: 24, studios: [{ name: "MAPPA" }], year: 2023 });
  db.t.profiles.push(
    { username: "alice", name: "alice", avatar: "🎮", bio: "Fan d'animés", watched: [1, 2, 3], statuses: { 1: "completed", 3: "watchlist" }, ratings: { 1: { score: 8, moods: ["epic"] } },
      favorites: [3, 7, null, null, null], highlights: [], visibility: "everyone", visibility_allowed: [], custom_lists: [{ id: "l1", name: "Cosy night", animeIds: [2] }], updated_at: day(1) },
    { username: "bob", name: "bob", avatar: "🦊", bio: "Je regarde tout", watched: [1, 2], statuses: {}, ratings: {}, favorites: [5, null, null, null, null], highlights: [], visibility: "everyone", visibility_allowed: [], custom_lists: [], updated_at: day(2) },
  );
  db.t.follows.push({ follower: "alice", following: "bob" }, { follower: "bob", following: "alice" });
  db.t.posts = [{ id: 34, username: "bob", content: "Je viens de finir Anime 12 : une claque !", likes: [], created_at: day(1), anime_id: 12, anime_title: "Anime 12", comment_count: 0 }];
  db.t.forum_threads = [{ id: 12, username: "bob", title: "Vos animés préférés de la saison", body: "On fait le point : lesquels vous avez accrochés ?", tag: "discussion", likes: [], reply_count: 0, created_at: day(2) }];
  return db;
}

/**
 * Un scénario = un nouveau navigateur vierge + une base neuve. `seed(db)` ajuste les données, `allow` (RegExp) liste les erreurs de page
 * ATTENDUES (par exemple celle qu'un test de plantage provoque exprès) ; toute autre erreur de la page fait échouer le scénario.
 */
function scenario(name, { seed, allow, ...open } = {}, run) {
  const only = process.env.E2E_ONLY;
  test(name, { timeout: 90_000, skip: only && !name.includes(only) ? "E2E_ONLY" : false }, async () => {
    const db = makeDb();
    seed?.(db);
    const app = await openApp(browser, db, { url: baseUrl, ...open });
    try {
      await run({ ...app, db, url: baseUrl });
      const unexpected = app.errors.filter((e) => !(allow && allow.test(e)));
      assert.deepEqual(unexpected, [], "erreurs signalées par la page");
    } catch (e) {
      await shot(app.page, name);
      throw e;
    } finally {
      await app.ctx.close();
    }
  });
}

const tab = (page, label) => page.getByRole("button", { name: label }).first();
const ready = (page) => tab(page, /Moodboard/).waitFor({ timeout: 30_000 });
const seen = (loc, ms = 15_000) => loc.first().waitFor({ state: "visible", timeout: ms });
const crashes = (page) => page.locator("[data-crash]").count();
const modal = (page) => page.locator("div.fixed.inset-0.z-300");
const pathname = (page) => page.evaluate(() => window.location.pathname);

// ─── 1. Démarrage et onglets ──────────────────────────────────────────────────────────────────────────────────────────
scenario("démarrage : chaque onglet s'ouvre sans erreur", {}, async ({ page }) => {
  await ready(page);
  await seen(page.getByText(/Trouve ton prochain anime selon ton humeur/));
  await tab(page, /Feed/).click();
  await seen(page.getByText(/Je viens de finir Anime 12/));
  await tab(page, /Search/).click();
  await until(async () => (await page.locator("[data-quick-anime]").count()) >= 10, 15_000);
  assert.ok((await page.locator("[data-quick-anime]").count()) >= 10, "les affiches de la recherche s'affichent");
  await tab(page, /Forum/).click();
  await seen(page.getByText(/Vos animés préférés de la saison/));
  await tab(page, /Profil/).click();
  await seen(page.getByText(/alice/));
  await tab(page, /Moodboard/).click();
  await seen(page.getByText(/Trouve ton prochain anime selon ton humeur/));
  assert.equal(await crashes(page), 0, "aucune page de secours affichée");
});

// ─── 2. Carte de survol : noter depuis une affiche ────────────────────────────────────────────────────────────────────
scenario("carte de survol : dix étoiles, un clic note l'animé", {}, async ({ page, db }) => {
  await ready(page);
  await tab(page, /Search/).click();
  const poster = page.locator('[data-quick-anime="7"]:visible').first();   // « :visible » : les autres onglets restent montés (cachés) et peuvent porter la même affiche
  await seen(poster);
  const b = await poster.boundingBox();
  await page.mouse.move(b.x - 30, b.y - 30);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  const card = page.locator("[data-quick-card]");
  await seen(card);
  assert.equal(await card.locator("[data-quick-star]").count(), 10, "dix étoiles");
  await card.locator('[data-quick-star="8"]').click();
  const saved = await until(() => db.t.profiles.find((p) => p.username === "alice").ratings?.[7]?.score === 8);
  assert.ok(saved, "la note 8 est enregistrée dans le profil");
});

// ─── 3. Liens partageables ────────────────────────────────────────────────────────────────────────────────────────────
scenario("liens : une adresse partagée ouvre son contenu, « retour » le referme", {}, async ({ page, url }) => {
  await ready(page);
  const links = [
    ["/anime/7", /Anime 7/],
    ["/u/bob", /Je regarde tout/],
    ["/forum/12", /Vos animés préférés de la saison/],
    ["/post/34", /Je viens de finir Anime 12/],
  ];
  for (const [route, probe] of links) {
    await page.goto(url + route);
    await seen(modal(page), 30_000);
    await seen(modal(page).getByText(probe), 30_000);
    assert.equal(await pathname(page), route, `l'adresse ${route} reste affichée tant que la fenêtre est ouverte`);
    await page.goBack();
    assert.ok(await until(async () => (await modal(page).count()) === 0, 8000), `« retour » referme ${route}`);
    assert.equal(await pathname(page), "/", `retour à l'accueil après ${route}`);
  }
});

scenario("liens : le bouton Partager copie l'adresse du site", {}, async ({ page, ctx, url }) => {
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: url });
  await page.goto(url + "/anime/7");
  await seen(modal(page), 30_000);
  await page.getByRole("button", { name: "Partager le lien" }).first().click();
  await seen(page.getByText("Lien copié !"), 5000);
  const copied = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  if (copied !== null) assert.equal(copied, "https://animood.me/anime/7");
});

// ─── 3b. Page d'arrivée : un lien s'ouvre comme une PAGE, pas comme une fenêtre posée sur l'accueil flouté ─────────────────────────
const landingPage = (page) => page.locator("[data-landing-page]");

scenario("page d'arrivée : le lien s'ouvre comme une page, « Ouvrir AniMood » mène à l'appli", {}, async ({ page, url }) => {
  await ready(page);
  await page.goto(url + "/anime/7");
  await seen(landingPage(page), 30_000);
  await seen(landingPage(page).getByText(/Anime 7/), 30_000);
  const bg = await landingPage(page).evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.ok(!/rgba\(0, 0, 0, 0\)|transparent/.test(bg), `fond plein : l'accueil ne transparaît pas (${bg})`);
  assert.equal(await pathname(page), "/anime/7", "l'adresse reste affichée");
  await page.evaluate(() => { document.title = "Anime 7 — AniMood"; });   // comme en ligne : api/share.js met le titre du contenu
  await page.getByRole("button", { name: /Ouvrir AniMood/ }).click();
  assert.ok(await until(async () => (await modal(page).count()) === 0, 8000), "la page se ferme");
  await seen(page.getByText(/Trouve ton prochain anime selon ton humeur/));
  assert.equal(await pathname(page), "/", "retour à l'accueil");
  assert.equal(await page.title(), "AniMood — Trouve l'animé qui correspond à ton humeur", "le titre de l'onglet est remis");
  // ensuite, une fiche ouverte depuis l'appli est une fenêtre ordinaire
  await tab(page, /Search/).click();
  const poster = page.locator('[data-quick-anime="7"]:visible').first();
  await seen(poster);
  await poster.click();
  await seen(modal(page), 15_000);
  assert.equal(await landingPage(page).count(), 0, "une fiche ouverte depuis l'appli reste une fenêtre");
});

scenario("page d'arrivée : une fiche ouverte par-dessus la page reste une fenêtre", {}, async ({ page, url }) => {
  await ready(page);
  await page.goto(url + "/u/bob");
  await seen(landingPage(page), 30_000);
  await seen(landingPage(page).getByText(/Je regarde tout/), 30_000);
  await landingPage(page).locator('[data-quick-anime="5"]').first().click();
  assert.ok(await until(async () => (await modal(page).count()) === 2, 15_000), "la fiche s'ouvre par-dessus");
  assert.equal(await landingPage(page).count(), 1, "une seule page d'arrivée : la fiche est une fenêtre");
});

scenario("profil : « Partager » sur la fiche d'un membre et sur son propre profil", {}, async ({ page, ctx, url }) => {
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: url });
  const copiedLink = () => page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  await ready(page);
  await tab(page, /Profil/).click();
  await seen(page.getByText("Fan d'animés"));
  await page.getByRole("button", { name: "Partager le lien" }).first().click();
  await seen(page.getByText("Lien copié !"), 5000);
  const mine = await copiedLink();
  if (mine !== null) assert.equal(mine, "https://animood.me/u/alice");
  await page.goto(url + "/u/bob");
  await seen(modal(page).getByText(/Je regarde tout/), 30_000);
  await modal(page).getByRole("button", { name: "Partager le lien" }).first().click();
  await seen(page.getByText("Lien copié !"), 5000);
  const his = await copiedLink();
  if (his !== null) assert.equal(his, "https://animood.me/u/bob");
});

// ─── 4. Mode invité (visite sans compte) ──────────────────────────────────────────────────────────────────────────────────
scenario("invité : lecture seule, profil et note réservés aux membres", { guest: true }, async ({ page }) => {
  await ready(page);
  await seen(page.getByText(/Trouve ton prochain anime selon ton humeur/));
  await tab(page, /Profil/).click();
  await seen(page.getByText("Réservé aux membres"));
  await tab(page, /Search/).click();
  const poster = page.locator('[data-quick-anime="7"]:visible').first();   // « :visible » : les autres onglets restent montés (cachés) et peuvent porter la même affiche
  await seen(poster);
  const b = await poster.boundingBox();
  await page.mouse.move(b.x - 30, b.y - 30);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  const card = page.locator("[data-quick-card]");
  await seen(card);
  assert.equal(await card.locator("[data-quick-star]").count(), 0, "pas d'étoiles de notation pour un invité");
  await seen(card.getByText(/Connecte-toi pour noter cet animé/));
});

scenario("invité : le lien d'un profil invite à se connecter", { guest: true, path: "/u/bob" }, async ({ page }) => {
  await seen(page.getByText("Profil d'un membre"), 30_000);
  assert.ok(await page.getByRole("button", { name: "Se connecter" }).first().isVisible(), "bouton « Se connecter »");
});

// ─── 5. Profil : « Derniers vus » et liste Favoris ────────────────────────────────────────────────────────────────────────
// (régression du 29/11 : « Derniers vus » affichait les 5 plus grands numéros d'animé au lieu des derniers vus, et le cœur de la fiche
//  écrivait dans le top 5 du profil au lieu de la liste Favoris)
scenario("profil : « Derniers vus » suit l'ordre des vus, le cœur de la fiche n'écrit que dans la liste Favoris",
  {
    seed: (db) => {
      const alice = db.t.profiles.find((p) => p.username === "alice");
      // 50 à 55 sont « complétés » (comme après un import) ; 3 puis 4 ont été regardés EN DERNIER, sans statut
      Object.assign(alice, { watched: [50, 51, 52, 53, 54, 55, 3, 4], statuses: Object.fromEntries([50, 51, 52, 53, 54, 55].map((i) => [i, "completed"])), favorites: [20, null, 22, null, null], highlights: [] });
    },
  },
  async ({ page, db, url }) => {
    const alice = () => db.t.profiles.find((p) => p.username === "alice");
    await ready(page);
    await tab(page, /Profil/).click();
    const recent = () => page.evaluate(() => {
      const title = [...document.querySelectorAll("div")].find((d) => d.children.length === 0 && /Derniers vus/.test(d.textContent));
      return [...(title?.nextElementSibling?.querySelectorAll("[data-quick-anime]") || [])].map((e) => Number(e.getAttribute("data-quick-anime")));
    });
    assert.ok(await until(async () => JSON.stringify(await recent()) === "[4,3,55,54,53]", 15_000), `les derniers animés vus d'abord, pas les plus grands numéros (${JSON.stringify(await recent())})`);
    const body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    assert.ok(/top 5/i.test(body) && !/highlight/i.test(body), "le top 5 s'appelle « Top 5 », plus de « Highlights »");

    // le cœur de la fiche d'un animé : liste Favoris, jamais le top 5
    await page.goto(url + "/anime/7");
    await seen(modal(page).getByText(/Anime 7/), 30_000);
    const heart = modal(page).last().locator('button:not([title]):has-text("🤍"), button:not([title]):has-text("❤️")').first();
    await seen(heart, 15_000);
    await heart.click();
    assert.ok(await until(() => alice().highlights.includes(7)), "le cœur ajoute l'animé à la liste Favoris (colonne highlights)");
    assert.deepEqual(alice().favorites, [20, null, 22, null, null], "…et ne touche pas au top 5 du profil");
    await heart.click();
    assert.ok(await until(() => !alice().highlights.includes(7)), "re-clic : retiré de la liste Favoris");
    assert.deepEqual(alice().favorites, [20, null, 22, null, null], "…top 5 toujours intact");
  });

// ─── 6. Page de secours : un plantage ne doit pas emporter toute l'appli ──────────────────────────────────────────────────
scenario("plantage dans une fenêtre : page de secours, l'appli continue, l'erreur est signalée",
  { seed: (db) => { db.t.profiles.find((p) => p.username === "bob").favorites = "oups"; }, allow: /filter is not a function|favorites|oups/i },
  async ({ page, db, url }) => {
    await ready(page);
    await page.goto(url + "/u/bob");
    await seen(page.locator('[data-crash="modal"]'), 30_000);
    assert.ok(await tab(page, /Moodboard/).isVisible(), "l'en-tête de l'appli est toujours là");
    const reported = await until(() => (db.t.client_errors || []).some((r) => /boundary:modal/.test(r.source)), 8000);
    assert.ok(reported, "l'erreur est envoyée dans client_errors");
    const row = db.t.client_errors.find((r) => /boundary:modal/.test(r.source));
    assert.ok(row.message && row.fingerprint && row.path === "/u/*", "le rapport porte message, empreinte et page (sans le pseudo)");
    assert.ok(!/@animood\.me/.test(JSON.stringify(row)) && !/bob/.test(row.path), "ni adresse e-mail ni pseudo dans le rapport");
    await page.getByRole("button", { name: "Fermer" }).click();
    assert.ok(await until(async () => (await page.locator("[data-crash]").count()) === 0, 5000), "la page de secours se ferme");
    await tab(page, /Search/).click();
    assert.ok(await until(async () => (await page.locator("[data-quick-anime]").count()) >= 10, 15_000), "le reste de l'appli marche");
  });

scenario("plantage dans un onglet : le reste de l'appli reste utilisable",
  { seed: (db) => { db.t.forum_threads[0].title = { oups: true }; }, allow: /Objects are not valid|oups/i },
  async ({ page, db }) => {
    await ready(page);
    await tab(page, /Forum/).click();
    await seen(page.locator('[data-crash="view"]'), 15_000);
    assert.ok(await tab(page, /Search/).isVisible(), "la barre d'onglets est toujours là");
    assert.ok(await until(() => (db.t.client_errors || []).some((r) => /boundary:view/.test(r.source)), 8000), "l'erreur est envoyée dans client_errors");
    await tab(page, /Search/).click();
    assert.ok(await until(async () => (await page.locator("[data-quick-anime]").count()) >= 10, 15_000), "un autre onglet marche");
    assert.equal(await crashes(page), 0, "changer d'onglet efface la page de secours");
  });

// ─── 7. Articles du Forum : fenêtre de lecture large, une section à la fois ───────────────────────────────────────────────
// `?articles=all` garde les articles affichés même après leur date de fin : le test ne dépend pas du jour où il tourne.
const ARTICLE = EDITORIAL_ARTICLES[0];
const openArticle = async (page) => {
  await ready(page);
  await tab(page, /Forum/).click();
  await seen(page.getByRole("button", { name: /Lire l'article/ }));
  await page.getByRole("button", { name: /Lire l'article/ }).first().click();
  await seen(page.locator("article"));
};
const visiblePanels = (page) => page.locator('[role="tabpanel"]:visible');
// Taille de mise en page (offsetWidth/Height) : la fenêtre s'ouvre en grossissant (transform), ce que boundingBox() mesurerait en route.
const articleSize = (page) => page.locator("article").evaluate((el) => ({ w: el.offsetWidth, h: el.offsetHeight }));
const panelHeading = async (page) => (await visiblePanels(page).first().locator("h3").textContent()).trim();

scenario("forum : l'article s'ouvre en fenêtre large, une section à la fois, onglets au clavier", { path: "/?articles=all" }, async ({ page }) => {
  await openArticle(page);
  const tabs = page.getByRole("tab");
  assert.equal(await tabs.count(), ARTICLE.sections.length, "un onglet par section");
  assert.equal(await visiblePanels(page).count(), 1, "une seule section affichée à la fois");
  assert.equal(await panelHeading(page), ARTICLE.sections[0].heading.fr, "la première section est affichée à l'ouverture");
  // La fenêtre doit rester large et basse (c'est ce qui était reproché à l'ancienne : 768 px de large pour deux fois sa hauteur de contenu).
  const size = await articleSize(page);
  const vh = page.viewportSize().height;
  assert.ok(size.w / size.h >= 1.5 && size.h <= vh * 0.8, `fenêtre large et basse (obtenu ${size.w}x${size.h} dans ${vh} px de haut)`);
  // Un clic change la section affichée, sans changer la taille de la fenêtre.
  await tabs.nth(1).click();
  assert.equal(await panelHeading(page), ARTICLE.sections[1].heading.fr, "l'onglet affiche sa section");
  assert.equal(await visiblePanels(page).count(), 1);
  assert.equal(await tabs.nth(1).getAttribute("aria-selected"), "true");
  assert.deepEqual(await articleSize(page), size, "la fenêtre garde la même taille d'un onglet à l'autre");
  // Clavier : Fin → dernière section (le focus suit), flèche droite → retour à la première, Début et flèche gauche.
  await page.keyboard.press("End");
  assert.equal(await panelHeading(page), ARTICLE.sections.at(-1).heading.fr, "Fin affiche la dernière section");
  assert.ok(await tabs.last().evaluate((el) => el === document.activeElement), "le focus suit l'onglet choisi");
  await page.keyboard.press("ArrowRight");
  assert.equal(await panelHeading(page), ARTICLE.sections[0].heading.fr, "la flèche droite boucle sur la première section");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await panelHeading(page), ARTICLE.sections.at(-1).heading.fr, "la flèche gauche boucle sur la dernière section");
  await page.keyboard.press("Home");
  assert.equal(await panelHeading(page), ARTICLE.sections[0].heading.fr, "Début affiche la première section");
  // Fermeture par la croix.
  await page.locator("article").getByRole("button", { name: "Fermer" }).click();
  assert.ok(await until(async () => (await page.locator("article").count()) === 0, 5000), "la fenêtre se ferme");
});

scenario("forum : l'article sur téléphone, onglets qui défilent, une section à la fois",
  { path: "/?articles=all", viewport: { width: 390, height: 844 }, touch: true },
  async ({ page }) => {
    await openArticle(page);
    const tabs = page.getByRole("tab");
    assert.equal(await tabs.count(), ARTICLE.sections.length, "un onglet par section");
    assert.equal(await visiblePanels(page).count(), 1, "une seule section affichée à la fois");
    await tabs.nth(2).click();
    assert.equal(await panelHeading(page), ARTICLE.sections[2].heading.fr, "l'onglet touché affiche sa section");
    assert.equal(await visiblePanels(page).count(), 1);
    assert.ok((await articleSize(page)).w <= 390, "la fenêtre tient dans l'écran");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, "pas de défilement horizontal de la page");
    await page.locator("article").getByRole("button", { name: "Fermer" }).click();
    assert.ok(await until(async () => (await page.locator("article").count()) === 0, 5000), "la fenêtre se ferme");
  });
