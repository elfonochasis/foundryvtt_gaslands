import { ID, icon, CATALOG as C, TEAM_COLORS } from "./config.mjs";
import * as D from "./data-models.mjs";
import { GasActor, GasItem } from "./documents.mjs";
import { registerSocket } from "./socket.mjs";
import { registerChatHooks, skidRoll, askNumber, registerDice } from "./chat.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import * as T from "./track.mjs";
import { DesignApp } from "./design.mjs";
import { registerFx } from "./fx.mjs";
import * as R from "./race.mjs";
import { AttackApp } from "./attack.mjs";
import { ManeuverApp, undoMove } from "./maneuver.mjs";
import { VehicleSheet, TeamSheet, PropSheet, GasItemSheet, ShopApp } from "./sheets.mjs";
import "./collision.mjs";
import "./ai.mjs";
import { TurnBar } from "./turnbar.mjs";
import { registrarSoporte } from "./soporte.mjs";
import { t as trI18n, registraDatos, D as Dtxt } from "./i18n.mjs";

registrarSoporte({
  id: "gaslands",
  tipo: "system",
  titulo: Dtxt("gaslands.Datos._.GaslandsRepostado", "Gaslands: Repostado"),
  repo: "https://github.com/elfonochasis/foundryvtt_gaslands",
});

/** Dado de derrape: 1 peligro, 2 trompo, 3 patinazo, 4-6 cambio (p. 12). Fórmula de ejemplo: /r 3dk */
const FACE = ["", "dado-peligro", "dado-trompo", "dado-patinazo", "dado-cambio", "dado-cambio", "dado-cambio"],
  NAME = ["", "Peligro", "Trompo", "Patinazo", "Cambio", "Cambio", "Cambio"];
class SkidDie extends foundry.dice.terms.Die {
  constructor(d = {}) {
    super({ ...d, faces: 6 });
  }
  static DENOMINATION = "k";
  getResultLabel(r) {
    return `<img src="${icon(FACE[r.result])}" alt="${NAME[r.result]}" title="${NAME[r.result]}">`;
  }
}
/** Algo ha cambiado: repinta la barra de turno y, en el cliente del director, hace avanzar la carrera. */
const pulse = foundry.utils.debounce(() => {
  TurnBar.refresh();
  R.flow().catch((e) => console.error("Gaslands |", e));
}, 80);
const selected = () => canvas.tokens?.controlled[0]?.document ?? P.tokenFor(game.user.character ?? {}) ?? null;
const act = {
  dice: async () => {
    const n = await askNumber(trI18n("gaslands.UI.DadosDeDerrape"), { min: 1, max: 10, value: 3 });
    if (n) await skidRoll(n, selected()?.actor);
  },
  move: () => ManeuverApp.open(selected()),
  attack: async () => {
    const t = selected();
    if (!t || t.actor?.type !== "vehicle") return ui.notifications.warn(trI18n("gaslands.UI.SeleccionaUnVehiculo"));
    if (!t.actor.isMine()) return ui.notifications.warn(trI18n("gaslands.UI.NoControlasEseVehiculo"));
    if (await R.mayAttack(t.actor)) new AttackApp(t).render({ force: true });
  },
  end: async () => {
    const t = selected();
    if (t?.actor?.type === "vehicle" && t.actor.isMine()) await R.finishTurn(V.cabOf(t));
  },
  ranges: () => {
    const t = selected();
    t ? V.toggleRanges(V.cabOf(t)) : V.hideRanges();
  },
  race: () => R.RaceApp.toggle(),
  undo: () => {
    const t = selected();
    if (t) return undoMove(t);
  },
};

