/** Automatización de los escenarios (pp. 122-175): preparación, puntos, premios, criaturas, entregas y final de partida. */
import { ID, GEARS, esc, setting, CATALOG as C, SPECIALS, PROPS } from "./config.mjs";
import * as G from "./geometry.mjs";
import { clockwise } from "./rules.mjs";
import {
  verdict,
  prizeMet,
  SIDES,
  OPPOSITE,
  sidesTouched,
  goalSides,
  exitNumber,
  banditRespawn,
  lootOf,
  ringPoints,
  gridPoints,
} from "./scenario-rules.mjs";
import { SCENARIOS } from "./data/scenarios.mjs";
import { upActor, upItem, asGM } from "./socket.mjs";
import { d6, notice, choose, confirm, docOf, post, patch, registerCard, shell, btn } from "./chat.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import * as R from "./race.mjs";
import { postAttack, spawnProp, AttackApp } from "./attack.mjs";
import { postCollision } from "./collision.mjs";
import { ManeuverApp } from "./maneuver.mjs";

const mm = G.RANGE_MM,
  actor = (id) => game.actors.get(id),
  team = (id) => actor(id);
export const sc = () => P.race().sc ?? {};
export const saveSc = (data) => R.save({ sc: { ...sc(), ...data } });
export const is = (...ids) => ids.includes(P.race().scenario);
const live = () => !!P.race().round && !P.race().winner,
  trek = () => (P.race().scenario ?? "").startsWith("autopistas");
