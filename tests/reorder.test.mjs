// Tests du glisser-déposer des listes (src/utils/reorder.js) : déplacer, où chaque élément s'écarte pendant le geste, quelle place est visée,
// défilement automatique, déplacement au clavier. Les gestes eux-mêmes (souris, doigt) sont testés dans un vrai navigateur (tests/e2e).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { moveItem, slotOf, nearestCell, autoScrollSpeed, keyMoveTarget, gridColumns, uniqueKeys, sameOrder } from "../src/utils/reorder.js";
import { PROFILE_I18N } from "../src/constants/profileI18n.js";

test("déplacer : vers l'avant, vers l'arrière, aux bords ; la liste d'origine n'est jamais modifiée", () => {
  const list = ["a", "b", "c", "d", "e", "f"];
  assert.deepEqual(moveItem(list, 1, 4), ["a", "c", "d", "e", "b", "f"]);
  assert.deepEqual(moveItem(list, 4, 1), ["a", "e", "b", "c", "d", "f"]);
  assert.deepEqual(moveItem(list, 5, 0), ["f", "a", "b", "c", "d", "e"], "dernier → premier");
  assert.deepEqual(moveItem(list, 0, 5), ["b", "c", "d", "e", "f", "a"], "premier → dernier");
  assert.deepEqual(list, ["a", "b", "c", "d", "e", "f"], "l'original est intact");
  assert.notEqual(moveItem(list, 2, 2), list, "même place : une copie, pas la même liste");
  assert.deepEqual(moveItem(list, 2, 2), list);
});

test("déplacer : places hors de la liste → rien d'abîmé (jamais de doublon, jamais de trou)", () => {
  const list = [10, 11, 12];
  assert.deepEqual(moveItem(list, 0, 99), [11, 12, 10], "au-delà de la fin : la fin");
  assert.deepEqual(moveItem(list, 2, -5), [12, 10, 11], "avant le début : le début");
  assert.deepEqual(moveItem(list, 7, 1), list, "élément de départ inexistant : rien ne bouge");
  assert.deepEqual(moveItem(list, -1, 1), list);
  assert.deepEqual(moveItem(list, 1.5, 0), list, "place non entière : rien ne bouge");
  assert.deepEqual(moveItem(list, 0, NaN), list);
  assert.deepEqual(moveItem([], 0, 0), []);
  assert.deepEqual(moveItem(null, 0, 1), []);
  assert.deepEqual(moveItem(undefined, 0, 1), []);
  assert.deepEqual(moveItem(["solo"], 0, 3), ["solo"]);
});

test("déplacer : toujours les mêmes éléments (pas un de plus, pas un de moins), quelles que soient les places", () => {
  const list = [3, 1, 4, 1, 5, 9, 2, 6];     // avec un doublon exprès : seul l'ordre change
  for(let from = -1; from <= list.length; from++) for(let to = -2; to <= list.length + 1; to++) {
    const out = moveItem(list, from, to);
    assert.deepEqual([...out].sort(), [...list].sort(), `${from} → ${to}`);
    assert.equal(out.length, list.length);
  }
});

test("pendant le geste : la place de chaque élément est exactement celle que donnera le déplacement", () => {
  for(let n = 1; n <= 8; n++) {
    const list = Array.from({ length: n }, (_, i) => `x${i}`);
    for(let from = 0; from < n; from++) for(let to = 0; to < n; to++) {
      const shown = [];
      list.forEach((item, i) => { shown[slotOf(i, from, to)] = item; });
      assert.deepEqual(shown, moveItem(list, from, to), `n=${n} ${from} → ${to}`);
    }
  }
});

test("pendant le geste : l'élément saisi prend la place visée, ceux entre les deux reculent ou avancent d'une place, les autres ne bougent pas", () => {
  assert.equal(slotOf(2, 2, 5), 5);
  assert.deepEqual([3, 4, 5].map(i => slotOf(i, 2, 5)), [2, 3, 4], "vers l'avant : ceux d'après avancent vers l'arrière");
  assert.deepEqual([0, 1, 6, 7].map(i => slotOf(i, 2, 5)), [0, 1, 6, 7]);
  assert.deepEqual([2, 3, 4].map(i => slotOf(i, 5, 2)), [3, 4, 5], "vers l'arrière : ceux d'avant reculent");
  assert.equal(slotOf(4, 4, 4), 4, "pas de déplacement : rien ne change");
});

