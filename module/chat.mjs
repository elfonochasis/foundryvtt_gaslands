/** Tarjetas de chat con estado: cada tipo registra cómo se pinta y qué hacen sus botones. */
import { ID, icon, esc } from "./config.mjs";
import { upMessage } from "./socket.mjs";
import { auto } from "./machine.mjs";
import { t as tr } from "./i18n.mjs";
const TYPES = {};
/** Juegos de color de Dice So Nice para los d6. El dado de derrape ya lleva el suyo. */
const DSN = { ataque: "gas-ataque", evasion: "gas-evasion" };
export const registerCard = (type, def) => {
  TYPES[type] = def;
};
export const docOf = (uuid) => {
  try {
    return uuid ? fromUuidSync(uuid) : null;
  } catch {
    return null;
  }
};
/* Mientras ruedan dados 3D en alguna pantalla, la carrera espera: nada se resuelve con la tirada a medias. */
const MAX_ROLL = 8000,
  ROLLING = new Map();
const mark = ({ id, on }) => (on ? ROLLING.set(id, Date.now() + MAX_ROLL) : ROLLING.delete(id));
export const rolling = () => {
  for (const [id, end] of ROLLING) if (end < Date.now()) ROLLING.delete(id);
  return ROLLING.size > 0;
};
export const registerDice = () => game.socket.on(`system.${ID}`, (m) => m.dice && mark(m.dice));
/** Enseña la tirada con Dice So Nice y espera a que los dados se paren, salvo que la mesa prefiera verlo todo al momento. */
async function throwDice(r) {
  const show = Promise.resolve(game.dice3d.showForRoll(r, game.user, true, null, false)).catch(() => {}),
    now = "dice-so-nice.immediatelyDisplayChatMessages";
  if (document.hidden || (game.settings.settings.has(now) && game.settings.get(...now.split(".")))) return;
  const tell = (d) => {
    mark(d);
    game.socket.emit(`system.${ID}`, { dice: d });
  };
  const id = foundry.utils.randomID();
  tell({ id, on: true });
  await Promise.race([show, new Promise((ok) => setTimeout(ok, MAX_ROLL))]);
  tell({ id, on: false });
}
/** Tira n dados de 6 y devuelve sus caras. */
export async function d6(n, look = "") {
  if (n <= 0) return [];
  const r = await new Roll(`${Math.min(60, n)}${look === "derrape" ? "dk" : "d6"}`).evaluate();
  if (DSN[look]) for (const t of r.dice) t.options.appearance = { colorset: DSN[look] };
  if (game.dice3d) await throwDice(r);
  else foundry.audio?.AudioHelper?.play?.({ src: CONFIG.sounds.dice, volume: 0.6, autoplay: true, loop: false }, true);
  return r.dice[0].results.map((x) => x.result);
}
export const die = (n, cls = "") => `<span class="gd p${n} ${cls}" role="img" aria-label="${n}">${"<i></i>".repeat(n)}</span>`;
export const attackDice = (rolls, bonus = 0) =>
  `<span class="gdice">${rolls.map((d) => die(d, d === 6 ? "crit" : d + bonus >= 4 ? "hit" : "miss")).join("")}</span>`;
export const evadeDice = (rolls, bonus = 0) =>
  `<span class="gdice">${rolls.map((d) => die(d, d !== 1 && d + bonus >= 6 ? "save" : "miss")).join("")}</span>`;
/** Botón: who limita quién lo pulsa (uuid de actor). */
export const btn = (act, label, { who = "", ic = "", data = {}, cls = "" } = {}) =>
  `<button type="button" class="gbtn ${cls}" data-gas="${act}" data-who="${esc(who)}" ${Object.entries(data)
    .map(([k, v]) => `data-${k}="${esc(v)}"`)
    .join(
      " ",
    )}>${ic ? `<i class="gi" style="--i:url('/${foundry.utils.getRoute(icon(ic)).replace(/^\//, "")}')"></i>` : ""}<span>${esc(label)}</span></button>`;
export function shell(title, body, { ic = "steering-wheel", color = "", sub = "" } = {}) {
  return `<div class="gcard" ${color ? `style="--team:${esc(color)}"` : ""}><header><img src="${icon(ic)}" alt=""><div><h3>${esc(title)}</h3>${sub ? `<p>${esc(sub)}</p>` : ""}</div></header><div class="gbody">${body}</div></div>`;
}
const render = (type, state) => TYPES[type].render(state);
export async function post(type, state, { actor, whisper } = {}) {
  if (actor) state.name ??= actor.name; // la tarjeta conserva el nombre cuando la ficha ya no está
  return ChatMessage.implementation.create({
    content: render(type, state),
    speaker: { alias: actor?.name ?? tr("gaslands.UI.GaslandsTv") },
    whisper: whisper ?? [],
    flags: { [ID]: { type, state } },
  });
}
export async function patch(msg, state) {
  return upMessage(msg, { content: render(msg.flags[ID].type, state), [`flags.${ID}.state`]: state });
}
/** Pulsa por código un botón de una tarjeta (rivales automáticos). */
export const cardAction = (m, act, data = {}) =>
  TYPES[m.flags[ID].type].actions[act]?.(m, foundry.utils.deepClone(m.flags[ID].state), data);