const rect = V.tableRect,
  center = () => {
    const r = rect();
    return [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
  },
  dot = (p) => G.circle(p, 0.5, 6);
const props = (kind) => canvas.scene.tokens.filter((t) => t.actor?.type === "prop" && t.actor.system.kind === kind);
export const pointOf = (id) => props("reaparicion").find((t) => t.actor.system.teamId === id) ?? null;
const beasts = () => V.vehicleTokens().filter((t) => t.actor.system.traits.includes("criatura"));
const saurio = () => V.vehicleTokens().find((t) => t.actor.system.category === "camionsaurio") ?? null;
const truckTok = () => canvas.scene.tokens.find((t) => t.actor?.id === sc().truck && !V.isTrailer(t)) ?? null;
const tick = () => {
  const r = P.race();
  return r.round * 6 + r.phase;
};

/* ───── Puntos y final ───── */
export async function addVP(t, n, why) {
  if (!t || !n) return;
  await upActor(t, { "system.vp": t.system.vp + n });
  const s = sc();
  if (is("entrega") && !s.first && t.system.vp >= 2) await saveSc({ first: t.id });
  const resist = is("revolucion") && setting("resistSwap");
  await post("punto", { t: t.uuid, n, why, resist, total: t.system.vp }, { actor: t });
  await check();
}
registerCard("punto", {
  render: (s) => {
    const t = docOf(s.t),
      name = is("caza-mayor", "comandante") ? "trofeo" : "PV";
    return shell(
      `${t?.name}: +${s.n} ${name}`,
      `<p>${esc(s.why)} Lleva <b>${s.total}</b>.</p>${s.swapped ? "<p>Lo cambia por 1 punto de resistencia: no ganará puntos de campeonato por este escenario si jugáis con votos.</p>" : s.resist ? btn("swap", "Cambiarlo por 1 punto de resistencia", { who: s.t, cls: "mini" }) : ""}`,
      { ic: "trophy", color: t?.system.color },
    );
  },
  actions: {
    swap: async (m, s) => {
      const t = docOf(s.t);
      if (s.swapped || t.system.vp < s.n) return;
      s.swapped = true;
      await patch(m, s);
      await upActor(t, { "system.vp": t.system.vp - s.n, "system.resistance": t.system.resistance + s.n });
    },
  },
});
function standings() {
  const V0 = R.inPlay(),
    b = is("caza-mayor") ? beasts() : [],
    flags = props("bandera"),
    of = (t) => t.vehicles.filter((v) => v.system.status !== "siniestro");
  return P.teams().map((t) => {
    const L = of(t),
      p = pointOf(t.id),
      pb = p && V.boxOf(p),
      dist = (x) => G.gap(V.boxOf(x), pb),
      carry = (r) =>
        L.reduce((n, v) => {
          const k = P.tokenFor(v);
          return n + (k && v.system.cargoKind === "bandera" && (r === null || dist(k) <= r) ? v.system.cargo : 0);
        }, 0);
    return {
      id: t.id,
      vp: t.system.vp,
      cargo: L.reduce((n, v) => n + v.system.cargo, 0),
      best: Math.max(0, ...L.filter((v) => v.system.cargoKind === "bandera").map((v) => v.system.cargo)),
      alive: V0.filter((v) => v.team === t.id && v.active).length,
      first: sc().first === t.id,
      near: !pb
        ? 0
        : is("caza-mayor")
          ? b.filter((x) => dist(x) <= mm.medio).length
          : is("incursion")
            ? flags.filter((x) => dist(x) <= mm.corto).length + carry(mm.corto)
            : 0,
      far: pb && is("incursion") ? flags.filter((x) => dist(x) <= mm.medio).length + carry(null) : 0,
    };
  });
}
export async function check(when = "ahora") {
  if (!live() || !canvas.ready) return false;
  const s = sc();
  if (is("caza-mayor") && !s.beasts) return false;
  const v = verdict(P.race().scenario, {
    teams: standings(),
    when,
    boxes: s.boxes ?? 0,
    zombies: s.zombies ? props("zombi").length : 99,
    beasts: beasts().length,
  });
  if (!v) return false;
  await finish(v.win, v.why);
  return true;
}
export async function finish(win, why) {
  if (!live()) return;
  await R.save({ winner: { win, why } });
  const s = sc(),
    id = P.race().scenario;
  const loot = ["salvamento", "carroneros", "zombis", "entrega"].includes(id)
    ? standings().map((t) => ({
        id: t.id,
        ...lootOf(id, {
          cargo: t.cargo,
          vp: t.vp,
          out: (s.exits ?? []).filter((e) => actor(e.id)?.system.teamId === t.id).length,
          own: s.papers?.[t.id] === t.id,
        }),
        max: undefined,
      }))
    : null;
  const w = win.map(team).filter(Boolean);
  await post("final", { win, why, id, loot, papers: id === "entrega" ? s.papers : null, trek: trek() }, { actor: w[0] });
}
registerCard("final", {
  render: (s) => {
    const w = s.win.map(team).filter(Boolean),
      sce = SCENARIOS.find((x) => x.id === s.id);
    return shell(
      w.length === 1 ? `¡Victoria de ${w[0].name}!` : w.length ? "¡Empate!" : "¡No gana nadie!",
      `<p>${w.length > 1 ? `<b>${esc(w.map((t) => t.name).join(", "))}</b>. ` : ""}${esc(s.why)}</p>${
        s.papers
          ? `<p>Resguardos: ${Object.entries(s.papers)
              .map(([a, b]) => `${esc(team(a)?.name)} tiene el de <b>${esc(team(b)?.name)}</b>`)
              .join("; ")}.</p>`
          : ""
      }${s.out ? `<div class="gout">${s.out.map((x) => `<span>${x}</span>`).join("")}</div>` : ""}${s.loot && !s.out ? btn("loot", "Repartir el botín (temporada televisada)", { who: "gm", ic: "jerrycan" }) : ""}${s.trek && !s.healed ? btn("heal", "Viaje eterno: recuperar siniestrados (-2 PC)", { who: "gm", ic: "mechanic-garage" }) : ""}`,
      { ic: "trophy", color: w[0]?.system.color, sub: sce?.name },
    );
  },
  actions: {
    loot: async (m, s) => {
      s.out = [];
      for (const l of s.loot) {
        const t = team(l.id),
          r = l.dice ? await d6(l.dice) : [],
          cap = ["carroneros", "zombis"].includes(s.id) ? 20 : Infinity,
          n = Math.min(cap, r.reduce((a, b) => a + b, 0) + l.plus);
        if (t && n) await upActor(t, { "system.stash": t.system.stash + n });
        s.out.push(`${esc(t?.name)}: <b>+${n}</b> bidones`);
      }
      await patch(m, s);
    },
    heal: async (m, s) => {
      s.healed = true;
      s.out = [];
      for (const t of P.teams())
        for (const v of t.vehicles.filter((v) => v.system.status === "siniestro")) {
          await v.update({ "system.hullLost": v.system.hullLost + 2, "system.status": "activo" });
          await v.update({ "system.hull.value": v.system.hull.max });
          s.out.push(`${esc(v.name)}: -2 PC permanentes`);
        }
      await patch(m, s);
    },
  },
});

/* ───── El directo del sábado noche (p. 133) ───── */
/** Cuota de pantalla: solo puntúa quien tenga un rival a alcance doble. */
export const onScreen = (t) =>
  V.vehicleTokens().some((k) => k.actor.system.teamId === t.id && V.within(k, "doble", (x) => V.enemyOf(x, k.actor)).length);
export async function nextPrize() {
  const r = P.race(),
    a = actor(r.active);
  let n = r.prize;
  while (n === r.prize) {
    const [d] = await d6(1);
    n = Math.min(15, Math.max(3, d + (a?.system.gear.value ?? 1) + Math.max(1, r.round)));
  }
  await R.save({ prize: n });
  await notice("Premio especial", `<b>${n}</b>: ${C.PRIZES.find((p) => p[0] === n)[1]}`, { ic: "tv" });
}
/** Reclama el premio si el suceso (o el estado del vehículo activo) lo cumple. doc: dónde ha ocurrido. */
export async function event(name = null, doc = null) {
  if (!live() || !is("directo") || !canvas.ready) return;
  let events = name ? [name] : [];
  for (let k = 0; k < 13; k++) {
    const r = P.race(),
      a = actor(r.active),
      t = a?.team,
      me = a && P.tokenFor(a);
    if (!t || !me || !r.prize) return;
    if (doc && doc.id !== me.id && V.tokenGap(me, doc) > mm.doble) events = [];
    const w = sc().won,
      won = w?.act === r.act ? w.list : [];
    if (
      won.includes(r.prize) ||
      !prizeMet(r.prize, { active: true, gear: a.system.gear.value, maxGear: a.system.gear.max, pole: r.pole === t.id, events })
    )
      return;
    await saveSc({ won: { act: r.act, list: [...won, r.prize] } });
    await P.addVotes(t, 1, `Premio especial: ${C.PRIZES.find((p) => p[0] === r.prize)[1]}`, { force: true });
    if (P.race().winner) return;
    await nextPrize();
    events = []; // el siguiente premio no cuenta lo ya ocurrido
  }
}

/* ───── Preparación ───── */
async function pickSpot(kind, t, { hint, valid = () => true, a = 90, start = center() }) {
  const [, , w, l] = PROPS[kind],
    q = await V.pickPose({
      start: { x: start[0], y: start[1], a },
      hint,
      valid: (p) => valid(G.box(p, l, w), p),
      draw: (p, ok) => [{ poly: G.box(p, l, w), color: ok ? "#7ab51d" : "#c4261d", alpha: 0.55 }],
    });
  if (!q) throw new Error("cancelado");
  return spawnProp(kind, q, { teamId: t?.id ?? "" });
}
const edgeGap = (poly) => {
  const r = rect();
  return Math.min(...poly.flatMap(([x, y]) => [x - r.x0, r.x1 - x, y - r.y0, r.y1 - y]));
};
async function points(order, { skip = [], side = null } = {}) {
  for (const id of order) {
    if (skip.includes(id) || pointOf(id)) continue;
    const t = team(id),
      others = props("reaparicion").map(V.boxOf);
    await pickSpot(
      "reaparicion",
      t,
      side
        ? {
            hint: `${t.name}: punto de reaparición tocando el borde de entrada y a más de alcance medio de los demás.`,
            valid: (b) => sidesTouched(b, rect(), 4).includes(side) && others.every((o) => G.gap(b, o) > mm.medio),
          }
        : {
            hint: `${t.name}: punto de reaparición a alcance medio de un borde y a más de alcance doble de los demás.`,
            valid: (b) => edgeGap(b) >= 0 && edgeGap(b) <= mm.medio && others.every((o) => G.gap(b, o) > mm.doble),
          },
    );
  }
}
async function putSpecial(key, pose) {
  const d = SPECIALS[key],
    a = await Actor.implementation.create({ ...foundry.utils.deepClone(d) }),
    z = d.system.size,
    u = V.pxmm() / canvas.dimensions.size,
    s = { width: Math.round(z.w * u), height: Math.round(z.l * u) };
  const p =
    pose ??
    (await V.pickPose({
      start: { x: center()[0], y: center()[1], a: 90 },
      hint: `Coloca: ${d.name}.`,
      valid: (q) => G.gap(G.box(q, z.l, z.w), dot(center())) <= mm.doble,
      draw: (q, ok) => [{ poly: G.box(q, z.l, z.w), color: ok ? "#7ab51d" : "#c4261d", alpha: 0.5 }],
    }));
  if (!p) {
    await a.delete();
    throw new Error("cancelado");
  }
  await asGM("spawn", {
    sceneId: canvas.scene.id,
    type: "Token",
    data: [
      {
        name: d.name,
        actorId: a.id,
        actorLink: true,
        ...s,
        ...V.docFrom(s, p),
        texture: { src: d.prototypeToken.texture.src },
        displayBars: 0,
        displayName: 30,
        disposition: 0,
      },
    ],
  });
}
const COMPASS = ["Norte", "Nordeste", "Este", "Sudeste", "Sur", "Sudoeste", "Oeste", "Noroeste"];
/** Coloca lo que pide el escenario, en el orden del manual. */
export async function prepare() {
  if (!game.user.isGM || !canvas.ready) return;
  const r = P.race(),
    id = r.scenario,
    ids = game.actors.filter((a) => a.type === "team" && a.vehicles.length).map((a) => a.id),
    here = R.inPlay().map((v) => v.team),
    use = here.some(Boolean) ? ids.filter((i) => here.includes(i)) : ids;
  if (!use.length) return ui.notifications.warn("Crea antes las escuderías y sus vehículos.");
  const order = [...r.order.filter((o) => use.includes(o)), ...use.filter((o) => !r.order.includes(o))],
    i0 = Math.floor(foundry.dice.MersenneTwister.random() * order.length),
    turn = [...order.slice(i0), ...order.slice(0, i0)],
    c = center(),
    data = { firstPole: turn[0] },
    T = (i) => team(turn[i % turn.length]);
  try {
    if (id === "entrega" || id === "autopistas-3") data.side = await askSide("¿Qué lateral es el borde de entrada?");
    else if (id.startsWith("autopistas"))
      data.side = await askSide(
        id === "autopistas-2a"
          ? "¿Hacia qué borde debe escapar el camión? (el de los demás viajeros)"
          : "¿Cuál es el borde de los viajeros?",
      );
    if (data.side === null) return;
    if (id === "choque-monster") {
      const m = turn[0];
      data.monster = m;
      await notice(
        "¡El monstruo es…!",
        `<b>${esc(team(m).name)}</b>. ${team(m).vehicles.every((v) => v.system.category === "monster-truck") ? "Los demás son los ratones." : "Su escudería solo puede llevar Monster Trucks: revísala."}`,
        { ic: "tv", color: team(m).system.color },
      );
      await spawnProp("reaparicion", { x: c[0], y: c[1], a: 90 }, { teamId: m });
      await points(turn, { skip: [m] });
      for (const [x, y] of ringPoints(c, mm.largo, 8)) await spawnProp("bandera", { x, y, a: 90 });
    }
    if (id === "carroneros") {
      const [d] = await d6(1);
      for (const [x, y] of ringPoints(c, mm.largo, d + 6)) await spawnProp("contenedor", { x, y, a: 90 });
      await notice("Contenedores", `1d6 + 6 = <b>${d + 6}</b>, a alcance largo del centro.`, { ic: "swap-bag" });
    }
    if (id === "zombis") {
      const q = rect(),
        n = 11 * turn.length;
      for (const [x, y] of gridPoints({ x0: q.x0 + 30, y0: q.y0 + 30, x1: q.x1 - 30, y1: q.y1 - 30 }, n, () =>
        foundry.dice.MersenneTwister.random(),
      ))
        await spawnProp("zombi", { x, y, a: Math.floor(foundry.dice.MersenneTwister.random() * 360) });
      await notice("Horda", `${n} zombis repartidos por la mesa.`, { ic: "tv" });
    }
    if (id === "caza-mayor") {
      for (let i = 0; i < turn.length; i++) {
        ui.notifications.info(`${T(i).name} coloca una criatura.`);
        await putSpecial("criatura");
      }
      await putSpecial("criatura", { x: c[0], y: c[1], a: 90 });
    }
    if (id === "camionsaurio") {
      const q = await V.pickPose({
        start: { x: c[0], y: c[1], a: 90 },
        fixed: true,
        hint: `${T(0).name} elige hacia dónde mira Camionsaurio.`,
        draw: (p) => [
          { poly: G.box(p, 100, 50), color: "#7ab51d", alpha: 0.5 },
          { poly: [c, G.move(c, p.a, 90)], open: true, color: "#efe3c8", width: 5 },
        ],
      });
      if (!q) return;
      await putSpecial("camionsaurio", { x: c[0], y: c[1], a: q.a });
    }
    if (id === "incursion") {
      for (const [x, y] of ringPoints(c, mm.doble, 6)) await spawnProp("lanzacohetes", { x, y, a: G.angleTo([x, y], c) + 180 });
      const n = Math.max(6, turn.length);
      for (let i = 0; i < n; i++)
        await pickSpot("bandera", null, {
          hint: `${T(i).name}: bandera ${i + 1} de ${n}, a alcance doble del centro o menos.`,
          valid: (b) => G.gap(b, dot(c)) <= mm.doble,
        });
      const shape = G.TEMPLATES.grande.poly;
      for (let i = 0; i < n; i++) {
        const q = await V.pickPose({
          start: { x: c[0], y: c[1], a: 0 },
          hint: `${T(i).name}: nube tóxica ${i + 1} de ${n}.`,
          draw: (p) => [{ poly: G.toWorld(shape, p), color: "#8fae3a", alpha: 0.5 }],
        });
        if (!q) throw new Error("cancelado");
        await V.drawSurface("toxica", G.toWorld(shape, q));
      }
    }
    if (id === "entrega") await points(turn, { side: data.side });
    else if (id !== "choque-monster" && SCENARIOS.find((s) => s.id === id)?.props.includes("reaparicion")) await points(turn);
    if (id === "banderas-movedizas") for (const t of turn.map(team)) await placeFlag(t);
    if (id === "arena-mortal") {
      const n = (await d6(2)).reduce((a, b) => a + b, 0);
      await notice("Torretas de la arena", `2d6 = <b>${n}</b>.`, { ic: "walking-turret" });
      for (let i = 0; i < n; i++)
        await pickSpot("torreta", null, {
          hint: `${T(i).name}: torreta ${i + 1} de ${n}, sin tocar nada.`,
          valid: (b) => edgeGap(b) >= 0 && !canvas.scene.tokens.some((t) => G.touching(b, V.boxOf(t))),
        });
    }
    if (id === "autopistas-1")
      for (let i = 0; i < 2; i++)
        await pickSpot("muro", null, {
          hint: `Pandilleros: barricada ${i + 1} de 2, fuera del alcance largo del camión.`,
          valid: (b) => {
            const t = canvas.scene.tokens.find((t) => t.actor?.system.category === "camion-de-guerra");
            return !t || G.gap(b, V.boxOf(t)) > mm.largo;
          },
        });
    if (id === "autopistas-2b")
      for (let i = 0; i < 3; i++) {
        const k = G.circle([0, 0], mm.medio / 2, 24),
          q = await V.pickPose({
            start: { x: c[0], y: c[1], a: 0 },
            hint: `Viajeros: pantano ${i + 1} de 3.`,
            draw: (p) => [{ poly: G.toWorld(k, p), color: "#5b2f6e", alpha: 0.5 }],
          });
        if (!q) throw new Error("cancelado");
        await V.drawSurface("traicionera", G.toWorld(k, q));
      }
  } catch (e) {
    if (e.message !== "cancelado") throw e;
    ui.notifications.info("Preparación interrumpida: lo ya colocado se queda. Puedes completar el resto a mano.");
  }
  await R.save({ sc: data, order, winner: null });
  await notice(
    `${SCENARIOS.find((s) => s.id === id).name}: mesa preparada`,
    `Despliega primero <b>${esc(T(0).name)}</b>, que tendrá la pole.`,
    { ic: "checkered-flag", color: T(0).system.color },
  );
}
const askSide = async (title) =>
  choose(
    title,
    Object.entries(SIDES).map(([value, label]) => ({ value, label })),
  );
async function placeFlag(t) {
  const p = pointOf(t.id);
  if (!p) return false;
  const pb = V.boxOf(p);
  await pickSpot("bandera", t, {
    hint: `${t.name}: bandera a alcance medio de tu punto y a más de alcance medio de los bordes.`,
    start: center(),
    valid: (b) => G.gap(b, pb) <= mm.medio && edgeGap(b) > mm.medio,
  });
  return true;
}
registerCard("ponflag", {
  render: (s) =>
    shell(
      "Banderas movedizas",
      s.done
        ? "<p>Bandera colocada.</p>"
        : `<p><b>${esc(docOf(s.t)?.name)}</b> no tiene bandera en juego.</p>${btn("go", "Colocar bandera", { who: s.t, ic: "flag-objective" })}`,
      { ic: "flag-objective", color: docOf(s.t)?.system.color },
    ),
  actions: {
    go: async (m, s) => {
      if (s.done) return;
      try {
        if (await placeFlag(docOf(s.t))) {
          s.done = true;
          await patch(m, s);
        } else ui.notifications.warn("Falta tu punto de reaparición.");
      } catch {
        /* cancelado */
      }
    },
  },
});

/** Al arrancar la carrera: datos propios del escenario. Devuelve cambios para el estado. */
export async function begin(order, prev) {
  const id = P.race().scenario,
    t0 = canvas.scene.tokens.find((t) => t.actor?.system.category === "camion-de-guerra" && !V.isTrailer(t)),
    d = { side: prev?.side, monster: prev?.monster },
    st = {};
  if (order.includes(prev?.firstPole)) st.pole = st.turn = prev.firstPole;
  if (id === "choque-monster") {
    d.monster = order.includes(d.monster)
      ? d.monster
      : (order.find((o) => team(o).vehicles.every((v) => v.system.category === "monster-truck")) ?? order[0]);
    st.pole = st.turn = d.monster;
  }
  if (id === "carroneros") d.boxes = props("contenedor").length;
  if (id === "zombis") d.zombies = props("zombi").length;
  if (id === "caza-mayor") d.beasts = beasts().length;
  if (id === "entrega") {
    const L = [...order];
    for (let i = L.length - 1; i > 0; i--) {
      const j = Math.floor(foundry.dice.MersenneTwister.random() * (i + 1));
      [L[i], L[j]] = [L[j], L[i]];
    }
    d.papers = Object.fromEntries(order.map((o, i) => [o, L[i]]));
  }
  if (id.startsWith("autopistas")) {
    d.truck = t0?.actor.id ?? "";
    d.travellers = t0?.actor.system.teamId ?? "";
    if (!t0) ui.notifications.warn("Falta el camión de guerra de los viajeros.");
    if (st.pole === d.travellers || !st.pole) st.pole = st.turn = order.find((o) => o !== d.travellers) ?? order[0];
    d.lastBandit = st.pole;
  }
  if (["entrega"].includes(id) || id.startsWith("autopistas"))
    d.side ??=
      (await askSide(
        id === "autopistas-2a"
          ? "¿Hacia qué borde debe escapar el camión?"
          : id.startsWith("autopistas-") && id !== "autopistas-3"
            ? "¿Cuál es el borde de los viajeros?"
            : "¿Qué lateral es el borde de entrada?",
      )) ?? "oeste";
  return { ...st, sc: d };
}
export async function afterStart() {
  const order = P.race().order;
  if (is("directo")) await nextPrize();
  if (is("capturar-bandera"))
    for (const t of order.map(team)) {
      const L = t.vehicles.filter((v) => P.tokenFor(v) && v.alive);
      if (L.length === 1) await upActor(L[0], { "system.cargo": 1, "system.cargoKind": "bandera" });
      else if (L.length) await post("lleva", { t: t.uuid, L: L.map((v) => [v.uuid, v.name]) }, { actor: t });
    }
  if (is("revolucion")) await reveal();
  if (is("autopistas-2b") && truckTok()) {
    await upActor(truckTok().actor, { "system.status": "siniestro", "system.hull.value": 0 });
    V.redraw(actor(sc().truck));
  }
}
registerCard("lleva", {
  render: (s) =>
    shell(
      `${docOf(s.t)?.name}: ¿quién lleva la bandera?`,
      s.done ? `<p>${esc(s.done)}.</p>` : s.L.map(([u, n]) => btn("go", n, { who: s.t, data: { u } })).join(""),
      { ic: "flag-objective", color: docOf(s.t)?.system.color },
    ),
  actions: {
    go: async (m, s, d) => {
      if (s.done) return;
      const v = docOf(d.u);
      s.done = v.name;
      await patch(m, s);
      await upActor(v, { "system.cargo": 1, "system.cargoKind": "bandera" });
    },
  },
});

/* ───── Revolución en directo (p. 141) ───── */
export async function pickSecret(t) {
  const L = canvas.scene.tokens.filter((k) => k.actor?.type === "prop" && k.actor.system.solid),
    at = (p) => L.find((k) => G.inside([p.x, p.y], V.boxOf(k)));
  const q = await V.pickPose({
    start: { x: center()[0], y: center()[1], a: 0 },
    hint: "Haz clic en la pieza de escenografía que anotas en secreto.",
    valid: (p) => !!at(p),
    draw: (p) => {
      const k = at(p);
      return k ? [{ poly: V.boxOf(k), color: "#7ab51d", alpha: 0.5 }] : [{ poly: G.circle([p.x, p.y], 6), color: "#c4261d", alpha: 0.5 }];
    },
  });
  if (q) {
    await upActor(t, { "system.secret": at(q).id });
    ui.notifications.info("Pieza anotada. Solo tú ves cuál es.");
  }
  return q ? at(q).id : null;
}
/** Quien tiene la pole revela su pieza: es el nuevo emisor. */
async function reveal() {
  const t = team(P.race().pole),
    k = canvas.scene.tokens.get(t?.system.secret);
  if (!k || k.id === sc().emitter) {
    await saveSc({ emitter: "" });
    return post("emisor", { t: t.uuid }, { actor: t });
  }
  await emit(t, k);
}
async function emit(t, k) {
  await saveSc({ emitter: k.id });
  await upActor(t, { "system.secret": "" });
  await notice(
    "¡Nuevo emisor!",
    `<b>${esc(k.name)}</b>, elegido por ${esc(t.name)}, que ahora anota en secreto otra pieza desde la dirección de carrera.`,
    { ic: "megaphone", color: t.system.color },
  );
}
registerCard("emisor", {
  render: (s) =>
    shell(
      "Nuevo emisor",
      s.done
        ? "<p>Revelado.</p>"
        : `<p><b>${esc(docOf(s.t)?.name)}</b> tiene la pole y debe revelar una pieza de escenografía.</p>${btn("go", "Elegir pieza", { who: s.t, ic: "megaphone" })}`,
      { ic: "megaphone", color: docOf(s.t)?.system.color },
    ),
  actions: {
    go: async (m, s) => {
      if (s.done) return;
      const t = docOf(s.t),
        id = await pickSecret(t);
      if (!id) return;
      s.done = true;
      await patch(m, s);
      await emit(t, canvas.scene.tokens.get(id));
    },
  },
});

/* ───── Activación ───── */
export async function onStart(doc) {
  if (!live()) return;
  const a = doc.actor,
    c = is("camionsaurio") && saurio();
  if (c && a.team && a.system.category !== "camionsaurio" && V.tokenGap(c, doc) > mm.doble && a.team.system.votes > 0)
    await P.addVotes(a.team, -1, `Cobardía: ${a.name} está lejos de Camionsaurio`);
  await event();
}
/** Fin del movimiento. Devuelve true si el vehículo ha salido de la mesa y su activación ya está cerrada. */
export async function onMove(doc, { zone, slidePoly, final }, kind = "n") {
  if (!live()) return false;
  const a = doc.actor,
    { w, l } = V.sizeOf(doc),
    box = G.box(final, l, w),
    S = [zone, slidePoly, box].filter(Boolean),
    near = (poly, r) => S.some((s) => G.gap(s, poly) <= r);
  if (is("directo") && near(dot(center()), mm.corto)) await event("centro");
  if (is("salvamento") && a.team && V.vehicleTokens().some((t) => t.id !== doc.id && V.enemyOf(t.actor, a) && near(V.boxOf(t), mm.corto))) {
    await upActor(a, { "system.cargo": a.system.cargo + 1, "system.cargoKind": "reciclaje" });
    await notice(`${a.name}: ganchos magnéticos`, `+1 punto de reciclaje (lleva ${a.system.cargo}).`, {
      ic: "magnet",
      color: a.team.system.color,
    });
  }
  if (
    is("choque-monster") &&
    a.system.cargo &&
    a.system.cargoKind === "bandera" &&
    pointOf(a.system.teamId) &&
    near(V.boxOf(pointOf(a.system.teamId)), mm.corto)
  ) {
    const n = a.system.cargo;
    await upActor(a, { "system.cargo": 0 });
    await addVP(a.team, 2 * n, `¡Apúntame una!: ${a.name} entrega ${n} ${n === 1 ? "bandera" : "banderas"}.`);
    for (let i = 0; i < n && live(); i++) await compassFlag(a.team);
  }
  if (is("autopistas-2b") && !sc().awake && a.system.teamId === sc().travellers) {
    const t = truckTok();
    if (t && t.id !== doc.id && near(V.boxOf(t), mm.corto)) {
      await saveSc({ awake: true });
      await R.respawn(t.actor, a.team);
      await notice("¡El camión arranca!", `${esc(a.name)} llega a alcance corto: el camión de guerra vuelve a estar en juego.`, {
        ic: "return-arrow",
        color: a.team.system.color,
      });
    }
  }
  const goal = goalSides(is("entrega") ? "entrega" : P.race().scenario, trek() || is("entrega") ? sc().side : null),
    out = goal.length ? sidesTouched(box, rect()).find((s) => goal.includes(s)) : null;
  if (out && trek() && !is("autopistas-3") && a.id === sc().truck) {
    await finish([sc().travellers], "El camión de guerra escapa.");
    return true;
  }
  if (out && is("entrega", "autopistas-3") && a.team) return leave(doc, out, final);
  await check();
  return false;
}
async function compassFlag(t) {
  const c = center(),
    L = ringPoints(c, mm.largo, 8)
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => {
        const b = G.box({ x: p[0], y: p[1], a: 90 }, 20, 20);
        return !canvas.scene.tokens.some((k) => k.actor && G.touching(b, V.boxOf(k)));
      });
  if (!L.length) return;
  const i =
      (await choose(
        `${t.name}: ¿dónde va la nueva bandera?`,
        L.map((x) => ({ value: x.i, label: COMPASS[x.i] })),
      )) ?? L[0].i,
    p = L.find((x) => x.i === i).p;
  await spawnProp("bandera", { x: p[0], y: p[1], a: 90 });
}
export async function onHazard(a, before, now) {
  if (!live() || !is("directo")) return;
  const t = P.tokenFor(a);
  if (!now && before && P.isActive(a)) await event("sin-peligro", t);
  if (before < 8 && now >= 8) await event("ocho", t);
}
/** Daño recibido: despojos (p. 135), sangre ácida y furia de las criaturas (p. 144). */
export async function onDamage(doc, n, { by = null } = {}) {
  if (!live()) return;
  const a = doc.actor,
    s = a.system,
    key = P.stepKey(),
    who = docOf(by)?.actor;
  await event("pc", doc);
  if (is("salvamento") && s.used?.scrap !== key) {
    await upActor(a, { "system.used.scrap": key });
    const p = V.poseOf(doc),
      { w } = V.sizeOf(doc),
      sd = foundry.dice.MersenneTwister.random() < 0.5 ? 90 : -90,
      [x, y] = G.move([p.x, p.y], p.a + sd, w / 2 + 5);
    await spawnProp("reciclaje", { x, y, a: 90 });
  }
  if (!s.traits.includes("criatura")) return;
  if (who?.team) {
    const f = sc().fury ?? {},
      o = f[doc.id],
      same = o?.act === P.race().act && o.team === who.system.teamId;
    await saveSc({
      fury: {
        ...f,
        [doc.id]: { by: docOf(by).id, team: who.system.teamId, act: P.race().act, n: (same ? o.n : 0) + (P.isActive(who) ? n : 0) },
      },
    });
  }
  if (s.used?.acid !== key) {
    await upActor(a, { "system.used.acid": key });
    await post("acido", { t: doc.uuid }, { actor: a });
  }
}
registerCard("acido", {
  render: (s) =>
    shell(
      `${docOf(s.t)?.name ?? "Criatura"}: sangre ácida`,
      s.done
        ? "<p>Resuelto.</p>"
        : `<p>Al final de este paso ataca con 1d6 a todos los vehículos a alcance medio.</p>${btn("go", "Salpicar", { ic: "gooey-impact" })}`,
      { ic: "gooey-impact", sub: "Caza mayor (p. 144)" },
    ),
  actions: {
    go: async (m, s) => {
      if (s.done) return;
      s.done = true;
      await patch(m, s);
      const d = docOf(s.t);
      if (d)
        for (const t of V.within(d, "medio", (x) => !x.system.ghost))
          await postAttack({ attacker: d, target: t, label: "Sangre ácida", groups: [{ name: "Sangre ácida", n: 1 }], ic: "gooey-impact" });
    },
  },
});

