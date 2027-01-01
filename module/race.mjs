/** Dirección de carrera: rondas, fases de marcha, pole, turnos, votos y herramientas de pista. */
import { ID, GEARS, esc, setting, CATALOG as C, SURFACES, PROPS, PERK, itemData, icon } from "./config.mjs";
import * as G from "./geometry.mjs";
import { eligible, nextTurn, clockwise } from "./rules.mjs";
import { SCENARIOS, RANDOM } from "./data/scenarios.mjs";
import { upActor, upItem, asGM } from "./socket.mjs";
import { d6, rolling, notice, choose, confirm, docOf, post, patch, registerCard, shell, btn } from "./chat.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import { postAttack, mustAsk } from "./attack.mjs";
import { auto, brain } from "./machine.mjs";
import { TurnBar } from "./turnbar.mjs";
import { ManeuverApp } from "./maneuver.mjs";
import * as S from "./scenario.mjs";
import * as T from "./track.mjs";
import { DesignApp } from "./design.mjs";
import { LEVELS, AI_SPONSORS } from "./plan.mjs";
import { Panel, once } from "./ui.mjs";
import { sidePole } from "./scenario-rules.mjs";
import { t as tr } from "./i18n.mjs";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const EMPTY = {
  round: 0,
  phase: 0,
  order: [],
  grid: [],
  pole: "",
  turn: "",
  active: "",
  activated: [],
  passed: [],
  due: false,
  since: 0,
  scenario: "carrera-mortal",
  hold: false,
  prize: 0,
  act: 0,
  step: 1,
  beast: null,
  winner: null,
  sc: {},
};
/** Fuera de carrera, conservando a los apuntados, el orden y el escenario. */
export const idle = () => ({ ...EMPTY, order: P.race().order, grid: P.race().grid ?? [], scenario: P.race().scenario });
export const save = (data) => asGM("race", { data });
const team = (id) => game.actors.get(id);
const scenario = () => SCENARIOS.find((s) => s.id === P.race().scenario);
/** Vehículos que cuentan: si hay lienzo, los que tienen ficha en la escena. */
export const inPlay = () => {
  const list = canvas.ready ? V.vehicleTokens().map((t) => t.actor) : game.actors.filter((a) => a.type === "vehicle");
  return [...new Map(list.map((a) => [a.id, a])).values()].map((a) => ({
    id: a.id,
    team: a.system.teamId,
    gear: a.system.gear.value,
    active: a.running,
    a,
  }));
};
const clearScope = (a, ...scopes) =>
  Object.fromEntries(
    scopes.flatMap((s) =>
      Object.keys(a.system.used?.[s] ?? {}).map((k) => [`system.used.${s}.${k}`, typeof a.system.used[s][k] === "number" ? 0 : false]),
    ),
  );
const canSpend = (id) =>
  auto(team(id))
    ? canRevive(team(id)) && !P.race().passed.includes(id)
    : setting("votes") &&
      (!setting("autoPass") || !inPlay().some((v) => v.active)) &&
      (team(id)?.system.votes ?? 0) > 0 &&
      !P.race().passed.includes(id);

/** Han caído todos los vehículos de la carrera (y no es que estén en otra escena). */
const wiped = () => {
  const { order } = P.race(),
    ours = (a) => a?.type === "vehicle" && order.includes(a.system.teamId);
  return (
    game.actors.some((a) => ours(a) && a.system.status !== "activo") &&
    !game.scenes.some((s) => s.tokens.some((t) => ours(t.actor) && t.actor.running))
  );
};
/** ¿Puede volver a tener vehículos en juego, ahora o en las próximas rondas? (pp. 88-90) */
const canReturn = (t) =>
  S.FREE_RETURN.includes(P.race().scenario) ||
  (setting("votes") &&
    !t?.system.revealed &&
    !(scenario()?.noRespawn && !t?.sponsorHas("inexorable")) &&
    t?.vehicles.some((v) => v.system.status === "siniestro" || (v.system.status === "fuera" && t.sponsorHas("inexorable"))));
/** ¿Le compensa a una escudería automática gastar votos en volver a la carrera? */
const canRevive = (t) =>
  setting("votes") &&
  !t.system.revealed &&
  !(scenario()?.noRespawn && !t.sponsorHas("inexorable")) &&
  t.system.votes >= S.voteActions().reaparicion[1] &&
  !inPlay().some((v) => v.team === t.id && v.active) &&
  t.vehicles.some((v) => v.system.status === "siniestro");

