/** Todo cambio sobre documentos ajenos pasa por el cliente del director de juego activo. */
import { ID } from "./config.mjs";
import { t as tr } from "./i18n.mjs";
const wait = new Map();
let queue = Promise.resolve();
const HANDLERS = {
  actor: async ({ uuid, data }) => {
    const a = await fromUuid(uuid);
    if (!a) return;
    const clean = Object.fromEntries(Object.entries(foundry.utils.flattenObject(data)).filter(([k]) => k.startsWith("system.")));
    await a.update(clean);
  },
  item: async ({ uuid, data }) => {
    const i = await fromUuid(uuid);
    if (!i) return;
    await i.update(Object.fromEntries(Object.entries(foundry.utils.flattenObject(data)).filter(([k]) => k.startsWith("system."))));
  },
  token: async ({ uuid, data, path }) => {
    const t = await fromUuid(uuid);
    if (!t) return;
    const { x, y, rotation, flags } = data,
      u = {};
    if (Number.isFinite(x)) u.x = x;
    if (Number.isFinite(y)) u.y = y;
    if (Number.isFinite(rotation)) u.rotation = rotation;
    if (flags?.[ID]) u.flags = { [ID]: flags[ID] };
    await t.update(u, motion(path));
  },
  removeToken: async ({ uuid }) => {
    const t = await fromUuid(uuid);
    if (t?.documentName === "Token") await t.delete();
  },
  give: async ({ uuid, item }) => {
    const a = await fromUuid(uuid);
    if (a?.documentName === "Actor") await a.createEmbeddedDocuments("Item", [item]);
  },
  spawn: async ({ sceneId, type, data }) => {
    if (![tr("gaslands.UI.Drawing"), tr("gaslands.UI.Token")].includes(type)) return;
    const d = await game.scenes.get(sceneId)?.createEmbeddedDocuments(type, data);
    return d?.map((x) => x.uuid);
  },
  removeDrawing: async ({ uuid }) => {
    const t = await fromUuid(uuid);
    if (t?.documentName === "Drawing" && t.flags?.[ID]) await t.delete();
  },
  message: async ({ id, data }) => {
    const m = game.messages.get(id);
    if (m?.flags?.[ID]) await m.update(data);
  },
  // de uno en uno: si dos personas cambian la carrera a la vez, ninguna pisa lo de la otra
  race: ({ data }) =>
    (queue = queue
      .catch(() => {})
      .then(() => game.settings.set(ID, "race", { ...game.settings.get(ID, "race"), ...data }))
      .then(() => {})),
  vehicle: async ({ data, teamId, userId }) => {
    const team = game.actors.get(teamId),
      user = game.users.get(userId);
    if (data.type !== "prop" && !user?.isGM && !team?.testUserPermission(user, "OWNER")) return;
    const a = await Actor.implementation.create({
      ...data,
      ownership: data.type === "prop" ? { default: 0 } : team ? foundry.utils.deepClone(team.ownership) : { [userId]: 3 },
      folder: team?.folder?.id ?? null,
    });
    return a?.uuid;
  },
};
export function registerSocket() {
  game.socket.on(`system.${ID}`, async (m) => {
    if (m.fx || m.dice) return;
    if (m.reply) {
      if (m.to === game.user.id) {
        wait.get(m.reply)?.(m.result);
        wait.delete(m.reply);
      }
      return;
    }
    if (game.users.activeGM?.id !== game.user.id) return;
    let result = null;
    try {
      result = await HANDLERS[m.action]?.(m.payload);
    } catch (e) {
      console.error("Gaslands |", e);
    }
    game.socket.emit(`system.${ID}`, { reply: m.id, to: m.from, result: result ?? null });
  });
}
export async function asGM(action, payload) {
  const lead = game.users.activeGM;
  // con dos directores, la carrera la escribe solo el activo
  if (game.user.isGM && (action !== "race" || !lead || lead.id === game.user.id)) return HANDLERS[action](payload);
  if (!lead) {
    ui.notifications.warn(tr("gaslands.UI.HaceFaltaUnDirectorDeJuego"));
    return null;
  }
  const id = foundry.utils.randomID();
  return new Promise((res) => {
    wait.set(id, res);
    setTimeout(() => {
      if (wait.delete(id)) res(null);
    }, 10000);
    game.socket.emit(`system.${ID}`, { id, from: game.user.id, action, payload });
  });
}
export const upActor = (a, data) => (a.isOwner ? a.update(data) : asGM("actor", { uuid: a.uuid, data }));
export const upItem = (i, data) => (i.isOwner ? i.update(data) : asGM("item", { uuid: i.uuid, data }));
/** Con recorrido, la ficha salta a su destino y cada cliente anima el trayecto (V.animatePath). */
const motion = (path) => (path ? { animate: false, [ID]: { path } } : { animate: true });
export const upToken = (t, data, path = null) => (t.isOwner ? t.update(data, motion(path)) : asGM("token", { uuid: t.uuid, data, path }));
export const upMessage = (m, data) => (m.isOwner || m.isAuthor ? m.update(data) : asGM("message", { id: m.id, data }));