/** Un vehículo llega a 0 PC. */
export async function onWreck(doc, { by = null, ranged = false } = {}) {
  if (!live()) return;
  const a = doc.actor,
    k = docOf(by)?.actor,
    foe = k?.team && k.team.id !== a.system.teamId ? k.team : null;
  await event("siniestro", doc);
  if (is("caza-mayor") && a.system.traits.includes("criatura") && k?.team) {
    await P.addVotes(k.team, 2, `${k.name} abate a una criatura`);
    await addVP(k.team, 1, `${k.name} se cobra un trofeo.`);
  }
  if (is("comandante") && foe) {
    if (ranged) await P.addVotes(foe, 2, `¡BUUUM! ${a.name} siniestrado a distancia`);
    await addVP(foe, 1, `${k.name} siniestra a ${a.name}.`);
  }
  if (is("camionsaurio") && k?.system.category === "camionsaurio" && P.isActive(k)) {
    const t = team(P.race().beast?.team),
      own = a.system.teamId === t?.id;
    if (t && !(own && sc().ate === P.race().act)) {
      if (own) await saveSc({ ate: P.race().act });
      await addVP(t, 1, `Camionsaurio se come a ${a.name}.`);
    }
  }
  if (trek() && a.id === sc().truck)
    await finish(
      P.teams()
        .filter((t) => t.id !== sc().travellers)
        .map((t) => t.id),
      "El camión de guerra queda siniestrado.",
    );
}
/** Tras resolver una colisión. smash: { a, b } embistieron. */
export async function onCollide(s, A, B, smash) {
  if (!live()) return;
  const a = A.actor,
    b = B.actor,
    ta = a.team,
    tb = b.type === "vehicle" ? b.team : null;
  if (s.active && s.ori === "lateral" && smash.a && !s.prop) await event("lateral", A);
  if (is("entrega") && ta && tb && ta.id !== tb.id) {
    const p = { ...sc().papers };
    [p[ta.id], p[tb.id]] = [p[tb.id], p[ta.id]];
    await saveSc({ papers: p });
    await notice("Intercambio de albaranes", `<b>${esc(ta.name)}</b> y <b>${esc(tb.name)}</b> intercambian sus resguardos.`, {
      ic: "card-random",
    });
  }
  if (is("camionsaurio") && ta && smash.a && P.isActive(a) && b.system.category === "camionsaurio")
    await P.addVotes(ta, 1, `Testimonio de valor: ${a.name} embiste a Camionsaurio`);
  if (is("revolucion") && s.prop && ta && !s.control && P.isActive(a) && P.race().step === 1 && B.id === sc().emitter) {
    await addVP(ta, 1, `${a.name} alcanza al emisor.`);
    if (live()) await reveal();
  }
  if (trek()) await truckHits(s, A, B, smash);
}
/** Choque con una bandera: según el escenario, puntúa o se recoge (pp. 131-148). */
export async function onFlag(A, B) {
  const a = A.actor,
    own = B.actor.system.teamId;
  if (is("banderas-movedizas")) {
    if (a.team && own && own !== a.system.teamId)
      await addVP(a.team, 1, `${a.name} se lleva por delante la bandera de ${team(own)?.name}.`);
    return;
  }
  await upActor(a, { "system.cargo": a.system.cargo + 1, "system.cargoKind": "bandera" });
  await notice(`${a.name} recoge una bandera`, `Lleva ${a.system.cargo}.`, { ic: "flag-objective", color: a.team?.system.color });
  await check();
}
export const isMonster = (a) => is("choque-monster") && !!sc().monster && a?.system.teamId === sc().monster;
/** Aplastado (p. 149): la víctima se retira y el monstruo puntúa. */
export async function crush(A, B) {
  const b = B.actor;
  await upActor(b, { "system.hull.value": 0 });
  await event("siniestro", B);
  await P.wreckVotes(B, {});
  await P.finishWreck(B, true);
  await addVP(A.actor.team, 1, `${A.actor.name} aplasta a ${b.name}.`);
}

