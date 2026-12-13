// Mesure d'audience (src/utils/audience.js) : seulement sur le site en ligne, et jamais de pseudo ni de jeton dans l'adresse envoyée.
import test from "node:test";
import assert from "node:assert/strict";
import { anonymiseUrl, initAudience } from "../src/utils/audience.js";

function fakePage(hostname) {
  const scripts = [];
  return {
    scripts,
    win: { location: { hostname } },
    doc: { createElement: () => ({}), head: { appendChild: (s) => scripts.push(s) } },
  };
}

test("l'adresse envoyée ne contient ni pseudo, ni paramètres, ni jeton", () => {
  assert.equal(anonymiseUrl("https://animood.me/u/bob"), "https://animood.me/u/*");
  assert.equal(anonymiseUrl("https://animood.me/?code=abc123"), "https://animood.me/");
  assert.equal(anonymiseUrl("https://animood.me/#access_token=eyJsecret"), "https://animood.me/");
  assert.equal(anonymiseUrl("https://animood.me/anime/5114"), "https://animood.me/anime/5114");
});

test("sur le site en ligne : le script Vercel est chargé et les adresses sont nettoyées avant l'envoi", () => {
  for (const host of ["animood.me", "www.animood.me", "animood-rho.vercel.app"]) {
    const { win, doc, scripts } = fakePage(host);
    assert.equal(initAudience(win, doc), true);
    assert.equal(scripts.length, 1);
    assert.equal(scripts[0].src, "/_vercel/insights/script.js");
    const [command, beforeSend] = win.vaq[0];
    assert.equal(command, "beforeSend");
    assert.deepEqual(beforeSend({ type: "pageview", url: `https://${host}/u/bob?x=1` }), { type: "pageview", url: `https://${host}/u/*` });
  }
});

test("en local ou sur un aperçu : rien n'est chargé ni compté", () => {
  for (const host of ["localhost", "127.0.0.1", "animood-git-test-mousjbs-projects.vercel.app", ""]) {
    const { win, doc, scripts } = fakePage(host);
    assert.equal(initAudience(win, doc), false);
    assert.equal(scripts.length, 0);
    assert.equal(win.va, undefined);
  }
});
