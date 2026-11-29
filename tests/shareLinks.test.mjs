// Adresses partageables (src/utils/shareLinks.js) : chaque contenu a son adresse, et l'adresse redonne le contenu.
import test from "node:test";
import assert from "node:assert/strict";
import { linkPath, parseRoute, SITE_URL } from "../src/utils/shareLinks.js";

test("adresses : un animé, un sujet du forum, un post et un profil ont chacun la leur", () => {
  assert.equal(linkPath.anime(5114), "/anime/5114");
  assert.equal(linkPath.thread(12), "/forum/12");
  assert.equal(linkPath.post(34), "/post/34");
  assert.equal(linkPath.user("mousjabie"), "/u/mousjabie");
  assert.equal(SITE_URL, "https://animood.me", "les liens copiés pointent toujours vers le site, même depuis l'appli de bureau");
});

test("lecture : l'adresse redonne le type et l'identifiant du contenu", () => {
  assert.deepEqual(parseRoute("/anime/5114"), { type: "anime", id: 5114 });
  assert.deepEqual(parseRoute("/forum/12"), { type: "thread", id: 12 });
  assert.deepEqual(parseRoute("/post/34"), { type: "post", id: 34 });
  assert.deepEqual(parseRoute("/u/mousjabie"), { type: "user", id: "mousjabie" });
  assert.deepEqual(parseRoute("/anime/5114/"), { type: "anime", id: 5114 }, "une barre oblique finale est tolérée");
});

test("lecture : tout ce qui n'est pas un lien partagé donne null (l'appli s'ouvre normalement)", () => {
  for (const p of ["/", "/anime", "/anime/", "/anime/0", "/anime/-3", "/anime/abc", "/anime/12/extra", "/forum/x", "/post/0", "/u/", "/u", "/autre/5", "/installer", "//anime/5"]) {
    assert.equal(parseRoute(p), null, p);
  }
});

test("pseudos : accents, espaces, symboles et emojis font l'aller-retour (adresse → pseudo)", () => {
  for (const name of ["alice", "Jean-Pierre", "é à ü", "x y", "100%", "a/b", "🦊fox", "a?b#c", "O'Neil"]) {
    assert.deepEqual(parseRoute(linkPath.user(name)), { type: "user", id: name }, name);
  }
});

test("une adresse mal formée ne fait pas planter la lecture", () => {
  assert.doesNotThrow(() => parseRoute("/u/%E0%A4%A"));
  assert.deepEqual(parseRoute("/u/%E0%A4%A"), { type: "user", id: "%E0%A4%A" }, "le texte est gardé tel quel");
});