export async function onEnd(doc) {
  const r = P.race();
  if (r.beast) await R.save({ beast: null });
  if (!live()) return;
  if (is("caza-mayor") && !doc.actor.system.traits.includes("criatura")) {
    const f = sc().fury ?? {},
      L = beasts().filter((t) => f[t.id]?.act === r.act && f[t.id].n >= 2),
      by = {};
    for (const t of L) (by[f[t.id].team] ??= []).push(t);
    for (const [id, x] of Object.entries(by))
      await post("furia", { t: team(id).uuid, L: x.map((t) => [t.uuid, t.name]) }, { actor: team(id) });
  }
  await check();
}
registerCard("furia", {
  render: (s) =>
    shell(
      "¡Criatura furiosa!",
      s.done
        ? `<p>${esc(s.done)}</p>`
        : `<p><b>${esc(docOf(s.t)?.name)}</b> le ha causado 2 o más de daño: la activa y decide lo que hace.${s.L.length > 1 ? " Elige solo una." : ""}</p>${s.L.map(([u, n], i) => btn("go", s.L.length > 1 ? `Activar ${n} ${i + 1}` : "Activar", { who: s.t, data: { u }, ic: "steering-wheel" })).join("")}`,
      { ic: "dinosaur-rex", color: docOf(s.t)?.system.color, sub: "Furioso (p. 144)" },
    ),
  actions: {
    go: async (m, s, d) => {
      if (s.done) return;
      const t = docOf(d.u);
      if (!t) return;
      s.done = "Activación en curso.";
      await patch(m, s);
      await rouse(t, docOf(s.t));
    },
  },
});
/** Activa a una criatura o a Camionsaurio en la marcha de la fase, manejada por una escudería. */
export async function rouse(doc, t) {
  const a = doc.actor,
    r = P.race();
  await R.save({ beast: { id: a.id, team: t.id } });
  await upActor(a, { "system.gear.value": Math.max(1, r.phase) });
  const f = canvas.scene.tokens.get(sc().fury?.[doc.id]?.by);
  if (
    a.system.traits.includes("criatura") &&
    f &&
    (await choose("Rugido", [
      { value: true, label: `Encararse hacia ${f.name}` },
      { value: false, label: "No pivotar" },
    ]))
  ) {
    const p = V.poseOf(doc),
      q = V.poseOf(f);
    for (const h of await V.pivotBy(doc, G.norm(G.angleTo([p.x, p.y], [q.x, q.y]) - p.a))) await postCollision(doc, h);
  }
  await ManeuverApp.open(doc, { free: true });
}

