// « Page d'arrivée » des liens partagés (src/utils/landing.js, components/Modal.jsx) : le premier contenu ouvert par un lien s'affiche comme une page.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isLanding, startLanding, endLanding } from "../src/utils/landing.js";
import { SITE_TITLE } from "../src/utils/shareLinks.js";
import { LANDING_I18N } from "../src/constants/landingI18n.js";

const read = (rel) => fs.readFileSync(new URL("../" + rel, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("le mode démarre et s'arrête ; le répéter ne change rien", () => {
  endLanding();
  assert.equal(isLanding(), false, "arrêté au départ");
  startLanding(); startLanding();
  assert.equal(isLanding(), true);
  endLanding(); endLanding();
  assert.equal(isLanding(), false);
});

test("le titre de l'onglet remis à la fermeture est celui de index.html", () => {
  const html = read("index.html");
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
  assert.ok(title, "index.html a un titre");
  assert.equal(SITE_TITLE, title.replace(/&#39;|&apos;/g, "'"), "SITE_TITLE (src/utils/shareLinks.js) doit rester identique au titre de index.html");
});

test("la barre de la page d'arrivée est traduite en français et en anglais", () => {
  for (const lang of ["fr", "en"]) {
    assert.ok(LANDING_I18N[lang].open?.length > 3, `${lang} : bouton`);
    assert.ok(LANDING_I18N[lang].tagline?.length > 3, `${lang} : accroche`);
  }
  assert.notEqual(LANDING_I18N.fr.open, LANDING_I18N.en.open);
});

test("branchement : Modal.jsx décide une seule fois, et seulement pour la première fenêtre à adresse partagée", () => {
  const modal = read("src/components/Modal.jsx");
  assert.match(modal, /const landingOn = useLanding\(\);/);
  assert.match(modal, /useState\(\(\) => landingOn && !!url && !document\.querySelector\("\[data-landing-page\]"\)\)/,
    "fenêtre avec adresse + pas déjà une page d'arrivée à l'écran, calculé à l'ouverture seulement");
  assert.match(modal, /"data-landing-page": ""/, "le calque porte le marqueur lu par la fenêtre suivante");
  assert.match(modal, /<LandingBar onOpen=\{close\} \/>/, "le bouton « Ouvrir AniMood » ferme la page");
  assert.equal((modal.match(/fixed inset-0 z-300/g) || []).length, 1, "Modal garde un SEUL calque plein écran (page d'arrivée et fenêtre ordinaire se partagent le même) : tests/desktopWindow.test.mjs le compte");
});

test("branchement : App.jsx démarre le mode à l'ouverture du lien et l'arrête à la fermeture (ou si le sujet n'existe pas)", () => {
  const app = read("src/App.jsx");
  assert.match(app, /window\.history\.replaceState\(window\.history\.state, "", "\/"\);\n    startLanding\(\);/, "au moment où le contenu du lien s'ouvre");
  assert.match(app, /if\(rows\?\.\[0\]\) setLinkThread\(rows\[0\]\); else endLanding\(\);/, "sujet du forum introuvable");
  assert.match(app, /\.catch\(\(\) => endLanding\(\)\)/, "sujet du forum : erreur réseau");
  assert.match(app, /const anyLinkModal = !!\(detailAnime \|\| openUser \|\| linkThread \|\| linkPostId \|\| linkUserLocked\);/);
  assert.match(app, /endLanding\(\);\n    document\.title = SITE_TITLE;/, "à la fermeture : fin du mode + titre de l'onglet remis");
});

test("branchement : un profil se partage depuis sa fiche et depuis son propre profil", () => {
  assert.match(read("src/views/UserProfileModal.jsx"), /<ShareButton path=\{linkPath\.user\(username\)\}/);
  assert.match(read("src/views/ProfileView.jsx"), /<ShareButton path=\{linkPath\.user\(myUsername\)\}/);
});
