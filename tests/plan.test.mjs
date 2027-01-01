import "./i18n-simulado.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../module/geometry.mjs";
import { LEVELS, crossed, routeCost, options, pickMove, pickSpread, spreads, draftTeam, AI_SPONSORS } from "../module/plan.mjs";
import { VEHICLES, WEAPONS, UPGRADES } from "../module/data/catalog.mjs";
import { vehicleCost, vehicleIssues } from "../module/rules.mjs";

const has = () => false,
  gate = (n, x, y, dir) => ({ gate: n, a: G.move([x, y], dir - 90, 89), b: G.move([x, y], dir + 90, 89), dir }),
  world = (o = {}) => ({
    l: 60,
    w: 30,
    table: { x0: 0, y0: 0, x1: 1200, y1: 1200 },
    gates: [],
    gate: 0,
    exit: null,
    loot: [],
    foes: [],
    terrain: [],
    obstacles: [],
    guns: [],
    armed: false,
    worth: 22,
    limit: 6,
    max: 5,
    has,
    crew: 2,
    ...o,
  });

test("las metas solo cuentan en orden y en su sentido", () => {
  const L = [gate(1, 300, 300, 0), gate(2, 500, 300, 0)],
    go = (a, b) => Array.from({ length: 21 }, (_, i) => ({ x: a + ((b - a) * i) / 20, y: 300, a: b > a ? 0 : 180 }));
  assert.equal(crossed(L, 0, go(200, 600), 60, 30), 2);
  assert.equal(crossed(L, 0, go(600, 200), 60, 30), 0);
  assert.equal(crossed(L, 1, go(200, 400), 60, 30), 1);
});
test("pasarse una meta sin cruzarla cuesta más que tenerla delante", () => {
  const L = [gate(1, 600, 300, 0)];
  assert.ok(routeCost({ x: 500, y: 300, a: 0 }, L, 0) < routeCost({ x: 700, y: 500, a: 0 }, L, 0));
});
test("solo propone plantillas legales en la marcha", () => {
  assert.ok(options(1, world()).every((m) => m.kind));
  assert.ok(!options(5, world()).some((m) => m.id === "corta"));
});
test("va hacia la meta, no se sale de la mesa y esquiva el muro", () => {
  const w = world({ gates: [gate(1, 900, 300, 0)] });
  for (const lv of Object.values(LEVELS)) {
    const m = pickMove({ x: 1160, y: 300, a: -90 }, 3, 0, w, lv, { rnd: () => 0.5 }),
      r = G.resolveMove({ pose: { x: 1160, y: 300, a: -90 }, l: 60, w: 30, ...m });
    assert.ok(
      r.zone.every(([x]) => x <= 1200),
      lv.name,
    );
  }
  const wall = { id: "m", poly: G.box({ x: 400, y: 300, a: 90 }, 80, 20) },
    m = pickMove({ x: 250, y: 300, a: 0 }, 2, 0, { ...w, obstacles: [wall] }, LEVELS.dificil),
    r = G.resolveMove({ pose: { x: 250, y: 300, a: 0 }, l: 60, w: 30, ...m, obstacles: [wall] });
  assert.equal(r.interrupted, false);
});
test("el reparto no gasta más cambios de los que hay y evita perder el control", () => {
  const D = ["cambio", "cambio", "peligro", "trompo", "patinazo"].map((f) => ({ f, can: f !== "cambio" })),
    st = { gear: 3, max: 5, hazards: 4, ups: 0, downs: 0 };
  for (const o of spreads(D, st, has)) assert.ok(o.cancel.length + o.uses.length <= 2);
  const w = world({ gates: [gate(1, 900, 300, 0)] }),
    mv = { pose: { x: 300, y: 300, a: 0 }, l: 60, w: 30, id: "larga", mirror: false, reverse: false },
    b = pickSpread(mv, [{ f: "cambio" }, { f: "peligro", can: true }], { ...st, hazards: 5 }, w, LEVELS.dificil);
  assert.ok(b.hazards < 6);
});
test("la escudería automática cumple el manual", () => {
  for (const budget of [20, 30, 50, 75, 100])
    for (const sponsor of AI_SPONSORS)
      for (let k = 0; k < 20; k++) {
        const T = draftTeam(budget, sponsor);
        assert.ok(T.length);
        assert.ok(T.reduce((n, v) => n + v.cost, 0) <= budget);
        for (const v of T) {
          const e = VEHICLES.find((x) => x.slug === v.slug),
            items = v.items.map(([type, slug, facing]) => {
              const i = (type === "weapon" ? WEAPONS : UPGRADES).find((x) => x.slug === slug);
              return { ...i, type, facing, facingUp: !!i.facing };
            }),
            h = (s) => e.traits.includes(s),
            c = vehicleCost({ cost: e.cost, items, has: h, sponsorRules: has });
          assert.equal(c.total, v.cost);
          assert.deepEqual(
            vehicleIssues({
              items,
              has: h,
              sponsorRules: has,
              sponsor,
              perkClasses: [],
              slotsUsed: c.slots,
              slotsMax: e.slots,
              weight: e.weight,
              category: e.slug,
              baseHandling: e.handling,
              handling: e.handling,
              baseCrew: e.crew,
            }),
            [],
          );
        }
      }
});
test("la dificultad se nota: la difícil llega antes a la meta que la fácil", () => {
  const w0 = world({
      gates: [gate(1, 900, 200, 0), gate(2, 1050, 700, 90), gate(3, 500, 1000, 180)],
      obstacles: [{ id: "r", poly: G.circle([600, 260], 35) }],
    }),
    drive = (lv, seed) => {
      let s = seed;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
        face = () => ["peligro", "trompo", "patinazo", "cambio", "cambio", "cambio"][Math.floor(rnd() * 6)];
      let p = { x: 150, y: 200, a: 0 },
        gear = 1,
        hz = 0,
        w = w0;
      for (let round = 1; round <= 14; round++)
        for (let ph = 1; ph <= 6; ph++) {
          if (gear < ph) continue;
          const m = pickMove(p, gear, hz, w, lv, { rnd, canBack: gear === 1 }),
            D = [...Array(3)].map(() => face()).map((f) => ({ f, can: f !== "cambio" }));
          if (m.kind === "t") D.push({ f: "cambio" });
          const mv = { pose: p, l: 60, w: 30, ...m },
            b = pickSpread(mv, D, { gear, max: 5, hazards: hz + (m.kind === "p" ? 1 : 0), ups: 0, downs: 0 }, w, lv, { rnd }),
            left = D.filter((d, i) => !b.cancel.includes(i)).map((d) => d.f),
            r = G.resolveMove({ ...mv, sliding: left.includes("patinazo"), side: b.side, obstacles: w.obstacles });
          w = { ...w, gate: crossed(w.gates, w.gate, r.path, 60, 30) };
          if (w.gate === 3) return round * 6 + ph;
          p = { ...r.final, a: G.norm(r.final.a + (b.spin || 0)) };
          gear = b.state.gear;
          hz = b.hazards + 2 * r.hits.length;
          if (hz >= 6) ((gear = 1), (hz = 0));
          if (p.x < 0 || p.y < 0 || p.x > 1200 || p.y > 1200) return 90;
        }
      return 90;
    },
    avg = (lv) => Array.from({ length: 12 }, (_, i) => drive(lv, 11 + i * 97)).reduce((a, b) => a + b, 0) / 12,
    [f, n, d] = Object.values(LEVELS).map(avg);
  console.log("activaciones hasta la meta (fácil, normal, difícil):", f, n, d);
  assert.ok(d < n && n < f && d < 60);
});