/* ───── Votos propios de un escenario ───── */
export const VOTES = {
  camionsaurio: {
    vive: ["Camionsaurio vive", 3, "Activa a Camionsaurio en la marcha de la fase, antes de tu activación.", "dinosaur-rex"],
  },
  comandante: {
    fuego: ["A mi señal, ¡fuego!", 1, "Disparo extra con un cañón de 125 mm.", "targeting"],
    encarar: ["Participación de los telespectadores", 1, "Cambia el encaramiento de un cañón de 125 mm.", "clockwise-rotation"],
  },
};
export const voteActions = () => ({ ...C.VOTE_ACTIONS, ...(VOTES[P.race().scenario] ?? {}) });
/** Devuelve la acción a ejecutar tras pagar, o null. */
export async function voteAction(t, key) {
  if (key === "vive") {
    const c = saurio();
    if (!c || !R.inPlay().some((v) => v.team === t.id && v.active)) {
      ui.notifications.warn(c ? "Necesitas un vehículo activo en juego." : "Camionsaurio no está en la mesa.");
      return null;
    }
    if (P.race().active) {
      ui.notifications.warn("Termina antes la activación en curso.");
      return null;
    }
    return async () => {
      await rouse(c, t);
      return "¡Camionsaurio despierta!";
    };
  }
  const L = R.inPlay()
    .filter((v) => v.team === t.id && v.active)
    .flatMap((v) => v.a.items.filter((i) => i.system.slug === "canon-125").map((i) => ({ value: i.uuid, label: v.a.name })));
  if (!L.length) {
    ui.notifications.warn("No tienes tanques con cañón de 125 mm en juego.");
    return null;
  }
  const id = L.length === 1 ? L[0].value : await choose("¿Qué tanque?", L);
  if (!id) return null;
  const i = fromUuidSync(id);
  if (key === "fuego")
    return async () => {
      new AttackApp(P.tokenFor(i.actor), { only: i.id, extra: true }).render(true);
      return `${i.actor.name} dispara otra vez.`;
    };
  const f = await choose(
    "Nuevo encaramiento",
    [
      ["frontal", "Frontal"],
      ["izquierda", "Izquierda"],
      ["derecha", "Derecha"],
      ["trasero", "Trasero"],
    ].map(([value, label]) => ({ value, label })),
  );
  if (!f) return null;
  return async () => {
    await upItem(i, { "system.facing": f });
    return `${i.actor.name}: cañón hacia ${{ frontal: "delante", trasero: "atrás", izquierda: "la izquierda", derecha: "la derecha" }[f]}.`;
  };
}

