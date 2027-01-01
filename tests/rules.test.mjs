import "./i18n-simulado.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../module/rules.mjs";
import * as G from "../module/geometry.mjs";
import { TEMPLATES, MOVES } from "../module/data/templates.mjs";
import * as C from "../module/data/catalog.mjs";
const none = () => false,
  has =
    (...l) =>
    (s) =>
      l.includes(s);

test("tabla de plantillas (p. 18)", () => {
  assert.deepEqual(
    MOVES.filter((m) => R.legality(m, 5)),
    ["larga", "suave", "volantazo"],
  );
  assert.equal(R.legality("viraje", 4), "p");
  assert.equal(R.legality("media", 1), "t");
  assert.equal(R.legality("cerrada", 1), "n");
  assert.equal(R.legality("suave", 6), null);
  assert.equal(R.legality("larga", 1, { has: has("pisar-a-fondo") }), "n");
  assert.equal(R.legality("media", 2, { has: has("sobrepasar-limite") }), null);
  assert.equal(R.legality("viraje", 6, { has: has("sobrepasar-limite") }), "t");
});
test("embestida del ejemplo del manual (p. 57): coche en 5ª contra buggy en 2ª", () => {
  const coche = { gear: 5, weight: 2 },
    buggy = { gear: 2, weight: 1 };
  assert.equal(R.smashDice(coche, buggy, "lateral").dice, 7);
  assert.equal(R.smashDice(buggy, coche, "lateral").dice, 1);
  assert.equal(R.countHits([1, 1, 2, 4, 4, 5, 6]), 5);
  assert.equal(R.countEvades([3, 6]), 1);
  assert.equal(R.smashDice({ gear: 2, weight: 2 }, { gear: 3, weight: 2 }, "frontal").dice, 5);
  assert.equal(R.smashDice({ gear: 1, weight: 1 }, { gear: 1, weight: 3 }, "trasera").dice, 0);
});
test("cobertura: 5+ y el 6 natural sigue siendo crítico", () => {
  assert.equal(R.countHits([4, 5, 6], { bonus: -1 }), 3);
});
test("derrape, ejemplo 1 (p. 41)", () => {
  let s = { gear: 2, max: 5, hazards: 0 };
  s = R.spendShift(s, "up", none);
  assert.deepEqual([s.gear, s.hazards], [3, 1]);
  s = R.spendShift(s, "hazard", none);
  assert.equal(s.hazards, 0);
  assert.equal(R.spendShift({ gear: 5, max: 5, hazards: 0 }, "up", none), null);
  assert.equal(R.spendShift({ gear: 3, max: 5, hazards: 2 }, "down", has("autocontrol")).hazards, 1);
});
test("costes de construcción", () => {
  const v = (o, items, s = none) => R.vehicleCost({ cost: 12, has: none, sponsorRules: s, ...o, items });
  const mini = { type: "weapon", name: "Minigun", slug: "minigun", kind: "vehiculo", cost: 5, slots: 1, facing: "torreta" };
  assert.equal(v({}, [mini]).total, 27);
  assert.equal(v({ has: has("torreta") }, [mini]).total, 17);
  assert.equal(v({ cost: 8 }, [{ type: "upgrade", slug: "vehiculo-carcelario", cost: -4, slots: 0 }]).total, 5);
  assert.equal(v({}, [{ type: "upgrade", slug: "nitro", cost: 6, slots: 0 }], has("adicto-n2o")).total, 15);
  const tr = v({}, [mini, { type: "upgrade", slug: "remolque-pesado", cost: 12, slots: -3 }]);
  assert.equal(tr.slots, 1);
  assert.equal(tr.extraSlots, 3); // el remolque amplía el máximo, no descuenta las usadas
});
test("tabla de siniestrados y desventaja", () => {
  assert.equal(R.wreckResult(1, 0, 3).total, 0);
  assert.equal(R.wreckResult(6, 4, 1).destroyed, true);
  assert.equal(R.wreckResult(6, 9, 1, true).total, 1);
  assert.deepEqual([10, 11, 15, 16, 26, 31, 80].map(R.handicapVotes), [0, 1, 1, 2, 4, 5, 5]);
});
test("orden de activación", () => {
  const st = { phase: 2, order: ["a", "b", "c"], pole: "a", turn: "a", activated: ["a1"] },
    V = [
      { id: "a1", team: "a", gear: 3, active: true },
      { id: "b1", team: "b", gear: 1, active: true },
      { id: "c1", team: "c", gear: 2, active: true },
    ];
  assert.equal(R.nextTurn(st, V), "c");
  assert.equal(R.nextTurn({ ...st, activated: ["a1", "c1"] }, V), null);
});
test("geometría: todas las variantes son coherentes", () => {
  for (const id of MOVES)
    for (const mirror of [false, true])
      for (const reverse of [false, true]) {
        const v = G.variant(id, { mirror, reverse }),
          xs = v.poly.map((p) => p[0]);
        assert.ok(Math.abs(Math.hypot(v.end[0], v.end[1]) - Math.hypot(TEMPLATES[id].end[0], TEMPLATES[id].end[1])) < 0.1, id);
        const near = v.poly.filter(([x, y]) => Math.abs(x) < 1 && Math.abs(Math.abs(y) - 15) < 1.2);
        assert.ok(near.length >= 2, `${id} apoya en el origen ${JSON.stringify(near)}`);
        assert.ok(Math.min(...xs) > -30);
      }
});
test("recta: la trasera acaba en el extremo", () => {
  const r = G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id: "media" });
  assert.ok(Math.abs(r.final.x - (30 + 119.59 + 30)) < 0.1);
  assert.equal(r.interrupted, false);
  const b = G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id: "media", back: true });
  assert.ok(Math.abs(b.final.x + 179.59) < 0.1);
  assert.ok(Math.abs(b.final.a) < 0.01);
});
test("movimiento interrumpido: se detiene en contacto", () => {
  const poly = G.box({ x: 150, y: 0, a: 0 }, 60, 30);
  const r = G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id: "media", obstacles: [{ id: "x", poly }] });
  assert.ok(r.interrupted);
  assert.deepEqual(r.hits, ["x"]);
  assert.ok(Math.abs(r.final.x - 90) < 0.1);
  assert.ok(G.touching(G.box(r.final, 60, 30), poly));
  assert.equal(
    G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id: "larga", obstacles: [{ id: "x", poly, ignored: true }] }).interrupted,
    false,
  );
  const c = G.resolveMove({
    pose: { x: 0, y: 0, a: 0 },
    l: 60,
    w: 30,
    id: "larga",
    obstacles: [
      { id: "x", poly: G.box({ x: 61, y: 0, a: 0 }, 60, 30), ignored: true },
      { id: "y", poly: G.box({ x: 150, y: 0, a: 0 }, 60, 30) },
    ],
  });
  assert.ok(c.final.x < 1.5, `ejemplo C (p. 48): vuelve a donde empezó (${c.final.x})`);
  assert.deepEqual(c.hits, []);
});
test("patinazo hacia fuera de la curva conservando el rumbo", () => {
  for (const id of MOVES)
    for (const mirror of [false, true]) {
      const r = G.resolveMove({ pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, id, mirror, sliding: true });
      assert.ok(r.slidePoly);
      if (!TEMPLATES[id].straight) assert.ok(Math.abs(r.final.a) < 95, `${id} ${r.final.a}`);
    }
});
test("disparo: arco, alcance y cobertura", () => {
  const base = { pose: { x: 0, y: 0, a: 0 }, l: 60, w: 30, range: "medio" },
    at = (x, y) => G.box({ x, y, a: 0 }, 60, 30);
  assert.ok(G.findShot({ ...base, facing: "frontal", target: at(170, 0) }).ok);
  assert.ok(!G.findShot({ ...base, facing: "frontal", target: at(190, 0) }).ok);
  assert.ok(!G.findShot({ ...base, facing: "trasero", target: at(120, 0) }).ok);
  assert.ok(G.findShot({ ...base, facing: "lateral", target: at(0, 100) }).ok);
  assert.ok(G.findShot({ ...base, facing: "torreta", target: at(-100, 80) }).ok);
  const wall = { poly: G.box({ x: 70, y: 0, a: 90 }, 90, 5) };
  assert.ok(G.findShot({ ...base, facing: "frontal", target: at(150, 0), blockers: [wall] }).cover);
  assert.ok(G.findShot({ ...base, facing: "frontal", target: at(150, 0), blockers: [{ ...wall, high: true }] }).blocked);
});
test("borde de contacto", () => {
  const p = { x: 0, y: 0, a: 0 };
  assert.equal(G.contactSide(p, 60, 30, G.box({ x: 60, y: 0, a: 0 }, 60, 30)), "frontal");
  assert.equal(G.contactSide(p, 60, 30, G.box({ x: -60, y: 0, a: 0 }, 60, 30)), "trasero");
  assert.equal(G.contactSide(p, 60, 30, G.box({ x: 0, y: 30, a: 0 }, 40, 30)), "lateral");
});
test("catálogo completo", () => {
  assert.equal(C.VEHICLES.length, 16);
  assert.equal(C.PERKS.length, 72);
  assert.equal(C.SPONSORS.length, 13);
  assert.equal(C.WEAPONS.length, 38);
  for (const p of C.PERKS) assert.ok(C.PERK_CLASSES[p.cls]);
  for (const k of Object.keys(C.PERK_CLASSES)) assert.equal(C.PERKS.filter((p) => p.cls === k).length, 6);
  for (const v of C.VEHICLES) for (const t of v.traits) assert.ok(C.VEHICLE_TRAITS[t], t);
  for (const L of [C.WEAPONS, C.UPGRADES, C.PERKS]) assert.equal(new Set(L.map((x) => x.slug)).size, L.length);
});

