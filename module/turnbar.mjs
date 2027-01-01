/** Barra de turno: a quién le toca, qué falta por resolver y el siguiente botón que pulsar. */
import { ID, GEARS, esc, setting } from "./config.mjs";
import { eligible } from "./rules.mjs";
import { auto } from "./machine.mjs";
import { LEVELS } from "./plan.mjs";
import * as P from "./play.mjs";
import * as R from "./race.mjs";
import { ManeuverApp } from "./maneuver.mjs";
import { AttackApp } from "./attack.mjs";
import { t as tr } from "./i18n.mjs";

const team = (id) => game.actors.get(id);
/** ¿Decide esta persona por esa escudería? El director, solo si no hay nadie más conectado que la lleve. */
export const inCharge = (t) =>
  !!t && !auto(t) && t.isMine() && (!game.user.isGM || !game.users.some((u) => u.active && !u.isGM && t.testUserPermission(u, "OWNER")));
const ACT = {
  go: (id) => ManeuverApp.open(P.tokenFor(game.actors.get(id))),
  attack: async (id) => {
    const a = game.actors.get(id);
    if (await R.mayAttack(a)) new AttackApp(P.tokenFor(a)).render({ force: true });
  },
  end: async (id) => {
    const d = P.tokenFor(game.actors.get(id));
    if (d && (await R.finishTurn(d))) foundry.applications.instances.get("gas-maneuver")?.close();
  },
  pass: () => R.pass(),
  skip: () => R.skipPending(),
  race: () => R.RaceApp.toggle(),
  votes: (id) => R.votesMenu(game.actors.get(id)),
  see: (id) => {
    const o = P.tokenFor(game.actors.get(id))?.object;
    if (!o) return;
    o.control?.({ releaseOthers: true });
    canvas.animatePan({ x: o.center.x, y: o.center.y, duration: 300 });
  },
};
const canVote = (t) => setting("votes") && t.system.votes > 0;
/** Los vehículos de quien mira: marcha, resistencia, peligro y si ya se activaron. */
function garage(r) {
  const L = r.order
    .map(team)
    .filter((t) => t && inCharge(t))
    .flatMap((t) => t.vehicles.filter((v) => v.alive && P.tokenFor(v)));
  if (!L.length || L.length > 8) return "";
  return `<div class="tb-cars" style="--n:${Math.min(4, L.length)}" role="group" aria-label="${tr("gaslands.UI.TusVehiculos")}">${L.map((a) => {
    const s = a.system,
      lim = a.controlLimit,
      done = r.activated.includes(a.id),
      now = r.active === a.id;
    return `<button type="button" data-do="see" data-id="${a.id}" class="${now ? "now" : done ? "done" : ""}" aria-label="${tr("gaslands.UI.NameValueValue2DeMaxPc", { name: esc(a.name), value: GEARS[s.gear.value], value2: s.hull.value, max: s.hull.max, value3: s.hazards.value, lim, p: done ? ", ya activado" : "" })}" data-tooltip="${esc(a.name)}${done ? tr("gaslands.UI.YaActivadoEnEstaFase") : ""}${s.onFire ? tr("gaslands.UI.EnLlamas3") : ""}">
      <img src="${esc(a.topImg)}" alt=""><b>${GEARS[s.gear.value]}</b><span class="cn">${esc(a.name)}</span>
      <span class="bars"><i class="pc ${s.hull.value <= s.hull.max / 3 ? "low" : ""}" style="--v:${s.hull.max ? s.hull.value / s.hull.max : 0}"></i><em>${tr("gaslands.UI.ValueMaxPc", { value: s.hull.value, max: s.hull.max })}</em></span>
      <span class="hzs">${Array.from({ length: lim }, (_, i) => `<i class="${i < s.hazards.value ? "on" : ""}"></i>`).join("")}</span></button>`;
  }).join("")}</div>`;
}
let el = null,
  told = "";
