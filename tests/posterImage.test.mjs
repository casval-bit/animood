// Tests des affiches rapides (v.15.07) : bonne taille selon l'écran (utils/posterImage.js), fausse affiche dessinée en local (plus de service
// extérieur), repli quand un fichier est cassé, chargement par lots des fiches d'un profil (utils/batchLoader.js, utils/animeLiteQuery.js),
// et branchement dans les écrans (connexions ouvertes d'avance dans index.html, plus aucun placehold.co, profil en requête groupée).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MEDIUM_WIDTH, LARGE_WIDTH, POSTER_SIZES, posterUrls, thumbUrl, posterSources, placeholderImage, posterImgProps, onPosterError,
  POSTER_FALLBACK, BANNER_FALLBACK, PERSON_FALLBACK, VOICE_FALLBACK,
} from "../src/utils/posterImage.js";
import { createBatchLoader } from "../src/utils/batchLoader.js";
import { LITE_COLUMNS, liteQuery } from "../src/utils/animeLiteQuery.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readLF = (...p) => fs.readFileSync(path.join(root, ...p), "utf8").replace(/\r\n/g, "\n");   // Windows : git peut écrire les fichiers en CRLF
const M = "https://cdn.myanimelist.net/images/anime/1223/96541.jpg";
const L = "https://cdn.myanimelist.net/images/anime/1223/96541l.jpg";
const jikan = (image_url, large_image_url) => ({ mal_id: 1, images: { jpg: { image_url, large_image_url } } });
const row = (image_url, large_image) => ({ mal_id: 1, image_url, large_image });

// ── Quelle adresse donner à l'image ──────────────────────────────────────────────────────────────
test("posterUrls : lit la forme Jikan (images.jpg) comme la ligne de la base (image_url / large_image), ignore le vide et les espaces", () => {
  assert.deepEqual(posterUrls(jikan(M, L)), { medium: M, large: L });
  assert.deepEqual(posterUrls(row(M, L)), { medium: M, large: L });
  assert.deepEqual(posterUrls(row("", "  ")), { medium: null, large: null });
  assert.deepEqual(posterUrls(row("https://x.test/a b.jpg", L)), { medium: null, large: L }, "une adresse avec un espace est écartée (elle casserait la liste des repli)");
  assert.deepEqual(posterUrls(undefined), { medium: null, large: null });
  assert.deepEqual(posterUrls({ images: { jpg: {} } }), { medium: null, large: null });
  assert.deepEqual(posterUrls({ images: { jpg: { image_url: M } }, large_image: L }), { medium: M, large: L }, "mélange des deux formes");
});

test("thumbUrl : le format moyen d'abord (vignettes de moins de ~110 px), le grand seulement s'il n'y a que lui", () => {
  assert.equal(thumbUrl(jikan(M, L)), M);
  assert.equal(thumbUrl(row(null, L)), L);
  assert.equal(thumbUrl(row(M, null)), M);
  assert.equal(thumbUrl(row(null, null)), null);
  assert.equal(thumbUrl(undefined), null);
});

test("posterSources : deux tailles → src moyen + srcSet 225w / 425w + sizes ; le navigateur choisit", () => {
  const s = posterSources(jikan(M, L));
  assert.equal(s.src, M);
  assert.equal(s.srcSet, `${M} ${MEDIUM_WIDTH}w, ${L} ${LARGE_WIDTH}w`);
  assert.equal(s.sizes, POSTER_SIZES.card);
  assert.deepEqual(s.candidates, [M, L]);
  assert.equal(posterSources(jikan(M, L), { sizes: POSTER_SIZES.tile }).sizes, POSTER_SIZES.tile);
  assert.ok(MEDIUM_WIDTH < LARGE_WIDTH);
});