/* ───── Reaparición ───── */
/** Dónde puede reaparecer un vehículo según el escenario. */
export function respawnZone(a, t) {
  const { w, l } = a.system.size,
    p = pointOf(t.id),
    free = (b) =>
      !canvas.scene.tokens.some((k) => k.actor && !(k.actor.type === "prop" && !k.actor.system.solid) && G.overlap(b, V.boxOf(k))),
    c = p ? V.poseOf(p) : null;
  if (p)
    return {
      start: { x: c.x, y: c.y, a: 90 },
      hint: "Coloca el vehículo a alcance corto de tu punto de reaparición. Rueda para girar.",
      valid: (q) => {
        const b = G.box(q, l, w);
        return G.gap(b, V.boxOf(p)) <= mm.corto && free(b);
      },
    };
  if (trek() && sc().side) {
    const s = sc().side,
      own = t.id === sc().travellers,
      L = is("autopistas-3")
        ? [s]
        : own
          ? [s]
          : is("autopistas-2a")
            ? Object.keys(SIDES).filter((x) => x !== s)
            : goalSides(P.race().scenario, s);
    return {
      hint: `Coloca el vehículo tocando su borde de la mesa (${L.map((x) => SIDES[x].toLowerCase()).join(" o ")}).`,
      valid: (q) => {
        const b = G.box(q, l, w);
        return sidesTouched(b, rect(), 6).some((x) => L.includes(x)) && free(b);
      },
    };
  }
  const g = is("carrera-mortal") && V.surfaces().find((s) => s.def.gate && s.flags.gate === a.system.gates);
  if (g)
    return {
      hint: `Coloca el vehículo sobre la línea de la ${a.system.gates ? `meta volante ${a.system.gates}` : "salida"}.`,
      valid: (q) => G.overlap(G.box(q, l, w), g.poly) && free(G.box(q, l, w)),
    };
  return { hint: "Coloca el vehículo donde indique el escenario. Rueda para girar.", valid: () => true };
}
/** ¿Puede gastar votos en reaparecer teniendo vehículos en juego? Coste o null. */
export const armyCost = (t) =>
  is("autopistas-3") && t.id !== sc().travellers ? banditRespawn(team(sc().travellers)?.system.vp ?? 0) : undefined;