import * as SR from "../module/scenario-rules.mjs";
test("final de cada escenario", () => {
  const T = (a = {}, b = {}) => [
      { id: "a", vp: 0, cargo: 0, best: 0, alive: 2, near: 0, far: 0, ...a },
      { id: "b", vp: 0, cargo: 0, best: 0, alive: 2, near: 0, far: 0, ...b },
    ],
    w = (id, teams, o = {}) => SR.verdict(id, { teams, ...o })?.win ?? null;
  assert.equal(w("arena-mortal", T({ alive: 0 })), null);
  assert.deepEqual(w("arena-mortal", T({ alive: 0 }), { when: "fase" }), ["b"]);
  const none = T({ alive: 0 }, { alive: 0 }).map((t) => ({ ...t, alive: 0 }));
  assert.deepEqual(w("arena-mortal", none, { when: "fase" }), []); // caen todos y no se reaparece
  assert.equal(w("carrera-mortal", none, { when: "fase" }), null); // sigue: la ronda siguiente da votos para volver
  assert.equal(w("capturar-bandera", T({ best: 1, cargo: 2 })), null);
  assert.deepEqual(w("capturar-bandera", T({ best: 2 })), ["a"]);
  assert.deepEqual(w("banderas-movedizas", T({ vp: 3 })), ["a"]);
  assert.equal(w("directo", T({ vp: 14 })), null);
  assert.deepEqual(w("directo", T({}, { vp: 15 })), ["b"]);
  assert.equal(w("carroneros", T({ cargo: 4 }), { boxes: 8 }), null);
  assert.deepEqual(w("carroneros", T({ cargo: 5 }), { boxes: 8 }), ["a"]);
  assert.deepEqual(w("carroneros", T({ cargo: 1 }, { cargo: 1 }), { boxes: 8, when: "fin" }), ["a", "b"]);
  assert.deepEqual(w("zombis", T({ cargo: 7 }, { cargo: 3 }), { zombies: 9 }), ["a"]);
  assert.deepEqual(w("zombis", T({ cargo: 20 }), { zombies: 40 }), ["a"]);
  assert.equal(w("caza-mayor", T({ near: 1 }), { beasts: 3 }), null);
  assert.deepEqual(w("caza-mayor", T({ near: 1 }), { beasts: 1 }), ["a"]);
  assert.deepEqual(w("caza-mayor", T({}, { vp: 2 }), { beasts: 0 }), ["b"]);
  assert.equal(w("choque-monster", T({ vp: 6 })), null);
  assert.deepEqual(w("choque-monster", T({ vp: 6 }), { when: "fase" }), ["a"]);
  assert.deepEqual(w("camionsaurio", T({ vp: 3 })), ["a"]);
  assert.equal(w("camionsaurio", [...T({ vp: 3 }), { id: "c", vp: 0, alive: 1 }]), null);
  assert.equal(w("entrega", T({ vp: 2, first: true })), null);
  assert.deepEqual(w("entrega", T({ vp: 2, first: true }, { vp: 2 }), { when: "vacia" }), ["a"]);
  assert.deepEqual(w("salvamento", T({ alive: 1, cargo: 2 }, { alive: 0, cargo: 5 }), { when: "fase" }), ["b"]);
  assert.deepEqual(w("incursion", T({ far: 1 }, { far: 3 }), { when: "fin" }), ["b"]);
});
test("premios especiales (p. 134)", () => {
  const p = (n, o) => SR.prizeMet(n, { active: true, ...o });
  assert.ok(p(3, {}));
  assert.equal(SR.prizeMet(3, {}), false);
  assert.equal(p(4, { gear: 2 }), false);
  assert.ok(p(4, { gear: 3 }));
  assert.ok(p(6, { pole: true }));
  assert.ok(p(15, { gear: 5, maxGear: 5 }));
  assert.equal(p(13, {}), false);
  assert.ok(p(13, { events: ["siniestro"] }));
});
test("bordes, salidas, bandos y botín", () => {
  const R0 = { x0: 0, y0: 0, x1: 1200, y1: 1200 };
  assert.deepEqual(
    SR.sidesTouched(
      [
        [1180, 500],
        [1201, 500],
        [1190, 530],
      ],
      R0,
    ),
    ["este"],
  );
  assert.deepEqual(SR.goalSides("autopistas-1", "oeste"), ["este"]);
  assert.deepEqual(SR.goalSides("autopistas-2a", "norte"), ["norte"]);
  assert.deepEqual(SR.goalSides("autopistas-2b", "norte"), ["oeste", "este"]);
  assert.equal(SR.exitNumber(10, 10, "entrega"), 1);
  assert.equal(SR.exitNumber(12, 10, "entrega"), 3);
  assert.equal(SR.exitNumber(10, 10, "autopistas-3", true), 1);
  assert.deepEqual(
    [10, 11, 12].map((t) => SR.exitNumber(t, 10, "autopistas-3")),
    [2, 2, 3],
  );
  const o = ["v", "x", "y"];
  assert.equal(SR.sidePole(o, "x", "v", "x"), "v");
  assert.equal(SR.sidePole(o, "v", "v", "x"), "y");
  assert.equal(SR.sidePole(o, "v", "v", "y"), "x");
  assert.deepEqual([0, 1, 2].map(SR.banditRespawn), [1, 2, null]);
  assert.deepEqual(SR.lootOf("carroneros", { cargo: 3 }), { dice: 3, plus: 3, max: 20 });
  assert.equal(SR.lootOf("entrega", { vp: 2, out: 1, own: true }).dice, 7);
  assert.equal(SR.gridPoints(R0, 22).length, 22);
  assert.ok(SR.gridPoints(R0, 22).every(([x, y]) => x > 0 && y > 0 && x < 1200 && y < 1200));
});