test("posterSources : une seule taille (ou deux identiques, cas des affiches AniList) → src seul, pas de srcSet", () => {
  for (const a of [row(M, M), row(M, null), row(null, L), jikan(L, L)]) {
    const s = posterSources(a);
    assert.equal(s.srcSet, undefined);
    assert.equal(s.sizes, undefined);
    assert.equal(s.candidates.length, 1);
    assert.equal(s.src, s.candidates[0]);
  }
  assert.equal(posterSources(row(M, null)).src, M);
  assert.equal(posterSources(row(null, L)).src, L);
});

test("posterSources : aucune affiche → src null ; `big` garde le grand format d'abord (le petit serait flou)", () => {
  assert.deepEqual(posterSources(row(null, null)), { src: null, candidates: [] });
  assert.deepEqual(posterSources(undefined), { src: null, candidates: [] });
  const big = posterSources(jikan(M, L), { big: true });
  assert.equal(big.src, L);
  assert.equal(big.srcSet, undefined);
  assert.deepEqual(big.candidates, [L, M], "le moyen reste en secours");
  assert.equal(posterSources(row(M, null), { big: true }).src, M);
});

test("posterImgProps : différé par défaut, immédiat et prioritaire en haut de page ; repli quand il n'y a aucune affiche", () => {
  const p = posterImgProps(jikan(M, L));
  assert.equal(p.src, M);
  assert.equal(p.srcSet, `${M} ${MEDIUM_WIDTH}w, ${L} ${LARGE_WIDTH}w`);
  assert.equal(p.loading, "lazy");
  assert.equal(p.decoding, "async");
  assert.equal(p.fetchPriority, undefined);
  assert.equal(p["data-candidates"], `${M} ${L}`);
  assert.equal(typeof p.onError, "function");
  const top = posterImgProps(jikan(M, L), { priority: true });
  assert.equal(top.loading, "eager");
  assert.equal(top.fetchPriority, "high");
  const none = posterImgProps(row(null, null));
  assert.equal(none.src, POSTER_FALLBACK);
  assert.equal("srcSet" in none, false);
  assert.equal("data-candidates" in none, false);
  assert.equal(posterImgProps(row(null, null), { fallback: BANNER_FALLBACK }).src, BANNER_FALLBACK);
  const single = posterImgProps(row(M, M));
  assert.equal("srcSet" in single, false);
  assert.equal("data-candidates" in single, false, "une seule adresse : rien à réessayer");
});

// ── Fausse affiche dessinée en local ─────────────────────────────────────────────────────────────
test("placeholderImage : image intégrée (aucune requête), mêmes couleurs qu'avant, taille demandée, même résultat à chaque appel", () => {
  const u = placeholderImage(300, 450);
  assert.match(u, /^data:image\/svg\+xml,/);
  const svg = decodeURIComponent(u.replace(/^data:image\/svg\+xml,/, ""));
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="300" height="450" viewBox="0 0 300 450">/);
  assert.match(svg, /fill="#1a1a2e"/, "fond d'avant");
  assert.match(svg, /fill="#818cf8"/, "point d'interrogation d'avant");
  assert.match(svg, />\?<\/text><\/svg>$/);
  assert.equal(placeholderImage(300, 450), u);
  assert.notEqual(placeholderImage(120, 120), u);
  assert.match(decodeURIComponent(VOICE_FALLBACK), /fill="#c084fc"/, "les doubleurs gardent leur violet");
  for (const f of [POSTER_FALLBACK, BANNER_FALLBACK, PERSON_FALLBACK, VOICE_FALLBACK]) {
    assert.ok(f.startsWith("data:image/svg+xml,"));
    assert.ok(!/https?:\/\//.test(decodeURIComponent(f).replace("http://www.w3.org/2000/svg", "")), "aucune adresse extérieure dans l'image");
  }
});

// ── Quand un fichier est cassé ───────────────────────────────────────────────────────────────────
function fakeImg({ src, srcset = null, sizes = null, candidates = "" }) {
  const attrs = { src, srcset, sizes };
  const img = {
    dataset: candidates ? { candidates } : {},
    getAttribute: (k) => attrs[k] ?? null,
    removeAttribute: (k) => { attrs[k] = null; },
    get src() { return attrs.src; },
    set src(v) { attrs.src = v; img.currentSrc = v; },
    currentSrc: src,
    attrs,
  };
  return img;
}