registerCard("pausa", {
  render: (s) => {
    const t = docOf(s.t),
      L = s.L.filter(([u]) => !s.back?.includes(u));
    return shell(
      "Una pausa publicitaria",
      `<p><b>${esc(t?.name)}</b> puede hacer reaparecer gratis a sus vehículos fuera de juego, a alcance corto de su punto.</p>${L.length ? L.map(([u, n]) => btn("go", n, { who: s.t, data: { u }, ic: "return-arrow" })).join("") : "<p>Todos de vuelta.</p>"}`,
      { ic: "tv", color: t?.system.color },
    );
  },
  actions: {
    go: async (m, s, d) => {
      const v = docOf(d.u);
      if (v.alive) return;
      if (!(await R.respawn(v, docOf(s.t)))) return;
      s.back = [...(s.back ?? []), d.u];
      await patch(m, s);
    },
  },
});

/* ───── Rondas y fases ───── */
export async function phaseStart(phase, round) {
  if (!P.race().round || P.race().winner) return;
  const s = sc();
  if (s.entering?.some((e) => e.n === phase)) {
    for (const e of s.entering.filter((e) => e.n === phase)) await enter(e);
    await saveSc({ entering: sc().entering.filter((e) => e.n !== phase) });
  }
  if (is("banderas-movedizas"))
    for (const t of P.teams())
      if (!props("bandera").some((k) => k.actor.system.teamId === t.id) && R.inPlay().some((v) => v.team === t.id))
        await post("ponflag", { t: t.uuid }, { actor: t });
  if (trek() && s.truck && !(is("autopistas-2b") && !s.awake) && actor(s.truck) && !actor(s.truck).alive)
    await finish(
      P.teams()
        .filter((t) => t.id !== s.travellers)
        .map((t) => t.id),
      "La fase empieza con el camión de guerra fuera de combate.",
    );
}
export async function roundStart(round) {
  if (!live()) return;
  if (is("choque-monster", "comandante"))
    for (const t of P.teams()) {
      const L = t.vehicles.filter((v) => v.system.status !== "activo" && v.system.hull.max > 0);
      if (L.length) await post("pausa", { t: t.uuid, L: L.map((v) => [v.uuid, v.name]) }, { actor: t });
    }
  if (is("autopistas-2a") && round === 2 && truckTok()) {
    const t = P.teams().find((t) => t.id !== sc().travellers);
    await post("tormenta", { t: t.uuid }, { actor: t });
  }
}
registerCard("tormenta", {
  render: (s) =>
    shell(
      "Tormenta de arena",
      s.done
        ? `<p>${s.done}</p>`
        : `<p>Los pandilleros pueden pivotar 90º el camión de guerra.</p>${btn("go", "90º a su izquierda", { who: s.t, data: { v: -90 } })}${btn("go", "90º a su derecha", { who: s.t, data: { v: 90 } })}${btn("go", "Dejarlo como está", { who: s.t, data: { v: 0 }, cls: "mini" })}`,
      { ic: "fog", sub: "El rescate (p. 170)" },
    ),
  actions: {
    go: async (m, s, d) => {
      if (s.done) return;
      const v = Number(d.v),
        t = truckTok();
      s.done = v ? "El camión pierde el rumbo." : "El camión mantiene el rumbo.";
      await patch(m, s);
      if (v && t) for (const h of await V.pivotBy(t, v)) await postCollision(t, h);
    },
  },
});
/** Fin de fase. Devuelve true si hay que esperar (mesa nueva por montar). */
export async function phaseEnd() {
  const s = sc(),
    r = P.race();
  if (live() && is("entrega", "autopistas-3") && s.lead && exitNumber(tick(), s.lead, r.scenario) >= 6) {
    for (const v of R.inPlay()) {
      const k = P.tokenFor(v.a),
        tr = k && V.trailerOf(k);
      await upActor(v.a, { "system.status": "fuera" });
      if (tr) await asGM("removeToken", { uuid: tr.uuid });
      if (k) await asGM("removeToken", { uuid: k.uuid });
    }
    await notice("Fuera de tiempo", "Han salido los vehículos marcados con «6»: los que quedaban en la mesa están descalificados.", {
      ic: "stopwatch",
    });
    await emptied();
  }
  await check("fase");
  return !!sc().waiting && live();
}

/* ───── Entrega exprés y El largo camino a casa: salir y volver a entrar (pp. 137 y 174) ───── */
async function leave(doc, side, final) {
  const a = doc.actor,
    s = sc(),
    r = P.race(),
    id = r.scenario,
    truck = a.id === s.truck,
    lead = s.lead || (id === "entrega" || truck ? tick() : 0);
  if (!lead) return false;
  const e = {
      id: a.id,
      n: exitNumber(tick(), lead, id, truck),
      gear: a.system.gear.value,
      at: ["norte", "sur"].includes(side) ? final.x : final.y,
    },
    isLead = !s.lead,
    tr = V.trailerOf(doc),
    t = a.team,
    score = id === "entrega" ? !(s.scored ?? []).includes(t.id) : truck;
  await saveSc({ lead, exits: [...(s.exits ?? []), e], scored: score ? [...(s.scored ?? []), t.id] : (s.scored ?? []) });
  if (tr) await asGM("removeToken", { uuid: tr.uuid });
  await asGM("removeToken", { uuid: doc.uuid });
  await notice(
    `${a.name} sale de la mesa`,
    `Marcado con un <b>${e.n}</b>. Entrará en la fase de ${GEARS[e.n]} de la mesa siguiente, en ${GEARS[e.gear]}.`,
    { ic: "checkered-flag", color: t.system.color },
  );
  if (isLead && id === "entrega" && r.pole === t.id && r.order.length > 1) {
    await R.save({ pole: clockwise(r.order, r.pole) });
    await notice("El líder cede la pole", `Pasa a <b>${esc(team(P.race().pole).name)}</b>.`, { ic: "flag-objective" });
  }
  if (score) await addVP(t, 1, `${a.name} cruza el borde de salida.`);
  if (id === "autopistas-3" && team(s.travellers)?.system.vp >= 3)
    await finish([s.travellers], "Los viajeros llegan a 3 puntos de victoria.");
  if (!R.inPlay().some((v) => v.team)) await emptied();
  return true;
}
async function emptied() {
  if ((await check("vacia")) || !live()) return;
  await saveSc({ waiting: true });
  await post("mesa", {}, {});
}
registerCard("mesa", {
  render: (s) =>
    shell(
      "Mesa nueva",
      s.done
        ? "<p>¡Continúa la carrera!</p>"
        : `<p>No quedan vehículos en la mesa. Reorganizad la escenografía (nada a alcance largo del borde de entrada; los puntos de reaparición se quedan donde están) y seguid.</p>${btn("go", "Mesa lista: entran los vehículos", { who: "gm", ic: "checkered-flag" })}`,
      { ic: "checkered-flag" },
    ),
  actions: {
    go: async (m, s) => {
      if (s.done || !live()) return;
      s.done = true;
      await patch(m, s);
      await newTable();
    },
  },
});
async function newTable() {
  const r = P.race(),
    s = sc(),
    entering = s.exits ?? [];
  if (!entering.length) return finish([], "No queda ningún vehículo en carrera.");
  await R.save({
    round: r.round + 1,
    phase: 1,
    activated: [],
    passed: [],
    active: "",
    turn: r.pole,
    sc: { ...s, entering, exits: [], scored: [], lead: 0, waiting: false },
  });
  await phaseStart(1);
  await R.settle();
}
async function enter(e) {
  const a = actor(e.id);
  if (!a) return;
  const r = rect(),
    side = sc().side,
    z = a.system.size,
    half = z.l / 2 + 1,
    p = {
      oeste: { x: r.x0 + half, y: e.at, a: 0 },
      este: { x: r.x1 - half, y: e.at, a: 180 },
      norte: { x: e.at, y: r.y0 + half, a: 90 },
      sur: { x: e.at, y: r.y1 - half, a: -90 },
    }[side],
    u = V.pxmm() / canvas.dimensions.size,
    d = { width: Math.round(z.w * u), height: Math.round(z.l * u) };
  const L = await asGM("spawn", {
    sceneId: canvas.scene.id,
    type: "Token",
    data: [
      {
        name: a.name,
        actorId: a.id,
        actorLink: true,
        ...d,
        ...V.docFrom(d, p),
        texture: { src: a.topImg },
        displayBars: 0,
        displayName: 30,
        disposition: 0,
      },
    ],
  });
  await upActor(a, { "system.gear.value": e.gear });
  if (a.hasTrailer && L?.[0]) await V.addTrailer(await fromUuid(L[0]));
}