test("parrilla de salida por turnos y con un dedo de separación (p. 126)", () => {
  const cars = [
    { id: "a1", team: "a" },
    { id: "a2", team: "a" },
    { id: "a3", team: "a" },
    { id: "b1", team: "b" },
  ];
  assert.deepEqual(
    R.arrange(["b", "a"], cars).map((c) => c.id),
    ["b1", "a1", "a2", "a3"],
  );
  for (const a of [0, 45, 180]) {
    const line = { x: 500, y: 500, a },
      L = G.gridPoses(line, 2, [
        { w: 30, l: 60, nose: 60 },
        { w: 40, l: 160, nose: 80 },
        { w: 15, l: 30, nose: 30 },
      ]);
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(G.gap(L[i].box, L[j].box) >= 14.9, `${a}: ${i} y ${j}`);
    const ahead = (p) => (p[0] - 500) * Math.cos(G.rad(a)) + (p[1] - 500) * Math.sin(G.rad(a));
    assert.ok(L.every((p) => p.pose.a === a && p.box.every((q) => ahead(q) <= -3.9))); // detrás de la línea
    assert.ok(Math.abs(Math.max(...L[0].box.map(ahead)) + 4) < 0.01 && Math.abs(Math.max(...L[1].box.map(ahead)) + 4) < 0.01); // la primera fila la toca
  }
});

