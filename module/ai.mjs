/** Rivales automáticos: el cliente del director activo juega por ellos con las mismas herramientas que una persona. */
import { ID, setting, VEHICLE, WEAPON, UPGRADE, SPONSOR, TEAM_COLORS, itemData, vehicleData } from "./config.mjs";
import * as G from "./geometry.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import * as S from "./scenario.mjs";
import * as R from "./race.mjs";
import { ManeuverApp } from "./maneuver.mjs";
import { AttackApp } from "./attack.mjs";
import { docOf, cardAction, rolling } from "./chat.mjs";
import { asGM } from "./socket.mjs";
import { auto, brain } from "./machine.mjs";
import { goalSides } from "./scenario-rules.mjs";
import { LEVELS, AI_SPONSORS, pickMove, pickSpread, goalCost, smash, draftTeam } from "./plan.mjs";
import { t as tr } from "./i18n.mjs";

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const BEAT = 700; // pausa entre pasos para que la mesa pueda seguir la jugada
const headless = (App) =>
  class extends App {
    async render() {
      return this;
    }
    async close() {
      V.clearPreview();
      return this;
    }
  };
const Driver = headless(ManeuverApp),
  Gunner = headless(AttackApp);
const levelOf = (a) => LEVELS[auto(a)] ?? LEVELS.normal;

/* ───── Lo que ve ───── */
const guns = (a) =>
  a.items
    .filter((i) => i.type === "weapon" && i.canFire && i.system.dice && i.system.kind !== "descarga")
    .map((i) => ({ dice: i.system.dice, facing: i.system.facing, reach: G.RANGE_MM[i.system.range] ?? G.RANGE_MM.medio }));
function world(doc, obstacles = V.obstacles(doc)) {
  const a = doc.actor,
    s = a.system,
    { w, l } = V.sizeOf(doc),
    r = P.race(),
    table = V.tableRect(),
    gates = V.circuit(),
    foe = (t) => V.enemyOf(t.actor, a),
    foes = V.vehicleTokens()
      .filter((t) => t.id !== doc.id && foe(t) && !t.actor.system.ghost)
      .map((t) => ({
        id: t.id,
        pose: V.poseOf(t),
        guns: guns(t.actor),
        gear: t.actor.system.gear.value,
        weight: t.actor.weight,
        hazards: t.actor.system.hazards.value,
        has: (x) => t.actor.has(x),
      })),
    side = r.scenario === "entrega" ? goalSides("entrega", S.sc().side)[0] : null,
    exit = {
      norte: { x: 0, y: table.y0, a: -90 },
      sur: { x: 0, y: table.y1, a: 90 },
      oeste: { x: table.x0, y: 0, a: 180 },
      este: { x: table.x1, y: 0, a: 0 },
    }[side],
    allies = new Set(
      V.vehicleTokens()
        .filter((t) => !foe(t))
        .map((t) => t.id),
    ),
    racing = ["carrera-mortal", "carrera-callejera"].includes(r.scenario);
  return {
    l,
    w,
    table,
    gates: gates.some((g) => g.gate > 0) ? gates : [],
    gate: s.gates,
    exit: exit ?? null,
    loot: canvas.scene.tokens
      .filter((t) => t.actor?.type === "prop" && ["zombi", "contenedor", "reciclaje"].includes(t.actor.system.kind))
      .map((t) => [V.poseOf(t).x, V.poseOf(t).y]),
    foes,
    terrain: V.surfaces()
      .filter((x) => !a.flying && (x.def.hazard || x.def.dice || x.def.smoke))
      .map((x) => ({ poly: x.poly, hazard: x.def.hazard ?? 1, dice: x.def.dice ?? 0 })),
    obstacles: obstacles.map((o) => ({ ...o, ally: allies.has(o.id) })),
    guns: guns(a),
    armed: r.scenario !== "carrera-mortal",
    worth: racing ? 22 : 60,
    limit: a.controlLimit,
    max: s.gear.max,
    crew: s.crew,
    weight: a.weight,
    has: (x) => a.has(x),
  };
}

