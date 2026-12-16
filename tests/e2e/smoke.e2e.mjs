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
import { LITE_COLUMNS } from "../../src/utils/animeLiteQuery.js";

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
 *
 * E2E_RETRIES=1 (réglé par le contrôle automatique GitHub, jamais sur ton ordinateur) : un scénario qui échoue est rejoué UNE fois, dans un navigateur
 * neuf, avant de compter comme raté. Une vraie panne échoue aux deux essais ; une machine partagée et lente, très rarement. Le premier échec reste
 * écrit dans le journal (« ⚠ scénario instable ») et sa capture d'écran est gardée : on ne cache rien, on évite juste une croix rouge pour rien.
 */
function scenario(name, { seed, allow, ...open } = {}, run) {
  const only = process.env.E2E_ONLY;
  const retries = Math.max(0, Math.min(2, Number(process.env.E2E_RETRIES) || 0));
  test(name, { timeout: 90_000 * (retries + 1), skip: only && !name.includes(only) ? "E2E_ONLY" : false }, async () => {
    for (let attempt = 0; ; attempt++) {
      const db = makeDb();
      seed?.(db);
      const app = await openApp(browser, db, { url: baseUrl, ...open });
      try {
        await run({ ...app, db, url: baseUrl });
        const unexpected = app.errors.filter((e) => !(allow && allow.test(e)));
        assert.deepEqual(unexpected, [], "erreurs signalées par la page");
        if (attempt) console.warn(`⚠ scénario instable : « ${name} » a réussi à l'essai ${attempt + 1}`);
        return;
      } catch (e) {
        await shot(app.page, attempt ? `${name} (essai ${attempt + 1})` : name);
        if (attempt >= retries) throw e;
        console.warn(`⚠ scénario instable : « ${name} » a échoué à l'essai ${attempt + 1}, il est rejoué. Cause : ${String(e?.message ?? e).split("\n")[0].slice(0, 300)}`);
      } finally {
        await app.ctx.close();
      }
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

// ─── 8. Listes : réordonner par glisser-déposer ───────────────────────────────────────────────────────────────────────────
// Une liste perso (« Anime 2026 » par exemple) et la liste Favoris se trient à la main : à la souris on attrape une affiche n'importe où et on la dépose
// ailleurs ; sur téléphone on la prend par la barre ⠿ sous l'affiche ; au clavier, Maj + flèches. L'ordre est enregistré dans le profil.
const LIST_IDS = [10, 11, 12, 13, 14, 15];
const moved = (ids, from, to) => { const a = [...ids]; a.splice(to, 0, a.splice(from, 1)[0]); return a; };
const aliceOf = (db) => db.t.profiles.find((p) => p.username === "alice");
const seedLists = (db) => {
  Object.assign(aliceOf(db), {
    custom_lists: [{ id: "l2", name: "Anime 2026", animeIds: LIST_IDS }, { id: "l1", name: "Cosy night", animeIds: [2] }],
    highlights: [20, 21, 22, 23, 24],
  });
};
const savedList = (db) => aliceOf(db).custom_lists.find((l) => l.id === "l2").animeIds.map(Number);
const sortItems = (page) => page.locator("[data-sort-item]");
const sortOrder = (page) => sortItems(page).evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-sort-id"))));
const visibleText = (page, text) => page.getByText(text, { exact: true }).locator("visible=true").first();
// Profil → onglet Listes → ouvre la liste de ce nom (« Favoris » pour la liste du cœur), attend que toutes les affiches soient chargées.
const openProfileList = async (page, name) => {
  await ready(page);
  await tab(page, /Profil/).click();
  await page.getByRole("button", { name: /Listes/ }).first().click();
  await visibleText(page, name).click();
  await seen(sortItems(page));
  assert.ok(await until(async () => (await sortItems(page).locator("[data-quick-anime]").count()) === (await sortItems(page).count()), 15_000), "toutes les affiches de la liste sont chargées");
};
// Souris : attrape l'affiche n°`from` (n'importe où dessus), la conduit sur la case n°`to` ; `drop: false` garde le bouton enfoncé.
const dragPoster = async (page, from, to, { drop = true } = {}) => {
  const a = await sortItems(page).nth(from).boundingBox();
  const b = await sortItems(page).nth(to).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 16, a.y + a.height / 2 + 16, { steps: 4 });   // plus de 6 px : le glisser démarre
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  if (drop) await page.mouse.up();
};

scenario("listes : un glisser-déposer à la souris réordonne la liste, l'ordre est enregistré", { seed: seedLists }, async ({ page, db }) => {
  await openProfileList(page, "Anime 2026");
  assert.deepEqual(await sortOrder(page), LIST_IDS, "l'ordre affiché est celui de la liste");
  assert.equal(await page.locator('[data-testid="rank-badge"]').count(), LIST_IDS.length, "un numéro de place sur chaque affiche");
  await seen(page.getByText(/Glisse les affiches pour changer l'ordre/));

  // 1. la 5e affiche déposée à la 1re place ; pendant le glissement : affiche soulevée, case en pointillés, pas de carte de survol
  await dragPoster(page, 4, 0, { drop: false });
  await seen(page.locator('[data-lifted="1"]'), 5000);
  assert.equal(await page.locator("[data-sort-slot]").count(), 1, "une case en pointillés marque la place visée");
  assert.equal(await page.locator("[data-quick-card]").count(), 0, "pas de carte de survol pendant le glissement");
  await page.mouse.up();
  const first = moved(LIST_IDS, 4, 0);
  assert.ok(await until(() => savedList(db).join() === first.join()), `l'ordre est enregistré dans le profil (obtenu ${savedList(db)})`);
  assert.deepEqual(await sortOrder(page), first, "la grille affiche le nouvel ordre");
  assert.ok(await until(async () => (await page.locator('[data-lifted="1"]').count()) === 0, 3000), "l'affiche est reposée");
  assert.equal(await sortItems(page).count(), LIST_IDS.length, "la fenêtre reste ouverte après le dépôt");
  assert.deepEqual(aliceOf(db).highlights, [20, 21, 22, 23, 24], "la liste Favoris n'est pas touchée");
  assert.deepEqual(aliceOf(db).favorites, [3, 7, null, null, null], "le top 5 du profil non plus");

  // 2. Échap pendant le glissement : rien ne bouge, la fenêtre reste ouverte
  await dragPoster(page, 1, 4, { drop: false });
  await seen(page.locator('[data-lifted="1"]'), 5000);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await until(async () => (await page.locator('[data-lifted="1"]').count()) === 0, 3000);
  assert.deepEqual(savedList(db), first, "Échap annule : l'ordre enregistré ne change pas");
  assert.deepEqual(await sortOrder(page), first, "…ni l'ordre affiché");
  assert.equal(await sortItems(page).count(), LIST_IDS.length, "Échap ne ferme pas la fenêtre pendant un glissement");

  // 3. lâcher au-dessus du fond de la fenêtre ne la ferme pas (le clic de fin de glissement est avalé) ; l'affiche va à la case la plus proche, ici la 1re
  const grabbed = first[2];
  await dragPoster(page, 2, 3, { drop: false });
  await seen(page.locator('[data-lifted="1"]'), 5000);
  await page.mouse.move(8, 8, { steps: 10 });
  await page.mouse.up();
  assert.ok(await until(() => savedList(db)[0] === grabbed), "déposée hors de la fenêtre : elle prend la case la plus proche");
  assert.equal(await sortItems(page).count(), LIST_IDS.length, "relâcher sur le fond ne ferme pas la fenêtre");
  const afterOutside = savedList(db);
  assert.deepEqual([...afterOutside].sort((x, y) => x - y), LIST_IDS, "aucun animé perdu ni dupliqué");

  // 4. clavier : Maj + flèche droite décale d'une place (le focus suit l'affiche), Maj + Début l'envoie en tête
  await sortItems(page).nth(3).locator("button").first().focus();
  await page.keyboard.press("Shift+ArrowRight");
  const step = moved(afterOutside, 3, 4);
  assert.ok(await until(() => savedList(db).join() === step.join()), `Maj + → décale d'une place (obtenu ${savedList(db)})`);
  assert.ok(await page.evaluate(() => !!document.activeElement?.closest("[data-sort-item]")), "le focus reste sur l'affiche déplacée");
  await page.keyboard.press("Shift+Home");
  const head = moved(step, 4, 0);
  assert.ok(await until(() => savedList(db).join() === head.join()), `Maj + Début l'envoie en tête (obtenu ${savedList(db)})`);
  assert.match(await page.locator("[data-sort-status]").first().textContent(), /place 1 sur 6/, "le déplacement est annoncé aux lecteurs d'écran");

  // 5. un simple clic (sans glisser) n'ordonne rien : il ouvre la fiche de l'animé
  await sortItems(page).nth(1).locator("button").first().click();
  assert.ok(await until(async () => (await sortItems(page).count()) === 0, 8000), "un clic ouvre la fiche (la liste se ferme)");
  assert.deepEqual(savedList(db), head, "un simple clic ne change pas l'ordre");
  assert.equal(await crashes(page), 0);
});

scenario("listes : la liste Favoris se réordonne aussi, sans toucher aux autres listes", { seed: seedLists }, async ({ page, db }) => {
  await openProfileList(page, "Favoris");
  assert.deepEqual(await sortOrder(page), [20, 21, 22, 23, 24], "l'ordre des favoris");
  await dragPoster(page, 3, 0);
  const next = moved([20, 21, 22, 23, 24], 3, 0);
  assert.ok(await until(() => aliceOf(db).highlights.join() === next.join()), `l'ordre des favoris est enregistré (obtenu ${aliceOf(db).highlights})`);
  assert.deepEqual(await sortOrder(page), next);
  assert.deepEqual(savedList(db), LIST_IDS, "la liste « Anime 2026 » n'est pas touchée");
  assert.deepEqual(aliceOf(db).favorites, [3, 7, null, null, null], "le top 5 non plus");
  assert.equal(await sortItems(page).count(), 5, "la fenêtre reste ouverte");
});

scenario("listes : sur téléphone, on glisse une affiche par sa barre ⠿ ; un appui sur l'affiche ouvre la fiche",
  { seed: seedLists, viewport: { width: 390, height: 844 }, touch: true },
  async ({ page, ctx, db }) => {
    await openProfileList(page, "Anime 2026");
    assert.equal(await page.locator("[data-sort-handle]:visible").count(), LIST_IDS.length, "une barre de saisie sous chaque affiche");
    await seen(page.getByText(/Glisse la barre/));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, "pas de défilement horizontal de la page");

    // Doigt posé / déplacé / levé par le protocole du navigateur (Playwright n'a pas de glisser tactile prêt à l'emploi)
    const cdp = await ctx.newCDPSession(page);
    const finger = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1, radiusX: 6, radiusY: 6, force: 1 }] });
    const scroller = sortItems(page).first().locator('xpath=ancestor::div[contains(@class,"overflow-y-auto")][1]');
    const scrollBefore = await scroller.evaluate((el) => el.scrollTop);
    const h = await sortItems(page).nth(4).locator("[data-sort-handle]").boundingBox();
    const to = await sortItems(page).nth(0).boundingBox();
    const sx = h.x + h.width / 2, sy = h.y + h.height / 2, tx = to.x + to.width / 2, ty = to.y + to.height / 2;
    await finger("touchStart", sx, sy);
    for (let k = 1; k <= 12; k++) { await finger("touchMove", sx + ((tx - sx) * k) / 12, sy + ((ty - sy) * k) / 12); await page.waitForTimeout(30); }
    await seen(page.locator('[data-lifted="1"]'), 5000);
    assert.equal(await page.locator("[data-quick-card]").count(), 0, "pas de carte de survol pendant le glissement");
    await finger("touchEnd");
    const first = moved(LIST_IDS, 4, 0);
    assert.ok(await until(() => savedList(db).join() === first.join()), `glisser la barre réordonne et enregistre (obtenu ${savedList(db)})`);
    assert.deepEqual(await sortOrder(page), first, "la grille affiche le nouvel ordre");
    assert.equal(await scroller.evaluate((el) => el.scrollTop), scrollBefore, "la fenêtre n'a pas défilé pendant le glissement");
    assert.equal(await sortItems(page).count(), LIST_IDS.length, "la fenêtre reste ouverte");

    // un appui sur l'affiche elle-même (hors barre) n'ordonne rien : il ouvre la fiche.
    // On laisse finir l'animation d'arrivée de l'affiche lâchée (170 ms), et si le navigateur perd ce doigt simulé (machine très chargée), on réappuie :
    // ce qu'on vérifie, c'est qu'un appui OUVRE la fiche sans réordonner, pas que le premier doigt simulé arrive toujours.
    await page.waitForTimeout(300);
    const poster = sortItems(page).nth(2).locator("button").first();
    let closed = false;
    for (let attempt = 0; attempt < 3 && !closed; attempt++) {
      await poster.tap({ timeout: 5000 }).catch(() => {});
      closed = await until(async () => (await sortItems(page).count()) === 0, 4000);
    }
    assert.ok(closed, "un appui ouvre la fiche (la liste se ferme)");
    assert.deepEqual(savedList(db), first, "un simple appui ne change pas l'ordre");
  });