test("onPosterError : le moyen est cassé → on essaie le grand ; le grand aussi → fausse affiche ; plus aucune boucle", () => {
  const img = fakeImg({ src: M, srcset: `${M} 225w, ${L} 425w`, sizes: POSTER_SIZES.card, candidates: `${M} ${L}` });
  onPosterError({ currentTarget: img });
  assert.equal(img.src, L, "l'autre taille d'abord");
  assert.equal(img.attrs.srcset, null, "srcset retiré, sinon le navigateur continue de choisir dedans");
  assert.equal(img.attrs.sizes, null);
  onPosterError({ currentTarget: img });
  assert.equal(img.src, POSTER_FALLBACK, "puis la fausse affiche");
  const before = img.src;
  onPosterError({ currentTarget: img });
  assert.equal(img.src, before, "la fausse affiche n'est plus touchée : pas de boucle");
});

test("onPosterError : le navigateur avait choisi le grand → on essaie le moyen ; une seule adresse → fausse affiche directe", () => {
  const img = fakeImg({ src: M, srcset: `${M} 225w, ${L} 425w`, candidates: `${M} ${L}` });
  img.currentSrc = L;                                       // c'est le grand que le navigateur a choisi (écran dense)
  onPosterError({ currentTarget: img });
  assert.equal(img.src, M);
  const one = fakeImg({ src: M });
  onPosterError({ currentTarget: one });
  assert.equal(one.src, POSTER_FALLBACK);
  const custom = fakeImg({ src: M });
  onPosterError({ currentTarget: custom }, BANNER_FALLBACK);
  assert.equal(custom.src, BANNER_FALLBACK, "le repli demandé par l'écran est respecté");
  assert.doesNotThrow(() => onPosterError(undefined));
  assert.doesNotThrow(() => onPosterError({}));
});

// ── Chargement par lots ──────────────────────────────────────────────────────────────────────────
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const rowsOf = (ids) => new Map(ids.map((id) => [id, { mal_id: id }]));

test("batchLoader : 120 demandes dans la même respiration → 3 requêtes (50 + 50 + 20), dans l'ordre, une valeur par animé", async () => {
  const calls = [];
  const { load } = createBatchLoader({ fetchMany: async (ids) => { calls.push(ids); return rowsOf(ids); }, size: 50, delay: 5 });
  const ids = Array.from({ length: 120 }, (_, i) => i + 1);
  const out = await Promise.all(ids.map(load));
  assert.deepEqual(calls.map((c) => c.length), [50, 50, 20]);
  assert.deepEqual(calls.flat(), ids, "ordre des demandes conservé");
  assert.deepEqual(out.map((v) => v.mal_id), ids);
});

test("batchLoader : la même demande faite plusieurs fois (avant ou pendant l'envoi) ne part qu'une fois", async () => {
  const calls = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  const { load, pending } = createBatchLoader({ fetchMany: async (ids) => { calls.push(ids); await gate; return rowsOf(ids); }, delay: 5 });
  const a = load(7), b = load(7);
  await tick(20);                                           // le paquet est parti, la réponse n'est pas encore arrivée
  const c = load(7);                                        // même animé demandé pendant le vol
  assert.equal(pending(), 1);
  release();
  const [x, y, z] = await Promise.all([a, b, c]);
  assert.deepEqual(calls, [[7]]);
  assert.equal(x, y); assert.equal(y, z);
  assert.equal(pending(), 0);
});