/* ───── Activación completa ───── */
class Stop extends Error {}
/** Espera a que no quede nada por resolver en el chat, contestando a lo que le toque a la máquina. */
async function clear() {
  for (;;) {
    if (R.halted()) throw new Stop();
    if (rolling()) {
      await sleep(100);
      continue;
    }
    if (await answer()) continue;
    if (!R.pending().length) {
      await sleep(250); // el daño de una tarjeta recién cerrada aún puede abrir otra
      if (!R.pending().length) return;
    }
    await sleep(250);
  }
}
/** Conduce un vehículo de principio a fin. Si algo falla, cierra la activación: la carrera nunca se queda parada. */
async function play(doc, { free = false } = {}) {
  const a = doc.actor;
  try {
    canvas.animatePan?.({ x: doc.object?.center?.x, y: doc.object?.center?.y, duration: 400 });
    await R.startActivation(doc, { free });
    await clear();
    if (a.running && !P.used(a, "moved")) {
      await sleep(BEAT);
      if (await drive(doc)) return;
      await clear();
    }
    if (a.running && P.tokenFor(a)) {
      await sleep(BEAT / 2);
      await shoot(doc);
      await clear();
    }
    if (P.isActive(a)) await R.endActivation(doc);
  } catch (e) {
    if (e instanceof Stop) return;
    console.error("Gaslands |", e);
    ui.notifications.error(tr("gaslands.UI.NameLaMaquinaNoHaPodido", { name: a.name }));
    if (P.isActive(a)) await R.closeActivation(doc);
  }
}
/** Paso de movimiento. Devuelve true si el vehículo ha salido de la mesa y ya no hay nada más que hacer. */
async function drive(doc) {
  const a = doc.actor,
    lv = levelOf(a),
    app = new Driver(doc),
    s = a.system;
  if (a.has("motor-de-turbina") && !P.used(a, "nitro")) {
    await app.nitro();
    await clear();
    if (!a.running) return false;
  }
  const w = world(doc),
    m = pickMove(V.poseOf(doc), s.gear.value, s.hazards.value, w, lv, {
      canBack: s.gear.value === 1 && !V.trailerOf(doc) && !P.used(a, "nitro"),
    });
  if (!m) return false;
  app.s.back = m.back;
  await app._pick({ dataset: { id: m.id } });
  Object.assign(app.s, { mirror: m.mirror, reverse: m.reverse });
  if (lv === LEVELS.facil) app.s.n = Math.ceil(app.maxDice() / 2);
  V.preview(app.pieces(app.spec(), G.resolveMove({ ...app.spec(), obstacles: w.obstacles })));
  await sleep(BEAT);
  await app._roll();
  const b = pickSpread(
    app.spec(),
    app.dice.map((d) => ({ f: d.f, can: app.canCancel(d) })),
    app.w,
    w,
    lv,
    {
      heavy: app.s.heavy,
      noHazard: app.eyed,
      slides: !a.has("ponderoso"),
      spinMax: a.has("freno-de-mano") ? 180 : 90,
    },
  );
  for (const i of b?.cancel ?? []) app._die({ dataset: { i } });
  for (const use of b?.uses ?? []) app._use({ dataset: { use } });
  app.side = b?.side ?? 1;
  await clear();
  if (!a.running || !P.tokenFor(a)) return false; // ha caído mientras decidía
  await app._go();
  return !!app.gone;
}
/** Paso de ataque: reparte la tripulación entre las armas que mejor pegan. */
async function shoot(doc) {
  const a = doc.actor,
    lv = levelOf(a),
    app = new Gunner(doc);
  if (app.distracted || app.inactive || a.system.ghost) return;
  let crew = a.system.crew;
  const wounded = (u) => 1 + (lv.focus ? 6 / Math.max(1, docOf(u)?.actor?.system.hull.value ?? 9) : 0),
    worth = (r, x) => (r.item.system.dice || 1) * (x.cover ? 0.7 : 1) * wounded(x.uuid),
    L = app.rows
      .filter(
        (r) => r.item.canFire && !r.item.system.area && r.item.system.kind !== "descarga" && !(a.system.jammed && r.item.system.ammo.max),
      )
      .flatMap((r) => {
        let shots = r.shots.filter((x) => !x.mine && docOf(x.uuid)?.actor?.type === "vehicle");
        if (r.item.system.traits.includes("salpicadura"))
          shots = shots.filter((x) => app.splash(r, x).every((u) => V.enemyOf(docOf(u).actor, a)));
        if (!shots.length) return [];
        const x =
          lv === LEVELS.facil
            ? shots[Math.floor(Math.random() * shots.length)]
            : shots.reduce((p, q) => (worth(r, q) > worth(r, p) ? q : p));
        return [{ r, x, v: worth(r, x) }];
      })
      .sort((p, q) => q.v - p.v);
  if (lv === LEVELS.facil) L.splice(1); // dispara una sola arma
  for (const { r, x } of L) {
    if (crew <= 0) break;
    r.on = true;
    r.target = x.uuid;
    r.count = r.item.system.slug === "arma-corta" ? crew : 1; // la tripulación que sobra tira de arma corta
    crew -= r.item.system.traits.includes("salva") ? 1 : r.count;
  }
  if (app.rows.some((r) => r.on)) {
    await app.fire();
    await clear();
  }
  // Descarga: si alguien le sigue de cerca y ningún aliado va a comérsela
  const p = V.poseOf(doc),
    behind = V.vehicleTokens().filter(
      (t) =>
        t.id !== doc.id &&
        V.tokenGap(t, doc) < G.RANGE_MM.largo &&
        Math.abs(G.norm(G.angleTo([p.x, p.y], [V.poseOf(t).x, V.poseOf(t).y]) - p.a)) > 130,
    ),
    drop = app.rows.find((r) => r.item.system.kind === "descarga" && r.item.canFire && r.item.system.blast);
  if (
    a.running &&
    crew > 0 &&
    lv !== LEVELS.facil &&
    drop &&
    !a.system.jammed &&
    behind.length &&
    behind.every((t) => V.enemyOf(t.actor, a))
  )
    await app.area(drop.id);
}