/* ───── Control de turnos ───── */
const driving = () => game.users.activeGM?.id === game.user.id;
/** Tarjetas del chat que alguien tiene que resolver. must: la carrera espera por ellas; ready: ya se puede contestar. */
const CARDS = {
  ataque: (s) => s.stage === "evade" && !s.noEvade && mustAsk(docOf(s.tgt)?.actor ?? {}) && { who: s.tgt, must: true, label: tr("gaslands.UI.Evasion2") },
  colision: (s) => !s.done && docOf(s.a) && docOf(s.b) && (!s.ra || !s.rb) && { who: s.ra ? s.b : s.a, must: true, label: tr("gaslands.UI.Colision") },
  siniestro: (s) => s.step < 3 && { who: s.t, must: true, ready: s.step === 1 ? !s.self : !!s.wait, late: true, label: "siniestro" },
  control: (s) => {
    if (s.step >= 4) return null;
    const a = docOf(s.t)?.actor,
      left = (s.step === 3 || (s.rig && s.flip && !s.crunch && s.step === 2)) && P.leftOf(a?.team);
    return { who: left ? left.uuid : s.t, on: s.t, must: true, late: true, label: tr("gaslands.UI.PerdidaDeControl2") };
  },
  fuera: (s) => !s.done && { who: s.t, must: true, label: tr("gaslands.UI.SalidaDeLaMesa") },
  sirena: (s) => !s.done && { who: s.t, must: true, label: "sirena" },
  pole: (s) => !s.done && { who: s.t, must: true, label: tr("gaslands.UI.EntregaDeLaPole") },
  lleva: (s) => !s.done && { who: s.t, must: true, label: tr("gaslands.UI.PortadorDeLaBandera") },
  sigue: (s) => !s.done && { who: s.t },
  esfuma: (s) => !s.done && { who: s.t },
  contra: (s) => !s.done && { who: s.t },
  unete: (s) => !s.done && { who: s.t },
  pausa: (s) => ({ who: s.t }),
};
export function cards() {
  const r = P.race();
  if (!r.round) return [];
  const L = [];
  for (const m of game.messages) {
    const f = m.flags?.[ID];
    if (!CARDS[f?.type] || (m.timestamp ?? Infinity) <= r.since) continue;
    const c = CARDS[f.type](f.state),
      who = c && docOf(c.who),
      on = c && docOf(c.on ?? c.who);
    if (!who || !on || (f.type !== "siniestro" && on.actor?.type === "vehicle" && !on.actor.alive)) continue;
    L.push({ ready: true, ...c, m, type: f.type, s: f.state, who, name: on.name });
  }
  // un vuelco o un siniestro esperan a que se cierre el choque que los interrumpe
  const crash = L.some((c) => c.must && !c.late);
  return L.map((c) => ({ ...c, ready: c.ready && !(c.late && crash) })).sort((a, b) => !!a.late - !!b.late);
}
export const pending = () => cards().filter((c) => c.must || (auto(c.who) && c.type !== "pausa" && c.type !== "contra"));
/** Por qué no se puede activar ahora ese vehículo, o "" si se puede (p. 20). */
export function blocked(a, { free = false } = {}) {
  const r = P.race();
  if (!r.round || r.winner) return "";
  if (auto(a)) return tr("gaslands.UI.ANameLoConduceLaMaquina", { name: a.name });
  if (r.active === a.id) return "";
  if (r.active) return tr("gaslands.UI.PTodaviaNoHaTerminadoSu", { p: game.actors.get(r.active)?.name ?? tr("gaslands.UI.OtroVehiculo") });
  const p = pending();
  if (p.length) return tr("gaslands.UI.FaltaResolverEnElChatP", { p: p.map((c) => tr("gaslands.UI.PDeName", { p: c.label ?? tr("gaslands.UI.Decision"), name: c.name })).join(", ") });
  if (free || r.beast?.id === a.id) return "";
  if (r.turn && r.turn !== a.system.teamId) return tr("gaslands.UI.LeTocaAP", { p: team(r.turn)?.name ?? tr("gaslands.UI.OtraEscuderia") });
  if (r.activated.includes(a.id)) return tr("gaslands.UI.NameYaSeHaActivadoEn", { name: a.name });
  if (a.system.gear.value < r.phase) return tr("gaslands.UI.NameVaEnValueYEsta", { name: a.name, value: GEARS[a.system.gear.value], phase: GEARS[r.phase] });
  return "";
}
/** El director puede saltarse el orden, pero solo a sabiendas. */
async function override(why) {
  if (!why) return true;
  if (game.user.isGM) return !!(await confirm(tr("gaslands.UI.FueraDeOrden"), tr("gaslands.UI.WhySeguirDeTodosModos", { why: esc(why) })));
  ui.notifications.warn(why);
  return false;
}
export const allowed = (a, o) => override(blocked(a, o));
const live = () => !!P.race().round && !P.race().winner;
export async function mayAttack(a) {
  if (!live()) return true;
  return override(
    !P.isActive(a) ? tr("gaslands.UI.NameNoSeEstaActivando", { name: a.name }) : P.used(a, "moved") ? "" : tr("gaslands.UI.NameTieneQueMoverseAntesDe", { name: a.name }),
  );
}
/** Fin de activación pedido por una persona. Devuelve true si se ha cerrado. */
export async function finishTurn(doc) {
  const a = doc.actor;
  if (live()) {
    if (!P.isActive(a)) return (ui.notifications.warn(tr("gaslands.UI.NameNoSeEstaActivando", { name: a.name })), false);
    if (a.running && !P.used(a, "moved") && !(await override(tr("gaslands.UI.NameTodaviaNoSeHaMovido", { name: a.name })))) return false;
  }
  await endActivation(doc);
  return true;
}
/** El director da por resueltas las tarjetas que bloquean la carrera. */
export async function skipPending() {
  await save({ since: Math.max(P.race().since, ...game.messages.map((m) => m.timestamp ?? 0)) });
  await flow();
}
/** Todo lo que hace avanzar la carrera pasa por aquí, de uno en uno y solo en el cliente del director activo. */
let busy = false,
  again = false,
  halt = false;
export const halted = () => halt || !live();
export async function flow() {
  if (!driving() || halt) return;
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  try {
    do again = false;
    while ((await next()) || again);
  } finally {
    busy = false;
    TurnBar.refresh();
  }
}
/** Interrumpe la jugada automática en curso para hacer algo sin interferencias. */
export async function exclusive(fn) {
  halt = true;
  while (busy) await new Promise((ok) => setTimeout(ok, 40));
  busy = true;
  halt = false;
  try {
    return await fn();
  } finally {
    busy = false;
    flow();
  }
}
/** Un paso de la carrera. Devuelve true si ha cambiado algo. */
async function next() {
  while (rolling()) await new Promise((ok) => setTimeout(ok, 100));
  if (halted() || !canvas.ready || P.race().sc?.waiting) return false;
  const empty = !inPlay().some((v) => v.active && team(v.team));
  if (empty && !wiped()) return false; // se está mirando otra escena
  if (await brain.answer()) return true;
  if (pending().length) return false;
  if (empty && !P.race().order.some((id) => canReturn(team(id)))) {
    if (!(await S.check("fin"))) await S.finish([], tr("gaslands.UI.NoQuedaNingunVehiculoEnJuego"));
    return false;
  }
  const r = P.race(),
    a = r.active && game.actors.get(r.active);
  if (r.active) {
    const doc = a && P.tokenFor(a);
    if (a && doc && auto(a)) await brain.play(doc, { free: !!a.system.used?.act?.free });
    else if (a?.running && doc)
      return false; // lo está moviendo una persona
    else if (doc) await endActivation(doc);
    else if (a) await closeActivation({ actor: a });
    else await save({ active: "", due: true });
    return P.race().active !== r.active;
  }
  if (r.due) {
    await advance();
    return true;
  }
  const t = team(r.turn),
    L = eligible(r, inPlay(), r.turn);
  if (t && auto(t)) {
    if (L.length) await brain.turn(t, L);
    else {
      if (canSpend(t.id)) await brain.revive(t);
      if (eligible(P.race(), inPlay(), t.id).length) return true;
      await save({ passed: [...new Set([...r.passed, t.id])] });
      await advance();
    }
    return true;
  }
  if (L.length || canSpend(r.turn)) return false;
  await advance();
  return true;
}

