/** Barra de turno: a quién le toca, qué falta por resolver y el siguiente botón que pulsar. */
import { ID, GEARS, esc, setting } from "./config.mjs";
import { eligible } from "./rules.mjs";
import { auto } from "./machine.mjs";
import { LEVELS } from "./plan.mjs";
import * as P from "./play.mjs";
import * as R from "./race.mjs";
import { ManeuverApp } from "./maneuver.mjs";
import { AttackApp } from "./attack.mjs";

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
  return `<div class="tb-cars" style="--n:${Math.min(4, L.length)}" role="group" aria-label="Tus vehículos">${L.map((a) => {
    const s = a.system,
      lim = a.controlLimit,
      done = r.activated.includes(a.id),
      now = r.active === a.id;
    return `<button type="button" data-do="see" data-id="${a.id}" class="${now ? "now" : done ? "done" : ""}" aria-label="${esc(a.name)}: ${GEARS[s.gear.value]}, ${s.hull.value} de ${s.hull.max} PC, ${s.hazards.value} de ${lim} de peligro${done ? ", ya activado" : ""}" data-tooltip="${esc(a.name)}${done ? " · ya activado en esta fase" : ""}${s.onFire ? " · en llamas" : ""}">
      <img src="${esc(a.topImg)}" alt=""><b>${GEARS[s.gear.value]}</b><span class="cn">${esc(a.name)}</span>
      <span class="bars"><i class="pc ${s.hull.value <= s.hull.max / 3 ? "low" : ""}" style="--v:${s.hull.max ? s.hull.value / s.hull.max : 0}"></i><em>${s.hull.value}/${s.hull.max} PC</em></span>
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
      head = "Mesa nueva";
      sub = game.user.isGM ? "Recoloca la escenografía y pulsa «Mesa lista» en el chat" : "El director está recolocando la escenografía";
    } else if (wait.length) {
      const c = wait[0],
        d = c.who.type === "team" ? c.who : c.who.actor?.team;
      head = `Falta resolver: ${c.label ?? "decisión"} de ${c.name}`;
      sub = auto(c.who) ? `Decide la máquina (${d?.name ?? ""})` : `Decide ${d?.name ?? "el director"} en el chat`;
      if (game.user.isGM && !auto(c.who)) B.push(btn("skip", "Seguir sin resolver"));
    } else if (act) {
      head = mine ? `Estás activando ${act.name}` : `${act.name} se está activando`;
      sub = P.used(act, "moved") ? "Paso de ataque" : "Paso de movimiento";
      if (mine)
        B = P.used(act, "moved")
          ? [btn("attack", "Atacar", act.id), btn("end", "Fin de activación", act.id, "hot")]
          : [btn("go", "Mover", act.id, "hot")];
    } else if (r.due) head = "Pasa el turno…";
    else if (ready.length) {
      head = mine ? "¡Te toca!" : `Le toca a ${t.name}`;
      sub = mine ? "Elige qué vehículo activas" : ready.map((v) => v.a.name).join(", ");
      if (mine) {
        B = ready.map((v) => btn("go", `${v.a.name} · ${GEARS[v.gear]}`, v.id, "hot"));
        if (canVote(t)) B.push(btn("votes", `Gastar votos (${t.system.votes})`, t.id));
      }
    } else {
      head = mine ? "No tienes vehículos por activar" : `${t?.name ?? "Nadie"} no tiene vehículos por activar`;
      sub = "Puede gastar votos antes de pasar";
      if (mine) B = [...(canVote(t) ? [btn("votes", `Gastar votos (${t.system.votes})`, t.id)] : []), btn("pass", "Pasar", "", "hot")];
    }
    if (!game.users.activeGM) sub = "Hace falta un director conectado para seguir";
    const order = r.order.map(team).filter(Boolean),
      box = document.createElement("section");
    box.id = "gas-turn";
    box.setAttribute("aria-label", "Turno de la carrera");
    if (mine && !wait.length) box.classList.add("mine");
    box.style.setProperty("--team", who?.system.color ?? "#5f6668");
    box.innerHTML = `<div class="tb-when"><b>${GEARS[r.phase]}</b><span>Ronda ${r.round}</span></div>
      <div class="tb-main"><div role="status"><b>${esc(head)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</div>
      <ol>${order
        .map((o) => {
          const left = eligible(r, R.inPlay(), o.id).length;
          return `<li class="${o.id === r.turn ? "now" : ""} ${left ? "" : "out"}" style="--c:${esc(o.system.color)}" ${o.id === r.turn ? 'aria-current="true"' : ""} data-tooltip="${esc(o.name)}: ${left} por activar${auto(o) ? ` · máquina, ${LEVELS[auto(o)].name.toLowerCase()}` : ""}${o.id === r.pole ? " · tiene la pole" : ""}">${o.id === r.pole ? '<i class="pole"></i>' : ""}${esc(o.name)} <b>${left}</b></li>`;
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
      if (!game.user.isGM) ui.notifications.info(`¡Te toca! Fase de ${GEARS[r.phase]}.`);
      if (CONFIG.sounds.notification) foundry.audio?.AudioHelper?.play?.({ src: CONFIG.sounds.notification, volume: 0.5 }, false);
    }
  }
}
