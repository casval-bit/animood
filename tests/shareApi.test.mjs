// Aperçu des liens partagés (api/share.js) : ce que Discord, WhatsApp ou X voient quand on colle /anime/7, /u/bob…
// La base Supabase et la page de l'appli sont simulées (fetch remplacé) : aucun accès au réseau.
import test from "node:test";
import assert from "node:assert/strict";

const INDEX = `<!doctype html><html><head>
  <title>AniMood</title>
  <meta name="description" content="Description par défaut" />
  <meta property="og:title" content="AniMood" />
  <meta property="og:image" content="https://animood.me/og-default.png" />
  <meta property="og:image:width" content="1200" />
  <meta name="twitter:card" content="summary_large_image" />
</head><body><div id="root"></div><script type="module" src="/assets/index-abc123.js"></script></body></html>`;

const TABLES = {
  anime_cache: [{ mal_id: 7, title: "Nana", title_en: "Anime <Seven>", synopsis: "Un synopsis.", score: 9.1, year: 2023, episodes: 24, type: "TV",
    large_image: "https://img.test/7.jpg", image_url: "https://img.test/7s.jpg", genres: [{ name: "Action" }, { name: "Drame" }] }],
  mood_pts_v4: [{ mal_id: 7, hype: 5, dark: 2 }],
  forum_threads: [{ id: 12, username: "bob", title: 'Sujet "piégé" <b>', body: "Le corps du sujet", image_url: null, anime_title: null, anime_image: null, reply_count: 2 }],
  posts: [
    { id: 34, username: "bob", content: "Un avis tranché", spoiler: false, anime_title: "Anime 12", anime_image: "https://img.test/12.jpg", image_url: null },
    { id: 35, username: "bob", content: "Le héros meurt à la fin", spoiler: true, anime_title: "Anime 12", anime_image: "https://img.test/12.jpg", image_url: null },
  ],
  profiles: [{ username: "bob", name: "Bob", avatar: "https://img.test/bob.png" }],
};

let supabaseDown = false;
globalThis.fetch = async (url) => {
  const u = new URL(url);
  if (u.pathname === "/index.html") return new Response(INDEX, { status: 200 });
  if (supabaseDown) throw new Error("réseau coupé");
  const m = /^\/rest\/v1\/(\w+)$/.exec(u.pathname);
  const rows = (m && TABLES[m[1]]) || [];
  const hits = rows.filter((r) => [...u.searchParams].every(([k, v]) => !v.startsWith("eq.") || String(r[k]) === v.slice(3)));
  return new Response(JSON.stringify(hits), { status: 200, headers: { "content-type": "application/json" } });
};

const { default: handler } = await import("../api/share.js");