// ─── 9. Classement : la liste « Anime 2026 AniMood » (classement complet de la communauté), en lecture seule ───────────────────────
// Sept animés de 2026 reçoivent des votes (3 / 2 / 1 points). Ordre attendu : 9003 (11 pts), puis 9005 et 9001 (8 pts chacun, mêmes n°1 et mêmes votes :
// l'animé le plus populaire passe devant), 9002 (7), 9004 (4), 9007 (3), 9006 (1). Les trois premiers sont le podium du bloc de fin d'année.
const RANKED = [9003, 9005, 9001, 9002, 9004, 9007, 9006];
const seedAwards = (db) => {
  const tpl = db.t.anime_cache[0];
  const popularity = { 9001: 30, 9002: 40, 9003: 10, 9004: 50, 9005: 20, 9006: 60, 9007: 70 };
  for (const [id, pop] of Object.entries(popularity)) {
    db.t.anime_cache.push({ ...tpl, mal_id: Number(id), title: `Nouveauté ${id}`, title_en: `Nouveauté ${id}`, type: "TV", year: 2026, status: "Finished Airing", episodes: 12,
      score: 8, popularity: pop, aired_from: "2026-04-05T00:00:00+00:00", country: "JP" });
  }
  const stamp = new Date().toISOString();
  const vote = (username, a, b, c) => db.table("awards_2026").push({ username, pick1: a, pick2: b, pick3: c, created_at: stamp, updated_at: stamp });
  vote("membre1", 9003, 9001, 9005);
  vote("membre2", 9003, 9005, 9001);
  vote("membre3", 9001, 9003, 9002);
  vote("membre4", 9005, 9001, 9004);
  vote("membre5", 9002, 9004, 9006);
  vote("membre6", 9007, 9002, 9004);
  vote("alice", 9003, 9005, 9002);               // mon vote : « Mon n°1 / 2 / 3 » sur ces trois lignes
};
// Le bloc de fin d'année disparaît après le 15 janvier 2027 : passé le 10 janvier, le test fige la date de la page au 13 décembre 2026 (sinon il dépendrait du jour où il tourne)
const BANNER_DAY = Date.now() < Date.UTC(2027, 0, 10) ? undefined : Date.UTC(2026, 11, 13, 12);
const rankingIds = (page) => page.locator('[data-testid="ranking-row"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-id"))));
const activeAwardsTab = (page) => page.locator('[data-testid="awards-tabs"] [role="tab"][data-active="true"]').getAttribute("data-testid");

scenario("classement : le lien du podium ouvre la liste complète « Anime 2026 AniMood », même ordre que le podium",
  { seed: seedAwards, now: BANNER_DAY }, async ({ page }) => {
    await ready(page);
    await tab(page, /Forum/).click();
    const banner = page.locator('[data-testid="yearend-banner"]');
    await seen(banner, 30_000);
    await seen(banner.locator('[data-testid="yearend-podium-3"][data-id]'), 20_000);
    const podium = await banner.locator('[data-testid^="yearend-podium-"][data-id]').evaluateAll((els) =>
      els.map((e) => [e.getAttribute("data-testid"), Number(e.getAttribute("data-id"))]).sort());
    assert.deepEqual(podium, [["yearend-podium-1", 9003], ["yearend-podium-2", 9005], ["yearend-podium-3", 9001]], "le podium du bloc : les 3 premiers");

    const link = banner.locator('[data-testid="yearend-ranking"]');
    await seen(link);
    assert.match((await link.textContent()).trim(), /Voir tout le classement/, "lien sous le podium");
    await link.click();
    await seen(page.locator('[data-testid="ranking-row"]'), 20_000);
    assert.equal(await activeAwardsTab(page), "awards-tab-ranking", "la fenêtre s'ouvre directement sur l'onglet Classement");
    assert.equal(await page.locator('[data-testid="awards-tabs"] [role="tab"]').count(), 4, "quatre onglets : Top 3, Classement, Tierlist, Grille");
    assert.deepEqual(await rankingIds(page), RANKED, "tous les animés votés, du plus au moins plébiscité");
    assert.deepEqual((await rankingIds(page)).slice(0, 3), [9003, 9005, 9001], "les trois premières lignes sont le podium");
    assert.deepEqual(await page.locator('[data-testid="ranking-row"]').evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-rank")))), [1, 2, 3, 4, 5, 6, 7], "rangs 1 à 7");
    const first = page.locator('[data-testid="ranking-row"]').first();
    assert.match(await first.textContent(), /Nouveauté 9003/, "le titre de l'animé");
    assert.match(await first.textContent(), /11 pts/, "ses points");
    assert.match((await page.locator('[data-testid="ranking-count"]').textContent()).trim(), /^7 animés classés · 7 votants$/, "le compteur");
    assert.match((await page.locator('[data-testid="ranking-readonly"]').textContent()).trim(), /Lecture seule/, "la pastille « Lecture seule »");
    assert.deepEqual(
      await page.locator('[data-testid="ranking-mine"]').evaluateAll((els) => els.map((e) => [Number(e.closest("[data-id]").getAttribute("data-id")), e.textContent.trim()])),
      [[9003, "Mon n°1"], [9005, "Mon n°2"], [9002, "Mon n°3"]], "mon top 3 est repéré dans la liste");
  });

scenario("classement : liste en lecture seule (rien à saisir, rien à glisser), le vote seul la fait bouger",
  { seed: seedAwards }, async ({ page, db }) => {
    await ready(page);
    await tab(page, /Forum/).click();
    await page.locator('[data-testid="awards-entry"]').first().click();         // l'entrée « AniMood 2026 » du Forum : reste là toute l'année
    await seen(page.locator('[data-testid="awards-hub"]'), 20_000);
    assert.equal(await activeAwardsTab(page), "awards-tab-top3", "ouverte normalement, la fenêtre démarre sur le Top 3");
    await page.locator('[data-testid="awards-tab-ranking"]').click();
    await seen(page.locator('[data-testid="ranking-row"]'), 20_000);
    assert.deepEqual(await rankingIds(page), RANKED);

    // aucun contrôle dans la liste : pas de champ, pas de poignée, pas de bouton, pas de lien, rien de glissable
    const controls = await page.locator('[data-testid="ranking-list"]').evaluate((el) =>
      el.querySelectorAll('input,textarea,select,button,a,[contenteditable],[draggable="true"],[data-sort-handle],[data-sort-item],[tabindex]').length);
    assert.equal(controls, 0, "aucun élément interactif dans la liste");

    // tenter de glisser une ligne (souris) ne change rien, ni à l'écran ni dans la base
    const votesBefore = JSON.stringify(db.t.awards_2026);
    const profilesBefore = JSON.stringify(db.t.profiles);
    const from = await page.locator('[data-testid="ranking-row"]').nth(4).boundingBox();
    const to = await page.locator('[data-testid="ranking-row"]').nth(0).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + 4, { steps: 12 });
    await page.mouse.up();
    await page.keyboard.press("Shift+ArrowUp");
    await page.waitForTimeout(500);
    assert.deepEqual(await rankingIds(page), RANKED, "l'ordre à l'écran n'a pas bougé");
    assert.equal(JSON.stringify(db.t.awards_2026), votesBefore, "les votes n'ont pas changé");
    assert.equal(JSON.stringify(db.t.profiles), profilesBefore, "les profils non plus");
    assert.equal(await page.locator('[data-testid="ranking-row"][data-lifted]').count(), 0);

    // la liste est calculée : un nouveau vote (ici celui d'un autre membre) la fait bouger, au rechargement de la fenêtre
    const stamp = new Date().toISOString();
    for (const name of ["membre7", "membre8"]) db.table("awards_2026").push({ username: name, pick1: 9006, pick2: 9007, pick3: 9004, created_at: stamp, updated_at: stamp });
    await page.getByRole("button", { name: "Close", exact: true }).click();      // la croix referme la fenêtre
    assert.ok(await until(async () => (await page.locator('[data-testid="awards-hub"]').count()) === 0, 5000), "la fenêtre se ferme");
    await page.locator('[data-testid="awards-entry"]').first().click();
    await page.locator('[data-testid="awards-tab-ranking"]').click();
    await seen(page.locator('[data-testid="ranking-row"]'), 20_000);
    assert.ok(await until(async () => (await rankingIds(page)).join() !== RANKED.join(), 10_000), "de nouveaux votes font évoluer le classement");
    assert.match((await page.locator('[data-testid="ranking-count"]').textContent()).trim(), /^7 animés classés · 9 votants$/, "le compteur suit");
  });

scenario("classement : liens entre l'onglet Top 3 et le classement complet, dans les deux sens",
  { seed: seedAwards }, async ({ page }) => {
    await ready(page);
    await tab(page, /Forum/).click();
    await page.locator('[data-testid="awards-entry"]').first().click();
    await seen(page.locator('[data-testid="awards-hub"]'), 20_000);
    const link = page.locator('[data-testid="open-ranking"]');
    await seen(link, 20_000);
    await link.click();
    await seen(page.locator('[data-testid="ranking-row"]'), 20_000);
    assert.equal(await activeAwardsTab(page), "awards-tab-ranking", "« Classement complet » depuis le Top 3");
    await page.locator('[data-testid="ranking-to-top3"]').click();
    assert.ok(await until(async () => (await activeAwardsTab(page)) === "awards-tab-top3", 5000), "« Mon top 3 » ramène à l'onglet du vote");
  });

scenario("classement : sans aucun vote, un message clair à la place de la liste", {}, async ({ page }) => {
  await ready(page);
  await tab(page, /Forum/).click();
  await page.locator('[data-testid="awards-entry"]').first().click();
  await seen(page.locator('[data-testid="awards-hub"]'), 20_000);
  await page.locator('[data-testid="awards-tab-ranking"]').click();
  await seen(page.locator('[data-testid="ranking-empty"]'), 20_000);
  assert.equal(await page.locator('[data-testid="ranking-row"]').count(), 0, "aucune ligne");
  assert.match((await page.locator('[data-testid="ranking-readonly"]').textContent()).trim(), /Lecture seule/, "la liste reste présentée comme non modifiable");
});

scenario("classement : sur téléphone, les quatre onglets tiennent dans l'écran et les lignes aussi",
  { seed: seedAwards, viewport: { width: 360, height: 740 }, touch: true }, async ({ page }) => {
    await ready(page);
    await tab(page, /Forum/).click();
    await page.locator('[data-testid="awards-entry"]').first().click();
    await seen(page.locator('[data-testid="awards-hub"]'), 20_000);
    const tabs = page.locator('[data-testid="awards-tabs"]');
    assert.equal(await tabs.evaluate((el) => el.scrollWidth - el.clientWidth), 0, "les quatre onglets tiennent sans défilement horizontal");
    await page.locator('[data-testid="awards-tab-ranking"]').tap();
    await seen(page.locator('[data-testid="ranking-row"]'), 20_000);
    assert.deepEqual(await rankingIds(page), RANKED);
    assert.equal(await tabs.evaluate((el) => el.scrollWidth - el.clientWidth), 0, "onglets toujours sans défilement horizontal");
    const rowBox = await page.locator('[data-testid="ranking-row"]').first().boundingBox();
    assert.ok(rowBox.x >= 0 && rowBox.x + rowBox.width <= 360, `la ligne tient dans l'écran (x ${Math.round(rowBox.x)}, largeur ${Math.round(rowBox.width)})`);
  });

// ─── 10. Affiches rapides (v.15.07) ───────────────────────────────────────────────────────────────────────────────────────────────
// Bonne taille d'affiche selon l'écran (moyen d'abord, grand pour un écran dense), repli dessiné dans l'appli quand un fichier ne charge pas
// (jamais de service extérieur), et un profil qui charge ses affiches en UNE requête légère au lieu d'une fiche complète par animé.
const svgDot = (fill) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='60' height='84'><rect width='60' height='84' fill='${fill}'/></svg>`);
const MAL = (n, big) => `https://cdn.myanimelist.net/images/anime/${n}/${n}${big ? "l" : ""}.jpg`;
const SMALL3 = svgDot("#cc3333"), LARGE3 = svgDot("#33cc33"), ONLY4 = svgDot("#3333cc");
const seedPosters = (db) => {
  const row = (id) => db.t.anime_cache.find((r) => r.mal_id === id);
  Object.assign(row(1), { score: 9.95, image_url: null, large_image: null });                 // aucune affiche connue
  Object.assign(row(2), { score: 9.94, image_url: MAL(2), large_image: MAL(2, true) });       // deux fichiers MAL, injoignables ici (Internet est coupé dans les tests)
  Object.assign(row(3), { score: 9.93, image_url: SMALL3, large_image: LARGE3 });             // deux tailles qui chargent
  Object.assign(row(4), { score: 9.92, image_url: ONLY4, large_image: ONLY4 });               // une seule taille (cas des affiches AniList)
};

scenario("affiches : bonne taille selon l'écran, fausse affiche dessinée en local, jamais de service extérieur", { seed: seedPosters }, async ({ page, ctx }) => {
  const asked = [];
  ctx.on("request", (r) => asked.push(r.url()));
  await ready(page);
  await tab(page, /Search/).click();
  const img = (id) => page.locator(`[data-quick-anime="${id}"] img`).locator("visible=true").first();   // le profil, masqué derrière, a aussi des affiches
  await seen(img(3), 20_000);

  // deux tailles : le moyen sert de src, les deux sont proposés au navigateur (qui choisit selon l'écran, voir le test « écran dense »)
  const three = await img(3).evaluate((el) => ({ src: el.getAttribute("src"), srcset: el.getAttribute("srcset"), sizes: el.getAttribute("sizes") }));
  assert.equal(three.src, SMALL3);
  assert.equal(three.srcset, `${SMALL3} 225w, ${LARGE3} 425w`, "les deux fichiers sont proposés au navigateur");
  assert.match(three.sizes, /200px$/, "largeur d'affichage indiquée");

  // une seule taille (identique) : rien à proposer
  assert.equal(await img(4).getAttribute("srcset"), null);
  assert.equal(await img(4).getAttribute("src"), ONLY4);

  // aucune affiche connue : fausse affiche intégrée, tout de suite
  assert.match(await img(1).getAttribute("src"), /^data:image\/svg\+xml,/);

  // les deux fichiers MAL de l'animé 2 sont injoignables : le moyen, puis le grand, puis la fausse affiche (sans boucle)
  assert.ok(await until(async () => /^data:image\/svg\+xml,/.test(await img(2).getAttribute("src")), 15_000), "fausse affiche en dernier recours");
  assert.ok(asked.includes(MAL(2)) && asked.includes(MAL(2, true)), "les deux tailles ont été essayées");
  assert.ok(asked.indexOf(MAL(2)) < asked.indexOf(MAL(2, true)), "le moyen d'abord");
  assert.equal(await img(2).getAttribute("srcset"), null, "plus de srcset : le navigateur ne rechoisit pas");

  // première rangée : chargée tout de suite et en priorité ; le reste : à la demande
  assert.equal(await img(1).getAttribute("fetchpriority"), "high");
  assert.equal(await img(1).getAttribute("loading"), "eager");
  const last = page.locator("[data-quick-anime] img").locator("visible=true").last();
  assert.equal(await last.getAttribute("loading"), "lazy", "les affiches plus bas ne se chargent qu'en approchant");

  // jamais de service extérieur de fausses affiches
  await page.waitForTimeout(500);
  assert.deepEqual(asked.filter((u) => /placehold\.co/.test(u)), [], "aucune requête vers placehold.co");
});

const JOURNAL_IDS = Array.from({ length: 45 }, (_, i) => 10 + i);
const seedJournal = (db) => {
  Object.assign(aliceOf(db), { watched: [...JOURNAL_IDS, 9999], statuses: {}, favorites: [null, null, null, null, null], highlights: [], custom_lists: [] });   // 9999 : absent de la base
};
const animeRequests = (ctx) => {
  const asked = [];
  ctx.on("request", (r) => { if (/\/rest\/v1\/anime_cache/.test(r.url())) asked.push(decodeURIComponent(r.url())); });
  return asked;
};

scenario("profil : le Journal charge ses affiches par une requête groupée et légère, pas une fiche complète par animé", { seed: seedJournal }, async ({ page, ctx }) => {
  const asked = animeRequests(ctx);
  await ready(page);
  await tab(page, /Profil/).click();
  await page.getByRole("button", { name: /Journal/ }).first().click();
  const shown = () => page.evaluate((ids) => ids.filter((id) => document.querySelector(`[data-quick-anime="${id}"] img`)).length, JOURNAL_IDS);
  assert.ok(await until(async () => (await shown()) === JOURNAL_IDS.length, 20_000), `les ${JOURNAL_IDS.length} affiches s'affichent (${await shown()})`);

  // avant : 46 requêtes (une par animé, fiche complète). Maintenant : quelques requêtes groupées, sans les colonnes lourdes.
  const grouped = asked.filter((u) => u.includes(`select=${LITE_COLUMNS}`));                 // (le reste : d'autres écrans, comme les genres des badges)
  const single = asked.filter((u) => /mal_id=eq\./.test(u));
  assert.ok(grouped.length >= 1 && grouped.length <= 3, `requêtes groupées : ${grouped.length}\n${asked.join("\n")}`);
  assert.ok(single.every((u) => /mal_id=eq\.9999\b/.test(u)), `seul l'animé absent de la base est redemandé seul :\n${single.join("\n")}`);
  for (const u of grouped) assert.ok(!/synopsis|characters|staff|streaming|trailer/.test(u.split("select=")[1]), `colonnes légères uniquement : ${u}`);
  const ids = new Set(grouped.flatMap((u) => (/mal_id=in\.\(([\d,]+)\)/.exec(u)?.[1] || "").split(",").map(Number)));
  assert.ok(JOURNAL_IDS.every((id) => ids.has(id)), "tous les animés du journal sont dans les requêtes groupées");

  // l'animé absent de la base ne bloque rien : pas d'erreur, les autres affiches sont là, et la fiche d'un animé s'ouvre toujours
  await page.locator('[data-quick-anime="12"]').first().click();
  await seen(modal(page).getByText(/Anime 12/), 30_000);
  assert.equal(await crashes(page), 0, "aucune page de secours");
});

scenario("profil d'un autre membre : ses affiches arrivent aussi par une requête groupée", { path: "/u/bob" }, async ({ page, ctx }) => {
  const asked = animeRequests(ctx);
  await seen(page.getByText(/Je regarde tout/), 30_000);
  assert.ok(await until(async () => (await page.locator('[data-quick-anime="5"] img').count()) >= 1, 20_000), "le top 5 de bob s'affiche");
  const single = asked.filter((u) => /mal_id=eq\./.test(u));
  assert.ok(asked.some((u) => u.includes(`select=${LITE_COLUMNS}`)), "une requête groupée légère");
  assert.deepEqual(single, [], "aucune fiche complète demandée animé par animé");
});

scenario("affiches : sur un écran normal (1×) le format moyen est demandé d'abord, le grand sert de secours", { seed: seedPosters }, async ({ page, ctx }) => {
  // (cette fois les fichiers sont de vraies adresses MAL : un navigateur choisit à part les images intégrées)
  const asked = [];
  ctx.on("request", (r) => { if ([MAL(2), MAL(2, true)].includes(r.url())) asked.push(r.url()); });   // (la page en demande d'autres : articles, etc.)
  await ready(page);
  await tab(page, /Search/).click();
  assert.ok(await until(async () => asked.includes(MAL(2)) && asked.includes(MAL(2, true)), 15_000), "les deux fichiers sont essayés l'un après l'autre (Internet coupé)");
  assert.equal(asked[0], MAL(2), "écran normal : le fichier moyen est demandé en premier, pas le grand (3 à 4 fois plus lourd)");
});

scenario("affiches : sur un écran dense (2×) le grand format est demandé d'abord, le moyen sert de secours", { seed: seedPosters, dpr: 2 }, async ({ page, ctx }) => {
  const asked = [];
  ctx.on("request", (r) => { if ([MAL(2), MAL(2, true)].includes(r.url())) asked.push(r.url()); });   // (la page en demande d'autres : articles, etc.)
  await ready(page);
  await tab(page, /Search/).click();
  assert.ok(await until(async () => asked.includes(MAL(2)) && asked.includes(MAL(2, true)), 15_000), "le grand puis le moyen sont essayés");
  assert.equal(asked[0], MAL(2, true), "écran dense : le grand fichier d'abord (sinon l'affiche serait floue)");
  const img = page.locator('[data-quick-anime="2"] img').locator("visible=true").first();
  assert.ok(await until(async () => /^data:image\/svg\+xml,/.test(await img.getAttribute("src")), 15_000), "puis la fausse affiche, sans boucle");
});

// ─── 11. Langue par défaut (v.16.01) ───────────────────────────────────────────────────────────────────────────────────────────
// Premier lancement (rien d'enregistré) : anglais, même si le navigateur est en français ; un choix « français » déjà enregistré est gardé.
scenario("langue : premier lancement en anglais même avec un navigateur en français, le choix « français » enregistré est gardé", { lang: null, locale: "fr-FR" }, async ({ page, url }) => {
  await ready(page);
  await seen(page.getByText(/Find your next anime based on your mood/));
  assert.equal(await page.evaluate(() => document.documentElement.lang), "en", "page en anglais");
  assert.equal(await page.evaluate(() => localStorage.getItem("animood_lang")), "en", "le défaut est enregistré comme un choix");
  const fr = await openApp(browser, makeDb(), { url, lang: "fr", locale: "en-US" });
  try {
    await ready(fr.page);
    await seen(fr.page.getByText(/Trouve ton prochain anime selon ton humeur/));
    assert.equal(await fr.page.evaluate(() => document.documentElement.lang), "fr", "le français choisi n'est pas écrasé par l'anglais par défaut");
  } finally { await fr.ctx.close(); }
});

// ─── 12. Contenu pour adultes (v.16.01) ──────────────────────────────────────────────────────────────�
// RÈGLE : un titre pour adultes n'apparaît NULLE PART, sauf dans la recherche, sur sa fiche et dans un profil, et seulement si
// Paramètres → Préférences → « Contenu pour adultes » n'est pas sur « Masqué » (réglage par défaut). « Flouté » : affiche floutée + pastille 18+.
// Ici l'animé n° 12 est pour adultes ET le plus populaire / le mieux noté de la base, cité par un post et un sujet du forum, et dans la liste
// d'alice : s'il peut apparaître quelque part par erreur, il apparaît. Un post et un sujet sur des animés tout public servent de témoins
// (on vérifie que l'endroit montre bien le titre d'un animé cité, sinon « absent » ne prouverait rien).
const ADULT_NAME = "Zorbulon Secret";
const seedAdult = (db) => {
  Object.assign(db.t.anime_cache.find((r) => r.mal_id === 12), {
    title: ADULT_NAME, title_en: ADULT_NAME, rating: "Rx - Hentai", genres: [{ name: "Hentai" }],
    popularity: 1, score: 9.99, scored_by: 5_000_000, members: 9_000_000,
  });
  db.t.posts[0].anime_title = ADULT_NAME;
  db.t.posts.push({ id: 35, username: "bob", content: "Un avis sur un autre animé", likes: [], created_at: day(1), anime_id: 6, anime_title: "Anime 6", comment_count: 0 });
  Object.assign(db.t.forum_threads[0], { anime_id: 12, anime_title: ADULT_NAME });
  db.t.forum_threads.push({ id: 13, username: "bob", title: "Un sujet sur un animé tout public", body: "Quelques mots", tag: "discussion", likes: [], reply_count: 0, created_at: day(3), anime_id: 5, anime_title: "Anime 5" });
  Object.assign(db.t.profiles.find((p) => p.username === "alice"), { watched: [1, 2, 3, 12], statuses: { 1: "completed", 3: "watchlist", 12: "completed" }, ratings: { 1: { score: 8, moods: ["epic"] }, 12: { score: 9, moods: ["epic"] } } });
};
const vis = (loc) => loc.locator("visible=true");            // les onglets restent montés (cachés) derrière celui qu'on regarde : seul ce qui est visible compte
const coverOf = (page, name = ADULT_NAME) => vis(page.locator(`img[alt="${name}"]`)).first();
const hasText = async (page, s) => (await page.locator("body").innerText()).includes(s);
const absent = (page, name = ADULT_NAME) => until(async () => !(await hasText(page, name)), 8_000).then(async (ok) => { await new Promise((r) => setTimeout(r, 400)); return ok && !(await hasText(page, name)); });
const filterOf = (loc) => loc.first().evaluate((el) => getComputedStyle(el).filter);
const isBlurred = async (loc) => /blur\(/.test(await filterOf(loc));
const searchFor = async (page, q) => {
  const input = page.getByPlaceholder(/Titre d'animé/).first();
  await input.fill(q);
  await input.press("Enter");
};
const JIKAN_ADULT = "Jikan Adulte";
/** Internet est coupé dans les tests : Jikan est simulé. Pour une recherche il répond avec UN titre adulte, quoi qu'on demande (comme une fuite côté Jikan) ; on note les requêtes. */
async function stubJikan(ctx) {
  const asked = [];
  await ctx.route("https://api.jikan.moe/**", (route) => {
    const u = new URL(route.request().url());
    const search = u.pathname.endsWith("/anime") && u.searchParams.has("q");
    if (search) asked.push(u.searchParams.get("sfw"));
    const row = { mal_id: 9001, title: JIKAN_ADULT, title_english: JIKAN_ADULT, type: "OVA", year: 2020, score: 7.1, episodes: 2, rating: "Rx - Hentai", genres: [{ name: "Hentai" }], themes: [], images: { jpg: { image_url: svgDot("#aa3377"), large_image_url: svgDot("#aa3377") } } };
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ data: search ? [row] : [], pagination: { last_visible_page: 1, has_next_page: false } }) });
  });
  return asked;
}
const heroOf = (page) => vis(modal(page).last().locator(`img[alt="${ADULT_NAME}"]`)).first();

