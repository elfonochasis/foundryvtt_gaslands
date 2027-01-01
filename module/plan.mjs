/** Cabeza de los rivales automáticos: valora jugadas legales. Pura, sin Foundry. La dificultad cambia lo bien que decide, nunca las reglas. */
import * as G from "./geometry.mjs";
import { MOVES, TEMPLATES } from "./data/templates.mjs";
import { VEHICLES, WEAPONS, UPGRADES, SPONSORS } from "./data/catalog.mjs";
import { legality, templateHazard, spendShift, diceHazards, smashDice } from "./rules.mjs";
import { registraDatos } from "./i18n.mjs";

/** noise: error al valorar (mm). look: mira también su siguiente movimiento. cap: marcha que busca. focus: concentra el fuego. threat: teme los disparos ajenos. */
export const LEVELS = {
  facil: { name: "Fácil", noise: 160, look: 0, cap: 3, focus: false, threat: 0 },
  normal: { name: "Normal", noise: 140, look: 0.4, cap: 4, focus: false, threat: 0.4 },
  dificil: { name: "Difícil", noise: 0, look: 0.9, cap: 4, focus: true, threat: 1 },
};
const heading = (p, to) => Math.abs(G.norm(G.angleTo([p.x, p.y], to) - p.a));
const mid = ([a, b], [c, d]) => [(a + c) / 2, (b + d) / 2];

/** Metas que cruza un recorrido, en orden y en su sentido (p. 127). gates: [{ gate, a, b, dir }]. Devuelve la última cruzada. */
export function crossed(gates, n, path, l, w) {
  for (let i = 1; i < path.length; i++) {
    const g = gates.find((g) => g.gate === n + 1);
    if (!g) break;
    const p = [path[i - 1].x, path[i - 1].y],
      q = path[i],
      nose = G.box(q, l, w),
      hit = G.segHit(p, [q.x, q.y], g.a, g.b) || nose.some((c, j) => G.segHit(c, nose[(j + 1) % 4], g.a, g.b));
    if (hit && Math.abs(G.norm(G.angleTo(p, [q.x, q.y]) - g.dir)) < 90) n++;
  }
  return n;
}
/** Lo que queda de carrera, en mm: hasta la próxima meta (rodeándola si se la ha pasado) y de ahí a las demás. */
export function routeCost(p, gates, n) {
  const L = gates.filter((g) => g.gate > n).sort((a, b) => a.gate - b.gate);
  if (!L.length) return 0;
  const m = mid(L[0].a, L[0].b),
    r = G.rad(L[0].dir),
    past = (m[0] - p.x) * Math.cos(r) + (m[1] - p.y) * Math.sin(r) < 0,
    aim = past ? G.move(m, L[0].dir + 180, 220) : m;
  let c = G.dist([p.x, p.y], aim) + heading(p, aim) * 1.3 + (past ? 220 : 0);
  for (let i = 1; i < L.length; i++) c += G.dist(mid(L[i - 1].a, L[i - 1].b), mid(L[i].a, L[i].b));
  return c;
}
/** Lejanía del objetivo según lo que se juegue: meta, borde de salida, piezas que recoger o el rival más cercano. */
export function goalCost(p, w, n = w.gate) {
  if (w.gates.length) return routeCost(p, w.gates, n);
  if (w.exit) {
    const { x, y, a } = w.exit,
      d = Math.abs((x - p.x) * Math.cos(G.rad(a)) + (y - p.y) * Math.sin(G.rad(a)));
    return d + Math.abs(G.norm(a - p.a)) * 1.3;
  }
  const near = (L, stop) => Math.min(...L.map((q) => Math.max(0, G.dist([p.x, p.y], q) - stop) + heading(p, q) * 0.9));
  if (w.loot.length) return near(w.loot, 0);
  return w.foes.length
    ? near(
        w.foes.map((f) => [f.pose.x, f.pose.y]),
        170,
      ) * 0.8
    : 0;
}
/** Impactos esperados de un vehículo sobre otro, a ojo: arco, distancia y dados. */
export function firepower(from, guns, to) {
  const d = G.dist([from.x, from.y], [to.x, to.y]) - 60,
    rel = Math.abs(G.norm(G.angleTo([from.x, from.y], [to.x, to.y]) - from.a));
  return guns.reduce((s, g) => {
    const arc =
      g.facing === "frontal" ? rel < 22 : g.facing === "trasero" ? rel > 158 : g.facing === "lateral" ? rel > 62 && rel < 118 : true;
    return s + (arc && d <= g.reach ? g.dice * 0.58 : 0);
  }, 0);
}
const hazardCost = (h, limit) => (h >= limit ? 900 + 20 * h : 8 * h * h);