/* ───── Activación ───── */
export async function startActivation(doc, { free = false } = {}) {
  const a = doc.actor,
    s = a.system,
    r = P.race();
  if (r.active === a.id && s.used?.act?.started) return;
  await save({ active: a.id, act: (r.act ?? 0) + 1, step: 1 });
  const u = {
    ...clearScope(a, "act"),
    "system.used.act.started": true,
    "system.used.act.free": free,
    "system.lapida": false,
    "system.zigzag": false,
    "system.stare": false,
  };
  if (!s.used?.grav) u["system.weightMod"] = 0;
  await upActor(a, u);
  for (const d of V.surfaces().filter((d) => d.flags.hell === doc.id)) await asGM("removeDrawing", { uuid: d.uuid });
  if (a.has("conduccion-furiosa")) await P.addHazards(a, 1, { why: tr("gaslands.UI.ConduccionFuriosa") });
  if (s.crew <= 0 && s.gear.value > 1) await P.setGear(a, s.gear.value - 1); // p. 82
  if (s.onFire) await P.damage(doc, 1); // p. 81
  if (s.used?.act && P.used(a, "six") && s.hazards.value < 6) await upActor(a, { "system.used.act.six": false });
  if (a.running) await S.onStart(doc);
}
export async function endActivation(doc) {
  const a = doc.actor,
    r = P.race(),
    s = a.system,
    t = a.team,
    freeAct = !!s.used?.act?.free;
  await P.setStep(3);
  if (a.running) {
    await P.turrets(doc, "control");
    if (a.sponsorHas("fiesta-a-tope")) {
      const foes = V.within(doc, "medio", (x) => V.enemyOf(x, a)),
        sum = foes.reduce((n, x) => n + x.actor.system.hazards.value, 0),
        n = foes.filter((x) => x.actor.system.hazards.value > 0).length;
      if (n && s.hazards.value > sum) await P.addVotes(t, n, tr("gaslands.UI.FiestaATope"));
    }
    if (a.sponsorHas("sirena")) await siren(doc);
    if (a.sponsorHas("vivir-al-limite") && s.hazards.value > s.hull.value) await P.addVotes(t, 1, tr("gaslands.UI.VivirAlLimite"));
  }
  const lost = s.hazards.value >= a.controlLimit;
  await P.controlStep(doc);
  if (a.sponsorHas("fanfarronear") && !lost && P.used(a, "style")) {
    await upActor(a, { "system.swagger": true });
  }
  if (a.sponsorHas("fanfarronear")) {
    const own = inPlay().filter((v) => v.team === t?.id && v.active);
    if (own.length && own.every((v) => v.a.system.swagger)) {
      for (const v of own) await upActor(v.a, { "system.swagger": false });
      await P.addVotes(t, own.length, "Fanfarronear");
    }
  }
  if (a.sponsorHas("dinamo") && r.phase >= 4 && a.alive) {
    const L = a.items.filter(
      (i) => i.system.ammo?.max && (i.system.traits?.includes("electrico") || ["motor-nuclear", "teleportador"].includes(i.system.slug)),
    );
    if (L.length) {
      const i =
        L.length === 1
          ? L[0]
          : a.items.get(
              await choose(
                tr("gaslands.UI.DinamoRecargaUnArmaElectrica"),
                L.map((i) => ({ value: i.id, label: i.name })),
              ),
            );
      if (i) await upItem(i, { "system.ammo.value": i.system.ammo.value + 1 });
    }
  }
  const u = { ...clearScope(a, "act"), "system.jammed": false, "system.used.grav": Math.max(0, (s.used?.grav ?? 0) - 2) };
  if (s.used?.grav) u["system.weightMod"] = 0;
  if (s.glued) {
    u["system.glued"] = !s.used?.glueOld;
    u["system.used.glueOld"] = !s.used?.glueOld;
  }
  await upActor(a, u);
  // Esfumarse (p. 66): quien evadió una embestida trasera se activa gratis cuando termina el vehículo activo
  for (const t of V.vehicleTokens())
    if (t.id !== doc.id && t.actor.system.used?.vanish) {
      await upActor(t.actor, { "system.used.vanish": false });
      await post("esfuma", { t: t.uuid }, { actor: t.actor });
    }
  await S.onEnd(doc);
  if (!r.round) return save({ active: "" });
  // una activación gratuita no cuenta como la de la fase
  await save(
    freeAct
      ? { active: "" }
      : { active: "", activated: [...new Set([...P.race().activated, a.id])], due: !r.turn || r.turn === a.system.teamId },
  );
  await flow();
}
/** El vehículo sale de la mesa por el borde de salida: su activación acaba sin paso de ataque ni de control. */
export async function closeActivation(doc) {
  const r = P.race(),
    a = doc.actor;
  await upActor(a, clearScope(a, "act"));
  if (!r.round || r.winner || r.sc?.waiting) return save({ active: "" });
  await save({ active: "", activated: [...new Set([...r.activated, a.id])], due: true });
  await flow();
}
registerCard("esfuma", {
  render: (s) =>
    shell(
      tr("gaslands.UI.PSeEsfuma", { p: docOf(s.t)?.name ?? s.name ?? tr("gaslands.UI.Vehiculo") }),
      s.done
        ? `<p>${tr("gaslands.UI.ActivacionGratuitaEnCurso")}</p>`
        : `<p>${tr("gaslands.UI.EvadioUnaEmbestidaPorDetrasPuede")}</p>${btn("go", tr("gaslands.UI.ActivacionGratuita"), { who: docOf(s.t)?.actor?.uuid, ic: "steering-wheel" })}`,
      { ic: "wingfoot", sub: tr("gaslands.UI.EsfumarseP66"), color: docOf(s.t)?.actor?.team?.system.color },
    ),
  actions: {
    go: async (m, s) => {
      s.done = true;
      await patch(m, s);
      await ManeuverApp.open(docOf(s.t), { free: true });
    },
    lista: async (m, s) => {
      s.done = true;
      await patch(m, s);
    },
  },
});
async function siren(doc) {
  const a = doc.actor,
    any = a.has("sirena-mejorada"),
    L = V.vehicleTokens().filter((t) => (any ? V.enemyOf(t.actor, a) : t.actor.id === a.team?.system.bandit));
  for (const t of L) {
    const p = V.poseOf(t),
      { w, l } = V.sizeOf(t),
      c = G.move([p.x, p.y], p.a + 180, l / 2),
      arc = G.toWorld(
        [
          [0, -w / 2 - 15],
          [5000, -w / 2 - 15],
          [5000, w / 2 + 15],
          [0, w / 2 + 15],
        ],
        { x: c[0], y: c[1], a: p.a + 180 },
      );
    if (!G.overlap(arc, V.boxOf(doc))) continue;
    await post("sirena", { t: t.uuid, by: a.name }, { actor: a });
  }
}
/** Pasa el turno a la siguiente escudería con vehículos por activar; si no hay, acaba la fase. */
export async function advance() {
  const r = P.race(),
    n = nextTurn(r, inPlay(), r.turn || r.pole, { canSpend });
  if (n) {
    await save({ turn: n, due: false });
  } else await endPhase();
}
export async function pass() {
  const r = P.race();
  if (r.active || eligible(r, inPlay(), r.turn).length)
    return ui.notifications.warn(tr("gaslands.UI.ConVehiculosPorActivarNoSe")); // está obligado
  await save({ passed: [...new Set([...r.passed, r.turn])], due: true });
  await flow();
}
/** Fin de fase: efectos, pole y siguiente fase (pp. 19-20). */
export async function endPhase() {
  let r = P.race();
  const V0 = inPlay();
  for (const v of V0) {
    const u = clearScope(v.a, "phase");
    if (v.a.system.crewPhaseLoss) u["system.crewPhaseLoss"] = 0;
    if (v.a.system.swagger) u["system.swagger"] = false;
    if (Object.keys(u).length) await upActor(v.a, u);
  }
  for (const id of r.order) {
    const t = team(id);
    if (!t?.sponsorHas("iglesia-de-la-llama")) continue;
    const on = V0.filter((v) => v.active && v.a.system.onFire),
      mine = on.filter((v) => v.team === id).length,
      foes = on.length - mine,
      all = V0.filter((v) => v.active && v.team !== id);
    if (mine && (foes > mine || (all.length && foes === all.length))) await P.addVotes(t, mine, tr("gaslands.UI.LaIglesiaDeLaLlama"));
  }
  await soulAnchor();
  const sc = scenario();
  if (await S.phaseEnd()) return;
  r = P.race();
  let pole = r.pole;
  if (sc?.pole === "fase" || sc?.pole === "bandos") {
    if (r.hold) await save({ hold: false });
    else if (sc.pole === "bandos" && r.sc?.travellers) {
      pole = sidePole(r.order, r.pole, r.sc.travellers, r.sc.lastBandit);
      if (pole !== r.sc.travellers) await S.saveSc({ lastBandit: pole });
    } else pole = clockwise(r.order, r.pole);
  }
  let phase = r.phase,
    round = r.round,
    next = null;
  const data = { pole, activated: [], passed: [], active: "", due: false };
  while (!next) {
    phase++;
    if (phase > 6) {
      phase = 1;
      round++;
      await endRound(round);
      if (sc?.rounds && round > sc.rounds && !P.race().winner) {
        if (!(await S.check("fin"))) await notice(tr("gaslands.UI.Tiempo"), tr("gaslands.UI.HanPasadoRoundsRondasWin", { rounds: sc.rounds, win: esc(sc.win) }), { ic: "stopwatch" });
      }
      await S.roundStart(round);
    }
    await S.phaseStart(phase, round);
    const st = { ...P.race(), ...data, phase };
    next = eligible(st, inPlay(), pole).length || canSpend(pole) ? pole : nextTurn(st, inPlay(), pole, { canSpend });
    if (round > r.round + 1) break;
  }
  await save({ ...data, phase, round, turn: next ?? pole });
  await notice(
    tr("gaslands.UI.FaseDePhase", { phase: GEARS[phase] }),
    `${tr("gaslands.UI.RondaRoundPole", { round })} <b>${esc(team(pole)?.name)}</b>${tr("gaslands.UI.Empieza")} <b>${esc(team(next)?.name ?? "—")}</b>.`,
    { ic: "gear-stick-pattern", color: team(next)?.system.color },
  );
}
async function soulAnchor() {
  for (const id of P.race().order) {
    if (!team(id)?.sponsorHas("ancla-de-almas")) continue;
    const L = inPlay().filter((v) => v.team === id && v.active);
    if (L.length && L.every((v) => v.a.system.ghost))
      for (const v of L) {
        await upActor(v.a, { "system.status": "fuera" });
        const t = P.tokenFor(v.a);
        if (t) await asGM("removeToken", { uuid: t.uuid });
      }
  }
}
async function endRound(n) {
  for (const v of inPlay()) {
    const u = clearScope(v.a, "round");
    if (Object.keys(u).length) await upActor(v.a, u);
  }
  for (const id of P.race().order)
    if (!inPlay().some((v) => v.team === id && v.active)) await P.addVotes(team(id), 2, tr("gaslands.UI.ComienzaLaRondaSinVehiculosActivos")); // p. 88
}
/** Vehículos que toman la salida: los que tienen ficha en la escena, también los que acabaron hechos chatarra. */
const starters = () => [
  ...new Set(
    canvas.scene.tokens
      .filter((t) => t.actor?.type === "vehicle" && t.actor.system.status !== "fuera" && !V.isTrailer(t))
      .map((t) => t.actor),
  ),
];
/** Prepara vehículos y arranca la carrera. */
export async function startRace(again = false) {
  if (!game.user.isGM) return ui.notifications.warn(tr("gaslands.UI.SoloElDirectorDeJuegoPuede"));
  if (again && P.race().round && P.race().grid?.length) {
    await exclusive(() => save(idle())); // otra salida: todos vuelven a la parrilla
    if (!(await T.placeGrid())) return;
  }
  // los rivales automáticos recuperan los vehículos que salieron de la mesa en la carrera anterior
  for (const t of P.race()
    .order.map(team)
    .filter((t) => t && auto(t))) {
    const L = t.vehicles.filter((v) => !v.alive && !P.tokenFor(v));
    for (const v of L) await upActor(v, { "system.status": "activo", "system.gates": 0 });
    if (L.length) await brain.deploy(t);
  }
  const ids = [
    ...new Set(
      starters()
        .map((a) => a.system.teamId)
        .filter((id) => team(id)),
    ),
  ];
  if (!ids.length) return ui.notifications.warn(tr("gaslands.UI.ColocaEnLaEscenaVehiculosAsignados"));
  if (!canvas.scene.active) await canvas.scene.activate(); // los jugadores pasan a ver la pista
  return exclusive(() => start(ids));
}
async function start(ids) {
  const r0 = P.race(),
    prev = r0.sc,
    old = r0.order.filter((id) => ids.includes(id)),
    order = [...old, ...ids.filter((id) => !old.includes(id))],
    pole = !r0.round && order.includes(r0.pole) ? r0.pole : order[Math.floor(foundry.dice.MersenneTwister.random() * order.length)];
  for (const a of starters()) {
    const u = {
      ...clearScope(a, "act", "phase", "round", "game"),
      "system.hull.value": a.system.hull.max,
      "system.gear.value": 1,
      "system.hazards.value": 0,
      "system.crewPhaseLoss": 0,
      "system.gates": 0,
      "system.onFire": false,
      "system.weightMod": 0,
      "system.souls": 0,
      "system.cargo": 0,
      "system.swagger": false,
      "system.zigzag": false,
      "system.stare": false,
      "system.lapida": false,
      "system.jammed": false,
      "system.glued": false,
      "system.reversed": false,
      "system.status": "activo",
    };
    if (a.has("tomar-impulso")) {
      let g;
      do [g] = await d6(1);
      while (g > a.system.gear.max);
      u["system.gear.value"] = g;
      await notice(tr("gaslands.UI.NameTomarImpulso", { name: a.name }), tr("gaslands.UI.SaleEnG", { g: GEARS[g] }), { ic: "fast-forward-button" });
    }
    if (a.system.traits.includes("sonda")) u["system.gear.value"] = 3;
    await a.update(u);
    await a.updateEmbeddedDocuments(
      "Item",
      a.items.filter((i) => i.system.ammo?.max).map((i) => ({ _id: i.id, "system.ammo.value": i.system.ammo.max })),
    );
    await a.updateEmbeddedDocuments(
      "Item",
      a.items.filter((i) => i.system.category === "autopistas" && i.system.used).map((i) => ({ _id: i.id, "system.used": false })),
    );
    await a.deleteEmbeddedDocuments(
      "Item",
      a.items.filter((i) => i.system.gift && i.flags?.[ID]?.game).map((i) => i.id),
    );
    for (const [slug, cls] of [
      ["giroscopo", "intrepido"],
      ["sensacional", "velocidad"],
    ])
      if (a.has(slug)) {
        const pool = C.PERKS.filter((p) => p.cls === cls && !a.items.some((i) => i.system.slug === p.slug)),
          p = pool[Math.floor(foundry.dice.MersenneTwister.random() * pool.length)];
        if (p) {
          await a.createEmbeddedDocuments("Item", [{ ...itemData("perk", p, { gift: true }), flags: { [ID]: { game: true } } }]);
          await notice(`${a.name}: ${PERK(slug).name}`, `${tr("gaslands.UI.Gana")} <b>${esc(p.name)}</b> ${tr("gaslands.UI.HastaElFinalDeLaPartida")}`, { ic: "circuitry" });
        }
      }
    if (a.has("vieja-herida")) {
      const [r] = await d6(1);
      if (r === 1)
        await notice(tr("gaslands.UI.NameViejaHeridaDeGuerra", { name: a.name }), tr("gaslands.UI.SaleUn1NoPuedeParticipar"), {
          ic: "bandaged",
        });
    }
  }
  for (const id of order) await team(id).update({ "system.vp": 0, "system.toys": [], "system.shifts": 0, "system.revealed": false });
  const st = {
    ...EMPTY,
    scenario: r0.scenario,
    grid: r0.grid ?? [],
    order,
    pole,
    turn: pole,
    round: 1,
    phase: 1,
    ...(await S.begin(order, prev)),
    since: Math.max(0, ...game.messages.map((m) => m.timestamp ?? 0)),
  };
  await save(st);
  if (setting("showIntro"))
    await notice(
      tr("gaslands.UI.PArrancanLosMotores", { p: scenario()?.name ?? "Carrera" }),
      `${esc(scenario()?.win ?? "")}<br>${tr("gaslands.UI.Pole2")} <b>${esc(team(st.pole).name)}</b>.`,
      { ic: "checkered-flag", color: team(st.pole).system.color },
    );
  for (const id of order) {
    const t = team(id);
    if (t.sponsorHas("guardia-cementerio"))
      await notice(
        tr("gaslands.UI.NameTurnoDeGuardiaEnEl", { name: t.name }),
        tr("gaslands.UI.MarcaComoMotoristaFantasmaATodos"),
        { ic: "ghost" },
      );
    if (t.sponsorHas("busca-y-captura"))
      await notice(tr("gaslands.UI.NameEnBuscaYCaptura", { name: t.name }), tr("gaslands.UI.SenalaATuBandidoEnLa"), { ic: "police-badge" });
  }
  await S.afterStart();
  await S.phaseStart(1, 1);
}
/* ───── Votos (p. 89) ───── */
export async function spendVotes(t, key, { free = false, pick = null } = {}) {
  const [name, base, , ic] = S.voteActions()[key] ?? C.VOTE_ACTIONS[key];
  let cost = base;
  const mine = inPlay().filter((v) => v.team === t.id && v.active),
    pickV = async (L, title) => {
      if (pick) return pick;
      if (!L.length) {
        ui.notifications.warn(tr("gaslands.UI.NoHayVehiculosValidos"));
        return null;
      }
      return L.length === 1
        ? L[0].a
        : game.actors.get(
            await choose(
              title,
              L.map((v) => ({ value: v.id, label: `${v.a.name} (${GEARS[v.gear]}, peligro ${v.a.system.hazards.value})` })),
            ),
          );
    };
  if (t.system.revealed && !free) return ui.notifications.warn(tr("gaslands.UI.TrasGastarSabotajeNoPuedeUsar"));
  let a = null,
    go = null,
    text = "",
    spot = null;
  if (S.VOTES[P.race().scenario]?.[key]) {
    const f = await S.voteAction(t, key);
    if (!f) return;
    go = async () => {
      text = await f();
    };
  }
  if (key === "reaparicion") {
    const army = S.armyCost(t);
    if (army === null) return ui.notifications.warn(tr("gaslands.UI.LosViajerosLlevan2PuntosLos"));
    if (army) cost = army;
    else if (mine.length) return ui.notifications.warn(tr("gaslands.UI.SoloSePuedeReaparecerSinVehiculos"));
    if (scenario()?.noRespawn && !t.sponsorHas("inexorable")) return ui.notifications.warn(tr("gaslands.UI.EnEsteEscenarioNoSePuede"));
    const L = t.vehicles.filter((v) => v.system.status === "siniestro" || (v.system.status === "fuera" && t.sponsorHas("inexorable")));
    a =
      L.length === 1
        ? L[0]
        : L.length
          ? game.actors.get(
              await choose(
                tr("gaslands.UI.QueVehiculoReaparece"),
                L.map((v) => ({ value: v.id, label: v.name })),
                { who: t },
              ),
            )
          : null;
    if (!a) return ui.notifications.warn(tr("gaslands.UI.NoHayVehiculosSiniestrados"));
    if (t.sponsorHas("encrucijada")) cost = 1;
    spot = await respawnSpot(a, t);
    if (!spot) return;
    if (a.has("mala-telegenia")) cost++;
    go = async () => {
      await respawn(a, t, spot);
      text = tr("gaslands.UI.NameVuelveALaCarrera", { name: a.name });
    };
  } else if (key === "ovacion") {
    a = await pickV(mine, name);
    if (!a) return;
    go = async () => {
      const [r] = await d6(1);
      text = `${a.name} elimina ${r}.`;
      await P.addHazards(a, -r, { why: tr("gaslands.UI.Ovacion") });
    };
  } else if (key === "goma") {
    a = await pickV(mine, name);
    if (!a) return;
    const v = await choose(name, [
      { value: 1, label: tr("gaslands.UI.SubirMarcha") },
      { value: -1, label: tr("gaslands.UI.BajarMarcha") },
    ]);
    if (!v) return;
    go = async () => {
      await P.setGear(a, a.system.gear.value + v);
      await P.addHazards(a, 1, { why: tr("gaslands.UI.QuemarGoma") });
      text = `${a.name} pasa a ${GEARS[a.system.gear.value]}.`;
    };
  } else if (key === "intervencion") {
    a = await pickV(
      inPlay().filter((v) => v.team !== t.id && v.active && v.a.system.hazards.value < 5),
      name,
    );
    if (!a) return;
    go = async () => {
      text = tr("gaslands.UI.NameSubeA5MarcadoresDe", { name: a.name });
      await P.addHazards(a, 5 - a.system.hazards.value, { why: tr("gaslands.UI.IntervencionEjecutiva") });
    };
  } else if (key === "recarga") {
    const L = mine.flatMap((v) =>
      v.a.items
        .filter((i) => i.system.ammo?.max && !i.system.gift)
        .map((i) => ({ value: i.uuid, label: `${v.a.name}: ${i.name} (${i.system.ammo.value})` })),
    );
    const id = L.length ? await choose(name, L) : null;
    if (!id) return;
    go = async () => {
      const i = fromUuidSync(id);
      text = tr("gaslands.UI.Name1MunicionEnName2", { name: i.actor.name, name2: i.name });
      await upItem(i, { "system.ammo.value": i.system.ammo.value + 1 });
    };
  } else if (key === "carpe") {
    const r = P.race(),
      id = await choose(name, [
        ...r.order.filter((o) => o !== r.pole).map((o) => ({ value: o, label: tr("gaslands.UI.PoleParaName", { name: team(o).name }) })),
        { value: "hold", label: tr("gaslands.UI.EvitarElProximoCambioDePole") },
      ]);
    if (!id) return;
    go = async () => {
      await save(id === "hold" ? { hold: true } : { pole: id });
      text = id === "hold" ? tr("gaslands.UI.LaPoleNoSeMoveraLa") : tr("gaslands.UI.LaPolePasaAName", { name: team(id).name });
    };
  }
  if (!free) {
    if (t.system.votes < cost) return ui.notifications.warn(tr("gaslands.UI.NameNecesitaCostVotosYTiene", { name: t.name, cost, votes: t.system.votes }));
    await upActor(t, { "system.votes": t.system.votes - cost });
  }
  await go();
  await notice(`${t.name}: ${name}`, esc(text), {
    ic,
    color: t.system.color,
    sub: free ? tr("gaslands.UI.MarcadorDeSabotaje") : `${cost} ${cost === 1 ? "voto" : "votos"}`,
  });
}
/** Punto de reaparición elegido, o null si se cancela. La chatarra que siga en la mesa vuelve a la vida donde está. */
async function respawnSpot(a, t) {
  if (canvas.scene.tokens.some((x) => x.actor?.id === a.id && !V.isTrailer(x))) return { here: true };
  const z = a.system.size,
    k = V.pxmm(),
    c = canvas.stage.pivot,
    q = S.respawnZone(a, t);
  return V.pickPose({
    start:
      q.start ??
      (auto(t)
        ? { x: (V.tableRect().x0 + V.tableRect().x1) / 2, y: (V.tableRect().y0 + V.tableRect().y1) / 2, a: 0 }
        : { x: c.x / k, y: c.y / k, a: 90 }),
    hint: q.hint,
    valid: auto(t)
      ? (p) => {
          const b = G.box(p, z.l, z.w),
            T = V.tableRect();
          return (
            q.valid(p) &&
            b.every(([x, y]) => x > T.x0 && y > T.y0 && x < T.x1 && y < T.y1) &&
            !canvas.scene.tokens.some((k) => k.actor && k.actor.system.solid !== false && G.overlap(b, V.boxOf(k)))
          );
        }
      : q.valid,
    who: t,
    draw: (p, ok) => [{ poly: G.box(p, z.l, z.w), color: ok ? "#7ab51d" : "#c4261d", alpha: 0.5 }],
  });
}
/** Reaparición (p. 90): la mitad de los PC, 1ª marcha y sin peligro. */
export async function respawn(a, t, spot = null) {
  spot ??= await respawnSpot(a, t);
  if (!spot) return false;
  const old = canvas.scene.tokens.find((x) => x.actor?.id === a.id && !V.isTrailer(x));
  await upActor(a, {
    "system.status": "activo",
    "system.hull.value": Math.max(1, Math.floor(a.system.hull.max / 2)),
    "system.hazards.value": 0,
    "system.gear.value": 1,
    "system.onFire": false,
    "system.cargo": 0,
    ...(t.sponsorHas("encrucijada") ? { "system.ghost": true } : {}),
  });
  const tk = old ?? (await V.spawnVehicle(a, spot));
  if (tk && a.hasTrailer && !V.trailerOf(tk)) await V.addTrailer(tk);
  if (tk && a.has("manifestacion-violenta")) await P.blast(tk, a.weight, tr("gaslands.UI.ManifestacionViolenta"), { fire: true });
  V.redraw(a);
  return true;
}
export async function sabotage(t) {
  if (!t.system.sabotage) return ui.notifications.warn(tr("gaslands.UI.NoQuedanMarcadoresDeSabotaje"));
  const k = await choose(tr("gaslands.UI.MarcadorDeSabotajeP160"), [
    { value: "alijo", label: tr("gaslands.UI.AlijoDeLaResistencia"), hint: tr("gaslands.UI.ElVehiculoActivoRecibeGranadasCon") },
    { value: "bomba", label: tr("gaslands.UI.ExplosivosEscondidos"), hint: tr("gaslands.UI.N4d6ConOndaExpansivaAAlcance") },
    { value: "frenos", label: tr("gaslands.UI.ArreglaTusFrenos"), hint: tr("gaslands.UI.ProvocaUnVuelcoSinTiradaJusto") },
    { value: "tele", label: tr("gaslands.UI.NoIntentenAjustarSuPantalla"), hint: tr("gaslands.UI.UnEfectoDeVotos") },
  ]);
  if (!k) return;
  await upActor(t, { "system.sabotage": t.system.sabotage - 1, "system.revealed": true });
  if (k === "tele") {
    const v = await choose(
      tr("gaslands.UI.EfectoDeVotos"),
      Object.entries(C.VOTE_ACTIONS).map(([k, x]) => ({ value: k, label: x[0] })),
    );
    if (v) return spendVotes(t, v, { free: true });
  }
  if (k === "alijo") {
    const a = game.actors.get(P.race().active);
    if (a) {
      const { WEAPON } = await import("./config.mjs");
      await a
        .createEmbeddedDocuments("Item", [{ ...itemData("weapon", WEAPON("granadas"), { gift: true }), flags: { [ID]: { game: true } } }])
        .catch(() => ui.notifications.warn(tr("gaslands.UI.PideAlDirectorQueAnadaLas")));
    }
  }
  if (k === "bomba") {
    const q = await V.pickPose({
      hint: tr("gaslands.UI.EligeElPuntoDeLaExplosion"),
      draw: (p) => [{ poly: G.circle([p.x, p.y], G.RANGE_MM.medio, 48), color: "#c4261d", alpha: 0.2 }],
    });
    if (q)
      for (const d of V.vehicleTokens())
        if (G.gap(G.circle([q.x, q.y], 0.5, 6), V.boxOf(d)) <= G.RANGE_MM.medio)
          await postAttack({
            attacker: null,
            target: d,
            label: tr("gaslands.UI.ExplosivosEscondidos"),
            groups: [{ name: tr("gaslands.UI.Explosivos"), n: 4, onda: true }],
            ic: "bright-explosion",
          });
  }
  await notice(
    `${t.name}: sabotaje`,
    { alijo: tr("gaslands.UI.AlijoDeLaResistencia2"), bomba: tr("gaslands.UI.ExplosivosEscondidos2"), frenos: tr("gaslands.UI.ArreglaTusFrenosElVuelcoSe") }[
      k
    ] ?? "",
    { ic: "megaphone", color: t.system.color },
  );
}
/** Escuderías de la mesa en el orden elegido, para preparar la carrera. */
const crewOrder = () => {
  const all = game.actors.filter((a) => a.type === "team").map((a) => a.id);
  return [...P.race().order.filter((id) => all.includes(id)), ...all.filter((id) => !P.race().order.includes(id))];
};
/** Personas que pueden llevar una escudería. */
export const drivers = (t) =>
  game.users.filter((u) => !u.isGM).map((u) => ({ id: u.id, name: u.name, sel: !auto(t) && (t.ownership?.[u.id] ?? 0) >= 3 }));