async function call(query, host = "animood.me") {
  const res = { statusCode: 0, headers: {}, body: "", setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b = "") { this.body = String(b); } };
  await handler({ query, headers: { host } }, res);
  return res;
}
const meta = (html, attr, key) => new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`).exec(html)?.[1];

// Premier test : le cache de la page de l'appli est encore vide, donc l'hôte est contrôlé
test("sécurité : un hôte qui n'est pas celui d'AniMood est refusé (retour à l'accueil, rien n'est mis en cache)", async () => {
  const res = await call({ type: "anime", id: "7" }, "evil.example.com");
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.location, "/");
});

test("animé : titre, description, affiche et adresse canonique propres à l'animé (et texte protégé)", async () => {
  const res = await call({ type: "anime", id: "7" });
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["content-type"], /text\/html/);
  assert.match(res.body, /<title>Anime &lt;Seven&gt; — AniMood<\/title>/, "titre échappé : un titre ne peut pas injecter de balise");
  assert.equal(meta(res.body, "property", "og:title"), "Anime &lt;Seven&gt; — AniMood");
  assert.match(meta(res.body, "name", "description"), /9\.1.*TV.*2023.*24 ép\..*Action/);
  assert.equal(meta(res.body, "property", "og:image"), "https://img.test/7.jpg");
  assert.equal(meta(res.body, "property", "og:image:width"), undefined, "les dimensions de l'image par défaut ne restent pas");
  assert.equal(meta(res.body, "property", "og:url"), "https://animood.me/anime/7");
  assert.match(res.body, /<link rel="canonical" href="https:\/\/animood\.me\/anime\/7" \/>/);
  assert.match(res.headers["cache-control"], /s-maxage=300/);
});

test("titre pour adultes (v.16.01) : aucun aperçu à lui (ni titre, ni résumé, ni affiche), le lien montre l'aperçu par défaut du site", async () => {
  const adult = { title: "Adulte", title_en: "Adult Secret", synopsis: "Résumé explicite", score: 7, year: 2020, episodes: 2, type: "OVA",
    large_image: "https://img.test/9.jpg", image_url: "https://img.test/9s.jpg" };
  TABLES.anime_cache.push({ ...adult, mal_id: 9, genres: [{ name: "Hentai" }], rating: "Rx - Hentai" });
  TABLES.anime_cache.push({ ...adult, mal_id: 10, genres: [{ name: "Hentai" }] });                       // reconnu par le genre seul
  TABLES.anime_cache.push({ ...adult, mal_id: 11, genres: [], themes: [{ name: "Erotica" }] });          // ... ou par le thème
  TABLES.anime_cache.push({ ...adult, mal_id: 12, genres: [], title: "Quelque chose Doujin", title_en: null }); // ... ou par « doujin » dans le titre
  for (const id of ["9", "10", "11", "12"]) {
    const res = await call({ type: "anime", id });
    assert.equal(res.statusCode, 200, id);
    assert.match(res.body, /<title>AniMood<\/title>/, `${id} : titre par défaut`);
    assert.ok(!/Adult Secret|Résumé explicite|Doujin|img\.test\/(9|10|11|12)/.test(res.body), `${id} : rien du titre adulte dans la page`);
    assert.equal(meta(res.body, "property", "og:image"), "https://animood.me/og-default.png", `${id} : affiche par défaut`);
    assert.equal(meta(res.body, "name", "description"), "Description par défaut", `${id} : description par défaut`);
  }
  // un titre tout public juste à côté reste normal
  assert.equal(meta((await call({ type: "anime", id: "7" })).body, "property", "og:image"), "https://img.test/7.jpg");
});

test("sujet du forum : titre échappé, auteur et nombre de réponses dans la description", async () => {
  const res = await call({ type: "thread", id: "12" });
  assert.match(res.body, /<title>Sujet &quot;piégé&quot; &lt;b&gt; — Forum AniMood<\/title>/);
  assert.match(meta(res.body, "name", "description"), /Par Bob.*2 réponses.*Le corps du sujet/);
  assert.equal(meta(res.body, "property", "og:url"), "https://animood.me/forum/12");
});

test("post : le texte est repris, mais un post avec spoiler ne montre ni son texte ni son image", async () => {
  const open = await call({ type: "post", id: "34" });
  assert.match(meta(open.body, "name", "description"), /Un avis tranché/);
  assert.equal(meta(open.body, "property", "og:image"), "https://img.test/12.jpg");
  const spoiler = await call({ type: "post", id: "35" });
  const d = meta(spoiler.body, "name", "description");
  assert.match(d, /spoilers/i);
  assert.ok(!/héros/.test(spoiler.body), "le texte du spoiler n'apparaît nulle part dans la page");
  assert.equal(meta(spoiler.body, "property", "og:image"), "https://animood.me/og-default.png", "l'image du spoiler n'est pas reprise");
});

test("profil : nom et pseudo dans le titre ; un profil inconnu garde l'aperçu par défaut", async () => {
  const bob = await call({ type: "user", id: "bob" });
  assert.match(bob.body, /<title>Bob \(@bob\) — AniMood<\/title>/);
  assert.equal(meta(bob.body, "property", "og:image"), "https://img.test/bob.png");
  const nobody = await call({ type: "user", id: "personne" });
  assert.equal(nobody.statusCode, 200);
  assert.match(nobody.body, /<title>AniMood<\/title>/);
});

test("adresses invalides ou contenu introuvable : la page de l'appli part quand même, avec l'aperçu par défaut", async () => {
  for (const q of [{ type: "anime", id: "abc" }, { type: "anime", id: "99999" }, { type: "inconnu", id: "1" }, { type: "thread", id: "0" }, {}]) {
    const res = await call(q);
    assert.equal(res.statusCode, 200, JSON.stringify(q));
    assert.match(res.body, /<title>AniMood<\/title>/, JSON.stringify(q));
    assert.match(res.body, /<div id="root">/);
  }
});

test("une image qui n'est pas en https n'est jamais reprise", async () => {
  TABLES.anime_cache.push({ mal_id: 8, title: "Huit", title_en: "Huit", synopsis: "x", score: 5, year: 2020, episodes: 1, type: "Movie", large_image: "javascript:alert(1)", image_url: "http://img.test/8.jpg", genres: [] });
  const res = await call({ type: "anime", id: "8" });
  assert.equal(meta(res.body, "property", "og:image"), "https://animood.me/og-default.png");
});

test("Supabase injoignable : la page de l'appli part avec l'aperçu par défaut, sans erreur", async () => {
  supabaseDown = true;
  try {
    const res = await call({ type: "anime", id: "7" });
    assert.equal(res.statusCode, 200);
    assert.match(res.body, /<title>AniMood<\/title>/);
  } finally { supabaseDown = false; }
});
