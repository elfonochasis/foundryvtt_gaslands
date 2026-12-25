import test from "node:test"; import assert from "node:assert/strict";
import * as R from "../module/rules.mjs"; import * as G from "../module/geometry.mjs";
import { TEMPLATES, MOVES } from "../module/data/templates.mjs"; import * as C from "../module/data/catalog.mjs";
const none = () => false, has = (...l) => s => l.includes(s);

test("tabla de plantillas (p. 18)", () => {
  assert.deepEqual(MOVES.filter(m => R.legality(m, 5)), ["larga", "suave", "volantazo"]);
  assert.equal(R.legality("viraje", 4), "p"); assert.equal(R.legality("media", 1), "t"); assert.equal(R.legality("cerrada", 1), "n"); assert.equal(R.legality("suave", 6), null);
  assert.equal(R.legality("larga", 1, { has: has("pisar-a-fondo") }), "n");
  assert.equal(R.legality("media", 2, { has: has("sobrepasar-limite") }), null); assert.equal(R.legality("viraje", 6, { has: has("sobrepasar-limite") }), "t");
});
test("embestida del ejemplo del manual (p. 57): coche en 5ª contra buggy en 2ª", () => {
  const coche = { gear: 5, weight: 2 }, buggy = { gear: 2, weight: 1 };
  assert.equal(R.smashDice(coche, buggy, "lateral").dice, 7); assert.equal(R.smashDice(buggy, coche, "lateral").dice, 1);
  assert.equal(R.countHits([1, 1, 2, 4, 4, 5, 6]), 5); assert.equal(R.countEvades([3, 6]), 1);
  assert.equal(R.smashDice({ gear: 2, weight: 2 }, { gear: 3, weight: 2 }, "frontal").dice, 5);
  assert.equal(R.smashDice({ gear: 1, weight: 1 }, { gear: 1, weight: 3 }, "trasera").dice, 0);
});
test("cobertura: 5+ y el 6 natural sigue siendo crítico", () => { assert.equal(R.countHits([4, 5, 6], { bonus: -1 }), 3); });
test("derrape, ejemplo 1 (p. 41)", () => {
  let s = { gear: 2, max: 5, hazards: 0 }; s = R.spendShift(s, "up", none); assert.deepEqual([s.gear, s.hazards], [3, 1]); s = R.spendShift(s, "hazard", none); assert.equal(s.hazards, 0);
  assert.equal(R.spendShift({ gear: 5, max: 5, hazards: 0 }, "up", none), null);
  assert.equal(R.spendShift({ gear: 3, max: 5, hazards: 2 }, "down", has("autocontrol")).hazards, 1);
});
test("costes de construcción", () => {
  const v = (o, items, s = none) => R.vehicleCost({ cost: 12, has: none, sponsorRules: s, ...o, items });
  const mini = { type: "weapon", name: "Minigun", slug: "minigun", kind: "vehiculo", cost: 5, slots: 1, facing: "torreta" };
  assert.equal(v({}, [mini]).total, 27); assert.equal(v({ has: has("torreta") }, [mini]).total, 17);
  assert.equal(v({ cost: 8 }, [{ type: "upgrade", slug: "vehiculo-carcelario", cost: -4, slots: 0 }]).total, 5);
  assert.equal(v({}, [{ type: "upgrade", slug: "nitro", cost: 6, slots: 0 }], has("adicto-n2o")).total, 15);
  const tr = v({}, [mini, { type: "upgrade", slug: "remolque-pesado", cost: 12, slots: -3 }]); assert.equal(tr.slots, 1); assert.equal(tr.extraSlots, 3);   // el remolque amplía el máximo, no descuenta las usadas
});
test("tabla de siniestrados y desventaja", () => {
  assert.equal(R.wreckResult(1, 0, 3).total, 0); assert.equal(R.wreckResult(6, 4, 1).destroyed, true); assert.equal(R.wreckResult(6, 9, 1, true).total, 1);
  assert.deepEqual([10, 11, 15, 16, 26, 31, 80].map(R.handicapVotes), [0, 1, 1, 2, 4, 5, 5]);
});
test("orden de activación", () => {
  const st = { phase: 2, order: ["a", "b", "c"], pole: "a", turn: "a", activated: ["a1"] }, V = [{ id: "a1", team: "a", gear: 3, active: true }, { id: "b1", team: "b", gear: 1, active: true }, { id: "c1", team: "c", gear: 2, active: true }];
  assert.equal(R.nextTurn(st, V), "c"); assert.equal(R.nextTurn({ ...st, activated: ["a1", "c1"] }, V), null);
});
test("geometría: todas las variantes son coherentes", () => {
  for (const id of MOVES) for (const mirror of [false, true]) for (const reverse of [false, true]) {
    const v = G.variant(id, { mirror, reverse }), xs = v.poly.map(p => p[0]);
    assert.ok(Math.abs(Math.hypot(v.end[0], v.end[1]) - Math.hypot(TEMPLATES[id].end[0], TEMPLATES[id].end[1])) < .1, id);
    const near = v.poly.filter(([x, y]) => Math.abs(x) < 1 && Math.abs(Math.abs(y) - 15) < 1.2); assert.ok(near.length >= 2, `${id} apoya en el origen ${JSON.stringify(near)}`);
    assert.ok(Math.min(...xs) > -30);
  }
});
test("recta: la trasera acaba en el extremo", () => {
  const r = G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id: "media" });
  assert.ok(Math.abs(r.final.x - (30 + 119.59 + 30)) < .1); assert.equal(r.interrupted, false);
  const b = G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id: "media", back: true }); assert.ok(Math.abs(b.final.x + 179.59) < .1); assert.ok(Math.abs(b.final.a) < .01);
});
test("movimiento interrumpido: se detiene en contacto", () => {
  const poly = G.box({ x: 150, y: 0, a: 0 }, 60, 30);
  const r = G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id: "media", obstacles: [{ id: "x", poly }] });
  assert.ok(r.interrupted); assert.deepEqual(r.hits, ["x"]); assert.ok(Math.abs(r.final.x - 90) < .1); assert.ok(G.touching(G.box(r.final, 60, 30), poly));
  assert.equal(G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id: "larga", obstacles: [{ id: "x", poly, ignored: true }] }).interrupted, false);
  const c = G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id: "larga", obstacles: [{ id: "x", poly: G.box({ x: 61, y: 0, a: 0 }, 60, 30), ignored: true }, { id: "y", poly: G.box({ x: 150, y: 0, a: 0 }, 60, 30) }] });
  assert.ok(c.final.x < 1.5, `ejemplo C (p. 48): vuelve a donde empezó (${c.final.x})`); assert.deepEqual(c.hits, []);
});
test("patinazo hacia fuera de la curva conservando el rumbo", () => {
  for (const id of MOVES) for (const mirror of [false, true]) { const r = G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id, mirror, sliding: true }); assert.ok(r.slidePoly); if (!TEMPLATES[id].straight) assert.ok(Math.abs(r.final.a) < 95, `${id} ${r.final.a}`); }
});
test("disparo: arco, alcance y cobertura", () => {
  const base = { pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, range: "medio" }, at = (x, y) => G.box({ x, y, a: 0 }, 60, 30);
  assert.ok(G.findShot({ ...base, facing: "frontal", target: at(170, 0) }).ok); assert.ok(!G.findShot({ ...base, facing: "frontal", target: at(190, 0) }).ok);
  assert.ok(!G.findShot({ ...base, facing: "trasero", target: at(120, 0) }).ok); assert.ok(G.findShot({ ...base, facing: "lateral", target: at(0, 100) }).ok); assert.ok(G.findShot({ ...base, facing: "torreta", target: at(-100, 80) }).ok);
  const wall = { poly: G.box({ x: 70, y: 0, a: 90 }, 90, 5) };
  assert.ok(G.findShot({ ...base, facing: "frontal", target: at(150, 0), blockers: [wall] }).cover); assert.ok(G.findShot({ ...base, facing: "frontal", target: at(150, 0), blockers: [{ ...wall, high: true }] }).blocked);
});
test("borde de contacto", () => {
  const p = { x: 0, y: 0, a: 0 }; assert.equal(G.contactSide(p, 60, 30, G.box({ x: 60, y: 0, a: 0 }, 60, 30)), "frontal"); assert.equal(G.contactSide(p, 60, 30, G.box({ x: -60, y: 0, a: 0 }, 60, 30)), "trasero"); assert.equal(G.contactSide(p, 60, 30, G.box({ x: 0, y: 30, a: 0 }, 40, 30)), "lateral");
});
test("catálogo completo", () => {
  assert.equal(C.VEHICLES.length, 16); assert.equal(C.PERKS.length, 72); assert.equal(C.SPONSORS.length, 13); assert.equal(C.WEAPONS.length, 38);
  for (const p of C.PERKS) assert.ok(C.PERK_CLASSES[p.cls]); for (const k of Object.keys(C.PERK_CLASSES)) assert.equal(C.PERKS.filter(p => p.cls === k).length, 6);
  for (const v of C.VEHICLES) for (const t of v.traits) assert.ok(C.VEHICLE_TRAITS[t], t);
  for (const L of [C.WEAPONS, C.UPGRADES, C.PERKS]) assert.equal(new Set(L.map(x => x.slug)).size, L.length);
});
