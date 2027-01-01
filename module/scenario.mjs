/** Automatización de los escenarios (pp. 122-175): preparación, puntos, premios, criaturas, entregas y final de partida. */
import { GEARS, esc, setting, CATALOG as C, SPECIALS, PROPS } from "./config.mjs";
import * as G from "./geometry.mjs";
import { clockwise } from "./rules.mjs";
import {
  verdict,
  prizeMet,
  SIDES,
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
import { d6, notice, choose, docOf, post, patch, registerCard, shell, btn } from "./chat.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import * as R from "./race.mjs";
import { postAttack, spawnProp, AttackApp } from "./attack.mjs";
import { postCollision } from "./collision.mjs";
import { ManeuverApp } from "./maneuver.mjs";
import { t as trI18n, registraDatos } from "./i18n.mjs";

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
      `<p>${trI18n("gaslands.UI.WhyLleva", { why: esc(s.why) })} <b>${s.total}</b>.</p>${s.swapped ? `<p>${trI18n("gaslands.UI.LoCambiaPor1PuntoDe")}</p>` : s.resist ? btn("swap", trI18n("gaslands.UI.CambiarloPor1PuntoDeResistencia"), { who: s.t, cls: "mini" }) : ""}`,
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
/** Escenarios que devuelven gratis los vehículos al empezar cada ronda. */
export const FREE_RETURN = ["choque-monster", "comandante"];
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
      w.length === 1 ? trI18n("gaslands.UI.VictoriaDeName", { name: w[0].name }) : w.length ? trI18n("gaslands.UI.Empate") : trI18n("gaslands.UI.NoGanaNadie"),
      `<p>${w.length > 1 ? `<b>${esc(w.map((t) => t.name).join(", "))}</b>. ` : ""}${esc(s.why)}</p>${
        s.papers
          ? `<p>${trI18n("gaslands.UI.ResguardosP", { p: Object.entries(s.papers)
              .map(([a, b]) => `${trI18n("gaslands.UI.NameTieneElDe", { name: esc(team(a)?.name) })} <b>${esc(team(b)?.name)}</b>`)
              .join("; ") })}</p>`
          : ""
      }${s.out ? `<div class="gout">${s.out.map((x) => `<span>${x}</span>`).join("")}</div>` : ""}${s.loot && !s.out ? btn("loot", trI18n("gaslands.UI.RepartirElBotinTemporadaTelevisada"), { who: "gm", ic: "jerrycan" }) : ""}${s.trek && !s.healed ? btn("heal", trI18n("gaslands.UI.ViajeEternoRecuperarSiniestrados2Pc"), { who: "gm", ic: "mechanic-garage" }) : ""}`,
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
  await notice(trI18n("gaslands.UI.PremioEspecial2"), `<b>${n}</b>: ${C.PRIZES.find((p) => p[0] === n)[1]}`, { ic: "tv" });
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
    await P.addVotes(t, 1, trI18n("gaslands.UI.PremioEspecialP", { p: C.PRIZES.find((p) => p[0] === r.prize)[1] }), { force: true });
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
            hint: trI18n("gaslands.UI.NamePuntoDeReaparicionTocandoEl", { name: t.name }),
            valid: (b) => sidesTouched(b, rect(), 4).includes(side) && others.every((o) => G.gap(b, o) > mm.medio),
          }
        : {
            hint: trI18n("gaslands.UI.NamePuntoDeReaparicionAAlcance", { name: t.name }),
            valid: (b) => edgeGap(b) >= 0 && edgeGap(b) <= mm.medio && others.every((o) => G.gap(b, o) > mm.doble),
          },
    );
  }
}
async function putSpecial(key, pose) {
  const d = SPECIALS[key],
    a = await Actor.implementation.create({ ...foundry.utils.deepClone(d) }),
    z = d.system.size;
  const p =
    pose ??
    (await V.pickPose({
      start: { x: center()[0], y: center()[1], a: 90 },
      hint: trI18n("gaslands.UI.ColocaName", { name: d.name }),
      valid: (q) => G.gap(G.box(q, z.l, z.w), dot(center())) <= mm.doble,
      draw: (q, ok) => [{ poly: G.box(q, z.l, z.w), color: ok ? "#7ab51d" : "#c4261d", alpha: 0.5 }],
    }));
  if (!p) {
    await a.delete();
    throw new Error("cancelado");
  }
  await V.spawnVehicle(a, p);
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
  if (!use.length) return ui.notifications.warn(trI18n("gaslands.UI.CreaAntesLasEscuderiasYSus"));
  const order = [...r.order.filter((o) => use.includes(o)), ...use.filter((o) => !r.order.includes(o))],
    i0 = Math.floor(foundry.dice.MersenneTwister.random() * order.length),
    turn = [...order.slice(i0), ...order.slice(0, i0)],
    c = center(),
    data = { firstPole: turn[0] },
    T = (i) => team(turn[i % turn.length]);
  try {
    if (id === "entrega" || id === "autopistas-3") data.side = await askSide(trI18n("gaslands.UI.QueLateralEsElBordeDe"));
    else if (id.startsWith("autopistas"))
      data.side = await askSide(
        id === "autopistas-2a"
          ? trI18n("gaslands.UI.HaciaQueBordeDebeEscaparEl")
          : trI18n("gaslands.UI.CualEsElBordeDeLos"),
      );
    if (data.side === null) return;
    if (id === "choque-monster") {
      const m = turn[0];
      data.monster = m;
      await notice(
        trI18n("gaslands.UI.ElMonstruoEs"),
        `<b>${esc(team(m).name)}</b>. ${team(m).vehicles.every((v) => v.system.category === "monster-truck") ? trI18n("gaslands.UI.LosDemasSonLosRatones") : trI18n("gaslands.UI.SuEscuderiaSoloPuedeLlevarMonster")}`,
        { ic: "tv", color: team(m).system.color },
      );
      await spawnProp("reaparicion", { x: c[0], y: c[1], a: 90 }, { teamId: m });
      await points(turn, { skip: [m] });
      for (const [x, y] of ringPoints(c, mm.largo, 8)) await spawnProp("bandera", { x, y, a: 90 });
    }
    if (id === "carroneros") {
      const [d] = await d6(1);
      for (const [x, y] of ringPoints(c, mm.largo, d + 6)) await spawnProp("contenedor", { x, y, a: 90 });
      await notice("Contenedores", `1d6 + 6 = <b>${d + 6}</b>${trI18n("gaslands.UI.AAlcanceLargoDelCentro")}`, { ic: "swap-bag" });
    }
    if (id === "zombis") {
      const q = rect(),
        n = 11 * turn.length;
      for (const [x, y] of gridPoints({ x0: q.x0 + 30, y0: q.y0 + 30, x1: q.x1 - 30, y1: q.y1 - 30 }, n, () =>
        foundry.dice.MersenneTwister.random(),
      ))
        await spawnProp("zombi", { x, y, a: Math.floor(foundry.dice.MersenneTwister.random() * 360) });
      await notice("Horda", trI18n("gaslands.UI.NZombisRepartidosPorLaMesa", { n }), { ic: "tv" });
    }
    if (id === "caza-mayor") {
      for (let i = 0; i < turn.length; i++) {
        ui.notifications.info(trI18n("gaslands.UI.NameColocaUnaCriatura", { name: T(i).name }));
        await putSpecial("criatura");
      }
      await putSpecial("criatura", { x: c[0], y: c[1], a: 90 });
    }
    if (id === "camionsaurio") {
      const q = await V.pickPose({
        start: { x: c[0], y: c[1], a: 90 },
        fixed: true,
        hint: trI18n("gaslands.UI.NameEligeHaciaDondeMiraCamionsaurio", { name: T(0).name }),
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
          hint: trI18n("gaslands.UI.NameBanderaPDeNA", { name: T(i).name, p: i + 1, n }),
          valid: (b) => G.gap(b, dot(c)) <= mm.doble,
        });
      const shape = G.TEMPLATES.grande.poly;
      for (let i = 0; i < n; i++) {
        const q = await V.pickPose({
          start: { x: c[0], y: c[1], a: 0 },
          hint: trI18n("gaslands.UI.NameNubeToxicaPDeN", { name: T(i).name, p: i + 1, n }),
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
      await notice(trI18n("gaslands.UI.TorretasDeLaArena"), `2d6 = <b>${n}</b>.`, { ic: "walking-turret" });
      for (let i = 0; i < n; i++)
        await pickSpot("torreta", null, {
          hint: trI18n("gaslands.UI.NameTorretaPDeNSin", { name: T(i).name, p: i + 1, n }),
          valid: (b) => edgeGap(b) >= 0 && !canvas.scene.tokens.some((t) => G.touching(b, V.boxOf(t))),
        });
    }
    if (id === "autopistas-1")
      for (let i = 0; i < 2; i++)
        await pickSpot("muro", null, {
          hint: trI18n("gaslands.UI.PandillerosBarricadaPDe2Fuera", { p: i + 1 }),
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
            hint: trI18n("gaslands.UI.ViajerosPantanoPDe3", { p: i + 1 }),
            draw: (p) => [{ poly: G.toWorld(k, p), color: "#5b2f6e", alpha: 0.5 }],
          });
        if (!q) throw new Error("cancelado");
        await V.drawSurface("traicionera", G.toWorld(k, q));
      }
  } catch (e) {
    if (e.message !== "cancelado") throw e;
    ui.notifications.info(trI18n("gaslands.UI.PreparacionInterrumpidaLoYaColocadoSe"));
  }
  await R.save({ sc: data, order, winner: null });
  await notice(
    `${SCENARIOS.find((s) => s.id === id).name}: mesa preparada`,
    `${trI18n("gaslands.UI.DespliegaPrimero")} <b>${esc(T(0).name)}</b>${trI18n("gaslands.UI.QueTendraLaPole")}`,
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
    hint: trI18n("gaslands.UI.NameBanderaAAlcanceMedioDe", { name: t.name }),
    start: center(),
    valid: (b) => G.gap(b, pb) <= mm.medio && edgeGap(b) > mm.medio,
  });
  return true;
}
registerCard("ponflag", {
  render: (s) =>
    shell(
      trI18n("gaslands.UI.BanderasMovedizas"),
      s.done
        ? `<p>${trI18n("gaslands.UI.BanderaColocada")}</p>`
        : `<p><b>${esc(docOf(s.t)?.name)}</b> ${trI18n("gaslands.UI.NoTieneBanderaEnJuego")}</p>${btn("go", trI18n("gaslands.UI.ColocarBandera"), { who: s.t, ic: "flag-objective" })}`,
      { ic: "flag-objective", color: docOf(s.t)?.system.color },
    ),
  actions: {
    go: async (m, s) => {
      if (s.done) return;
      try {
        if (await placeFlag(docOf(s.t))) {
          s.done = true;
          await patch(m, s);
        } else ui.notifications.warn(trI18n("gaslands.UI.FaltaTuPuntoDeReaparicion"));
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
    if (!t0) ui.notifications.warn(trI18n("gaslands.UI.FaltaElCamionDeGuerraDe"));
    if (st.pole === d.travellers || !st.pole) st.pole = st.turn = order.find((o) => o !== d.travellers) ?? order[0];
    d.lastBandit = st.pole;
  }
  if (["entrega"].includes(id) || id.startsWith("autopistas"))
    d.side ??=
      (await askSide(
        id === "autopistas-2a"
          ? trI18n("gaslands.UI.HaciaQueBordeDebeEscaparEl2")
          : id.startsWith("autopistas-") && id !== "autopistas-3"
            ? trI18n("gaslands.UI.CualEsElBordeDeLos")
            : trI18n("gaslands.UI.QueLateralEsElBordeDe"),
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
      trI18n("gaslands.UI.NameQuienLlevaLaBandera", { name: docOf(s.t)?.name }),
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
    who: t,
    start: { x: center()[0], y: center()[1], a: 0 },
    hint: trI18n("gaslands.UI.HazClicEnLaPiezaDe"),
    valid: (p) => !!at(p),
    draw: (p) => {
      const k = at(p);
      return k ? [{ poly: V.boxOf(k), color: "#7ab51d", alpha: 0.5 }] : [{ poly: G.circle([p.x, p.y], 6), color: "#c4261d", alpha: 0.5 }];
    },
  });
  if (q) {
    await upActor(t, { "system.secret": at(q).id });
    ui.notifications.info(trI18n("gaslands.UI.PiezaAnotadaSoloTuVesCual"));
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
    trI18n("gaslands.UI.NuevoEmisor"),
    `<b>${esc(k.name)}</b>${trI18n("gaslands.UI.ElegidoPorNameQueAhoraAnota", { name: esc(t.name) })}`,
    { ic: "megaphone", color: t.system.color },
  );
}
registerCard("emisor", {
  render: (s) =>
    shell(
      trI18n("gaslands.UI.NuevoEmisor2"),
      s.done
        ? `<p>${trI18n("gaslands.UI.Revelado")}</p>`
        : `<p><b>${esc(docOf(s.t)?.name)}</b> ${trI18n("gaslands.UI.TieneLaPoleYDebeRevelar")}</p>${btn("go", trI18n("gaslands.UI.ElegirPieza"), { who: s.t, ic: "megaphone" })}`,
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
    await P.addVotes(a.team, -1, trI18n("gaslands.UI.CobardiaNameEstaLejosDeCamionsaurio", { name: a.name }));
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
    await notice(trI18n("gaslands.UI.NameGanchosMagneticos", { name: a.name }), trI18n("gaslands.UI.N1PuntoDeReciclajeLlevaCargo", { cargo: a.system.cargo }), {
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
    await addVP(a.team, 2 * n, trI18n("gaslands.UI.ApuntameUnaNameEntregaNP", { name: a.name, n, p: n === 1 ? trI18n("gaslands.UI.Bandera") : trI18n("gaslands.UI.Banderas") }));
    for (let i = 0; i < n && live(); i++) await compassFlag(a.team);
  }
  if (is("autopistas-2b") && !sc().awake && a.system.teamId === sc().travellers) {
    const t = truckTok();
    if (t && t.id !== doc.id && near(V.boxOf(t), mm.corto)) {
      await saveSc({ awake: true });
      await R.respawn(t.actor, a.team);
      await notice(trI18n("gaslands.UI.ElCamionArranca"), trI18n("gaslands.UI.NameLlegaAAlcanceCortoEl", { name: esc(a.name) }), {
        ic: "return-arrow",
        color: a.team.system.color,
      });
    }
  }
  const goal = goalSides(is("entrega") ? "entrega" : P.race().scenario, trek() || is("entrega") ? sc().side : null),
    out = goal.length ? sidesTouched(box, rect()).find((s) => goal.includes(s)) : null;
  if (out && trek() && !is("autopistas-3") && a.id === sc().truck) {
    await finish([sc().travellers], trI18n("gaslands.UI.ElCamionDeGuerraEscapa"));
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
        trI18n("gaslands.UI.NameDondeVaLaNuevaBandera", { name: t.name }),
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
      trI18n("gaslands.UI.PSangreAcida", { p: docOf(s.t)?.name ?? "Criatura" }),
      s.done
        ? `<p>${trI18n("gaslands.UI.Resuelto")}</p>`
        : `<p>${trI18n("gaslands.UI.AlFinalDeEstePasoAtaca")}</p>${btn("go", "Salpicar", { ic: "gooey-impact" })}`,
      { ic: "gooey-impact", sub: trI18n("gaslands.UI.CazaMayorP144") },
    ),
  actions: {
    go: async (m, s) => {
      if (s.done) return;
      s.done = true;
      await patch(m, s);
      const d = docOf(s.t);
      if (d)
        for (const t of V.within(d, "medio", (x) => !x.system.ghost))
          await postAttack({ attacker: d, target: t, label: trI18n("gaslands.UI.SangreAcida"), groups: [{ name: trI18n("gaslands.UI.SangreAcida"), n: 1 }], ic: "gooey-impact" });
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
    await P.addVotes(k.team, 2, trI18n("gaslands.UI.NameAbateAUnaCriatura", { name: k.name }));
    await addVP(k.team, 1, trI18n("gaslands.UI.NameSeCobraUnTrofeo", { name: k.name }));
  }
  if (is("comandante") && foe) {
    if (ranged) await P.addVotes(foe, 2, trI18n("gaslands.UI.BuuumNameSiniestradoADistancia", { name: a.name }));
    await addVP(foe, 1, `${k.name} siniestra a ${a.name}.`);
  }
  if (is("camionsaurio") && k?.system.category === "camionsaurio" && P.isActive(k)) {
    const t = team(P.race().beast?.team),
      own = a.system.teamId === t?.id;
    if (t && !(own && sc().ate === P.race().act)) {
      if (own) await saveSc({ ate: P.race().act });
      await addVP(t, 1, trI18n("gaslands.UI.CamionsaurioSeComeAName", { name: a.name }));
    }
  }
  if (trek() && a.id === sc().truck)
    await finish(
      P.teams()
        .filter((t) => t.id !== sc().travellers)
        .map((t) => t.id),
      trI18n("gaslands.UI.ElCamionDeGuerraQuedaSiniestrado"),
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
    await notice(trI18n("gaslands.UI.IntercambioDeAlbaranes"), `<b>${esc(ta.name)}</b> y <b>${esc(tb.name)}</b> ${trI18n("gaslands.UI.IntercambianSusResguardos")}`, {
      ic: "card-random",
    });
  }
  if (is("camionsaurio") && ta && smash.a && P.isActive(a) && b.system.category === "camionsaurio")
    await P.addVotes(ta, 1, trI18n("gaslands.UI.TestimonioDeValorNameEmbisteA", { name: a.name }));
  if (is("revolucion") && s.prop && ta && !s.control && P.isActive(a) && P.race().step === 1 && B.id === sc().emitter) {
    await addVP(ta, 1, trI18n("gaslands.UI.NameAlcanzaAlEmisor", { name: a.name }));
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
      await addVP(a.team, 1, trI18n("gaslands.UI.NameSeLlevaPorDelanteLa", { name: a.name, name2: team(own)?.name }));
    return;
  }
  await upActor(a, { "system.cargo": a.system.cargo + 1, "system.cargoKind": "bandera" });
  await notice(trI18n("gaslands.UI.NameRecogeUnaBandera", { name: a.name }), trI18n("gaslands.UI.LlevaCargo", { cargo: a.system.cargo }), { ic: "flag-objective", color: a.team?.system.color });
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
      trI18n("gaslands.UI.CriaturaFuriosa"),
      s.done
        ? `<p>${esc(s.done)}</p>`
        : `<p><b>${esc(docOf(s.t)?.name)}</b> ${trI18n("gaslands.UI.LeHaCausado2OMas", { p: s.L.length > 1 ? trI18n("gaslands.UI.EligeSoloUna") : "" })}</p>${s.L.map(([u, n], i) => btn("go", s.L.length > 1 ? trI18n("gaslands.UI.ActivarNP", { n, p: i + 1 }) : "Activar", { who: s.t, data: { u }, ic: "steering-wheel" })).join("")}`,
      { ic: "dinosaur-rex", color: docOf(s.t)?.system.color, sub: trI18n("gaslands.UI.FuriosoP144") },
    ),
  actions: {
    go: async (m, s, d) => {
      if (s.done) return;
      const t = docOf(d.u);
      if (!t) return;
      s.done = trI18n("gaslands.UI.ActivacionEnCurso");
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
      { value: true, label: trI18n("gaslands.UI.EncararseHaciaName", { name: f.name }) },
      { value: false, label: trI18n("gaslands.UI.NoPivotar") },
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
      ui.notifications.warn(c ? trI18n("gaslands.UI.NecesitasUnVehiculoActivoEnJuego") : trI18n("gaslands.UI.CamionsaurioNoEstaEnLaMesa"));
      return null;
    }
    if (P.race().active) {
      ui.notifications.warn(trI18n("gaslands.UI.TerminaAntesLaActivacionEnCurso"));
      return null;
    }
    return async () => {
      await rouse(c, t);
      return trI18n("gaslands.UI.CamionsaurioDespierta");
    };
  }
  const L = R.inPlay()
    .filter((v) => v.team === t.id && v.active)
    .flatMap((v) => v.a.items.filter((i) => i.system.slug === "canon-125").map((i) => ({ value: i.uuid, label: v.a.name })));
  if (!L.length) {
    ui.notifications.warn(trI18n("gaslands.UI.NoTienesTanquesConCanonDe"));
    return null;
  }
  const id = L.length === 1 ? L[0].value : await choose(trI18n("gaslands.UI.QueTanque"), L);
  if (!id) return null;
  const i = fromUuidSync(id);
  if (key === "fuego")
    return async () => {
      new AttackApp(P.tokenFor(i.actor), { only: i.id, extra: true }).render({ force: true });
      return `${i.actor.name} dispara otra vez.`;
    };
  const f = await choose(
    trI18n("gaslands.UI.NuevoEncaramiento"),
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
    return trI18n("gaslands.UI.NameCanonHaciaF", { name: i.actor.name, f: { frontal: "delante", trasero: trI18n("gaslands.UI.Atras"), izquierda: trI18n("gaslands.UI.LaIzquierda"), derecha: trI18n("gaslands.UI.LaDerecha") }[f] });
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
      hint: trI18n("gaslands.UI.ColocaElVehiculoAAlcanceCorto"),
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
      hint: trI18n("gaslands.UI.ColocaElVehiculoTocandoSuBorde", { p: L.map((x) => SIDES[x].toLowerCase()).join(" o ") }),
      valid: (q) => {
        const b = G.box(q, l, w);
        return sidesTouched(b, rect(), 6).some((x) => L.includes(x)) && free(b);
      },
    };
  }
  const g = is("carrera-mortal") && V.surfaces().find((s) => s.def.gate && s.flags.gate === a.system.gates);
  if (g)
    return {
      hint: trI18n("gaslands.UI.ColocaElVehiculoSobreLaLinea", { p: a.system.gates ? `meta volante ${a.system.gates}` : trI18n("gaslands.UI.Salida") }),
      valid: (q) => G.overlap(G.box(q, l, w), g.poly) && free(G.box(q, l, w)),
    };
  return { hint: trI18n("gaslands.UI.ColocaElVehiculoDondeIndiqueEl"), valid: () => true };
}
/** ¿Puede gastar votos en reaparecer teniendo vehículos en juego? Coste o null. */
export const armyCost = (t) =>
  is("autopistas-3") && t.id !== sc().travellers ? banditRespawn(team(sc().travellers)?.system.vp ?? 0) : undefined;
registerCard("pausa", {
  render: (s) => {
    const t = docOf(s.t),
      L = s.L.filter(([u]) => !s.back?.includes(u));
    return shell(
      trI18n("gaslands.UI.UnaPausaPublicitaria"),
      `<p><b>${esc(t?.name)}</b> ${trI18n("gaslands.UI.PuedeHacerReaparecerGratisASus")}</p>${L.length ? L.map(([u, n]) => btn("go", n, { who: s.t, data: { u }, ic: "return-arrow" })).join("") : `<p>${trI18n("gaslands.UI.TodosDeVuelta")}</p>`}`,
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
      trI18n("gaslands.UI.LaFaseEmpiezaConElCamion"),
    );
}
export async function roundStart(round) {
  if (!live()) return;
  if (is(...FREE_RETURN))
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
      trI18n("gaslands.UI.TormentaDeArena"),
      s.done
        ? `<p>${s.done}</p>`
        : `<p>${trI18n("gaslands.UI.LosPandillerosPuedenPivotar90El")}</p>${btn("go", trI18n("gaslands.UI.N90ASuIzquierda"), { who: s.t, data: { v: -90 } })}${btn("go", trI18n("gaslands.UI.N90ASuDerecha"), { who: s.t, data: { v: 90 } })}${btn("go", trI18n("gaslands.UI.DejarloComoEsta"), { who: s.t, data: { v: 0 }, cls: "mini" })}`,
      { ic: "fog", sub: trI18n("gaslands.UI.ElRescateP170") },
    ),
  actions: {
    go: async (m, s, d) => {
      if (s.done) return;
      const v = Number(d.v),
        t = truckTok();
      s.done = v ? trI18n("gaslands.UI.ElCamionPierdeElRumbo") : trI18n("gaslands.UI.ElCamionMantieneElRumbo");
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
    await notice(trI18n("gaslands.UI.FueraDeTiempo"), trI18n("gaslands.UI.HanSalidoLosVehiculosMarcadosCon"), {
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
    trI18n("gaslands.UI.NameSaleDeLaMesa", { name: a.name }),
    `${trI18n("gaslands.UI.MarcadoConUn")} <b>${e.n}</b>${trI18n("gaslands.UI.EntraraEnLaFaseDeN", { n: GEARS[e.n], gear: GEARS[e.gear] })}`,
    { ic: "checkered-flag", color: t.system.color },
  );
  if (isLead && id === "entrega" && r.pole === t.id && r.order.length > 1) {
    await R.save({ pole: clockwise(r.order, r.pole) });
    await notice(trI18n("gaslands.UI.ElLiderCedeLaPole"), `${trI18n("gaslands.UI.PasaA")} <b>${esc(team(P.race().pole).name)}</b>.`, { ic: "flag-objective" });
  }
  if (score) await addVP(t, 1, trI18n("gaslands.UI.NameCruzaElBordeDeSalida", { name: a.name }));
  if (id === "autopistas-3" && team(s.travellers)?.system.vp >= 3)
    await finish([s.travellers], trI18n("gaslands.UI.LosViajerosLleganA3Puntos"));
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
      trI18n("gaslands.UI.MesaNueva"),
      s.done
        ? `<p>${trI18n("gaslands.UI.ContinuaLaCarrera")}</p>`
        : `<p>${trI18n("gaslands.UI.NoQuedanVehiculosEnLaMesa")}</p>${btn("go", trI18n("gaslands.UI.MesaListaEntranLosVehiculos"), { who: "gm", ic: "checkered-flag" })}`,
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
  if (!entering.length) return finish([], trI18n("gaslands.UI.NoQuedaNingunVehiculoEnCarrera"));
  await R.save({
    round: r.round + 1,
    phase: 1,
    activated: [],
    passed: [],
    active: "",
    turn: r.pole,
    sc: { ...s, entering, exits: [], scored: [], lead: 0, waiting: false },
    due: false,
  });
  await phaseStart(1);
  await R.flow();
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
    }[side];
  await upActor(a, { "system.gear.value": e.gear });
  await V.spawnVehicle(a, p);
}

/* ───── Banderas a bordo ───── */
export async function dropFlag(doc) {
  const a = doc.actor,
    home = V.boxOf(doc),
    p = V.poseOf(doc),
    q = await V.pickPose({
      start: { x: p.x, y: p.y, a: 90 },
      hint: trI18n("gaslands.UI.SueltaLaBanderaAAlcanceCorto"),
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
            trI18n("gaslands.UI.AQuienLePasasLaBandera"),
            L.map((t) => ({ value: t.uuid, label: t.name })),
          );
  if (!id) return false;
  const b = docOf(id).actor;
  await upActor(doc.actor, { "system.cargo": doc.actor.system.cargo - 1 });
  await upActor(b, { "system.cargo": b.system.cargo + 1, "system.cargoKind": "bandera" });
  await notice(trI18n("gaslands.UI.PaseDeBandera"), `${esc(doc.name)} → <b>${esc(b.name)}</b>.`, { ic: "flag-objective" });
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
    sub: trI18n("gaslands.UI.MejoraEspecialP167"),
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
    if (foe && s.ori === "frontal") await loseUpgrade(me, "deflector-delantero", trI18n("gaslands.UI.ColisionFrontalConUnPandillero"));
    if (n >= 2) await loseUpgrade(me, "luchadores-colgantes", trI18n("gaslands.UI.SegundaColisionEnLaMismaActivacion"));
    if (foe && side === "trasero" && oSmash && dice === 0)
      await loseUpgrade(me, "reserva-combustible", trI18n("gaslands.UI.NameEmbistePorDetrasSinLanzar", { name: o.name }));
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
  if (t >= 2) await loseUpgrade(doc, "salvaje", trI18n("gaslands.UI.DosAtaquesADistanciaSinCobertura"));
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
              .join(", ") || trI18n("gaslands.UI.Nadie"),
          why: w.why,
        }
      : null,
    note:
      is("revolucion") && s.emitter
        ? trI18n("gaslands.UI.EmisorP", { p: canvas.scene?.tokens.get(s.emitter)?.name ?? "—" })
        : is("choque-monster") && s.monster
          ? trI18n("gaslands.UI.MonstruoName", { name: team(s.monster)?.name })
          : trek() && s.travellers
            ? trI18n("gaslands.UI.ViajerosName", { name: team(s.travellers)?.name })
            : "",
  };
}
export function teamPanel(t) {
  const s = sc(),
    mine = t.isMine(),
    b = [];
  if (is("revolucion") && mine) b.push({ k: "secret", label: t.system.secret ? trI18n("gaslands.UI.CambiarLaPiezaAnotada") : trI18n("gaslands.UI.AnotarPiezaSecreta") });
  if (is("entrega") && mine && s.papers) b.push({ k: "paper", label: trI18n("gaslands.UI.MirarMiResguardo") });
  const n = ["salvamento", "carroneros", "zombis"].includes(P.race().scenario)
    ? t.vehicles.filter((v) => v.system.status !== "siniestro").reduce((x, v) => x + v.system.cargo, 0)
    : 0;
  return { scx: b, cargo: n };
}
export async function teamAction(t, k) {
  if (!t?.isMine()) return;
  if (k === "secret") return pickSecret(t);
  if (k === "paper") ui.notifications.info(trI18n("gaslands.UI.TienesElResguardoDeName", { name: team(sc().papers?.[t.id])?.name }));
}

registraDatos({ COMPASS, VOTES });