/** Entrega una escudería a una persona, al director («») o a la máquina («ai:nivel»). Los vehículos heredan el permiso. */
export async function assign(t, who) {
  const own = Object.fromEntries(game.users.filter((u) => !u.isGM).map((u) => [u.id, u.id === who ? 3 : 0]));
  await t.update({ ownership: own, "system.ai": who.startsWith("ai:") ? who.slice(3) : "" });
}
/** Elige en qué gastar los votos de la audiencia. */
export async function votesMenu(t) {
  const n = t.system.votes,
    L = Object.entries(S.voteActions())
      .map(([k, [name, cost, hint]]) => [k, [name, k === "reaparicion" && t.sponsorHas("encrucijada") ? 1 : cost, hint]])
      .filter(([k, [, cost]]) => cost <= n && (k !== "reaparicion" || !inPlay().some((v) => v.team === t.id && v.active)));
  if (!L.length) return ui.notifications.info(tr("gaslands.UI.NameTieneNPAunNo", { name: t.name, n, p: n === 1 ? tr("gaslands.UI.Voto") : tr("gaslands.UI.Votos") }));
  const k = await choose(
    tr("gaslands.UI.NameNPDeLaAudiencia", { name: t.name, n, p: n === 1 ? tr("gaslands.UI.Voto") : tr("gaslands.UI.Votos") }),
    L.map(([value, [name, cost, hint]]) => ({ value, label: `${name} (${cost})`, hint })),
  );
  if (k) await spendVotes(t, k);
}