Hooks.once("init", () => {
  const S = (k, name, hint, type, def, o = {}) =>
    game.settings.register(ID, k, { name, hint, scope: "world", config: true, type, default: def, ...o });
  game.settings.register(ID, "race", {
    scope: "world",
    config: false,
    type: Object,
    default: { ...R.EMPTY },
    onChange: () => {
      R.RaceApp.refresh();
      pulse();
      for (const t of canvas.tokens?.placeables ?? []) V.drawBadge(t);
    },
  });
  S(
    "votes",
    trI18n("gaslands.UI.VotosDeLaAudiencia"),
    trI18n("gaslands.UI.UsaLaReglaOpcionalDeVotos"),
    Boolean,
    true,
    { onChange: () => R.RaceApp.refresh() },
  );
  S(
    "touchUse",
    trI18n("gaslands.UI.SiLaTocasLaUsas"),
    trI18n("gaslands.UI.AlElegirPlantillaYaNoSe"),
    Boolean,
    true,
  );
  S(
    "autoEvade",
    trI18n("gaslands.UI.EvasionAutomatica"),
    trI18n("gaslands.UI.TiraLaEvasionDelObjetivoAl"),
    Boolean,
    true,
  );
  S(
    "autoWreck",
    trI18n("gaslands.UI.SiniestrosAutomaticos"),
    trI18n("gaslands.UI.EncadenaLosPasosDeUnSiniestro"),
    Boolean,
    true,
  );
  S(
    "autoPass",
    trI18n("gaslands.UI.PasarTurnoAutomaticamente"),
    trI18n("gaslands.UI.SaltaALasEscuderiasSinVehiculos"),
    Boolean,
    false,
  );
  S("showIntro", trI18n("gaslands.UI.PresentarElEscenario"), trI18n("gaslands.UI.PublicaEnElChatElObjetivo"), Boolean, true);
  S(
    "resistSwap",
    trI18n("gaslands.UI.RevolucionEnDirectoCambiarPuntosPor"),
    trI18n("gaslands.UI.EnUnaTemporadaTelevisadaCadaPv"),
    Boolean,
    false,
  );
  game.settings.register(ID, "badges", {
    name: trI18n("gaslands.UI.IndicadoresSobreLasFichas"),
    hint: trI18n("gaslands.UI.MarchaPcYPeligroEncimaDe"),
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => canvas.tokens?.placeables.forEach(V.drawBadge),
  });
  game.settings.register(ID, "turnBar", {
    name: trI18n("gaslands.UI.BarraDeTurno"),
    hint: trI18n("gaslands.UI.MuestraArribaAQuienLeToca"),
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => TurnBar.refresh(),
  });
  game.settings.register(ID, "rotatedShape", {
    name: trI18n("gaslands.UI.SiluetaGirada"),
    hint: trI18n("gaslands.UI.ElBordeYLaZonaPulsable"),
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    requiresReload: true,
  });
  game.settings.register(ID, "openRace", {
    name: trI18n("gaslands.UI.AbrirLaDireccionDeCarreraAl"),
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
  });

  CONFIG.Actor.documentClass = GasActor;
  CONFIG.Item.documentClass = GasItem;
  CONFIG.Token.objectClass = V.GasToken;
  CONFIG.Actor.dataModels = { vehicle: D.VehicleData, prop: D.PropData, team: D.TeamData };
  CONFIG.Item.dataModels = { weapon: D.WeaponData, upgrade: D.UpgradeData, perk: D.PerkData, injury: D.InjuryData, sponsor: D.SponsorData };
  CONFIG.Actor.trackableAttributes = { vehicle: { bar: ["hull", "hazards", "gear"], value: [] }, prop: { bar: ["hull"], value: [] } };
  CONFIG.Dice.terms.k = SkidDie;
  const font = (file, weight) => ({ urls: [`systems/${ID}/fonts/${file}-latin-${weight}-normal.woff2`], weight });
  CONFIG.fontDefinitions["Saira Condensed"] = { editor: true, fonts: [500, 600, 800].map((w) => font("saira-condensed", w)) };
  for (const w of ["Display", "Stencil"]) // nombres de la tipografía: no se traducen
    CONFIG.fontDefinitions[`Big Shoulders ${w}`] = { editor: true, fonts: [font(`big-shoulders-${w.toLowerCase()}`, 900)] };
  const { DocumentSheetConfig } = foundry.applications.apps,
    reg = (T, cls, types, label) =>
      DocumentSheetConfig.registerSheet(T, ID, cls, { ...(types ? { types } : {}), makeDefault: true, label });
  if (game.release.generation < 14) { const { ActorSheet, ItemSheet } = foundry.appv1.sheets; DocumentSheetConfig.unregisterSheet(Actor, "core", ActorSheet); DocumentSheetConfig.unregisterSheet(Item, "core", ItemSheet); } // v13: solo ella registra hojas propias del núcleo
  reg(Actor, VehicleSheet, ["vehicle"], trI18n("gaslands.UI.FichaDeVehiculo"));
  reg(Actor, TeamSheet, ["team"], trI18n("gaslands.UI.Escuderia"));
  reg(Actor, PropSheet, ["prop"], trI18n("gaslands.UI.Escenografia"));
  reg(Item, GasItemSheet, null, trI18n("gaslands.UI.EquipoDeGaslands"));
  const H = Handlebars.helpers,
    h = (n, f) => {
      if (!H[n]) Handlebars.registerHelper(n, f);
    };
  h("eq", (a, b) => a === b);
  h("gchk", (v) => (v ? "checked" : ""));
  h("gsel", (v) => (v ? "selected" : ""));
  h("gdis", (v) => (v ? "" : "disabled"));
  const key = (k, name, code, mod = ["Shift"]) =>
    game.keybindings.register(ID, k, {
      name: trI18n("gaslands.UI.GaslandsName", { name }),
      editable: [{ key: code, modifiers: mod }],
      onDown: () => {
        act[k]();
        return true;
      },
    });
  key("move", trI18n("gaslands.UI.PasoDeMovimiento"), "KeyM");
  key("attack", trI18n("gaslands.UI.PasoDeAtaque2"), "KeyA");
  key("end", trI18n("gaslands.UI.FinDeActivacion2"), "KeyF");
  key("ranges", trI18n("gaslands.UI.MostrarAlcancesYArcos"), "KeyR");
  key("race", trI18n("gaslands.UI.DireccionDeCarrera"), "KeyG");
  key("undo", "deshacer movimiento", "KeyZ");
  registerChatHooks();
  game.gaslands = {
    ...act,
    R,
    P,
    V,
    ManeuverApp,
    AttackApp,
    RaceApp: R.RaceApp,
    ShopApp,
    createTrack: T.createTrack,
    design: () => DesignApp.open(),
    catalog: C,
  };
});
/** Mundos creados con la 1.0: las fichas .svg pasan a ser retrato + vista cenital .webp. */
async function migrateImages() {
  const re = /^(systems\/gaslands\/assets\/)tokens\/([\w-]+)\.svg$/,
    top = (p) => p?.replace(re, "$1tokens/$2.webp"),
    old = (p) => re.test(p ?? "");
  for (const a of game.actors) {
    const u = {},
      src = a.prototypeToken?.texture?.src;
    if (old(a.img)) u.img = a.type === "vehicle" ? a.img.replace(re, "$1retratos/$2.webp") : top(a.img);
    if (old(src)) u["prototypeToken.texture.src"] = top(src);
    if (Object.keys(u).length) await a.update(u);
  }
  for (const s of game.scenes) {
    const L = s.tokens.filter((t) => old(t.texture.src)).map((t) => ({ _id: t.id, "texture.src": top(t.texture.src) }));
    if (L.length) await s.updateEmbeddedDocuments("Token", L);
  }
}
Hooks.once("ready", () => {
  if (game.user.isActiveGM ?? game.users.activeGM?.id === game.user.id)
    Promise.all([migrateImages(), T.repairMaps()]).catch((e) => console.error("Gaslands |", e));
  registerSocket();
  registerFx();
  registerDice();
  if (game.settings.get(ID, "openRace")) new R.RaceApp().render({ force: true });
  if (game.user.isGM && !game.actors.some((a) => a.type === "team"))
    ui.notifications.info(trI18n("gaslands.UI.GaslandsCreaUnActorDeTipo"));
});
Hooks.once("diceSoNiceReady", (d) => {
  d.addSystem({ id: ID, name: trI18n("gaslands.Datos._.GaslandsRepostado") }, "preferred");
  const f = (n) => `systems/${ID}/assets/dados/${n.slice(5)}.png`,
    img = FACE.slice(1).map(f);
  const set = (name, description, background, foreground) =>
    d.addColorset(
      {
        name,
        description,
        category: "Gaslands",
        foreground,
        background,
        edge: background,
        outline: "none",
        texture: "none",
        material: "plastic",
        font: "Saira Condensed",
      },
      "default",
    );
  set("gas-derrape", "Dados de derrape", "#17191b", "#ffffff");
  set("gas-ataque", "Dados de ataque", "#c62f16", "#ffffff");
  set("gas-evasion", "Dados de evasión", "#efe3c8", "#1a130d");
  // con color propio: los símbolos son blancos y no se verían sobre los dados claros de un jugador
  d.addDicePreset({ type: "dk", labels: img, bumpMaps: img, colorset: "gas-derrape", system: ID }, "d6");
});
Hooks.on("getSceneControlButtons", (c) => {
  const tools = {
    gasMove: [trI18n("gaslands.UI.PasoDeMovimientoMayusM"), "fa-solid fa-road", act.move],
    gasAttack: [trI18n("gaslands.UI.PasoDeAtaqueMayusA"), "fa-solid fa-crosshairs", act.attack],
    gasRanges: [trI18n("gaslands.UI.AlcancesYArcosMayusR"), "fa-solid fa-bullseye", act.ranges],
    gasDice: [trI18n("gaslands.UI.TirarDadosDeDerrape"), "fa-solid fa-dice", act.dice],
    ...(game.user.isGM ? { gasDesign: [trI18n("gaslands.UI.DisenarCircuito"), "fa-solid fa-pen-ruler", () => DesignApp.open()] } : {}),
    gasRace: [trI18n("gaslands.UI.DireccionDeCarreraMayusG"), "fa-solid fa-flag-checkered", act.race],
  };
  const t = c.tokens?.tools;
  if (!t) return;
  let i = Object.keys(t).length;
  for (const [name, [title, ic, fn]] of Object.entries(tools))
    t[name] = { name, title, icon: ic, order: i++, button: true, visible: true, onChange: () => fn() };
});
Hooks.on("renderTokenHUD", (hud, html) => {
  const doc = hud.document ?? hud.object?.document,
    el = html instanceof HTMLElement ? html : html[0];
  if (doc?.actor?.type !== "vehicle" || !doc.actor.isMine()) return;
  const col = el.querySelector(".col.left") ?? el.querySelector(".left");
  if (!col) return;
  for (const [k, ic, t] of [
    ["move", "steering-wheel", "Mover"],
    ["attack", "targeting", "Atacar"],
    ["ranges", "archery-target", "Alcances"],
    ["end", "checkered-flag", trI18n("gaslands.UI.FinDeActivacion")],
  ]) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "control-icon gas-hud";
    b.dataset.tooltip = t;
    b.setAttribute("aria-label", t);
    b.innerHTML = `<img src="${icon(ic)}">`;
    b.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      act[k]();
    });
    col.append(b);
  }
});
Hooks.on("drawToken", V.drawBadge);
for (const h of ["drawDrawing", "refreshDrawing"]) Hooks.on(h, V.paintLine);
const firstGM = () => game.users.activeGM?.id === game.user.id;
Hooks.on("updateDrawing", (d, c, o) => {
  if (firstGM() && !o?.[ID]?.fit && ("x" in c || "y" in c || "rotation" in c || "shape" in c)) T.followLine(d);
});
Hooks.on("deleteDrawing", (d) => firstGM() && T.followLine(d, true));
for (const h of ["createDrawing", "updateDrawing", "deleteDrawing"])
  Hooks.on(h, (d) => {
    if (d.parent !== canvas.scene) return;
    for (const x of canvas.drawings?.placeables ?? []) V.paintLine(x);
    R.RaceApp.refresh();
  });
