// Paramètres : le son des notifications se règle dans l'onglet « Notifications » (avec la cloche), plus dans « Préférences ».
// (Il avait déjà été rangé là en v.14.07 ; la fusion de la v.15.00 l'avait remis dans Préférences : ce test empêche que ça se reproduise sans bruit.)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SETTINGS_CATEGORIES, settingsCategories, normalizeSettingsCategory } from "../src/constants/settingsLayout.js";
import { SETTINGS_I18N } from "../src/constants/settingsI18n.js";

const src = readFileSync(new URL("../src/views/SettingsView.jsx", import.meta.url), "utf8");
const between = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to);
  assert.ok(a >= 0 && b > a, `repères ${from} → ${to} introuvables dans SettingsView.jsx`);
  return src.slice(a, b);
};
const preferences = between("{/* ─── PRÉFÉRENCES ─── */}", "{/* ─── PROFIL ─── */}");
const notifications = between("{/* ─── NOTIFICATIONS ─── */}", "{/* ─── SONS ─── */}");

test("le son des notifications est dans l'onglet Notifications, après la cloche, et plus dans Préférences", () => {
  assert.doesNotMatch(preferences, /alertSound|alertsEnabled|alertVolume|playAlert/, "plus rien du son des notifications dans Préférences");
  for (const needle of ["t.alertSoundTitle", "alertsEnabled", "alertVolume", 'playAlert("notify")', 'playAlert("message")']) {
    assert.ok(notifications.includes(needle), `${needle} dans l'onglet Notifications`);
  }
  assert.ok(notifications.indexOf("t.notificationsTitle") < notifications.indexOf("t.alertSoundTitle"), "d'abord ce que la cloche affiche, ensuite le son");
  assert.equal(notifications.split("<Section title=").length - 1, 2, "deux sections : la cloche et le son");
  // l'invité ne reçoit pas de notifications : pas de réglage du son pour lui
  assert.match(notifications, /\{!guest && \(\s*<Section title=\{t\.alertSoundTitle\}>/);
});

test("Préférences ne garde que l'apparence, les couleurs, la langue et le contenu pour adultes (v.16.01)", () => {
  const titles = [...preferences.matchAll(/<Section title=\{t\.(\w+)\}>/g)].map((m) => m[1]);
  assert.deepEqual(titles, ["appearance", "palette", "language", "adultTitle"]);
});

test("l'onglet Notifications existe sur le site, l'APK et l'appli de bureau ; Sons et Streaming restent propres au bureau", () => {
  for (const desktop of [false, true]) assert.ok(settingsCategories(desktop).some((c) => c.id === "notifications"), `desktop=${desktop}`);
  assert.deepEqual(settingsCategories(false).map((c) => c.id), ["preferences", "profile", "privacy", "notifications", "data", "account"]);
  assert.deepEqual(settingsCategories(true).map((c) => c.id), SETTINGS_CATEGORIES.map((c) => c.id));
  assert.equal(normalizeSettingsCategory("notifications", false), "notifications");
  assert.equal(normalizeSettingsCategory("sound", false), "preferences", "Sons n'existe pas hors bureau");
});

test("les textes du son des notifications existent en français et en anglais", () => {
  for (const lang of ["fr", "en"]) {
    for (const key of ["alertSoundTitle", "alertSoundOn", "alertSoundOff", "alertSoundDesc", "alertSoundTestNotif", "alertSoundTestMsg", "alertSoundVolume", "notificationsTitle", "catNotifications"]) {
      assert.equal(typeof SETTINGS_I18N[lang][key], "string", `${lang} : ${key}`);
      assert.ok(SETTINGS_I18N[lang][key].length > 2, `${lang} : ${key} vide`);
    }
  }
});