/** Ce que le titre pour adultes ne doit jamais faire, quel que soit le réglage : apparaître dans l'accueil, les grilles de la recherche, le fil. */
async function assertNeverElsewhere(page) {
  await tab(page, /Moodboard/).click();
  await seen(page.getByText(/Trouve ton prochain anime selon ton humeur/));
  assert.ok(await absent(page), "accueil");
  await tab(page, /Search/).click();
  assert.ok(await until(async () => (await page.locator("[data-quick-anime]").count()) >= 10, 15_000), "grilles de la recherche");
  assert.ok(await absent(page), "grilles « populaires » / « du moment » de la recherche (il est pourtant le plus populaire de la base)");
  await tab(page, /Feed/).click();
  await seen(page.getByText(/Je viens de finir Anime 12/));
  await seen(page.getByText("Anime 6", { exact: true }));   // témoin : un animé tout public cité par un post est bien montré
  assert.ok(await absent(page), "fil : le post qui cite le titre adulte ne le nomme pas (son texte reste)");
}

scenario("adultes : par défaut (« Masqué »), le titre n'apparaît nulle part (recherche, fil, fiche) ; une case « 18+ » le remplace dans le profil",
  { seed: seedAdult }, async ({ page, ctx, url }) => {
    const asked = await stubJikan(ctx);
    await ready(page);
    await assertNeverElsewhere(page);
    // recherche : introuvable, même en tapant son nom exact ; Jikan est prié d'écarter les titres adultes, et s'il en laisse passer un, l'appli le retire
    await tab(page, /Search/).click();
    await searchFor(page, "Zorbulon");
    await seen(page.getByText("Aucun résultat"), 20_000);
    assert.ok(await absent(page), "recherche par son nom : aucun résultat, aucune suggestion");
    assert.ok(await absent(page, JIKAN_ADULT), "recherche : le titre adulte renvoyé par Jikan est retiré");
    assert.ok(asked.length >= 1 && asked.every((v) => v === "true"), `Jikan reçoit sfw=true (${JSON.stringify(asked)})`);
    // profil : une case « 18+ » garde sa place dans la liste, ni titre ni affiche
    await tab(page, /Profil/).click();
    await seen(vis(page.locator("[data-adult-locked]")), 20_000);
    assert.ok(await absent(page), "profil : pas de titre");
    assert.equal(await vis(page.locator('[data-quick-anime="12"]')).count(), 0, "profil : pas d'affiche cliquable");
    // fiche (lien direct) : message « contenu masqué »
    await page.goto(url + "/anime/12");
    await seen(page.locator("[data-adult-hidden]"), 30_000);
    assert.ok(await absent(page), "fiche : ni titre ni affiche");
    assert.equal(await crashes(page), 0);
  });