/**
 * Valor de acabar un movimiento así. Cuanto más alto, mejor.
 * w: mundo { l, w, table, gates, gate, exit, loot, foes, terrain, obstacles, guns, armed, limit, max, phase, has, crew }.
 */
export function rate(r, { gear, hazards, spin = 0 }, w, lv, depth = 1) {
  const { x0, y0, x1, y1 } = w.table,
    shapes = [r.zone, r.slidePoly].filter(Boolean),
    out = (q) => q[0] < x0 || q[1] < y0 || q[0] > x1 || q[1] > y1;
  let v = 0,
    hz = hazards;
  if (shapes.some((s) => s.some(out))) {
    if (!w.exit || goalCost(r.final, w) > w.l) return -5000;
    return 4000; // sale por su borde de salida
  }
  const box = G.box(r.final, w.l, w.w);
  for (const t of w.terrain)
    if ([...shapes, box].some((s) => G.overlap(s, t.poly))) {
      hz += t.hazard;
      v -= 25 * t.dice;
    }
  for (const id of r.hits) {
    const o = w.obstacles.find((o) => o.id === id),
      f = w.foes.find((f) => f.id === id);
    hz += 2;
    if (f) {
      const c = smash({ ...w, gear, hazards }, f, r.final);
      v += 28 * 0.58 * (c.give - 1.2 * c.take) - 40;
    } else v -= o?.ally ? 400 : 150 + 45 * gear;
  }
  const n = w.gates.length ? crossed(w.gates, w.gate, r.path, w.l, w.w) : w.gate,
    loot = w.loot.filter((q) => shapes.some((s) => G.inside(q, s)) || G.inside(q, box)),
    turns = spin && !r.interrupted ? Array.from({ length: 13 }, (_, i) => -spin + (i * spin) / 6) : [0];
  v += loot.length * 260;
  const at = turns.map((d) => {
    const p = { ...r.final, a: G.norm(r.final.a + d) };
    if (d && w.obstacles.some((o) => !o.touch && G.overlap(G.box(p, w.l, w.w), o.poly))) return { d, v: -1e4 };
    let s = -goalCost(p, { ...w, loot: w.loot.filter((q) => !loot.includes(q)) }, n);
    if (w.armed || n > 0) s += w.worth * Math.max(0, ...w.foes.map((f) => firepower(p, w.guns, f.pose)));
    if (lv.threat) s -= lv.threat * w.worth * 0.5 * w.foes.reduce((k, f) => k + firepower(f.pose, f.guns, p), 0);
    return { d, p, v: s };
  });
  let best = at.reduce((a, b) => (b.v > a.v ? b : a));
  if (depth && lv.look && best.p) {
    const top = at.sort((a, b) => b.v - a.v).slice(0, 3);
    for (const q of top) if (q.p) q.v += lv.look * ahead(q.p, gear, n, w, lv);
    best = top.reduce((a, b) => (b.v > a.v ? b : a));
  }
  v += best.v + 80 * Math.min(gear, lv.cap) - 60 * Math.max(0, gear - lv.cap) - hazardCost(hz, w.limit);
  return Object.assign(new Number(v), { spin: best.d });
}
/** Lo que mejoraría con el siguiente movimiento, o el castigo de no tener ninguno seguro. */
function ahead(p, gear, n, w, lv) {
  const here = goalCost(p, w, n);
  let best = -700;
  for (const m of options(gear, w)) {
    const r = G.resolveMove({ pose: p, l: w.l, w: w.w, ...m, obstacles: w.obstacles });
    if (r.zone.some(([x, y]) => x < w.table.x0 || y < w.table.y0 || x > w.table.x1 || y > w.table.y1)) {
      if (w.exit && goalCost(r.final, w) <= w.l) return 700;
      continue;
    }
    const k = w.gates.length ? crossed(w.gates, n, r.path, w.l, w.w) : n,
      s = here - goalCost(r.final, w, k) - (r.interrupted ? 150 + 45 * gear : 0) - (m.kind === "p" ? 30 : 0);
    if (s > best) best = s;
  }
  return best;
}
/** Plantillas legales con sus dos lados y sus dos extremos. */
export function options(gear, w, back = false) {
  return MOVES.flatMap((id) => {
    const kind = legality(id, gear, { has: w.has, crew: w.crew, reverse: back });
    if (!kind) return [];
    return TEMPLATES[id].straight
      ? [{ id, kind, back, mirror: false, reverse: false }]
      : [false, true].flatMap((mirror) => [false, true].map((reverse) => ({ id, kind, back, mirror, reverse })));
  });
}
const blur = (lv, rnd) => (rnd() * 2 - 1) * lv.noise;
/** Elige plantilla. pose es la de salida; canBack permite la marcha atrás. */
export function pickMove(pose, gear, hazards, w, lv, { canBack = false, rnd = Math.random } = {}) {
  let best = null;
  for (const m of [...options(gear, w), ...(canBack ? options(gear, w, true) : [])]) {
    const r = G.resolveMove({ pose, l: w.l, w: w.w, ...m, obstacles: w.obstacles }),
      v = rate(r, { gear, hazards: hazards + templateHazard(m.id, m.kind, w.has) }, w, lv) + (m.kind === "t" ? 25 : 0) + blur(lv, rnd);
    if (!best || v > best.v) best = { ...m, v };
  }
  return best;
}
/** Repartos posibles de los cambios: resultados que cancela y usos que les da (p. 38). dice: [{ f, can }] */
export function spreads(dice, state, has, { noHazard = false } = {}) {
  const shifts = dice.filter((d) => d.f === "cambio").length,
    idx = (f) => dice.flatMap((d, i) => (d.f === f && d.can ? [i] : [])),
    [P, T, S] = ["peligro", "trompo", "patinazo"].map(idx),
    out = [];
  for (let a = 0; a <= P.length; a++)
    for (let b = 0; b <= T.length; b++)
      for (let c = 0; c <= S.length; c++) {
        const left = shifts - a - b - c;
        if (left < 0) break;
        const cancel = [...P.slice(0, a), ...T.slice(0, b), ...S.slice(0, c)];
        for (const dir of ["up", "down"])
          for (let k = dir === "up" ? 0 : 1; k <= left; k++)
            for (let h = 0; h <= (noHazard ? 0 : left - k); h++) {
              const uses = [...Array(k).fill(dir), ...Array(h).fill("hazard")];
              let s = state;
              for (const u of uses) s = s && spendShift(s, u, has);
              if (s) out.push({ cancel, uses, state: s });
            }
      }
  return out;
}
/** Tras los dados: qué cancelar, cuánto acelerar y hacia dónde encarar el patinazo. move: datos de la plantilla ya colocada. */
export function pickSpread(
  move,
  dice,
  state,
  w,
  lv,
  { heavy = false, spinMax = 90, noHazard = false, slides = true, rnd = Math.random } = {},
) {
  const memo = new Map();
  let best = null;
  for (const o of spreads(dice, state, w.has, { noHazard })) {
    const left = dice.filter((d, i) => !o.cancel.includes(i)).map((d) => d.f),
      sliding = slides && left.includes("patinazo"),
      spin = left.includes("trompo") ? spinMax : 0,
      hazards = (o.state.stare ? 0 : diceHazards(left, w.has) + (heavy && !o.state.ups ? 1 : 0)) + o.state.hazards;
    for (const side of sliding && TEMPLATES[move.id].straight ? [1, -1] : [1]) {
      const k = `${sliding}${side}${spin}${o.state.gear}`;
      // el peligro no cambia dónde acaba: la geometría se valora una vez por marcha
      if (!memo.has(k)) {
        const r = G.resolveMove({ ...move, sliding, side, obstacles: w.obstacles });
        const q = rate(r, { gear: o.state.gear, hazards: 0, spin }, w, lv);
        memo.set(k, { v: +q, spin: q.spin, hits: r.hits.length });
      }
      const g = memo.get(k),
        v = g.v + hazardCost(0, w.limit) - hazardCost(hazards + 2 * g.hits, w.limit) + blur(lv, rnd) / 3;
      if (!best || v > best.v) best = { ...o, side, spin: g.spin, hazards, v };
    }
  }
  return best;
}
/** Dados de una embestida si a choca con b tal como queda. */
export function smash(a, b, pose) {
  const d = Math.abs(G.norm(pose.a - b.pose.a)),
    ori = d > 135 ? "frontal" : d > 45 ? "lateral" : "trasera",
    dice = (x, y) => smashDice({ has: () => false, ...x }, { has: () => false, ...y }, ori).dice;
  return { give: dice(a, b), take: dice(b, a) };
}