registerCard("aviso", { render: (s) => shell(s.title, s.text ? `<p>${s.text}</p>` : "", { ic: s.ic, color: s.color, sub: s.sub }) });
/** Aviso breve en el chat. text admite HTML ya escapado. */
export const notice = (title, text = "", o = {}) => post("aviso", { title, text, ...o });

/** Tirada suelta de dados de derrape al chat. */
export async function skidRoll(n = 3, actor = null) {
  const F = { 1: "peligro", 2: "trompo", 3: "patinazo", 4: "cambio", 5: "cambio", 6: "cambio" },
    r = (await d6(n, "derrape")).map((x) => F[x]);
  return post(
    "aviso",
    {
      title: tr("gaslands.UI.DadosDeDerrape"),
      ic: "tire-tracks",
      color: actor?.team?.system.color,
      sub: Object.entries(r.reduce((o, f) => ((o[f] = (o[f] ?? 0) + 1), o), {}))
        .map(([f, k]) => `${k} ${f}`)
        .join(", "),
      text: skidDice(r.map((f) => ({ f }))),
    },
    { actor },
  );
}
export const skidDice = (L) =>
  `<span class="gdice">${L.map((d) => `<span class="skd ${d.f} ${d.off ? "off" : ""} ${d.free ? "free" : ""}" title="${d.f}${d.free ? " gratuito" : ""}"><i style="--i:url('/${foundry.utils.getRoute(icon(`dado-${d.f}`)).replace(/^\//, "")}')"></i></span>`).join("")}</span>`;
const busy = new Set();
export function registerChatHooks() {
  Hooks.on("renderChatMessageHTML", (msg, html) => {
    const f = msg.flags?.[ID];
    if (!f?.type) return;
    html.classList.add("gaslands-msg");
    for (const b of html.querySelectorAll("[data-gas]")) {
      if (b.dataset.who === "gm") {
        if (!game.user.isGM) {
          b.disabled = true;
          b.title = tr("gaslands.UI.LoDecideElDirector");
          continue;
        }
        b.dataset.who = "";
      }
      const who = b.dataset.who,
        a = who ? docOf(who) : null,
        actor = a?.actor ?? a;
      if (who && actor && !(actor.isMine?.() ?? actor.isOwner)) {
        b.disabled = true;
        b.title = tr("gaslands.UI.LoDecideName", { name: actor.team?.name ?? actor.name });
        continue;
      }
      b.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (busy.has(msg.id)) return;
        busy.add(msg.id);
        b.disabled = true;
        try {
          const m = game.messages.get(msg.id);
          await TYPES[f.type].actions[b.dataset.gas]?.(m, foundry.utils.deepClone(m.flags[ID].state), b.dataset, ev);
        } catch (e) {
          console.error("Gaslands |", e);
          ui.notifications.error(tr("gaslands.UI.GaslandsNoSePudoCompletarLa"));
        } finally {
          busy.delete(msg.id);
          b.disabled = false;
        }
      });
    }
  });
}
/** Diálogo de elección. options: [{ value, label, hint }]. who: a quién se pregunta; la máquina toma la primera opción. */
export async function choose(title, options, { text = "", who = null } = {}) {
  if (auto(who)) return options[0]?.value ?? null;
  const buttons = options.map((o, i) => ({ action: `o${i}`, label: o.label, callback: () => o.value }));
  const r = await foundry.applications.api.DialogV2.wait({
    classes: ["gaslands", "gdialog"],
    window: { title },
    content: `${text ? `<p>${text}</p>` : ""}${
      options.some((o) => o.hint)
        ? `<ul>${options
            .filter((o) => o.hint)
            .map((o) => `<li><b>${esc(o.label)}</b>: ${esc(o.hint)}</li>`)
            .join("")}</ul>`
        : ""
    }`,
    buttons,
    rejectClose: false,
    position: { width: 460 },
  });
  const m = typeof r === "string" && /^o(\d+)$/.exec(r);
  return m ? (options[m[1]]?.value ?? null) : r; // DialogV2 devuelve el nombre del botón si el valor es nulo
}
export async function askNumber(title, { min = 0, max = 10, value = min, text = "", who = null } = {}) {
  if (auto(who)) return min;
  const r = await foundry.applications.api.DialogV2.wait({
    classes: ["gaslands", "gdialog"],
    window: { title },
    rejectClose: false,
    content: `${text ? `<p>${text}</p>` : ""}<div class="form-group"><label>${tr("gaslands.UI.Cantidad")}</label><input type="number" name="n" min="${min}" max="${max}" value="${value}" autofocus></div>`,
    buttons: [
      {
        action: "ok",
        label: tr("gaslands.UI.Aceptar"),
        default: true,
        callback: (e, b) => Math.max(min, Math.min(max, Number(b.form.elements.n.value) || 0)),
      },
    ],
  });
  return typeof r === "number" ? r : null;
}
export const confirm = (title, text) =>
  foundry.applications.api.DialogV2.confirm({
    classes: ["gaslands", "gdialog"],
    window: { title },
    content: `<p>${text}</p>`,
    rejectClose: false,
  });
