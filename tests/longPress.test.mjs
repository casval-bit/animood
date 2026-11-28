// Tests de l'appui long au doigt (carte des affiches sur téléphone, tablette, APK) : déclenchement, tolérance de mouvement, annulation par
// le défilement, « clic » de fin de geste avalé une seule fois, menu contextuel du navigateur écarté, minuteurs jamais oubliés.
import test from "node:test";
import assert from "node:assert/strict";
import { createLongPress } from "../src/utils/longPress.js";

function fakeClock() {
  let now = 0, next = 1;
  const queue = new Map();
  return {
    timers: { set: (fn, ms) => { const id = next++; queue.set(id, { at: now + ms, fn }); return id; }, clear: (id) => { queue.delete(id); } },
    now: () => now,
    tick(ms) {
      const target = now + ms;
      for (;;) {
        const due = [...queue.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        queue.delete(due[0]); now = due[1].at; due[1].fn();
      }
      now = target;
    },
    pending: () => queue.size,
  };
}
function harness(opts = {}) {
  const clock = fakeClock(), log = [];
  const press = createLongPress({ onLongPress: (t) => log.push(`long:${t}`), timers: clock.timers, now: clock.now, ...opts });
  return { clock, log, press };
}

test("appui long : le doigt reste posé 480 ms → la carte de l'affiche touchée s'ouvre, une seule fois", () => {
  const { clock, log, press } = harness();
  press.down(100, 200, "A");
  assert.equal(press.pending(), true);
  clock.tick(479);
  assert.deepEqual(log, []);
  clock.tick(1);
  assert.deepEqual(log, ["long:A"]);
  assert.equal(press.pending(), false);
  clock.tick(10000);
  assert.deepEqual(log, ["long:A"], "pas de répétition");
  assert.equal(clock.pending(), 0);
});

test("appui bref : le doigt se lève avant l'heure → rien ne s'ouvre, le toucher ouvre la fiche comme avant (son clic n'est pas avalé)", () => {
  const { clock, log, press } = harness();
  press.down(0, 0, "A");
  clock.tick(300);
  press.up();
  clock.tick(5000);
  assert.deepEqual(log, []);
  assert.equal(press.swallowClick(), false);
  assert.equal(press.recentlyFired(), false);
  assert.equal(clock.pending(), 0);
});

test("défilement : le doigt bouge de plus de 10 px → annulé ; un petit tremblement est toléré", () => {
  const a = harness();
  a.press.down(100, 100, "A");
  a.clock.tick(200);
  a.press.move(106, 108);                                  // 10 px pile : toléré
  a.clock.tick(279);
  assert.deepEqual(a.log, []);
  a.clock.tick(1);
  assert.deepEqual(a.log, ["long:A"]);

  const b = harness();
  b.press.down(100, 100, "A");
  b.clock.tick(200);
  b.press.move(107, 108);                                  // 10,6 px : c'est un défilement
  assert.equal(b.press.pending(), false);
  b.clock.tick(5000);
  assert.deepEqual(b.log, []);
  assert.equal(b.clock.pending(), 0);

  const c = harness();                                     // le navigateur reprend le geste (pointercancel) : même effet qu'un doigt levé
  c.press.down(0, 0, "A"); c.clock.tick(100); c.press.up(); c.clock.tick(5000);
  assert.deepEqual(c.log, []);
  c.press.move(500, 500);                                  // un mouvement sans doigt posé ne fait rien
  assert.deepEqual(c.log, []);
});

test("fin d'un appui long : le « clic » que le navigateur envoie à la levée du doigt est avalé une seule fois", () => {
  const { clock, log, press } = harness();
  press.down(0, 0, "A"); clock.tick(480);
  assert.deepEqual(log, ["long:A"]);
  press.up();                                              // le doigt se lève…
  clock.tick(30);                                          // …et le clic arrive aussitôt après
  assert.equal(press.swallowClick(), true);
  assert.equal(press.swallowClick(), false, "un seul clic est avalé");

  const b = harness();                                     // clic envoyé alors que le doigt n'est pas encore levé : avalé aussi
  b.press.down(0, 0, "A"); b.clock.tick(480);
  assert.equal(b.press.swallowClick(), true);

  const c = harness();                                     // le navigateur n'envoie aucun clic : un vrai clic, bien plus tard, n'est pas avalé
  c.press.down(0, 0, "A"); c.clock.tick(480); c.press.up(); c.clock.tick(501);
  assert.equal(c.press.swallowClick(), false);

  const d = harness();                                     // limite : 500 ms après la levée encore avalé
  d.press.down(0, 0, "A"); d.clock.tick(480); d.press.up(); d.clock.tick(500);
  assert.equal(d.press.swallowClick(), true);
});

test("menu du navigateur (« enregistrer l'image ») : écarté pendant l'attente et jusqu'à 1,5 s après un appui long", () => {
  const { clock, press } = harness();
  assert.equal(press.pending() || press.recentlyFired(), false);
  press.down(0, 0, "A");
  assert.equal(press.pending(), true);                     // le doigt est posé : le menu contextuel (déclenché vers 500 ms) est écarté
  clock.tick(480);
  assert.equal(press.pending(), false);
  assert.equal(press.recentlyFired(), true);
  press.up();
  clock.tick(1499);
  assert.equal(press.recentlyFired(), true);
  clock.tick(2);
  assert.equal(press.recentlyFired(), false);
});

test("nouveau toucher : repart de zéro ; un toucher ailleurs (clear) oublie l'appui long précédent", () => {
  const a = harness();
  a.press.down(0, 0, "A"); a.clock.tick(480);              // appui long sur A, doigt toujours posé
  a.press.down(300, 300, "B");                             // un autre doigt / un autre toucher sur B
  assert.equal(a.press.swallowClick(), false, "l'ancien appui long est oublié");
  a.clock.tick(479);
  assert.deepEqual(a.log, ["long:A"]);
  a.clock.tick(1);
  assert.deepEqual(a.log, ["long:A", "long:B"]);

  const b = harness();
  b.press.down(0, 0, "A"); b.clock.tick(480); b.press.up();
  b.press.clear();                                         // toucher dans la carte ou sur autre chose qu'une affiche
  assert.equal(b.press.swallowClick(), false);
  assert.equal(b.press.recentlyFired(), false);

  const c = harness();                                     // toucher en attente puis toucher ailleurs : l'attente est annulée
  c.press.down(0, 0, "A"); c.clock.tick(300); c.press.clear(); c.clock.tick(5000);
  assert.deepEqual(c.log, []);
  assert.equal(c.clock.pending(), 0);
});

test("arrêt définitif : plus aucun minuteur, plus d'appel ; les délais se règlent", () => {
  const { clock, log, press } = harness();
  press.down(0, 0, "A"); clock.tick(100);
  press.dispose(); clock.tick(5000);
  assert.deepEqual(log, []);
  assert.equal(clock.pending(), 0);
  assert.equal(press.swallowClick(), false);

  const custom = harness({ delay: 100, slop: 3, clickGrace: 50 });
  custom.press.down(0, 0, "A"); custom.press.move(0, 4);   // 4 px > 3 px
  custom.clock.tick(1000);
  assert.deepEqual(custom.log, []);
  custom.press.down(0, 0, "A"); custom.clock.tick(100);
  assert.deepEqual(custom.log, ["long:A"]);
  custom.press.up(); custom.clock.tick(51);
  assert.equal(custom.press.swallowClick(), false);
});

test("sans rappel : un appui long ne plante pas", () => {
  const clock = fakeClock();
  const press = createLongPress({ timers: clock.timers, now: clock.now });
  press.down(0, 0, "A");
  assert.doesNotThrow(() => clock.tick(1000));
});