test("batchLoader : absent de la réponse → null ; une erreur donne null à tout le paquet sans toucher aux autres ; objet simple accepté", async () => {
  const { load } = createBatchLoader({
    size: 2, delay: 5, parallel: 1,
    fetchMany: async (ids) => {
      if (ids.includes(3)) throw new Error("réseau");
      if (ids.includes(5)) return { 5: { mal_id: 5 } };      // un objet simple (id → valeur) au lieu d'une Map ; l'id 6 est absent
      return rowsOf(ids.filter((i) => i !== 2));              // l'id 2 est absent
    },
  });
  const [r1, r2, r3, r4, r5, r6] = await Promise.all([1, 2, 3, 4, 5, 6].map(load));
  assert.equal(r1.mal_id, 1);
  assert.equal(r2, null, "absent de la base");
  assert.equal(r3, null); assert.equal(r4, null);            // paquet [3, 4] en erreur
  assert.equal(r5.mal_id, 5);
  assert.equal(r6, null);
});

test("batchLoader : jamais plus de `parallel` paquets en vol, et le premier paquet répond avant que le dernier parte", async () => {
  let inFlight = 0, peak = 0;
  const started = [], finished = [];
  const { load } = createBatchLoader({
    size: 10, delay: 2, parallel: 2,
    fetchMany: async (ids) => {
      inFlight++; peak = Math.max(peak, inFlight); started.push(ids[0]);
      await tick(15);
      inFlight--; finished.push(ids[0]);
      return rowsOf(ids);
    },
  });
  await Promise.all(Array.from({ length: 60 }, (_, i) => load(i + 1)));
  assert.equal(peak, 2);
  assert.equal(started.length, 6);
  assert.ok(finished.indexOf(1) < started.indexOf(51), "les premières affiches arrivent avant que les dernières soient demandées");
});

test("batchLoader : une demande tardive part dans un nouveau paquet", async () => {
  const calls = [];
  const { load } = createBatchLoader({ fetchMany: async (ids) => { calls.push(ids); return rowsOf(ids); }, delay: 3 });
  await load(1);
  await load(2);
  assert.deepEqual(calls, [[1], [2]]);
});

// ── La requête groupée ───────────────────────────────────────────────────────────────────────────
test("liteQuery : UNE requête pour tout le paquet, uniquement les colonnes utiles (rien de lourd)", () => {
  assert.equal(liteQuery([5, 9, 12]), `anime_cache?mal_id=in.(5,9,12)&select=${LITE_COLUMNS}&limit=3`);
  const cols = LITE_COLUMNS.split(",");
  for (const need of ["mal_id", "title", "title_en", "image_url", "large_image", "score", "year", "episodes", "type", "genres"]) assert.ok(cols.includes(need), `colonne ${need}`);
  for (const heavy of ["synopsis", "staff", "characters", "streaming", "producers", "themes", "demographics", "trailer_url"]) assert.ok(!cols.includes(heavy), `${heavy} reste hors de la requête légère`);
  assert.ok(!cols.includes("*"));
});

// ── Branchement dans les écrans ──────────────────────────────────────────────────────────────────
test("plus aucun service extérieur pour les fausses affiches : aucun placehold.co dans le code ni dans la page Confidentialité", () => {
  const offenders = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(jsx?|mjs|html|css)$/.test(e.name) && /placehold\.co/i.test(fs.readFileSync(p, "utf8").replace(/^\s*\/\/.*$/gm, ""))) offenders.push(path.relative(root, p));
    }
  };
  walk(path.join(root, "src"));
  assert.deepEqual(offenders, [], "ces fichiers appellent encore placehold.co");
  assert.ok(!/placehold\.co/i.test(readLF("src", "constants", "legalModalI18n.js")), "la page Confidentialité ne cite plus un service qui n'est plus appelé");
  assert.ok(!/placehold\.co/i.test(readLF("index.html")));
});