scenario("adultes : « Flouté » : affiche floutée et pastille 18+ dans la recherche, le profil et la fiche (bouton pour la dévoiler) ; toujours rien ailleurs",
  { seed: seedAdult, adult: "blur" }, async ({ page, ctx, url }) => {
    const asked = await stubJikan(ctx);
    await ready(page);
    await assertNeverElsewhere(page);
    await tab(page, /Search/).click();
    await searchFor(page, "Zorbulon");
    const cover = coverOf(page);
    await seen(cover, 20_000);
    assert.ok(await isBlurred(cover), "recherche : affiche floutée");
    await seen(coverOf(page, JIKAN_ADULT), 20_000);
    assert.ok(await isBlurred(coverOf(page, JIKAN_ADULT)), "recherche : celle d'un titre renvoyé par Jikan aussi");
    assert.ok((await vis(page.locator("[data-adult-badge]")).count()) >= 2, "recherche : une pastille 18+ par titre");
    assert.ok(asked.length >= 1 && asked.every((v) => v === "false"), `Jikan n'est plus prié d'écarter les titres adultes (${JSON.stringify(asked)})`);
    assert.equal(await vis(page.locator('[data-quick-anime="12"]')).count(), 0, "recherche : pas de carte rapide sur un titre flouté");
    // profil
    await tab(page, /Profil/).click();
    await seen(coverOf(page), 20_000);
    assert.ok(await isBlurred(coverOf(page)), "profil : affiche floutée");
    assert.ok((await vis(page.locator("[data-adult-badge]")).count()) >= 1, "profil : pastille 18+");
    assert.equal(await page.locator("[data-adult-locked]").count(), 0, "profil : plus de case « 18+ »");
    // fiche : floutée, un bouton la dévoile puis la re-floute
    await page.goto(url + "/anime/12");
    const reveal = page.locator("[data-adult-reveal]");
    await seen(reveal, 30_000);
    await seen(heroOf(page), 15_000);
    assert.ok(await until(async () => isBlurred(heroOf(page))), "fiche : affiche floutée");
    await reveal.click();
    assert.ok(await until(async () => !(await isBlurred(heroOf(page)))), "fiche : le bouton dévoile l'affiche");
    await reveal.click();
    assert.ok(await until(async () => isBlurred(heroOf(page))), "fiche : re-clic : floutée de nouveau");
    assert.equal(await page.locator("[data-adult-hidden]").count(), 0);
    assert.equal(await crashes(page), 0);
  });