/* ───── Escudería automática ───── */
/** Patrocinadores que no obligan a preparar nada antes de la carrera ni exigen un remolque. */
export const AI_SPONSORS = SPONSORS.map((s) => s.slug).filter((s) => !["beverly", "patrulla", "rusty"].includes(s));
const GUNS = ["ametralladora", "ametralladora-pesada", "minigun", "bazuca", "cohetes", "mortero", "laser-militar", "arpon"],
  DROPS = ["aceite", "minas", "napalm", "abrojos", "humo"],
  CARS = ["buggy", "camioneta", "coche", "alto-rendimiento", "camion"];
/** Compra vehículos y equipo del manual sin pasarse de bidones ni de casillas. Devuelve [{ slug, cost, items: [[tipo, slug, encaramiento]] }] */
export function draftTeam(budget, sponsor = "", rnd = Math.random) {
  const any = (L) => L[Math.floor(rnd() * L.length)],
    of = (L, s) => L.find((x) => x.slug === s),
    cars = CARS.map((s) => of(VEHICLES, s)).filter(
      (v) => !(sponsor === "rutherford" && v.weight === 1) && !(sponsor === "miyazaki" && v.handling <= 2),
    ),
    cheapest = Math.min(...cars.map((v) => v.cost)) + 2,
    n = Math.max(1, Math.min(4, Math.floor(budget / Math.max(16, cheapest)))),
    out = [];
  let left = budget;
  // con lo que sobre, otro vehículo si llega
  for (let i = 0; i < n + 2; i++) {
    const share = Math.floor(left / Math.max(1, n - i)),
      pool = cars.filter((v) => v.cost + 2 <= share);
    if (!pool.length) break;
    const v = any(pool),
      items = [];
    let money = share - v.cost,
      slots = v.slots;
    const buy = (type, L, facing, once = true) => {
      const e = any(
        L.filter((x) => x.cost <= money && x.slots <= slots && !(once && items.some((i) => i[1] === x.slug)) && !(x.minWeight > v.weight)),
      );
      if (!e) return false;
      items.push([type, e.slug, facing]);
      money -= e.cost;
      slots -= e.slots;
      return true;
    };
    buy(
      "weapon",
      GUNS.map((s) => of(WEAPONS, s)),
      "frontal",
    );
    buy(
      "weapon",
      DROPS.map((s) => of(WEAPONS, s)),
      "trasero",
    );
    buy(
      "weapon",
      GUNS.map((s) => of(WEAPONS, s)),
      "frontal",
    );
    buy("upgrade", [of(UPGRADES, "ariete")], "frontal");
    while (buy("upgrade", [of(UPGRADES, "blindaje")], undefined, false));
    out.push({ slug: v.slug, cost: share - money, items });
    left -= share - money;
  }
  return out;
}

registraDatos({ LEVELS });