import { CIRCUITS, OFF } from "../module/data/circuits.mjs";
import { PROPS } from "../module/config.mjs";
test("los circuitos de la p. 125 están a la escala de las plantillas", () => {
  const w = PROPS.meta[2],
    [, , bw, bl] = PROPS.barrera;
  for (const c of Object.values(CIRCUITS)) {
    const lines = c.lines.map(([x, y, a]) => ({ x: x + OFF, y: y + OFF, a })),
      posts = lines.map((q) => G.gatePosts(q, w)),
      solid = [
        ...c.walls.map(([x, y, a]) => G.box({ x: x + OFF, y: y + OFF, a: a + 90 }, bl, bw)),
        ...c.rocks.map(([x, y, a, rw, rl]) => G.box({ x: x + OFF, y: y + OFF, a: a + 90 }, rl, rw)),
      ];
    for (const { a, b } of posts) assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - w - G.RANGE_MM.largo) < 0.01);
    for (const b of solid) {
      assert.ok(b.every(([x, y]) => x > 0 && y > 0 && x < 1200 && y < 1200));
      for (const q of lines) assert.ok(!G.overlap(b, G.box(q, 8, G.RANGE_MM.largo)), "un obstáculo tapa una puerta");
    }
  }
});

import * as K from "../module/road.mjs";
test("los quitamiedos van al arcén y nunca al asfalto", () => {
  const O = { len: PROPS.quitamiedos[2], deep: PROPS.quitamiedos[3] },
    box = (p) => G.box(p, O.deep, O.len),
    curva = { kind: "asfalto", w: 205, pts: [[100, 900], [300, 500], [800, 400], [1000, 900]] }, // prettier-ignore
    cruce = { kind: "asfalto", w: 205, pts: [[500, 0], [560, 1200]] }, // prettier-ignore
    anillo = { kind: "asfalto", w: 150, loop: true, pts: [[300, 300], [800, 300], [800, 800], [300, 800]] }; // prettier-ignore
  // desde el centro de la calzada acaba en el borde, paralelo a ella y mirando al asfalto
  for (const r of [curva, cruce, anillo])
    for (const q of K.axis(r).P.filter((_, i) => i % 9 === 4)) {
      const p = K.shoulder([r], [q.x, q.y], O);
      if (!p) continue; // en los cabos no cabe
      assert.ok(K.fits([r], box(p)));
      const n = K.nearest(K.axis(r), [p.x, p.y]);
      assert.ok(n.d - r.w / 2 < 45, `a ${n.d - r.w / 2} mm del borde`);
      assert.ok(K.nearest(K.axis(r), G.move([p.x, p.y], p.a, 20)).d < n.d);
    }
  assert.equal(K.shoulder([curva], [100, 100], O), null);
  // una hilera salta el cruce, no se solapa y no tapa a nadie
  const L = K.axis(curva),
    run = K.railRun([curva, cruce], curva, 1, 0, L.len, O);
  assert.ok(run.length > 5);
  run.forEach((p, i) => {
    assert.ok(K.fits([curva, cruce], box(p), run.filter((_, j) => j !== i).map(box)));
  });
  // el exterior de un circuito cerrado a derechas es la izquierda
  assert.ok(K.curves(anillo).length && K.curves(anillo).every((c) => c.side === -1));
});
test("retocar una carretera se lleva lo que tiene encima", () => {
  const a = { w: 200, pts: [[0, 0], [1000, 0]] }, // prettier-ignore
    b = { w: 300, pts: [[0, 0], [0, 1000]] }, // prettier-ignore
    q = K.follow(a, b, { x: 500, y: 110, a: -90 });
  assert.ok(G.dist([q.x, q.y], [-160, 500]) < 1 && Math.abs(q.a) < 0.1);
});
test("un trazo a pulso se queda en los puntos que hacen falta", () => {
  const P = Array.from({ length: 101 }, (_, i) => [i * 5, i < 50 ? 0 : (i - 50) * 5]);
  assert.equal(K.simplify(P).length, 3);
});
test("los circuitos de ejemplo pasan centrados por sus metas", () => {
  for (const c of Object.values(CIRCUITS)) {
    const L = K.axis({ w: 205, pts: c.roads[0] });
    for (const [x, y, a] of c.lines) {
      const n = K.nearest(L, [x, y]);
      assert.ok(n.d < 1 && Math.abs(G.norm(K.at(L, n.s).a - a)) < 15);
    }
  }
});
test("el ariete explosivo es uno por vehículo; el normal, uno por lado", () => {
  const mk = (slug) =>
    R.vehicleIssues({
      items: ["frontal", "trasero"].map((facing) => ({ ...C.UPGRADES.find((u) => u.slug === slug), type: "upgrade", facingUp: true, facing })),
      sponsorRules: () => false,
      has: () => false,
      slotsUsed: 0,
      slotsMax: 9,
      weight: 2,
    });
  assert.deepEqual(mk("ariete"), []);
  assert.equal(mk("ariete-explosivo").length, 1);
});
