// « Derniers vus » du profil : les animés vus le plus récemment, dans l'ordre où le membre les a ajoutés.
import test from "node:test";
import assert from "node:assert/strict";
import { recentlyWatched, RECENT_COUNT } from "../src/utils/recentlyWatched.js";
import { tallyFavorites, topFavorites } from "../src/utils/favoriteTally.js";

test("le dernier animé ajouté aux « vus » arrive en premier (et non le plus grand numéro)", () => {
  // 5114 est ajouté en premier, 7 en dernier : avant, « les 5 derniers » étaient les 5 plus GRANDS numéros d'animé
  const me = { watched: [5114, 40000, 21, 90, 33, 12, 7], statuses: {} };
  assert.deepEqual(recentlyWatched(me), [7, 12, 33, 90, 21]);
});

test("regarder un nouvel animé le place en tête, même avec un petit numéro", () => {
  const before = { watched: [30000, 40000, 50000, 60000, 61000] };
  assert.deepEqual(recentlyWatched(before), [61000, 60000, 50000, 40000, 30000]);
  const after = { ...before, watched: [...before.watched, 1] };
  assert.deepEqual(recentlyWatched(after), [1, 61000, 60000, 50000, 40000]);
});

test("un animé vu sans statut compte comme terminé ; en cours, en pause, abandonné et à voir n'y sont pas", () => {
  const me = {
    watched: [1, 2, 3, 4, 5, 6],
    statuses: { 2: "watching", 3: "onhold", 4: "dropped", 5: "completed", 6: "watchlist" },
  };
  assert.deepEqual(recentlyWatched(me), [5, 1]);
});

test("les animés masqués du bloc sont sautés, et la liste est complétée par les précédents", () => {
  const me = { watched: [1, 2, 3, 4, 5, 6, 7], hiddenCompleted: [7, 6], statuses: {} };
  assert.deepEqual(recentlyWatched(me), [5, 4, 3, 2, 1]);
});

test("un identifiant en double ou écrit en texte n'apparaît qu'une fois", () => {
  const me = { watched: [3, 4, "3", 4, 5], statuses: {} };
  assert.deepEqual(recentlyWatched(me), [5, 4, 3]);
});

test("valeurs inutilisables : ignorées sans erreur (profil vide, null, identifiants faux)", () => {
  assert.deepEqual(recentlyWatched(null), []);
  assert.deepEqual(recentlyWatched(undefined), []);
  assert.deepEqual(recentlyWatched({}), []);
  assert.deepEqual(recentlyWatched({ watched: null, statuses: null, hiddenCompleted: null }), []);
  assert.deepEqual(recentlyWatched({ watched: [null, 0, -4, "abc", NaN, 9] }), [9]);
});

test("la longueur demandée est respectée (5 par défaut)", () => {
  const me = { watched: Array.from({ length: 30 }, (_, i) => i + 1) };
  assert.equal(RECENT_COUNT, 5);
  assert.equal(recentlyWatched(me).length, 5);
  assert.deepEqual(recentlyWatched(me, 3), [30, 29, 28]);
  assert.deepEqual(recentlyWatched({ watched: [1, 2] }), [2, 1], "moins de cinq vus : seulement ceux-là");
});

test("le profil n'est pas modifié", () => {
  const me = { watched: [1, 2, 3], statuses: { 2: "dropped" }, hiddenCompleted: [1] };
  const copy = JSON.parse(JSON.stringify(me));
  recentlyWatched(me);
  assert.deepEqual(me, copy);
});

// ── Forum : « les plus ajoutés en favoris » = top 5 ET liste Favoris, un membre compte une fois par animé ───────────────────────────
test("le décompte prend le top 5 et la liste Favoris, sans compter deux fois le même membre", () => {
  const profiles = [
    { favorites: [1, 2, null, null, null], highlights: [1, 3] },   // 1 est dans les deux listes : il compte une fois
    { favorites: [null, null, null, null, null], highlights: [1, 3, 4] },
    { favorites: [3, 4], highlights: null },
    null,
    {},
  ];
  assert.deepEqual(tallyFavorites(profiles), { 1: 2, 2: 1, 3: 3, 4: 2 });
});

test("le classement est du plus au moins ajouté, limité à 5 par défaut", () => {
  const profiles = [
    { highlights: [10, 11, 12, 13, 14, 15, 16] },
    { highlights: [11, 12, 13, 14, 15, 16] },
    { highlights: [12, 13, 14, 15, 16] },
    { favorites: [13, 14, 15, 16] },
    { favorites: [14, 15, 16] },
    { favorites: [15, 16] },
    { favorites: [16] },
  ];
  assert.deepEqual(topFavorites(profiles), [
    { id: 16, count: 7 }, { id: 15, count: 6 }, { id: 14, count: 5 }, { id: 13, count: 4 }, { id: 12, count: 3 },
  ]);
  assert.equal(topFavorites(profiles, 2).length, 2);
  assert.deepEqual(topFavorites([]), []);
  assert.deepEqual(topFavorites(null), []);
});