test("place visée : celle qui contient le pointeur, sinon la plus proche (les creux ne comptent pas comme du vide)", () => {
  // 2 rangées de 3 cases de 50 × 70, espacées de 10 px
  const cells = [0, 1, 2, 3, 4, 5].map(i => ({ left: (i % 3) * 60, top: Math.floor(i / 3) * 80, width: 50, height: 70 }));
  assert.equal(nearestCell(cells, 25, 35), 0);
  assert.equal(nearestCell(cells, 140, 35), 2);
  assert.equal(nearestCell(cells, 70, 100), 4);
  assert.equal(nearestCell(cells, 55, 35), 0, "dans le creux de 10 px : la case la plus proche (égalité → centre le plus proche)");
  assert.equal(nearestCell(cells, 58, 35), 1);
  assert.equal(nearestCell(cells, -300, -300), 0, "très loin avant le début : la première");
  assert.equal(nearestCell(cells, 900, 900), 5, "très loin après la fin : la dernière");
  assert.equal(nearestCell(cells, 25, 75), 0, "creux entre deux rangées : la case du dessus (centre le plus proche)");
  assert.equal(nearestCell(cells, 25, 78), 3, "…ou celle du dessous");
  assert.equal(nearestCell([], 10, 10), -1);
  assert.equal(nearestCell(null, 10, 10), -1);
});

test("place visée : une seule rangée ou une seule colonne, et jamais d'aller-retour quand le pointeur ne bouge pas", () => {
  const row = [0, 1, 2, 3].map(i => ({ left: i * 100, top: 0, width: 90, height: 120 }));
  assert.equal(nearestCell(row, 350, 400), 3, "sous la rangée : on suit la colonne du pointeur");
  const col = [0, 1, 2].map(i => ({ left: 0, top: i * 60, width: 300, height: 50 }));
  assert.equal(nearestCell(col, 500, 70), 1);
  // même position du pointeur → même place, à chaque fois (les cases ne bougent pas quand on réordonne, seul leur contenu change)
  const first = nearestCell(row, 95, 10);
  for(let k = 0; k < 5; k++) assert.equal(nearestCell(row, 95, 10), first);
});

test("défilement automatique : rien au milieu, de plus en plus vite près des bords, plafonné, dans le bon sens", () => {
  const speed = (pos) => autoScrollSpeed(pos, 100, 700);
  assert.equal(speed(400), 0);
  assert.equal(speed(100 + 56), 0, "juste à la limite de la bande : rien");
  assert.ok(speed(130) < 0 && speed(120) < speed(130), "vers le haut : négatif, plus fort plus près du bord");
  assert.ok(speed(660) > 0 && speed(690) > speed(660), "vers le bas : positif, plus fort plus près du bord");
  assert.equal(speed(100), -18);
  assert.equal(speed(-50), -18, "au-delà du bord : la vitesse maximale, pas plus");
  assert.equal(speed(700), 18);
  assert.equal(speed(5000), 18);
  assert.equal(autoScrollSpeed(100, 0, 600, { edge: 100, max: 30 }), 0);
  assert.equal(autoScrollSpeed(0, 0, 600, { edge: 100, max: 30 }), -30);
  assert.equal(autoScrollSpeed(45, 0, 90), 0, "zone minuscule : le milieu reste calme");
  assert.ok(autoScrollSpeed(10, 0, 90) < 0 && autoScrollSpeed(80, 0, 90) > 0, "…mais les bords défilent quand même");
  assert.equal(autoScrollSpeed(10, 0, 0), 0, "zone vide : rien");
  assert.equal(autoScrollSpeed(NaN, 0, 600), 0);
});

test("clavier (Maj + touche) : ← → d'une place, ↑ ↓ d'une rangée, Début / Fin aux bords ; aux bords ou touche inconnue : rien", () => {
  assert.equal(keyMoveTarget("ArrowRight", 2, 10), 3);
  assert.equal(keyMoveTarget("ArrowLeft", 2, 10), 1);
  assert.equal(keyMoveTarget("ArrowDown", 2, 14, 6), 8);
  assert.equal(keyMoveTarget("ArrowUp", 8, 14, 6), 2);
  assert.equal(keyMoveTarget("ArrowUp", 2, 14, 6), 0, "première rangée : au tout début");
  assert.equal(keyMoveTarget("ArrowDown", 11, 14, 6), 13, "dernière rangée : à la toute fin");
  assert.equal(keyMoveTarget("Home", 5, 10), 0);
  assert.equal(keyMoveTarget("End", 5, 10), 9);
  assert.equal(keyMoveTarget("ArrowLeft", 0, 10), null, "déjà en tête");
  assert.equal(keyMoveTarget("ArrowRight", 9, 10), null, "déjà en queue");
  assert.equal(keyMoveTarget("Home", 0, 10), null);
  assert.equal(keyMoveTarget("End", 9, 10), null);
  assert.equal(keyMoveTarget("Enter", 3, 10), null);
  assert.equal(keyMoveTarget("a", 3, 10), null);
  assert.equal(keyMoveTarget("ArrowRight", 0, 1), null, "un seul élément : rien à déplacer");
  assert.equal(keyMoveTarget("ArrowRight", 0, 0), null);
  assert.equal(keyMoveTarget("ArrowRight", 12, 10), null, "place inexistante");
  assert.equal(keyMoveTarget("ArrowDown", 0, 10, 0), 1, "colonnes inconnues : une colonne");
  assert.equal(keyMoveTarget("ArrowDown", 0, 10, NaN), 1);
});