scenario("adultes : « Affiché » : normal dans la recherche, le profil et la fiche, mais toujours rien dans l'accueil, les grilles et le fil",
  { seed: seedAdult, adult: "show" }, async ({ page, ctx, url }) => {
    await stubJikan(ctx);
    await ready(page);
    await assertNeverElsewhere(page);
    await tab(page, /Search/).click();
    await searchFor(page, "Zorbulon");
    const cover = coverOf(page);
    await seen(cover, 20_000);
    assert.ok(!(await isBlurred(cover)), "recherche : affiche nette");
    await seen(coverOf(page, JIKAN_ADULT), 20_000);
    assert.ok(!(await isBlurred(coverOf(page, JIKAN_ADULT))), "recherche : celle d'un titre renvoyé par Jikan aussi");
    assert.equal(await page.locator("[data-adult-badge]").count(), 0, "recherche : pas de pastille");
    assert.ok((await vis(page.locator('[data-quick-anime="12"]')).count()) >= 1, "recherche : carte rapide disponible comme pour les autres");
    // profil
    await tab(page, /Profil/).click();
    await seen(vis(page.locator('[data-quick-anime="12"]')), 20_000);
    assert.ok(!(await isBlurred(coverOf(page))), "profil : affiche nette");
    assert.equal(await page.locator("[data-adult-locked]").count(), 0);
    // fiche
    await page.goto(url + "/anime/12");
    await seen(heroOf(page), 30_000);
    assert.ok(!(await isBlurred(heroOf(page))), "fiche : affiche nette");
    assert.equal(await page.locator("[data-adult-reveal]").count(), 0, "fiche : pas de bouton, rien n'est flouté");
    assert.equal(await page.locator("[data-adult-hidden]").count(), 0);
    assert.equal(await crashes(page), 0);
  });

