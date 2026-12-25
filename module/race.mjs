/** Dirección de carrera: rondas, fases de marcha, pole, turnos, votos y herramientas de pista. */
import { ID, GEARS, esc, setting, CATALOG as C, SURFACES, PROPS, PERK, itemData, icon } from "./config.mjs";
import * as G from "./geometry.mjs";
import { eligible, nextTurn, clockwise } from "./rules.mjs";
import { SCENARIOS, RANDOM } from "./data/scenarios.mjs";
import { upActor, upItem, asGM } from "./socket.mjs";
import { d6, notice, choose, askNumber, confirm, docOf, post, patch, registerCard, shell, btn } from "./chat.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import { postAttack, spawnProp } from "./attack.mjs";
import { ManeuverApp } from "./maneuver.mjs";
import * as S from "./scenario.mjs";
import { sidePole } from "./scenario-rules.mjs";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const EMPTY = {
  round: 0,
  phase: 0,
  order: [],
  pole: "",
  turn: "",
  active: "",
  activated: [],
  passed: [],
  scenario: "carrera-mortal",
  hold: false,
  prize: 0,
  act: 0,
  step: 1,
  beast: null,
  winner: null,
  sc: {},
};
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
const canSpend = (id) => setting("votes") && !setting("autoPass") && (team(id)?.system.votes ?? 0) > 0 && !P.race().passed.includes(id);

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
  if (a.has("conduccion-furiosa")) await P.addHazards(a, 1, { why: "Conducción furiosa" });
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
      if (n && s.hazards.value > sum) await P.addVotes(t, n, "Fiesta a tope");
    }
    if (a.sponsorHas("sirena")) await siren(doc);
    if (a.sponsorHas("vivir-al-limite") && s.hazards.value > s.hull.value) await P.addVotes(t, 1, "Vivir al límite");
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
                "Dinamo: recarga un arma eléctrica",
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
  if (freeAct) return save({ active: "" }); // una activación gratuita no cuenta como la de la fase
  await save({ active: "", activated: [...new Set([...r.activated, a.id])] });
  if (!r.turn || r.turn === a.system.teamId) await advance();
}
/** El vehículo sale de la mesa por el borde de salida: su activación acaba sin paso de ataque ni de control. */
export async function closeActivation(doc) {
  const r = P.race(),
    a = doc.actor;
  await upActor(a, clearScope(a, "act"));
  if (!r.round || r.winner || r.sc?.waiting) return save({ active: "" });
  await save({ active: "", activated: [...new Set([...r.activated, a.id])] });
  await settle();
}
registerCard("esfuma", {
  render: (s) =>
    shell(
      `${docOf(s.t)?.name ?? "Vehículo"} se esfuma`,
      s.done
        ? "<p>Activación gratuita en curso.</p>"
        : `<p>Evadió una embestida por detrás: puede hacer una activación gratuita ahora mismo. No cuenta como la de esta fase.</p>${btn("go", "Activación gratuita", { who: docOf(s.t)?.actor?.uuid, ic: "steering-wheel" })}`,
      { ic: "wingfoot", sub: "Esfumarse (p. 66)", color: docOf(s.t)?.actor?.team?.system.color },
    ),
  actions: {
    go: async (m, s) => {
      s.done = true;
      await patch(m, s);
      await ManeuverApp.open(docOf(s.t), { free: true });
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
    await save({ turn: n });
    ping(n);
  } else await endPhase();
}
function ping(id) {
  const t = team(id);
  ui.notifications.info(`Turno de ${t?.name ?? "?"}`);
}
export async function pass() {
  const r = P.race();
  await save({ passed: [...new Set([...r.passed, r.turn])] });
  await advance();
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
    if (mine && (foes > mine || (all.length && foes === all.length))) await P.addVotes(t, mine, "La Iglesia de la Llama");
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
  const data = { pole, activated: [], passed: [] };
  while (!next) {
    phase++;
    if (phase > 6) {
      phase = 1;
      round++;
      await endRound(round);
      if (sc?.rounds && round > sc.rounds && !P.race().winner) {
        if (!(await S.check("fin"))) await notice("¡Tiempo!", `Han pasado ${sc.rounds} rondas. ${esc(sc.win)}`, { ic: "stopwatch" });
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
    `Fase de ${GEARS[phase]}`,
    `Ronda ${round}. Pole: <b>${esc(team(pole)?.name)}</b>. Empieza <b>${esc(team(next)?.name ?? "—")}</b>.`,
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
    if (!inPlay().some((v) => v.team === id && v.active)) await P.addVotes(team(id), 2, "Comienza la ronda sin vehículos activos"); // p. 88
}
/** Prepara vehículos y arranca la carrera. */
export async function startRace() {
  if (!game.user.isGM) return ui.notifications.warn("Solo el director de juego puede empezar la carrera.");
  const ids = [
    ...new Set(
      inPlay()
        .map((v) => v.team)
        .filter((id) => team(id)),
    ),
  ];
  if (!ids.length) return ui.notifications.warn("Coloca en la escena vehículos asignados a una escudería.");
  const prev = P.race().sc,
    old = P.race().order.filter((id) => ids.includes(id)),
    order = [...old, ...ids.filter((id) => !old.includes(id))],
    pole = order[Math.floor(foundry.dice.MersenneTwister.random() * order.length)];
  for (const v of inPlay()) {
    const a = v.a,
      u = {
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
      await notice(`${a.name}: Tomar impulso`, `Sale en ${GEARS[g]}.`, { ic: "fast-forward-button" });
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
          await notice(`${a.name}: ${PERK(slug).name}`, `Gana <b>${esc(p.name)}</b> hasta el final de la partida.`, { ic: "circuitry" });
        }
      }
    if (a.has("vieja-herida")) {
      const [r] = await d6(1);
      if (r === 1)
        await notice(`${a.name}: vieja herida de guerra`, "Sale un 1: no puede participar en este escenario. Retira su ficha.", {
          ic: "bandaged",
        });
    }
  }
  for (const id of order) await team(id).update({ "system.vp": 0, "system.toys": [], "system.shifts": 0, "system.revealed": false });
  const st = { ...EMPTY, scenario: P.race().scenario, order, pole, turn: pole, round: 1, phase: 1, ...(await S.begin(order, prev)) };
  await save(st);
  if (setting("showIntro"))
    await notice(
      `${scenario()?.name ?? "Carrera"}: ¡arrancan los motores!`,
      `${esc(scenario()?.win ?? "")}<br>Pole: <b>${esc(team(st.pole).name)}</b>.`,
      { ic: "checkered-flag", color: team(st.pole).system.color },
    );
  for (const id of order) {
    const t = team(id);
    if (t.sponsorHas("guardia-cementerio"))
      await notice(
        `${t.name}: turno de guardia en el cementerio`,
        "Marca como Motorista fantasma a todos sus vehículos menos uno (botón en la ficha).",
        { ic: "ghost" },
      );
    if (t.sponsorHas("busca-y-captura"))
      await notice(`${t.name}: en busca y captura`, "Señala a tu bandido en la hoja de escudería.", { ic: "police-badge" });
  }
  await S.afterStart();
  await S.phaseStart(1, 1);
  await settle();
}
/** Si a quien le toca no tiene nada que activar, busca al siguiente. */
export async function settle() {
  const r = P.race();
  if (!r.round || r.winner) return;
  if (!eligible(r, inPlay(), r.turn).length && !canSpend(r.turn)) await advance();
}
/* ───── Votos (p. 89) ───── */
export async function spendVotes(t, key, { free = false } = {}) {
  const [name, base, , ic] = S.voteActions()[key] ?? C.VOTE_ACTIONS[key];
  let cost = base;
  const mine = inPlay().filter((v) => v.team === t.id && v.active),
    pickV = async (L, title) => {
      if (!L.length) {
        ui.notifications.warn("No hay vehículos válidos.");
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
  if (t.system.revealed && !free) return ui.notifications.warn("Tras gastar sabotaje no puede usar votos en esta partida (p. 160).");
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
    if (army === null) return ui.notifications.warn("Los viajeros llevan 2 puntos: los pandilleros ya no pueden reaparecer (p. 174).");
    if (army) cost = army;
    else if (mine.length) return ui.notifications.warn("Solo se puede reaparecer sin vehículos en juego (p. 90).");
    if (scenario()?.noRespawn && !t.sponsorHas("inexorable")) return ui.notifications.warn("En este escenario no se puede reaparecer.");
    const L = t.vehicles.filter((v) => v.system.status === "siniestro" || (v.system.status === "fuera" && t.sponsorHas("inexorable")));
    a =
      L.length === 1
        ? L[0]
        : L.length
          ? game.actors.get(
              await choose(
                "¿Qué vehículo reaparece?",
                L.map((v) => ({ value: v.id, label: v.name })),
              ),
            )
          : null;
    if (!a) return ui.notifications.warn("No hay vehículos siniestrados.");
    if (t.sponsorHas("encrucijada")) cost = 1;
    spot = await respawnSpot(a, t);
    if (!spot) return;
    if (a.has("mala-telegenia")) cost++;
    go = async () => {
      await respawn(a, t, spot);
      text = `${a.name} vuelve a la carrera.`;
    };
  } else if (key === "ovacion") {
    a = await pickV(mine, name);
    if (!a) return;
    go = async () => {
      const [r] = await d6(1);
      text = `${a.name} elimina ${r}.`;
      await P.addHazards(a, -r, { why: "Ovación" });
    };
  } else if (key === "goma") {
    a = await pickV(mine, name);
    if (!a) return;
    const v = await choose(name, [
      { value: 1, label: "Subir marcha" },
      { value: -1, label: "Bajar marcha" },
    ]);
    if (!v) return;
    go = async () => {
      await P.setGear(a, a.system.gear.value + v);
      await P.addHazards(a, 1, { why: "Quemar goma" });
      text = `${a.name} pasa a ${GEARS[a.system.gear.value]}.`;
    };
  } else if (key === "intervencion") {
    a = await pickV(
      inPlay().filter((v) => v.team !== t.id && v.active && v.a.system.hazards.value < 5),
      name,
    );
    if (!a) return;
    go = async () => {
      text = `${a.name} sube a 5 marcadores de peligro.`;
      await P.addHazards(a, 5 - a.system.hazards.value, { why: "Intervención ejecutiva" });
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
      text = `${i.actor.name}: +1 munición en ${i.name}.`;
      await upItem(i, { "system.ammo.value": i.system.ammo.value + 1 });
    };
  } else if (key === "carpe") {
    const r = P.race(),
      id = await choose(name, [
        ...r.order.filter((o) => o !== r.pole).map((o) => ({ value: o, label: `Pole para ${team(o).name}` })),
        { value: "hold", label: "Evitar el próximo cambio de pole" },
      ]);
    if (!id) return;
    go = async () => {
      await save(id === "hold" ? { hold: true } : { pole: id });
      text = id === "hold" ? "La pole no se moverá la próxima vez." : `La pole pasa a ${team(id).name}.`;
    };
  }
  if (!free) {
    if (t.system.votes < cost) return ui.notifications.warn(`${t.name} necesita ${cost} votos y tiene ${t.system.votes}.`);
    await upActor(t, { "system.votes": t.system.votes - cost });
  }
  await go();
  await notice(`${t.name}: ${name}`, esc(text), {
    ic,
    color: t.system.color,
    sub: free ? "Marcador de sabotaje" : `${cost} ${cost === 1 ? "voto" : "votos"}`,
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
    start: q.start ?? { x: c.x / k, y: c.y / k, a: 90 },
    hint: q.hint,
    valid: q.valid,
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
  let tk = old;
  if (!old) {
    const z = a.system.size,
      u = V.pxmm() / canvas.dimensions.size,
      d = { width: Math.round(z.w * u), height: Math.round(z.l * u) },
      r = await asGM("spawn", {
        sceneId: canvas.scene.id,
        type: "Token",
        data: [
          {
            name: a.name,
            actorId: a.id,
            actorLink: true,
            ...d,
            ...V.docFrom(d, spot),
            texture: { src: a.topImg },
            displayBars: 0,
            displayName: 30,
            disposition: 0,
          },
        ],
      });
    tk = r?.[0] ? await fromUuid(r[0]) : null;
  }
  if (tk && a.hasTrailer && !V.trailerOf(tk)) await V.addTrailer(tk);
  if (tk && a.has("manifestacion-violenta")) await P.blast(tk, a.weight, "Manifestación violenta", { fire: true });
  V.redraw(a);
  return true;
}
export async function sabotage(t) {
  if (!t.system.sabotage) return ui.notifications.warn("No quedan marcadores de sabotaje.");
  const k = await choose("Marcador de sabotaje (p. 160)", [
    { value: "alijo", label: "Alijo de la resistencia", hint: "El vehículo activo recibe granadas con 5 de munición." },
    { value: "bomba", label: "Explosivos escondidos", hint: "4d6 con Onda expansiva a alcance medio de un punto." },
    { value: "frenos", label: "Arregla tus frenos", hint: "Provoca un vuelco sin tirada, justo antes de comprobarlo." },
    { value: "tele", label: "No intenten ajustar su pantalla", hint: "Un efecto de votos." },
  ]);
  if (!k) return;
  await upActor(t, { "system.sabotage": t.system.sabotage - 1, "system.revealed": true });
  if (k === "tele") {
    const v = await choose(
      "Efecto de votos",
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
        .catch(() => ui.notifications.warn("Pide al director que añada las granadas al vehículo activo."));
    }
  }
  if (k === "bomba") {
    const q = await V.pickPose({
      hint: "Elige el punto de la explosión.",
      draw: (p) => [{ poly: G.circle([p.x, p.y], G.RANGE_MM.medio, 48), color: "#c4261d", alpha: 0.2 }],
    });
    if (q)
      for (const d of V.vehicleTokens())
        if (G.gap(G.circle([q.x, q.y], 0.5, 6), V.boxOf(d)) <= G.RANGE_MM.medio)
          await postAttack({
            attacker: null,
            target: d,
            label: "Explosivos escondidos",
            groups: [{ name: "Explosivos", n: 4, onda: true }],
            ic: "bright-explosion",
          });
  }
  await notice(
    `${t.name}: sabotaje`,
    { alijo: "Alijo de la resistencia.", bomba: "Explosivos escondidos.", frenos: "Arregla tus frenos: el vuelco se produce sin tirada." }[
      k
    ] ?? "",
    { ic: "megaphone", color: t.system.color },
  );
}
/* ───── Herramientas de pista ───── */
export async function createTrack() {
  if (!game.user.isGM) return;
  const r = await foundry.applications.api.DialogV2.wait({
    classes: ["gaslands", "gdialog"],
    window: { title: "Nueva pista" },
    rejectClose: false,
    content: `<div class="form-group"><label>Nombre</label><input name="n" value="Pista de Gaslands"></div><div class="form-group"><label>Ancho (cm)</label><input type="number" name="w" value="120" min="40" max="300"></div><div class="form-group"><label>Alto (cm)</label><input type="number" name="h" value="120" min="40" max="300"></div>`,
    buttons: [
      {
        action: "ok",
        label: "Crear",
        default: true,
        callback: (e, b) => ({ n: b.form.elements.n.value, w: Number(b.form.elements.w.value), h: Number(b.form.elements.h.value) }),
      },
    ],
  });
  if (!r?.w) return;
  // 10 mm por casilla de 50 px: 1 cm en la mesa = 1 casilla
  const s = await Scene.implementation.create({
    name: r.n,
    width: r.w * 50,
    height: r.h * 50,
    padding: 0,
    backgroundColor: "#6b5f4e",
    background: { src: `systems/${ID}/assets/ui/yermo.webp` },
    grid: { type: 0, size: 50, distance: 10, units: "mm", alpha: 0 },
    tokenVision: false,
    fog: { exploration: false, mode: 0 },
    environment: { globalLight: { enabled: true } },
  });
  await s.view();
}
export async function placeGate() {
  const L = G.RANGE_MM.largo,
    n = V.surfaces().filter((s) => s.def.gate).length,
    num = n
      ? Math.max(
          ...V.surfaces()
            .filter((s) => s.def.gate)
            .map((s) => s.flags.gate),
        ) + 1
      : 0;
  const q = await V.pickPose({
    hint: `Meta ${num === 0 ? "de salida" : num}: rueda para girar; la flecha indica el sentido de paso.`,
    draw: (p) => [
      { poly: G.box(p, 8, L), color: "#f2b705", alpha: 0.5 },
      { poly: [[p.x, p.y], G.move([p.x, p.y], p.a, 40)], open: true, color: "#efe3c8", width: 6 },
    ],
  });
  if (!q) return;
  const a = G.move([q.x, q.y], q.a - 90, L / 2),
    b = G.move([q.x, q.y], q.a + 90, L / 2);
  await V.drawSurface("meta", G.box(q, 8, L), {
    text: num === 0 ? "SALIDA" : `META ${num} ${arrow(q.a)}`,
    flags: { gate: num, a, b, dir: q.a },
  });
  for (const [x, y] of [G.move(a, q.a - 90, 5), G.move(b, q.a + 90, 5)]) await spawnProp("meta", { x, y, a: 90 });
}
const arrow = (a) => ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"][Math.round((((a % 360) + 360) % 360) / 45) % 8];
export async function placeProp(kind) {
  const [n, , w, l] = PROPS[kind],
    q = await V.pickPose({
      start: { x: 0, y: 0, a: 90 },
      hint: `${n}: clic para colocar, rueda para girar.`,
      draw: (p) => [{ poly: G.box(p, l, w), color: "#f2b705", alpha: 0.5 }],
    });
  if (!q) return;
  const own = ["reaparicion", "bandera"].includes(kind)
      ? [
          ...new Set(
            inPlay()
              .map((v) => v.team)
              .filter((id) => team(id)),
          ),
        ]
      : [],
    teamId = own.length
      ? ((await choose(`${n}: ¿de quién es?`, [
          { value: "", label: "De nadie" },
          ...own.map((id) => ({ value: id, label: team(id).name })),
        ])) ?? "")
      : "";
  await spawnProp(kind, q, { teamId });
  return true;
}
export async function placeSurface(kind) {
  if (canvas.drawings?.controlled?.length) return V.convertSelected(kind);
  const w = await askNumber(`${SURFACES[kind].name}: ancho (mm)`, {
      min: 20,
      max: 3000,
      value: 150,
      text: "También puedes seleccionar dibujos ya hechos y pulsar aquí para convertirlos.",
    }),
    l = w ? await askNumber("Largo (mm)", { min: 20, max: 3000, value: 150 }) : 0;
  if (!l) return;
  const blob = ["accidentada", "traicionera", "toxica"].includes(kind),
    shape = blob
      ? Array.from({ length: 18 }, (_, i) => {
          const k = 1 + Math.sin(i * 2.4) * 0.12;
          return [((Math.cos((i / 9) * Math.PI) * l) / 2) * k, ((Math.sin((i / 9) * Math.PI) * w) / 2) * k];
        })
      : [
          [-l / 2, -w / 2],
          [l / 2, -w / 2],
          [l / 2, w / 2],
          [-l / 2, w / 2],
        ];
  const q = await V.pickPose({
    hint: "Clic para colocar, rueda para girar.",
    draw: (p) => [{ poly: G.toWorld(shape, p), color: SURFACES[kind].color, alpha: 0.5 }],
  });
  if (q) await V.drawSurface(kind, G.toWorld(shape, q));
}

export class RaceApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "gas-race",
    classes: ["gaslands", "gpanel", "grace"],
    tag: "div",
    window: { title: "Gaslands TV: dirección de carrera", icon: "fa-solid fa-flag-checkered", resizable: true },
    position: { width: 460, height: 720 },
    actions: {
      start: async () => {
        if (
          !P.race().round ||
          (await confirm("Reiniciar la carrera", "Se restauran PC, munición, marcha y peligro de todos los vehículos en escena. ¿Seguir?"))
        )
          await startRace();
      },
      stop: async () => {
        if (await confirm("Terminar la carrera", "Se detiene el control de rondas. ¿Seguir?"))
          await save({ ...EMPTY, order: P.race().order, scenario: P.race().scenario });
      },
      pass: () => pass(),
      endPhase: async () => {
        if (await confirm("Terminar la fase", "¿Pasar ya a la siguiente fase de marcha?")) await endPhase();
      },
      pole: async (e, t) => save({ pole: t.dataset.id }),
      turn: async (e, t) => save({ turn: t.dataset.id }),
      up: async (e, t) => {
        const o = [...P.race().order],
          i = o.indexOf(t.dataset.id);
        if (i > 0) [o[i - 1], o[i]] = [o[i], o[i - 1]];
        await save({ order: o });
      },
      votes: async (e, t) => spendVotes(team(t.dataset.id), t.dataset.key),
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
        game.actors.get(t.dataset.id)?.sheet.render(true);
      },
      move: (e, t) => {
        const k = P.tokenFor(game.actors.get(t.dataset.id));
        if (k) ManeuverApp.open(k);
      },
      gtab: function (e, t) {
        this.tab = t.dataset.tab;
        this.render();
      },
      track: () => createTrack(),
      gate: () => placeGate(),
      prop: (e, t) => placeProp(t.dataset.kind),
      surface: (e, t) => placeSurface(t.dataset.kind),
      prize: () => S.nextPrize(),
      prepare: async () => {
        if (await confirm("Preparar la mesa", "Se colocarán sobre la escena los elementos que pide el escenario. ¿Seguir?"))
          await S.prepare();
      },
      scx: async (e, t) => S.teamAction(team(t.dataset.id), t.dataset.k),
      addVP: async (e, t) => {
        const a = team(t.dataset.id);
        if (game.user.isGM) {
          await upActor(a, { "system.vp": Math.max(0, a.system.vp + Number(t.dataset.v)) });
          await S.check();
        }
      },
      random: async function (e, t) {
        const L = RANDOM[t.dataset.group],
          [r] = await d6(1),
          id = L.find(([a, b]) => r >= a && r <= b)[2];
        await save({ scenario: id, ...(P.race().round ? {} : { sc: {}, winner: null }) });
        await notice("Escenario al azar", `${r}: <b>${esc(SCENARIOS.find((s) => s.id === id).name)}</b>`, { ic: "card-random" });
      },
      ranges: () => {
        const t = canvas.tokens.controlled[0];
        t ? V.toggleRanges(t.document) : V.hideRanges();
      },
    },
  };
  static PARTS = { body: { template: `systems/${ID}/templates/race.hbs`, scrollable: [""] } };
  static toggle() {
    const a = foundry.applications.instances.get("gas-race");
    return a ? a.close() : new RaceApp().render(true);
  }
  static refresh = foundry.utils.debounce(() => foundry.applications.instances.get("gas-race")?.render(), 80);
  tab = "carrera";
  async _prepareContext() {
    const r = P.race(),
      V0 = canvas.ready ? inPlay() : [],
      order = r.order.length ? r.order : [...new Set(V0.map((v) => v.team).filter((id) => team(id)))],
      sc = scenario(),
      wrecks = game.actors.filter((a) => a.type === "vehicle" && a.system.status === "siniestro");
    return {
      r,
      tab: this.tab,
      gm: game.user.isGM,
      phases: [1, 2, 3, 4, 5, 6].map((n) => ({ n, now: n === r.phase, past: n < r.phase })),
      sc,
      scenarios: Object.entries(SCENARIOS.reduce((o, s) => ((o[s.group] ??= []).push({ ...s, sel: s.id === r.scenario }), o), {})).map(
        ([group, list]) => ({ group, list }),
      ),
      votesOn: setting("votes"),
      groups: Object.keys(RANDOM),
      prize: r.scenario === "directo" ? (C.PRIZES.find((p) => p[0] === r.prize)?.[1] ?? "Sin premio en juego") : null,
      turn: team(r.turn)?.name,
      canPass: !!r.round && (game.user.isGM || team(r.turn)?.isMine()),
      stuck: !!r.round && !eligible(r, V0, r.turn).length,
      ...S.panel(),
      setup: !!sc,
      actions: Object.entries(S.voteActions()).map(([key, [name, cost, tip, ic]]) => ({ key, name, cost, tip, img: icon(ic) })),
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
          mine: t.isMine(),
          sponsor: t.sponsor?.name,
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
            can: !!r.round && a.alive && a.system.gear.value >= r.phase && !r.activated.includes(a.id),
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
    this.element
      .querySelector("[name=scenario]")
      ?.addEventListener("change", (e) => save({ scenario: e.target.value, ...(P.race().round ? {} : { sc: {}, winner: null }) }));
  }
}