test("index.html : connexions ouvertes d'avance vers le serveur d'images MAL et la base (celle-ci avec crossorigin, pas les images)", () => {
  const html = readLF("index.html");
  assert.match(html, /<link rel="preconnect" href="https:\/\/cdn\.myanimelist\.net" \/>/, "serveur d'images : sans crossorigin (les <img> n'en ont pas)");
  assert.match(html, /<link rel="preconnect" href="https:\/\/pjkvhhxwjzpmxmhdhwcp\.supabase\.co" crossorigin \/>/, "base de données : requêtes fetch, donc crossorigin");
  assert.match(html, /<link rel="dns-prefetch" href="https:\/\/s4\.anilist\.co" \/>/);
  const sb = readLF("src", "api", "supabase.js");
  assert.ok(sb.includes('"https://pjkvhhxwjzpmxmhdhwcp.supabase.co"'), "l'adresse préconnectée est bien celle de la base par défaut");
  const head = html.slice(0, html.indexOf('<script type="module"'));
  assert.ok(head.indexOf("preconnect") > -1 && head.indexOf("preconnect") < html.indexOf("</head>"), "dans le <head>, avant le chargement du code");
});

test("cartes d'affiche : bonne taille (posterImgProps), première rangée prioritaire, accueil prioritaire, plus de grand format pour une vignette", () => {
  const card = readLF("src", "components", "AnimeCard.jsx");
  assert.equal((card.match(/posterImgProps\(/g) || []).length, 2, "AnimeCard et AnimePoster");
  assert.ok(!/large_image_url\s*\|\|/.test(card), "plus de grand format d'office");
  assert.match(card, /priority = false \}\) \{/, "AnimeCard accepte `priority`");
  const search = readLF("src", "views", "SearchView.jsx");
  assert.equal((search.match(/priority=\{i < \d\}/g) || []).length, 3, "les trois grilles de la recherche : première rangée prioritaire");
  assert.match(readLF("src", "views", "MoodboardView.jsx"), /posterImgProps\(anime, \{ sizes: POSTER_SIZES\.hero, priority: true \}\)/, "les 3 résultats de l'accueil se chargent tout de suite");
  for (const f of [["views", "ForumView.jsx"], ["components", "ChristmasPick.jsx"], ["views", "ProfileListsDesktop.jsx"]]) {
    assert.match(readLF("src", ...f), /thumbUrl/, `${f.join("/")} : vignette en format moyen`);
  }
  // v.16.01 : les trois éventails de 36 × 54 px du profil passent par MiniPoster (case « 18+ » / affiche floutée pour un titre adulte), qui garde la vignette moyenne
  assert.equal((readLF("src", "views", "ProfileView.jsx").match(/<MiniPoster key=\{id\} anime=\{animeCache\[id\]\}\/>/g) || []).length, 3, "les trois éventails de 36 × 54 px du profil");
  assert.match(readLF("src", "components", "AdultCover.jsx"), /thumbUrl\(anime\)/, "MiniPoster : vignette en format moyen");
  assert.match(readLF("src", "components", "StudioModal.jsx"), /posterImgProps\(a, \{ sizes: POSTER_SIZES\.tile \}\)/);
});

test("profil : les affiches se chargent par lots légers (loadAnimeLite), plus une fiche complète par animé", () => {
  const profile = readLF("src", "views", "ProfileView.jsx");
  assert.match(profile, /loadAnimeLite\(id\)/);
  assert.ok(!/jikan\.getAnime\(/.test(profile), "ProfileView n'appelle plus jikan.getAnime animé par animé");
  const other = readLF("src", "views", "UserProfileModal.jsx");
  assert.match(other, /loadAnimeLite\(id\)/);
  assert.ok(!/jikan\.getAnime\(/.test(other) && !/from "\.\.\/api\/jikan\.js"/.test(other), "le profil d'un autre membre non plus (et l'import inutile est parti)");
  const lite = readLF("src", "api", "animeLite.js");
  assert.ok(!/apiCache/.test(lite.replace(/^\s*\/\/.*$/gm, "")), "les fiches légères n'entrent jamais dans apiCache (jikan.getAnime les prendrait pour complètes)");
  assert.match(lite, /viaJikan/, "un animé absent de notre base retombe sur la méthode d'avant");
});