/** Pide los datos de un rival automático y lo pone en la pista. */
async function rivalDialog() {
  const opt = (L) => L.map(([v, n, on]) => `<option value="${v}" ${on ? "selected" : ""}>${esc(n)}</option>`).join(""),
    r = await foundry.applications.api.DialogV2.wait({
      classes: ["gaslands", "gdialog"],
      window: { title: tr("gaslands.UI.AnadirRivalAutomatico") },
      rejectClose: false,
      position: { width: 460 },
      content: `<div class="form-group"><label>${tr("gaslands.UI.Dificultad")}</label><select name="level">${opt(Object.entries(LEVELS).map(([k, l]) => [k, l.name, k === "normal"]))}</select></div><div class="form-group"><label>${tr("gaslands.UI.Bidones2")}</label><input type="number" name="cans" value="50" min="10" max="200"></div><div class="form-group"><label>${tr("gaslands.UI.Patrocinador")}</label><select name="sponsor"><option value="azar">${tr("gaslands.UI.AlAzar")}</option><option value="">${tr("gaslands.UI.SinPatrocinador")}</option>${opt(C.SPONSORS.filter((s) => AI_SPONSORS.includes(s.slug)).map((s) => [s.slug, s.name]))}</select></div><p>${tr("gaslands.UI.CompraVehiculosYEquipoDelManual")}</p>`,
      buttons: [
        {
          action: "ok",
          label: tr("gaslands.UI.AnadirALaPista"),
          default: true,
          callback: (e, b) => ({
            level: b.form.elements.level.value,
            budget: Math.max(10, Math.min(200, Number(b.form.elements.cans.value) || 50)),
            sponsor: b.form.elements.sponsor.value === "azar" ? null : b.form.elements.sponsor.value,
          }),
        },
      ],
    });
  if (!r?.level) return;
  const t = await brain.addRival(r);
  await T.enter(
    t.vehicles.map((v) => v.id),
    true,
  );
  if (P.race().round && !P.race().winner) await save({ order: [...P.race().order, t.id] });
  await flow();
}
export class RaceApp extends Panel(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS = {
    id: "gas-race",
    classes: ["gaslands", "gpanel", "grace"],
    tag: "div",
    window: { title: "gaslands.UI.GaslandsTvDireccionDeCarrera", icon: "fa-solid fa-flag-checkered", resizable: true },
    position: { width: 480, height: 760 },
    actions: {
      start: once(async () => {
        if (
          !P.race().round ||
          (await confirm(tr("gaslands.UI.ReiniciarLaCarrera"), tr("gaslands.UI.SeRestauranPcMunicionMarchaY")))
        )
          await startRace(true);
      }),
      newRace: once(() => exclusive(() => save(idle()))),
      stop: once(async () => {
        if (await confirm(tr("gaslands.UI.TerminarLaCarrera"), tr("gaslands.UI.SeDetieneElControlDeRondas"))) await exclusive(() => save(idle()));
      }),
      pass: once(() => pass()),
      endPhase: once(async () => {
        if (await confirm(tr("gaslands.UI.TerminarLaFase"), tr("gaslands.UI.PasarYaALaSiguienteFase"))) await exclusive(endPhase);
      }),
      pole: async (e, t) => save({ pole: t.dataset.id }),
      turn: async (e, t) => exclusive(() => save({ turn: t.dataset.id, active: "", due: false })),
      rival: once(() => rivalDialog()),
      up: async (e, t) => {
        const o = P.race().round ? [...P.race().order] : crewOrder(),
          i = o.indexOf(t.dataset.id);
        if (i > 0) [o[i - 1], o[i]] = [o[i], o[i - 1]];
        await save({ order: o });
      },
      votes: once((e, t) => votesMenu(team(t.dataset.id))),
      addVote: async (e, t) => {
        const a = team(t.dataset.id);
        if (a.isMine()) await upActor(a, { "system.votes": Math.max(0, a.system.votes + Number(t.dataset.v)) });
      },
      vehicle: (e, t) => {
        const a = game.actors.get(t.dataset.id),
          k = P.tokenFor(a);
        if (k) {
          k.object?.control?.({ releaseOthers: true });
          canvas.animatePan({ x: k.object.center.x, y: k.object.center.y, duration: 300 });
        }
      },
      sheet: (e, t) => {
        game.actors.get(t.dataset.id)?.sheet.render({ force: true });
      },
      move: once((e, t) => {
        const k = P.tokenFor(game.actors.get(t.dataset.id));
        if (k) ManeuverApp.open(k);
      }),
      gtab: function (e, t) {
        this.tab = t.dataset.tab;
        this.render();
      },
      track: once(() => T.createTrack()),
      design: () => DesignApp.open(),
      map: () => T.changeMap(),
      fit: once(() => T.fitTable()),
      gate: once(() => T.placeGate()),
      line: once((e, t) => T.lineAction[t.dataset.k](t.dataset.id)),
      prop: (e, t) => T.placeProp(t.dataset.kind),
      surface: (e, t) => T.placeSurface(t.dataset.kind),
      enter: once((e, t) => T.enter([t.dataset.id], t.dataset.on !== "1")),
      crew: once((e, t) => {
        const L = team(t.dataset.id).vehicles;
        return T.enter(
          L.map((v) => v.id),
          !L.every((v) => P.race().grid?.includes(v.id)),
        );
      }),
      ahead: once((e, t) => T.advance(t.dataset.id)),
      drawPole: once(() => T.drawPole()),
      grid: once(() => T.placeGrid()),
      newTeam: once(async () => {
        const t = await Actor.implementation.create({ name: tr("gaslands.UI.EscuderiaNueva"), type: "team" });
        t?.sheet.render({ force: true });
      }),
      prize: once(() => S.nextPrize()),
      prepare: once(async () => {
        if (await confirm(tr("gaslands.UI.PrepararLaMesa"), tr("gaslands.UI.SeColocaranSobreLaEscenaLos")))
          await S.prepare();
      }),
      scx: async (e, t) => S.teamAction(team(t.dataset.id), t.dataset.k),
      addVP: async (e, t) => {
        const a = team(t.dataset.id);
        if (game.user.isGM) {
          await upActor(a, { "system.vp": Math.max(0, a.system.vp + Number(t.dataset.v)) });
          await S.check();
        }
      },
      random: once(async function (e, t) {
        const L = RANDOM[t.dataset.group],
          [r] = await d6(1),
          id = L.find(([a, b]) => r >= a && r <= b)[2];
        await save({ scenario: id, ...(P.race().round ? {} : { sc: {}, winner: null }) });
        await notice(tr("gaslands.UI.EscenarioAlAzar"), `${r}: <b>${esc(SCENARIOS.find((s) => s.id === id).name)}</b>`, { ic: "card-random" });
      }),
      ranges: () => {
        const t = canvas.tokens.controlled[0];
        t ? V.toggleRanges(t.document) : V.hideRanges();
      },
    },
  };
  static PARTS = { body: { template: `systems/${ID}/templates/race.hbs`, scrollable: [""] } };
  static toggle() {
    const a = foundry.applications.instances.get("gas-race");
    return a ? a.close() : new RaceApp().render({ force: true });
  }
  static refresh = foundry.utils.debounce(() => foundry.applications.instances.get("gas-race")?.render(), 80);
  tab = "carrera";
  async _prepareContext() {
    const r = P.race(),
      V0 = canvas.ready ? inPlay() : [],
      pre = !r.round,
      order = pre ? crewOrder() : r.order,
      slots = pre ? T.entries() : [],
      cols = new Set(slots.map((e) => e.team)).size,
      track = pre || this.tab === "pista" ? T.linePanel() : [],
      sc = scenario(),
      wrecks = game.actors.filter((a) => a.type === "vehicle" && a.system.status === "siniestro");
    return {
      r,
      tab: this.tab,
      pre,
      track,
      scene: canvas.ready ? canvas.scene.name : null,
      table: canvas.ready ? T.tableSize() : null,
      slots: slots.map((e, i) => ({
        name: e.a.name,
        img: e.a.topImg,
        color: e.a.team.system.color,
        row: Math.floor(i / cols) + 1,
        here: !!P.tokenFor(e.a),
      })),
      cols,
      poleName: team(r.pole)?.name,
      ready: slots.length > 0 && slots.every((e) => P.tokenFor(e.a)),
      grouped: r.scenario.startsWith("carrera"),
      gm: game.user.isGM,
      phases: [1, 2, 3, 4, 5, 6].map((n) => ({ n, now: n === r.phase, past: n < r.phase })),
      sc,
      scenarios: Object.entries(SCENARIOS.reduce((o, s) => ((o[s.group] ??= []).push({ ...s, sel: s.id === r.scenario }), o), {})).map(
        ([group, list]) => ({ group, list }),
      ),
      votesOn: setting("votes"),
      groups: Object.keys(RANDOM),
      prize: r.scenario === "directo" ? (C.PRIZES.find((p) => p[0] === r.prize)?.[1] ?? tr("gaslands.UI.SinPremioEnJuego")) : null,
      turn: team(r.turn)?.name,
      canPass: !!r.round && (game.user.isGM || team(r.turn)?.isMine()),
      stuck: !!r.round && !r.active && !auto(team(r.turn)) && !eligible(r, V0, r.turn).length,
      ...S.panel(),
      setup: !!sc,
      teams: order
        .map((id) => team(id))
        .filter(Boolean)
        .map((t) => ({
          id: t.id,
          name: t.name,
          color: t.system.color,
          votes: t.system.votes,
          vp: t.system.vp,
          ...S.teamPanel(t),
          pole: r.pole === t.id,
          now: r.turn === t.id && !!r.round,
          mine: t.isMine() && !auto(t),
          sponsor: t.sponsor?.name,
          drivers: drivers(t),
          canEnter: t.isMine(),
          all: pre && t.vehicles.length > 0 && t.vehicles.every((v) => r.grid?.includes(v.id)),
          garage: pre
            ? [...t.vehicles]
                .sort((a, b) => ((r.grid?.indexOf(a.id) ?? -1) + 1 || 99) - ((r.grid?.indexOf(b.id) ?? -1) + 1 || 99))
                .map((a, i) => ({
                  id: a.id,
                  name: a.name,
                  img: a.topImg,
                  cat: a.build.total,
                  on: !!r.grid?.includes(a.id),
                  up: i > 0 && !!r.grid?.includes(a.id),
                }))
            : [],
          canVote: t.isMine() && !auto(t) && r.turn === t.id && !r.active && t.system.votes > 0,
          levels: Object.entries(LEVELS).map(([id, l]) => ({ id, name: l.name, sel: auto(t) === id })),
          level: LEVELS[auto(t)]?.name,
          vehicles: [
            ...V0.filter((v) => v.team === t.id).map((v) => v.a),
            ...wrecks.filter((a) => a.system.teamId === t.id && !V0.some((v) => v.id === a.id)),
          ].map((a) => ({
            id: a.id,
            name: a.name,
            img: a.topImg,
            gear: GEARS[a.system.gear.value],
            hz: a.system.hazards.value,
            danger: a.system.hazards.value >= a.controlLimit - 1,
            hull: a.system.hull.value,
            max: a.system.hull.max,
            gates: a.system.gates,
            cargo: a.system.cargo,
            fire: a.system.onFire,
            dead: a.system.status !== "activo",
            done: r.activated.includes(a.id),
            active: r.active === a.id,
            can: !!r.round && !r.active && r.turn === t.id && a.alive && a.system.gear.value >= r.phase && !r.activated.includes(a.id),
          })),
        })),
      props: Object.entries(PROPS)
        .filter(([k]) => k !== "centinela" && k !== "meta")
        .map(([kind, [name, img]]) => ({ kind, name, img: `systems/${ID}/assets/tokens/${img}.webp` })),
      surfaces: ["pavimento", "accidentada", "traicionera", "rampa", "toxica"].map((kind) => ({ kind, ...SURFACES[kind] })),
    };
  }
  _onRender(c, o) {
    super._onRender?.(c, o);
    for (const e of this.element.querySelectorAll("[data-ai]")) e.addEventListener("change", () => assign(team(e.dataset.ai), e.value));
    for (const e of this.element.querySelectorAll("[data-loop]"))
      e.addEventListener("change", () => T.lineAction.loop(e.dataset.loop, e.value));
    this.element
      .querySelector("[name=scenario]")
      ?.addEventListener("change", (e) => save({ scenario: e.target.value, ...(P.race().round ? {} : { sc: {}, winner: null }) }));
  }
}
