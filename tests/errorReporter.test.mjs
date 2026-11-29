// Rapport d'erreurs (src/utils/errorReporter.js) : bruit ignoré, empreinte stable, troncature, une seule fois par erreur, plafond, jamais d'exception.
import test from "node:test";
import assert from "node:assert/strict";
import { isNoise, fingerprint, buildReport, createReporter, reportClientError, scrub, anonymisePath, MAX_REPORTS } from "../src/utils/errorReporter.js";

test("bruit : réseau coupé, extensions, ResizeObserver… ne sont pas signalés ; un vrai bug, si", () => {
  for (const m of ["ResizeObserver loop completed with undelivered notifications.", "Script error.", "TypeError: Failed to fetch", "Load failed", "AbortError: The operation was aborted.",
    "Non-Error promise rejection captured with value: Object Not Found Matching Id:3"]) assert.equal(isNoise(m), true, m);
  assert.equal(isNoise("x", "at foo (chrome-extension://abc/content.js:1:1)"), true);
  for (const m of ["Cannot read properties of undefined (reading 'map')", "Failed to fetch dynamically imported module: https://animood.me/assets/ProfileView-a1b2c3d4.js", "x is not a function"]) assert.equal(isNoise(m), false, m);
});

test("empreinte : la même erreur garde la même empreinte d'une version à l'autre (hash des fichiers, lignes, identifiants), une autre erreur en a une autre", () => {
  const a = fingerprint("Cannot read properties of undefined (reading 'map')", "TypeError: x\n    at Ve (https://animood.me/assets/ProfileView-a1b2c3d4.js:12:345)");
  const b = fingerprint("Cannot read properties of undefined (reading 'map')", "TypeError: x\n    at Ve (https://animood.me/assets/ProfileView-z9y8x7w6.js:99:7)");
  assert.equal(a, b);
  assert.notEqual(a, fingerprint("Cannot read properties of null (reading 'map')", "TypeError: x\n    at Ve (https://animood.me/assets/ProfileView-a1b2c3d4.js:12:345)"));
  assert.equal(fingerprint("anime 12345 introuvable"), fingerprint("anime 67890 introuvable"));
  assert.match(a, /^[0-9a-z]{1,8}$/);
});

test("rapport : tronqué, accepte une Error, un texte, un objet ou rien, et porte l'environnement", () => {
  const env = { path: "/anime/1535", ua: "UA".repeat(300), platform: "web", version: "abc1234", lang: "fr" };
  const e = new Error("m".repeat(900)); e.stack = "s".repeat(9000);
  const r = buildReport(e, { source: "boundary:view", extra: { componentStack: "c".repeat(5000) } }, env);
  assert.equal(r.message.length, 400);
  assert.equal(r.stack.length, 3000);
  assert.equal(r.user_agent.length, 250);
  assert.equal(r.source, "boundary:view");
  assert.equal(r.path, "/anime/1535");
  assert.equal(r.platform, "web");
  assert.equal(r.app_version, "abc1234");
  assert.ok(JSON.stringify(r.extra).length <= 1600, "extra tronqué");
  assert.equal(buildReport("simple texte", {}, {}).message, "simple texte");
  assert.equal(buildReport({ code: 42 }, {}, {}).message, '{"code":42}');
  assert.equal(buildReport(undefined, {}, {}).message, "erreur inconnue");
  assert.equal(buildReport(null, {}, {}).stack, null);
  const circular = {}; circular.self = circular;
  assert.doesNotThrow(() => buildReport(circular, { extra: circular }, {}));
});

test("rapporteur : envoie une fois par erreur, ignore le bruit, s'arrête au plafond", () => {
  const sent = [];
  const rep = createReporter({ send: (row) => sent.push(row), getEnv: () => ({ path: "/" }) });
  assert.equal(rep.report(new Error("première")), "sent");
  assert.equal(rep.report(new Error("première")), "duplicate");
  assert.equal(rep.report("Script error."), "ignored");
  for (let i = 2; i <= MAX_REPORTS; i++) assert.equal(rep.report(new Error(`différente ${String.fromCharCode(96 + i)}`)), "sent");
  assert.equal(rep.report(new Error("une de trop")), "limit");
  assert.equal(sent.length, MAX_REPORTS);
  assert.equal(sent[0].message, "première");
});

test("rapporteur : un envoi qui échoue (exception ou promesse rejetée) ne remonte jamais à l'appli", async () => {
  const boom = createReporter({ send: () => { throw new Error("réseau"); } });
  assert.doesNotThrow(() => boom.report(new Error("a")));
  const rejected = createReporter({ send: () => Promise.reject(new Error("503")) });
  assert.equal(rejected.report(new Error("b")), "sent");
  await new Promise((r) => setTimeout(r, 10));      // pas d'« unhandled rejection » : le test ne plante pas
});

test("avant le branchement (ou sans configuration), reportClientError ne fait rien", () => {
  assert.equal(reportClientError(new Error("x")), "off");
});

test("rien de personnel : adresses e-mail et jetons de connexion sont masqués (message, pile d'appels, détails, adresse de la page)", () => {
  const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF123_-xyz";
  const e = new Error(`Auth refusée pour bob@example.com avec ${jwt}`);
  e.stack = "Error: x\n    at login (https://animood.me/assets/App-abc123.js:1:2) compte=alice@animood.me";
  const r = buildReport(e, { extra: { who: "carol@gmail.com", token: jwt } }, { path: "/u/dave@mail.fr" });
  const all = JSON.stringify(r);
  assert.ok(!/@(example|animood|gmail|mail)\./.test(all), "aucune adresse e-mail : " + all);
  assert.ok(!all.includes("eyJ"), "aucun jeton");
  assert.match(r.message, /\[e-mail\].*\[jeton\]/);
  assert.equal(scrub("rien à masquer : anime 12 @ 9h"), "rien à masquer : anime 12 @ 9h");
  assert.equal(fingerprint(r.message, r.stack), fingerprint(buildReport(new Error("Auth refusée pour zoe@autre.org avec " + jwt), {}, {}).message, r.stack), "l'empreinte ne dépend pas de l'adresse e-mail");
});

test("la page signalée ne contient jamais le pseudo d'un profil (les numéros de contenu restent)", () => {
  assert.equal(anonymisePath("/u/bob"), "/u/*");
  assert.equal(anonymisePath("/u/Jean-Pierre%20Dupont/"), "/u/*/");
  assert.equal(anonymisePath("/anime/5114"), "/anime/5114");
  assert.equal(anonymisePath("/forum/12"), "/forum/12");
  assert.equal(anonymisePath("/"), "/");
  assert.equal(anonymisePath(undefined), "");
  assert.equal(buildReport(new Error("x"), {}, { path: "/u/mousjabie" }).path, "/u/*");
});