// Quien recibe una escudería recibe también sus vehículos
Hooks.on("updateActor", async (a, c, o, uid) => {
  if (a.type !== "team" || !c.ownership || uid !== game.user.id) return;
  for (const v of a.vehicles) await v.update({ ownership: foundry.utils.deepClone(a.ownership) });
});
Hooks.on("refreshToken", (t, f) => {
  if (f?.refreshSize && t._gas) V.drawBadge(t);
});
Hooks.on("updateToken", (d, c, o) => {
  if (o?.[ID]?.path && d.parent === canvas.scene) V.animatePath(d, o[ID].path);
  if ("width" in c || "height" in c) d.object && V.drawBadge(d.object);
});
Hooks.on("updateActor", (a, c) => {
  if (a.type === "team") {
    for (const v of a.vehicles) {
      V.redraw(v);
      if (v.sheet?.rendered) v.sheet.render();
    }
  } else {
    V.redraw(a);
    if (a.team?.sheet?.rendered) a.team.sheet.render();
  }
  R.RaceApp.refresh();
});
for (const h of ["createToken", "deleteToken", "canvasReady", "createActor", "deleteActor"]) Hooks.on(h, () => R.RaceApp.refresh());
for (const h of ["createChatMessage", "updateChatMessage", "deleteChatMessage"])
  Hooks.on(h, (m) => {
    if (m.flags?.[ID]) pulse();
  });