/* ───── Decisiones sueltas ───── */
/** Encarar: a lo suyo lo orienta hacia su objetivo; a un rival que pierde el control, al revés. */
brain.pivot = (doc, limit, who) => {
  const w = world(doc),
    p = V.poseOf(doc),
    mine = !who || !V.enemyOf({ system: { teamId: who.type === "team" ? who.id : who.system.teamId } }, doc.actor),
    lv = levelOf(who ?? doc.actor),
    L = [];
  for (let d = -Math.min(180, limit); d <= Math.min(180, limit); d += 15) {
    const q = { ...p, a: G.norm(p.a + d) },
      box = G.box(q, w.l, w.w),
      nose = G.move([p.x, p.y], q.a, w.l * 1.6),
      stuck =
        w.obstacles.some((o) => G.inside(nose, o.poly)) ||
        nose[0] < w.table.x0 ||
        nose[1] < w.table.y0 ||
        nose[0] > w.table.x1 ||
        nose[1] > w.table.y1;
    if (d && w.obstacles.some((o) => !o.touch && G.overlap(box, o.poly))) continue;
    L.push([d, (goalCost(q, w) + (stuck ? 400 : 0)) * (mine ? 1 : -1) + (Math.random() * 2 - 1) * lv.noise]);
  }
  return L.reduce((a, b) => (b[1] < a[1] ? b : a), [0, 1e9])[0];
};
/** Qué contesta a cada tarjeta. Devuelve [acción, datos] o null si no hace nada. */
const REPLY = {
  ataque: () => ["evade"],
  siniestro: (s) => [s.step === 1 ? "derrapa" : "explota"],
  control: (s) => [s.step === 1 ? "vuelco" : s.step === 3 ? "pivota" : s.rig && s.flip && !s.crunch ? "tijera" : "reinicio"],
  fuera: () => ["out"],
  sirena: (s) => {
    const x = docOf(s.t).actor.system;
    return [x.gear.value === 1 || x.hazards.value < 3 ? "haz" : "slow"];
  },
  pole: (s) => {
    const best = (t) => Math.max(0, ...t.vehicles.map((v) => v.system.gates)),
      L = P.teams().filter((t) => t.uuid !== s.t);
    return L.length ? ["go", { id: L.reduce((a, b) => (best(b) < best(a) ? b : a)).id }] : null;
  },
  lleva: (s) => ["go", { u: s.L[0][0] }],
  unete: () => ["votes"],
  sigue: () => ["go"],
  esfuma: () => ["go"],
  pausa: (s) => {
    const x = s.L.find(([u]) => !s.back?.includes(u) && docOf(u) && !docOf(u).alive);
    return x ? ["go", { u: x[0] }] : null;
  },
  contra: (s) => {
    const d = docOf(s.t),
      L = V.within(d, "medio", (x) => !x.system.ghost);
    return L.length && L.every((t) => V.enemyOf(t.actor, d.actor)) ? ["go"] : null;
  },
  colision: (s) => {
    const k = s.ra ? "b" : "a",
      [me, ot] = k === "a" ? [docOf(s.a), docOf(s.b)] : [docOf(s.b), docOf(s.a)],
      say = (r) => ["react", { k, r }],
      a = me.actor,
      side = (t) => ({
        pose: V.poseOf(t),
        gear: t.actor.system.gear?.value ?? 0,
        weight: t.actor.weight ?? t.actor.system.weight,
        hazards: t.actor.system.hazards?.value ?? 0,
        has: (x) => !!t.actor.has?.(x),
      });
    if (s.prop) return say(ot.actor.type === "vehicle" || ot.actor.system.destructible ? "embiste" : "evade");
    if (!V.enemyOf(a, ot.actor)) return say("evade");
    if (levelOf(a) === LEVELS.facil) return say(Math.random() < 0.5 ? "embiste" : "evade");
    const n = smash(side(me), side(ot), V.poseOf(me));
    return say(n.give >= 3 && (n.give >= n.take || a.system.hull.value > n.take) ? "embiste" : "evade");
  },
};
const tried = new Set();
/** Contesta una sola tarjeta pendiente de la máquina. Devuelve true si ha hecho algo. */
async function answer() {
  for (const c of R.cards()) {
    if (!auto(c.who) || !c.ready) continue;
    const key = `${c.m.id}|${JSON.stringify(c.s)}`;
    if (tried.has(key) || (c.type === "esfuma" && P.race().active)) continue;
    tried.add(key); // una tarjeta que no avanza no se reintenta: la cierra el director
    if (c.type === "esfuma") {
      const doc = docOf(c.s.t);
      await cardAction(c.m, "lista");
      if (doc?.actor?.running) await play(doc, { free: true });
      return true;
    }
    const r = REPLY[c.type]?.(c.s);
    if (!r) continue;
    await sleep(BEAT / 2);
    try {
      await cardAction(c.m, r[0], r[1] ?? {});
    } catch (e) {
      console.error("Gaslands |", e);
    }
    return true;
  }
  return false;
}
/** Turno de una escudería automática: gasta votos si conviene y activa un vehículo. ready: los que puede activar. */
async function turn(team, ready) {
  const lv = levelOf(team),
    hot = R.inPlay()
      .filter((v) => v.team === team.id && v.active && v.a.system.hazards.value >= v.a.controlLimit - 2)
      .sort((a, b) => b.a.system.hazards.value - a.a.system.hazards.value)[0];
  if (setting("votes") && lv !== LEVELS.facil && hot && team.system.votes > 0 && !team.system.revealed)
    await R.spendVotes(team, "ovacion", { pick: hot.a });
  // Primero quien va más rápido: es quien más activaciones pierde si algo le frena antes
  const v = ready.reduce((a, b) => (b.a.system.gear.value > a.a.system.gear.value ? b : a)),
    doc = P.tokenFor(v.a);
  if (!doc) return R.closeActivation({ actor: v.a });
  await play(doc);
}