export class TurnBar {
  static refresh = foundry.utils.debounce(() => TurnBar.draw(), 60);
  static draw() {
    const r = P.race();
    if (!r.round || r.winner || !canvas.ready || !game.settings.get(ID, "turnBar")) {
      el?.remove();
      el = null;
      told = "";
      return;
    }
    const t = team(r.turn),
      act = r.active && game.actors.get(r.active),
      who = act?.team ?? t,
      wait = R.pending(),
      mine = inCharge(who),
      ready = t && !act ? eligible(r, R.inPlay(), t.id) : [],
      btn = (k, label, id = "", cls = "") => `<button type="button" data-do="${k}" data-id="${id}" class="${cls}">${esc(label)}</button>`;
    let head = "",
      sub = "",
      B = [];
    if (r.sc?.waiting) {
      head = tr("gaslands.UI.MesaNueva");
      sub = game.user.isGM ? tr("gaslands.UI.RecolocaLaEscenografiaYPulsaMesa") : tr("gaslands.UI.ElDirectorEstaRecolocandoLaEscenografia");
    } else if (wait.length) {
      const c = wait[0],
        d = c.who.type === "team" ? c.who : c.who.actor?.team;
      head = tr("gaslands.UI.FaltaResolverPDeName", { p: c.label ?? tr("gaslands.UI.Decision"), name: c.name });
      sub = auto(c.who) ? tr("gaslands.UI.DecideLaMaquinaP", { p: d?.name ?? "" }) : tr("gaslands.UI.DecidePEnElChat", { p: d?.name ?? tr("gaslands.UI.ElDirector") });
      if (game.user.isGM && !auto(c.who)) B.push(btn("skip", tr("gaslands.UI.SeguirSinResolver")));
    } else if (act) {
      head = mine ? tr("gaslands.UI.EstasActivandoName", { name: act.name }) : tr("gaslands.UI.NameSeEstaActivando", { name: act.name });
      sub = P.used(act, "moved") ? tr("gaslands.UI.PasoDeAtaque") : tr("gaslands.UI.PasoDeMovimiento2");
      if (mine)
        B = P.used(act, "moved")
          ? [btn("attack", "Atacar", act.id), btn("end", tr("gaslands.UI.FinDeActivacion"), act.id, "hot")]
          : [btn("go", "Mover", act.id, "hot")];
    } else if (r.due) head = tr("gaslands.UI.PasaElTurno");
    else if (ready.length) {
      head = mine ? tr("gaslands.UI.TeToca") : tr("gaslands.UI.LeTocaAName", { name: t.name });
      sub = mine ? tr("gaslands.UI.EligeQueVehiculoActivas") : ready.map((v) => v.a.name).join(", ");
      if (mine) {
        B = ready.map((v) => btn("go", `${v.a.name} · ${GEARS[v.gear]}`, v.id, "hot"));
        if (canVote(t)) B.push(btn("votes", tr("gaslands.UI.GastarVotosVotes", { votes: t.system.votes }), t.id));
      }
    } else {
      head = mine ? tr("gaslands.UI.NoTienesVehiculosPorActivar") : tr("gaslands.UI.PNoTieneVehiculosPorActivar", { p: t?.name ?? "Nadie" });
      sub = tr("gaslands.UI.PuedeGastarVotosAntesDePasar");
      if (mine) B = [...(canVote(t) ? [btn("votes", tr("gaslands.UI.GastarVotosVotes", { votes: t.system.votes }), t.id)] : []), btn("pass", "Pasar", "", "hot")];
    }
    if (!game.users.activeGM) sub = tr("gaslands.UI.HaceFaltaUnDirectorConectadoPara");
    const order = r.order.map(team).filter(Boolean),
      box = document.createElement("section");
    box.id = "gas-turn";
    box.setAttribute("aria-label", "Turno de la carrera");
    if (mine && !wait.length) box.classList.add("mine");
    box.style.setProperty("--team", who?.system.color ?? "#5f6668");
    box.innerHTML = `<div class="tb-when"><b>${GEARS[r.phase]}</b><span>${tr("gaslands.UI.RondaRound", { round: r.round })}</span></div>
      <div class="tb-main"><div role="status"><b>${esc(head)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</div>
      <ol>${order
        .map((o) => {
          const left = eligible(r, R.inPlay(), o.id).length;
          return `<li class="${o.id === r.turn ? "now" : ""} ${left ? "" : "out"}" style="--c:${esc(o.system.color)}" ${o.id === r.turn ? 'aria-current="true"' : ""} data-tooltip="${tr("gaslands.UI.NameLeftPorActivarPP2", { name: esc(o.name), left, p: auto(o) ? tr("gaslands.UI.MaquinaP", { p: LEVELS[auto(o)].name.toLowerCase() }) : "", p2: o.id === r.pole ? tr("gaslands.UI.TieneLaPole2") : "" })}">${o.id === r.pole ? '<i class="pole"></i>' : ""}${esc(o.name)} <b>${left}</b></li>`;
        })
        .join("")}</ol>${garage(r)}</div>${B.length ? `<div class="tb-do">${B.join("")}</div>` : ""}`;
    const at = el?.contains(document.activeElement) && document.activeElement.dataset,
      focus = at?.do && `[data-do="${at.do}"][data-id="${at.id}"]`;
    for (const b of box.querySelectorAll("button"))
      b.addEventListener("click", async () => {
        if (box.inert) return;
        box.inert = true; // evita la doble pulsación mientras se resuelve
        try {
          await ACT[b.dataset.do](b.dataset.id);
        } finally {
          box.inert = false;
          TurnBar.refresh();
        }
      });
    el ? el.replaceWith(box) : document.body.append(box);
    el = box;
    if (focus) box.querySelector(focus)?.focus();
    const key = `${r.round}.${r.phase}.${r.act}.${r.turn}`;
    if (mine && !act && ready.length && !wait.length && told !== key) {
      told = key;
      if (!game.user.isGM) ui.notifications.info(tr("gaslands.UI.TeTocaFaseDePhase", { phase: GEARS[r.phase] }));
      if (CONFIG.sounds.notification) foundry.audio?.AudioHelper?.play?.({ src: CONFIG.sounds.notification, volume: 0.5 }, false);
    }
  }
}