/* ───── Banderas a bordo ───── */
export async function dropFlag(doc) {
  const a = doc.actor,
    home = V.boxOf(doc),
    p = V.poseOf(doc),
    q = await V.pickPose({
      start: { x: p.x, y: p.y, a: 90 },
      hint: "Suelta la bandera a alcance corto.",
      valid: (x) => {
        const b = G.box(x, 20, 20);
        return G.gap(home, b) <= mm.corto && !canvas.scene.tokens.some((t) => t.actor && G.overlap(b, V.boxOf(t)));
      },
      draw: (x, ok) => [{ poly: G.box(x, 20, 20), color: ok ? "#7ab51d" : "#c4261d", alpha: 0.6 }],
    });
  if (!q) return false;
  await upActor(a, { "system.cargo": a.system.cargo - 1 });
  await spawnProp("bandera", q);
  await check();
  return true;
}
export const passTargets = (doc) =>
  V.vehicleTokens().filter((t) => t.id !== doc.id && !isMonster(t.actor) && V.tokenGap(t, doc) <= G.CONTACT);
export async function passFlag(doc) {
  const L = passTargets(doc),
    id =
      L.length === 1
        ? L[0].uuid
        : await choose(
            "¿A quién le pasas la bandera?",
            L.map((t) => ({ value: t.uuid, label: t.name })),
          );
  if (!id) return false;
  const b = docOf(id).actor;
  await upActor(doc.actor, { "system.cargo": doc.actor.system.cargo - 1 });
  await upActor(b, { "system.cargo": b.system.cargo + 1, "system.cargoKind": "bandera" });
  await notice("Pase de bandera", `${esc(doc.name)} → <b>${esc(b.name)}</b>.`, { ic: "flag-objective" });
  return true;
}

/* ───── Mejoras especiales del camión de guerra (p. 167) ───── */
/** Pierde una mejora especial; como mucho una por activación. Con 0 PC y sin mejoras, queda siniestrado. */
export async function loseUpgrade(doc, slug, why) {
  const a = V.cabOf(doc).actor,
    i = a.items.find((i) => i.system.category === "autopistas" && i.system.slug === slug && !i.system.used),
    key = `${P.race().round}.${P.race().act ?? 0}`;
  if (!i || (P.race().round && a.system.used?.lost === key)) return;
  await upActor(a, { "system.used.lost": key });
  await upItem(i, { "system.used": true });
  await notice(`${a.name} pierde ${i.name}`, esc(why), {
    ic: "broken-shield",
    color: a.team?.system.color,
    sub: "Mejora especial (p. 167)",
  });
  if (a.system.hull.value <= 0 && !a.tough) {
    await onWreck(V.cabOf(doc), {});
    await P.startWreck(V.cabOf(doc));
  }
}
async function truckHits(s, A, B, smash) {
  for (const [me, ot, side, oSmash, dice] of [
    [A, B, s.sideA, smash.b, s.nB],
    [B, A, s.sideB, smash.a, s.nA],
  ]) {
    const a = me.actor,
      o = ot.actor;
    if (a.type !== "vehicle" || !a.items.some((i) => i.system.category === "autopistas" && !i.system.used)) continue;
    const key = `${P.race().round}.${P.race().act}`,
      u = a.system.used ?? {},
      n = u.bumpKey === key ? u.bumps + 1 : 1;
    await upActor(a, { "system.used.bumpKey": key, "system.used.bumps": n });
    const foe = o.type === "vehicle" && V.enemyOf(a, o);
    if (foe && s.ori === "frontal") await loseUpgrade(me, "deflector-delantero", "Colisión frontal con un pandillero.");
    if (n >= 2) await loseUpgrade(me, "luchadores-colgantes", "Segunda colisión en la misma activación.");
    if (foe && side === "trasero" && oSmash && dice === 0)
      await loseUpgrade(me, "reserva-combustible", `${o.name} embiste por detrás sin lanzar dados: cortan las sogas.`);
  }
}
/** Dos ataques a distancia sin cobertura en una fase acaban con Salvaje. */
export async function openShots(doc, n) {
  const a = doc.actor;
  if (!n || a.type !== "vehicle" || !a.items.some((i) => i.system.slug === "salvaje" && !i.system.used)) return;
  const r = P.race(),
    key = `${r.round}.${r.phase}`,
    u = a.system.used ?? {},
    t = (u.openKey === key ? u.open : 0) + n;
  await upActor(a, { "system.used.openKey": key, "system.used.open": t });
  if (t >= 2) await loseUpgrade(doc, "salvaje", "Dos ataques a distancia sin cobertura en la misma fase.");
}

/* ───── Panel de la dirección de carrera ───── */
export function panel() {
  const r = P.race(),
    s = sc(),
    w = r.winner;
  return {
    winner: w
      ? {
          name:
            w.win
              .map((i) => team(i)?.name)
              .filter(Boolean)
              .join(", ") || "Nadie",
          why: w.why,
        }
      : null,
    note:
      is("revolucion") && s.emitter
        ? `Emisor: ${canvas.scene?.tokens.get(s.emitter)?.name ?? "—"}`
        : is("choque-monster") && s.monster
          ? `Monstruo: ${team(s.monster)?.name}`
          : trek() && s.travellers
            ? `Viajeros: ${team(s.travellers)?.name}`
            : "",
  };
}
export function teamPanel(t) {
  const s = sc(),
    mine = t.isMine(),
    b = [];
  if (is("revolucion") && mine) b.push({ k: "secret", label: t.system.secret ? "Cambiar la pieza anotada" : "Anotar pieza secreta" });
  if (is("entrega") && mine && s.papers) b.push({ k: "paper", label: "Mirar mi resguardo" });
  const n = ["salvamento", "carroneros", "zombis"].includes(P.race().scenario)
    ? t.vehicles.filter((v) => v.system.status !== "siniestro").reduce((x, v) => x + v.system.cargo, 0)
    : 0;
  return { scx: b, cargo: n };
}
export async function teamAction(t, k) {
  if (!t?.isMine()) return;
  if (k === "secret") return pickSecret(t);
  if (k === "paper") ui.notifications.info(`Tienes el resguardo de ${team(sc().papers?.[t.id])?.name}.`);
}
