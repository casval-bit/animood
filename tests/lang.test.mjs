// Langue par défaut de l'appli (v.16.01) : l'anglais, sauf choix enregistré dans les Paramètres.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { LANGS, DEFAULT_LANG, resolveLang } from "../src/constants/lang.js";
import { crashLang } from "../src/constants/crashI18n.js";

const read = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("la langue par défaut est l'anglais, le français reste disponible", () => {
  assert.equal(DEFAULT_LANG, "en");
  assert.deepEqual([...LANGS].sort(), ["en", "fr"]);
});

test("resolveLang : un choix valide est gardé, tout le reste donne l'anglais", () => {
  assert.equal(resolveLang("fr"), "fr");
  assert.equal(resolveLang("en"), "en");
  for (const bad of [null, undefined, "", "de", "FR", "fr-FR", 0, {}, [] ]) assert.equal(resolveLang(bad), "en", `valeur ${JSON.stringify(bad)}`);
});

test("page de secours : choix enregistré, sinon anglais, même sur un navigateur en français ou un stockage bloqué", () => {
  const old = { ls: globalThis.localStorage, nav: Object.getOwnPropertyDescriptor(globalThis, "navigator") };
  try {
    Object.defineProperty(globalThis, "navigator", { value: { language: "fr-FR" }, configurable: true });
    globalThis.localStorage = { getItem: () => null };
    assert.equal(crashLang(), "en", "rien d'enregistré, navigateur en français : anglais comme le reste de l'appli");
    globalThis.localStorage = { getItem: () => "fr" };
    assert.equal(crashLang(), "fr", "choix français enregistré");
    globalThis.localStorage = { getItem: () => "en" };
    assert.equal(crashLang(), "en");
    globalThis.localStorage = { getItem: () => { throw new Error("stockage bloqué"); } };
    assert.equal(crashLang(), "en", "stockage bloqué : anglais, sans planter");
  } finally {
    if (old.ls === undefined) delete globalThis.localStorage; else globalThis.localStorage = old.ls;
    if (old.nav) Object.defineProperty(globalThis, "navigator", old.nav); else delete globalThis.navigator;
  }
});

test("le fournisseur de langue n'a plus de français « en dur » et protège le stockage", () => {
  const src = read("src/context/LangProvider.jsx");
  assert.ok(/resolveLang\(/.test(src), "passe par resolveLang");
  assert.ok(!/\|\|\s*["']fr["']/.test(src), "plus de « || \"fr\" »");
  assert.ok(/catch/.test(src), "un stockage bloqué ne fait pas planter");
});

test("page hors ligne de l'appli de bureau : anglais par défaut, français sur un système en français", () => {
  const html = read("electron/offline.html");
  assert.ok(html.includes('<html lang="en">'));
  assert.ok(html.includes("No connection") && html.includes("Try again"), "textes anglais dans la page");
  assert.ok(/\^fr/.test(html) && html.includes("Pas de connexion") && html.includes("Réessayer"), "textes français choisis si le système est en français");
});