test("colonnes : les cases de la première rangée", () => {
  const six = Array.from({ length: 14 }, (_, i) => ({ left: (i % 6) * 60, top: Math.floor(i / 6) * 90 }));
  assert.equal(gridColumns(six), 6);
  assert.equal(gridColumns(six.slice(0, 4)), 4, "une rangée incomplète");
  assert.equal(gridColumns([{ left: 0, top: 0 }, { left: 0, top: 90 }, { left: 0, top: 180 }]), 1, "une seule colonne");
  assert.equal(gridColumns([{ left: 0, top: 0 }, { left: 60, top: 1.5 }]), 2, "à 2 px près");
  assert.equal(gridColumns([]), 1);
  assert.equal(gridColumns(null), 1);
});

test("clés : l'identifiant, et un suffixe seulement s'il apparaît plusieurs fois", () => {
  assert.deepEqual(uniqueKeys([5, 8, 13]), ["5", "8", "13"]);
  assert.deepEqual(uniqueKeys([5, 8, 5, 5]), ["5", "8", "5#1", "5#2"]);
  assert.equal(new Set(uniqueKeys([1, 1, 1, 2, 2])).size, 5, "toutes différentes");
  assert.deepEqual(uniqueKeys([]), []);
  assert.deepEqual(uniqueKeys(null), []);
});

test("même ordre : mêmes éléments aux mêmes places", () => {
  assert.equal(sameOrder([1, 2, 3], [1, 2, 3]), true);
  assert.equal(sameOrder([1, 2, 3], [1, 3, 2]), false);
  assert.equal(sameOrder([1, 2], [1, 2, 3]), false);
  assert.equal(sameOrder(null, []), false);
});

test("textes du glisser-déposer : les mêmes clés en français et en anglais, des fonctions qui renvoient du texte", () => {
  const fr = PROFILE_I18N.fr, en = PROFILE_I18N.en;
  for(const k of ["reorderHint", "reorderHintTouch", "reorderList", "reorderHandle", "reorderPicked", "reorderMoved", "reorderNoMove"]) {
    assert.ok(k in fr && k in en, `clé manquante : ${k}`);
    assert.equal(typeof en[k], typeof fr[k], `type différent : ${k}`);
    for(const t of [fr, en]) {
      const out = typeof t[k] === "function" ? t[k]("Frieren", 3, 12) : t[k];
      assert.ok(typeof out === "string" && out.trim() && !/undefined|NaN|\[object/.test(out), `${k} → « ${out} »`);
    }
  }
  assert.match(fr.reorderMoved("Frieren", 3, 12), /Frieren/);
  assert.match(fr.reorderMoved("Frieren", 3, 12), /3/);
  assert.match(fr.reorderMoved("Frieren", 3, 12), /12/);
  assert.match(en.reorderMoved("Frieren", 3, 12), /3 of 12|3\/12|3 out of 12/i);
});

test("listes : un seul composant déplace les affiches (listes perso et Favoris), l'ordre est enregistré au relâchement, le reste de l'appli n'est pas touché", () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const profile = read("views/ProfileView.jsx"), grid = read("components/SortableGrid.jsx"), card = read("components/AnimeCard.jsx");
  assert.equal((profile.match(/<SortableGrid\b/g) || []).length, 2, "listes perso + Favoris");
  assert.match(profile, /customLists:\s*customLists\.map\(l\s*=>\s*l\.id\s*===\s*listId\s*\?\s*\{\s*\.\.\.l,\s*animeIds\s*\}\s*:\s*l\)/, "la liste perso garde son ordre dans animeIds");
  assert.match(profile, /saveMe\(\{\s*\.\.\.me,\s*highlights:\s*\w+\s*\}\)/, "les Favoris gardent leur ordre dans highlights");
  assert.match(grid, /touch-?[aA]ction:\s*"none"/, "la poignée tactile bloque le défilement du doigt");
  assert.match(grid, /data-no-drag/, "une croix de retrait ne lance jamais un glisser");
  assert.match(grid, /"Escape"/, "Échap annule");
  assert.match(card, /draggable=\{false\}/, "l'image ne se glisse pas toute seule (glisser-déposer du navigateur)");
  assert.match(card, /quick = true/, "la carte de survol peut être coupée pendant le geste");
});