scenario("adultes : Paramètres → Préférences : trois choix, « Masqué » d'office, le choix est enregistré, suivi aussitôt et gardé après rechargement",
  { seed: seedAdult }, async ({ page, ctx }) => {
    await stubJikan(ctx);
    await ready(page);
    await page.getByRole("button", { name: "Paramètres" }).first().click();
    const radio = (id) => page.locator(`[data-adult-mode="${id}"]`);
    await seen(radio("hide"), 20_000);
    assert.equal(await radio("hide").getAttribute("aria-checked"), "true", "« Masqué » est le réglage de départ");
    assert.equal(await radio("blur").getAttribute("aria-checked"), "false");
    assert.equal(await radio("show").getAttribute("aria-checked"), "false");
    assert.equal(await page.evaluate(() => localStorage.getItem("animood_adult")), null, "rien d'enregistré tant qu'on n'a pas choisi");
    await radio("blur").click();
    assert.equal(await page.evaluate(() => localStorage.getItem("animood_adult")), "blur", "le choix est enregistré dans l'appareil");
    assert.equal(await radio("blur").getAttribute("aria-checked"), "true");
    assert.equal(await radio("hide").getAttribute("aria-checked"), "false");
    // suivi aussitôt, sans recharger : la recherche montre maintenant le titre (flouté)
    await page.keyboard.press("Escape");
    await tab(page, /Search/).click();
    await searchFor(page, "Zorbulon");
    await seen(coverOf(page), 20_000);
    assert.ok((await vis(page.locator("[data-adult-badge]")).count()) >= 1, "réglage pris en compte sans recharger");
    // gardé après rechargement
    await page.reload({ waitUntil: "domcontentloaded" });
    await ready(page);
    await page.getByRole("button", { name: "Paramètres" }).first().click();
    await seen(radio("blur"), 20_000);
    assert.equal(await radio("blur").getAttribute("aria-checked"), "true", "toujours « Flouté » après rechargement");
    await radio("hide").click();
    assert.equal(await page.evaluate(() => localStorage.getItem("animood_adult")), "hide");
  });