for (const h of ["updateActor", "createToken", "deleteToken", "canvasReady", "userConnected"]) Hooks.on(h, () => P.race().round && pulse());
/* ───── Carreteras ───── */
const ours = (o) => !o?.[ID]?.fit;
Hooks.on("canvasReady", async () => {
  V.cancelTool();
  await V.loadRoads();
  V.drawRoads();
  DesignApp.refresh();
});
Hooks.on("updateScene", (s, c) => {
  if (s !== canvas.scene || !c.flags?.[ID]) return;
  V.drawRoads();
  DesignApp.refresh();
});
Hooks.on("createToken", (t, o) => firstGM() && ours(o) && T.settle(t));
Hooks.on("updateToken", (t, c, o) => firstGM() && ours(o) && ("x" in c || "y" in c || "rotation" in c) && T.settle(t));
Hooks.on("canvasReady", () => {
  V.clearPreview();
  V.hideRanges();
});
// Si otro acaba con tu vehículo mientras lo mueves, su ventana ya no tiene nada que hacer
Hooks.on("deleteToken", (d) => {
  for (const id of ["gas-maneuver", "gas-attack"]) {
    const app = foundry.applications.instances.get(id);
    if (app?.doc?.id === d.id) app.close();
  }
});
Hooks.on("deleteToken", (d) => {
  if (game.users.activeGM?.id !== game.user.id) return;
  const tr = d.parent?.tokens.find((t) => t.flags?.[ID]?.cab === d.id);
  tr?.delete();
});
// Los regalos de los contenedores se descartan tras usarlos una vez (p. 140)
Hooks.on("updateItem", (i, c) => {
  if (
    game.users.activeGM?.id === game.user.id &&
    foundry.utils.getProperty(c, "system.ammo.value") === 0 &&
    i.system.gift &&
    i.flags?.[ID]?.game &&
    i.type !== "perk" &&
    i.actor
  )
    setTimeout(() => i.actor?.items.get(i.id)?.delete(), 500);
});
for (const h of ["createItem", "updateItem", "deleteItem"])
  Hooks.on(h, (i) => {
    const a = i.parent;
    if (a?.team?.sheet?.rendered) a.team.sheet.render();
  });