/** Sin vehículos en juego: gasta los votos en volver. */
const revive = (team) => R.spendVotes(team, "reaparicion");
Object.assign(brain, { answer, play, turn, revive, addRival, deploy });

/* ───── Crear y desplegar ───── */
/** Añade una escudería automática con vehículos y equipo del manual. */
async function addRival({ level = "normal", budget = 50, sponsor = null } = {}) {
  const n = game.actors.filter((a) => a.type === "team" && a.flags?.[ID]?.rival).length + 1,
    slug = sponsor ?? AI_SPONSORS[Math.floor(Math.random() * AI_SPONSORS.length)],
    used = new Set(game.actors.filter((a) => a.type === "team").map((a) => a.system.color)),
    color = TEAM_COLORS.find((c) => !used.has(c)) ?? TEAM_COLORS[n % TEAM_COLORS.length],
    team = await Actor.implementation.create({
      name: tr("gaslands.UI.RivalN", { n }),
      type: "team",
      system: { sponsor: SPONSOR(slug) ? slug : "", color, limit: budget, ai: level },
      flags: { [ID]: { rival: true } },
    });
  for (const [i, v] of draftTeam(budget, slug).entries()) {
    const e = VEHICLE(v.slug),
      d = vehicleData(e, { name: `${e.name} R${n}-${i + 1}`, system: { teamId: team.id } });
    d.items.push(
      ...v.items.map(([type, s, facing]) => itemData(type, type === "weapon" ? WEAPON(s) : UPGRADE(s), facing ? { facing } : {})),
    );
    d.system.hull.value += v.items.reduce((k, [type, s]) => k + (type === "upgrade" ? (UPGRADE(s).mods?.hull ?? 0) : 0), 0);
    const u = await asGM("vehicle", { data: d, teamId: team.id, userId: game.user.id }),
      a = u ? await fromUuid(u) : null;
    await a?.update({ "prototypeToken.texture.tint": color });
  }
  await deploy(team);
  return team;
}
/** Coloca sus vehículos: junto a su punto de reaparición, en la parrilla de salida o lejos de los demás. */
async function deploy(team, only = null) {
  if (!canvas.ready) return;
  const T = V.tableRect(),
    gate = V.surfaces().find((s) => s.def.gate && s.flags.gate === 0),
    point = S.pointOf(team.id),
    c = [(T.x0 + T.x1) / 2, (T.y0 + T.y1) / 2],
    solid = () => canvas.scene.tokens.filter((t) => t.actor && !(t.actor.type === "prop" && !t.actor.system.solid)).map(V.boxOf);
  for (const v of team.vehicles.filter((v) => v.alive && !P.tokenFor(v) && (!only || only.has(v.id)))) {
    const { w, l } = v.system.size,
      busy = solid(),
      spots = [];
    if (gate) {
      // parrilla (p. 127): por filas detrás de la línea de salida, con un dedo de separación
      const { a, b, dir } = gate.flags,
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      for (let row = 0; row < 12; row++)
        for (const col of [0, -1, 1, -2, 2]) {
          const [x, y] = G.move(G.move(m, dir + 180, 8 + l / 2 + row * 80), dir + 90, col * (w + 18));
          spots.push({ x, y, a: dir });
        }
    } else if (point) {
      const p = V.poseOf(point);
      for (let i = 0; i < 24; i++) {
        const [x, y] = G.move([p.x, p.y], i * 15, 12 + l / 2);
        spots.push({ x, y, a: Math.round(G.angleTo([x, y], c)) });
      }
    }
    if (!spots.length || spots.every((q) => !free(q))) {
      const foes = V.vehicleTokens().map((t) => V.poseOf(t)),
        far = (q) => Math.min(1e6, ...foes.map((f) => G.dist([f.x, f.y], [q.x, q.y])));
      const L = [];
      for (let x = T.x0 + 60; x <= T.x1 - 60; x += 60)
        for (let y = T.y0 + 60; y <= T.y1 - 60; y += 60)
          if (Math.min(x - T.x0, y - T.y0, T.x1 - x, T.y1 - y) <= G.RANGE_MM.medio) L.push({ x, y, a: Math.round(G.angleTo([x, y], c)) });
      // cerca de los suyos y lejos de los demás
      const own = V.vehicleTokens().find((t) => t.actor.system.teamId === team.id),
        o = own && V.poseOf(own);
      spots.push(...L.sort((p, q) => (o ? G.dist([p.x, p.y], [o.x, o.y]) - G.dist([q.x, q.y], [o.x, o.y]) : far(q) - far(p))));
    }
    const at = spots.find(free);
    if (!at) {
      ui.notifications.warn(tr("gaslands.UI.NoHaySitioParaName", { name: v.name }));
      continue;
    }
    await V.spawnVehicle(v, at);
    function free(q) {
      const b = G.box(q, l, w);
      return b.every(([x, y]) => x > T.x0 && y > T.y0 && x < T.x1 && y < T.y1) && !busy.some((k) => G.gap(k, b) < 12);
    }
  }
}