// Appli de bureau : le fil a une colonne « Animés dont on parle », et le forum un explorateur qui montre l'animé cité par chaque sujet
scenario("adultes : appli de bureau, ni la colonne « Animés dont on parle », ni le fil, ni l'explorateur du forum ne nomment un animé pour adultes cité par un post ou un sujet",
  { seed: seedAdult, adult: "show", desktop: true }, async ({ page }) => {
    await ready(page);
    await tab(page, /Feed/).click();
    await seen(page.getByText(/Je viens de finir Anime 12/));
    await seen(page.getByText("Anime 6", { exact: true }));                  // témoin : un animé tout public cité est bien montré (post + colonne)
    assert.ok(await absent(page), "fil : ni dans les posts ni dans « Animés dont on parle » (réglage « Affiché » : la règle ne vaut que pour la recherche et le profil)");
    await tab(page, /Forum/).click();
    await page.getByLabel("Inclure les discussions d'animés").check();      // (les sujets liés à un animé sont écartés d'office de la liste)
    await seen(page.getByText(/Vos animés préférés de la saison/));
    await seen(page.getByText(/🎬\s*Anime 5/));                              // témoin : l'explorateur montre bien l'animé cité d'un sujet tout public
    assert.ok(await absent(page), "forum : le sujet qui cite le titre adulte ne le nomme pas");
    assert.equal(await crashes(page), 0);
  });