Hooks.on("preCreateActor", (a, d) => {
  if (a.type === "team" && !d.system?.color)
    a.updateSource({ "system.color": TEAM_COLORS[game.actors.filter((x) => x.type === "team").length % TEAM_COLORS.length] });
});
// Soltar una pieza de equipo o un remolque desde el compendio respeta su encaramiento por defecto; el director recibe permisos coherentes
Hooks.on("updateActor", async (a, c, o, uid) => {
  if (uid !== game.user.id || a.type !== "vehicle" || !game.user.isGM || !foundry.utils.hasProperty(c, "system.teamId")) return;
  const t = a.team;
  if (t) await a.update({ ownership: foundry.utils.deepClone(t.ownership) });
});
// La ficha de un vehículo siniestrado muestra la chatarra; al reaparecer recupera su imagen
Hooks.on("updateActor", (a, c) => {
  const st = foundry.utils.getProperty(c, "system.status");
  if (a.type !== "vehicle" || !st || game.users.activeGM?.id !== game.user.id) return;
  for (const t of a.getActiveTokens(true, true))
    if (!V.isTrailer(t)) {
      const src = st === "siniestro" ? `systems/${ID}/assets/tokens/chatarra.webp` : a.topImg;
      if (t.texture.src !== src) t.update({ "texture.src": src });
    }
});

registraDatos({ NAME });
