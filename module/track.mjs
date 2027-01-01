/** La pista: mapas, líneas de salida y meta, circuitos de ejemplo, parrilla y escenografía. */
import { ID, SURFACES, PROPS, ROADS, RAILS } from "./config.mjs";
import * as G from "./geometry.mjs";
import * as K from "./road.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import { askNumber, choose } from "./chat.mjs";
import { asGM, upActor } from "./socket.mjs";
import { spawnProp } from "./attack.mjs";
import { brain } from "./machine.mjs";
import { arrange } from "./rules.mjs";
import { CIRCUITS, OFF } from "./data/circuits.mjs";
import { t as trI18n, registraDatos } from "./i18n.mjs";

const team = (id) => game.actors.get(id),
  save = (data) => asGM("race", { data }),
  YERMO = `systems/${ID}/assets/ui/yermo.webp`,
  EARTH = "#6b5f4e",
  // 10 mm por casilla de 50 px: 1 cm en la mesa = 1 casilla
  GRID = { type: 0, size: 50, distance: 10, units: "mm" },
  PX = 5,
  size = (cm) => Math.max(40, Math.min(300, cm || 120));

/* ───── Mapas ───── */
/** Foundry 14 guarda el fondo en el nivel de la escena y descarta sin avisar el formato de la 13. */
const LEVEL = () => Scene.implementation.metadata?.defaultLevelId;
const background = (src) =>
  LEVEL()
    ? { levels: [{ _id: LEVEL(), name: trI18n("gaslands.UI.Pista"), background: { src, color: EARTH } }], initialLevel: LEVEL() }
    : { background: { src }, backgroundColor: EARTH };
const mapOf = (scene) => (LEVEL() ? scene.levels?.contents[0]?.background?.src : scene.background?.src);
export async function setMap(scene, src) {
  if (!LEVEL()) return scene.update({ "background.src": src });
  const l = scene.levels.contents[0];
  return l
    ? scene.updateEmbeddedDocuments("Level", [{ _id: l.id, "background.src": src }])
    : scene.createEmbeddedDocuments("Level", background(src).levels, { keepId: true });
}
/** Las pistas creadas con versiones anteriores en Foundry 14 nacieron sin fondo. */
export async function repairMaps() {
  for (const s of game.scenes) {
    const old = /assets\/mapas\/(ocho|lagrima|autopista)\.webp$/.exec(mapOf(s) ?? "")?.[1]; // la 1.9 traía el asfalto pintado en el mapa
    if (!old) continue;
    await s.update({ [`flags.${ID}.roads`]: circuitRoads(old) });
    await setMap(s, YERMO);
  }
  if (!LEVEL()) return;
  for (const s of game.scenes)
    if (s.grid.units === "mm" && s.grid.distance === 10 && s.grid.size === 50 && !mapOf(s)) await setMap(s, YERMO);
}
/** Mapas incluidos: 120 × 120 cm dibujados a escala. */
const MAP = (n) => `systems/${ID}/assets/mapas/${n}.webp`,
  MAPS = { "": "El yermo", autopista: "Autopista abandonada", arena: "Arena de hormigón" };
/** Carreteras de un circuito del manual, llevadas al centro de la mesa, o la autopista que cruza la mesa. */
const circuitRoads = (c) =>
  c === "autopista"
    ? [{ kind: "autopista", w: ROADS.autopista.w, loop: false, pts: [[600, 1260], [600, -60]] }] // prettier-ignore
    : (CIRCUITS[c]?.roads ?? []).map((pts) => ({
        kind: "asfalto",
        w: ROADS.asfalto.w,
        loop: false,
        pts: pts.map(([x, y]) => [x + OFF, y + OFF]),
      }));
/** Crea una pista: mapa propio o el yermo, y si se quiere uno de los circuitos del manual ya montado. */
export async function createTrack() {
  if (!game.user.isGM) return;
  const r = await foundry.applications.api.DialogV2.wait({
    classes: ["gaslands", "gdialog"],
    window: { title: trI18n("gaslands.UI.NuevaPista") },
    rejectClose: false,
    position: { width: 480 },
    content: `<div class="form-group"><label for="gt-n">${trI18n("gaslands.UI.Nombre")}</label><input id="gt-n" name="n" value="Pista de Gaslands"></div>
      <div class="form-group"><label for="gt-c">${trI18n("gaslands.UI.Circuito")}</label><select id="gt-c" name="c"><option value="">${trI18n("gaslands.UI.Vacia")}</option>${Object.entries(
        CIRCUITS,
      )
        .map(([k, c]) => `<option value="${k}">${c.name}</option>`)
        .join("")}</select></div>
      <div class="form-group"><label for="gt-m">${trI18n("gaslands.UI.Mapa")}</label><select id="gt-m" name="m">${Object.entries(MAPS)
        .map(([k, n]) => `<option value="${k}">${n}</option>`)
        .join("")}</select></div>
      <div class="form-group"><label>${trI18n("gaslands.UI.MapaPropio")}</label><file-picker name="src" type="imagevideo" placeholder="${trI18n("gaslands.UI.Opcional")}"></file-picker></div>
      <div class="form-group"><label for="gt-w">${trI18n("gaslands.UI.AnchoCm")}</label><input id="gt-w" type="number" name="w" value="120" min="40" max="300"></div>
      <div class="form-group"><label for="gt-h">${trI18n("gaslands.UI.AltoCm")}</label><input id="gt-h" type="number" name="h" value="120" min="40" max="300"></div>
      <p>${trI18n("gaslands.UI.ConUnMapaPropioElAlto")}</p>`,
    buttons: [
      {
        action: "ok",
        label: trI18n("gaslands.UI.CrearLaPista"),
        default: true,
        callback: (e, b) => {
          const f = b.form.elements;
          return {
            n: f.n.value.trim() || trI18n("gaslands.UI.PistaDeGaslands"),
            c: f.c.value,
            m: f.m.value,
            src: f.src?.value ?? "",
            w: Number(f.w.value),
            h: Number(f.h.value),
          };
        },
      },
    ],
  });
  if (!r?.w) return;
  const own = r.src || (!r.c && r.m === "arena" && MAP(r.m)),
    w = r.c ? 120 : size(r.w),
    h = r.c ? 120 : await heightFor(own, w, r.h || 120);
  const s = await Scene.implementation.create({
    name: r.n,
    width: w * 50,
    height: h * 50,
    padding: 0,
    ...background(own || YERMO),
    flags: { [ID]: { roads: r.src && !r.c ? [] : circuitRoads(r.c || r.m) } },
    grid: { ...GRID, alpha: 0 },
    tokenVision: false,
    fog: LEVEL() ? { mode: 0 } : { exploration: false },
    environment: { globalLight: { enabled: true } },
  });
  await s.view();
  if (r.c) await buildCircuit(CIRCUITS[r.c]);
  return s;
}
async function buildCircuit(c) {
  for (const [i, [x, y, a]] of c.lines.entries()) await drawLine({ x: x + OFF, y: y + OFF, a }, i, i ? 0 : (c.loop ?? 0));
  for (const [x, y, a, w, l] of c.rocks)
    await spawnProp("escombros", { x: x + OFF, y: y + OFF, a: a + 90 }, { overrides: { size: { w, l } } });
  // las barreras del dibujo quedan sueltas: aquí van al arcén más cercano
  for (const [x, y, a] of c.walls) {
    const p = { x: x + OFF, y: y + OFF, a: a + 90 };
    await spawnProp("quitamiedos", toShoulder("quitamiedos", p, { reach: 200 }) ?? p);
  }
}
/** Medida de la mesa en cm. */
export const tableSize = () => {
  const { x0, y0, x1, y1 } = V.tableRect();
  return { w: Math.round((x1 - x0) / 10), h: Math.round((y1 - y0) / 10) };
};
/** Alto de la mesa para un ancho, respetando la proporción del mapa. */
async function heightFor(src, w, fallback) {
  const t = src && (await foundry.canvas.loadTexture(src).catch(() => null));
  return size(Math.round(t ? (w * t.height) / t.width : fallback));
}
/** Cambia el mapa de la escena que se está viendo. */
export function changeMap() {
  if (!canvas.ready) return ui.notifications.warn(trI18n("gaslands.UI.AbreUnaEscena"));
  const Picker = foundry.applications.apps.FilePicker.implementation;
  return new Picker({
    type: "imagevideo",
    current: mapOf(canvas.scene) ?? "",
    callback: async (src) => {
      await setMap(canvas.scene, src);
      await rescale(tableSize().w, src);
    },
  }).browse();
}
/** Pone un mapa cualquiera a la escala de las plantillas: 1 casilla = 1 cm. */
export async function fitTable() {
  if (!canvas.ready) return ui.notifications.warn(trI18n("gaslands.UI.AbreUnaEscena"));
  const w = await askNumber(trI18n("gaslands.UI.AjustarLaEscala"), {
    min: 40,
    max: 300,
    value: size(tableSize().w),
    text: trI18n("gaslands.UI.CuantosCentimetrosDeMesaRepresentaEl"),
  });
  if (w) await rescale(size(w), mapOf(canvas.scene));
}
/** Cambia las medidas de la mesa; vehículos, escenografía y líneas guardan su tamaño real y su sitio relativo. */
async function rescale(w, src) {
  const scene = canvas.scene,
    T = V.tableRect(),
    now = tableSize(),
    h = await heightFor(src, w, (w * now.h) / now.w),
    go = ([x, y]) => [((x - T.x0) / (T.x1 - T.x0)) * w * 10, ((y - T.y0) / (T.y1 - T.y0)) * h * 10],
    opt = { animate: false, [ID]: { fit: true } },
    home = {},
    draws = V.surfaces().map((s) => {
      const c = s.poly.slice(0, 4).reduce((o, p) => [o[0] + p[0] / 4, o[1] + p[1] / 4], [0, 0]),
        q = go(c);
      if (s.def.gate)
        home[s.id] = posts({ x: q[0], y: q[1], a: s.flags.dir }, postSize(scene.tokens.filter((t) => t.flags?.[ID]?.line === s.id)));
      return {
        _id: s.id,
        ...V.shapeData(
          s.poly.map(([x, y]) => [x - c[0] + q[0], y - c[1] + q[1]]),
          PX,
        ),
        rotation: 0,
        ...(s.def.gate ? { [`flags.${ID}.dir`]: s.flags.dir } : {}),
      };
    }),
    toks = scene.tokens
      .filter((t) => t.actor?.system.size)
      .map((t) => {
        const p = V.poseOf(t),
          z = V.sizeOf(t),
          [x, y] = go([p.x, p.y]),
          { x: px, y: py } = home[t.flags?.[ID]?.line]?.[t.flags[ID].end] ?? { x, y },
          d = { width: Math.round((z.w / 10) * 2) / 2, height: Math.round((z.l / 10) * 2) / 2 };
        return { _id: t.id, ...d, x: Math.round(px * PX - (d.width * 50) / 2), y: Math.round(py * PX - (d.height * 50) / 2) };
      });
  await scene.update({
    width: w * 50,
    height: h * 50,
    padding: 0,
    grid: GRID,
    [`flags.${ID}.roads`]: V.roads(scene).map((r) => ({ ...r, pts: r.pts.map(go) })),
  });
  if (draws.length) await scene.updateEmbeddedDocuments("Drawing", draws, opt);
  if (toks.length) await scene.updateEmbeddedDocuments("Token", toks, opt);
}

/* ───── Líneas de salida, metas volantes y meta ───── */
const L = G.RANGE_MM.largo;
const lines = () =>
  V.surfaces()
    .filter((s) => s.def.gate)
    .sort((a, b) => a.flags.gate - b.flags.gate);
const poseOfLine = ({ a, b, dir }) => ({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, a: dir });
/** Nombre de cada línea según su sitio en el circuito. */
export const lineName = (i, n, loop) =>
  i === 0 ? (loop ? trI18n("gaslands.UI.LineaDeSalidaYMeta") : trI18n("gaslands.UI.LineaDeSalida")) : i === n - 1 && !loop ? trI18n("gaslands.UI.LineaDeMeta") : trI18n("gaslands.UI.MetaVolanteI", { i });
const ghost = (p) => [
  { poly: G.box(p, 8, L), color: "#f2b705", alpha: 0.6, line: "#16181a", shadow: true },
  { poly: [[p.x, p.y], G.move([p.x, p.y], p.a, 40)], open: true, color: "#ffc22e", width: 8 },
];
async function drawLine(q, gate, loop = 0) {
  const r = await V.drawSurface("meta", G.box(q, 8, L), { text: "", flags: { gate, dir: q.a, loop } }),
    d = r?.[0] && (await fromUuid(r[0]));
  if (d) for (const [end, p] of Object.entries(posts(q))) await spawnProp("meta", p, { flags: { line: d.id, end } });
}
const posts = (q, w = PROPS.meta[2]) => G.gatePosts(q, w);
const postSize = (T) => (T[0] ? V.sizeOf(T[0]).w : undefined);
export async function placeGate() {
  const n = lines().length,
    q = await V.pickPose({
      hint: trI18n("gaslands.UI.PLaFlechaMarcaElSentido", { p: n ? trI18n("gaslands.UI.LineaPDelCircuito", { p: n + 1 }) : trI18n("gaslands.UI.LineaDeSalida") }),
      draw: ghost,
      ...acrossRoad,
    });
  if (!q) return false;
  await openGate(q);
  await drawLine(q, n);
  return true;
}
/** Sobre una carretera la línea la cruza en perpendicular y centrada; la rueda le da la vuelta. */
const underLine = (p) => {
  const c = K.closest(V.roads(), [p.x, p.y]);
  return c?.gap <= 0 ? K.at(K.axis(c.road), c.s) : null;
};
const acrossRoad = {
  step: (p) => (underLine(p) ? 180 : 15),
  snap: (p) => {
    const q = underLine(p);
    return q ? { x: q.x, y: q.y, a: G.norm(q.a + (Math.abs(G.norm(p.a)) > 90 ? 180 : 0)) } : p;
  },
};
/** Retira los quitamiedos que quedan donde van los postes. */
async function openGate(q) {
  const P = Object.values(posts(q)).map((p) => G.box(p, PROPS.meta[2], PROPS.meta[2])),
    ids = railTokens()
      .filter((t) => P.some((b) => G.overlap(b, V.boxOf(t))))
      .map((t) => t.id);
  if (ids.length) await canvas.scene.deleteEmbeddedDocuments("Token", ids);
}
export const lineAction = {
  async move(id) {
    const g = lines().find((x) => x.id === id);
    if (!g) return;
    const from = poseOfLine(g.flags),
      u = underLine(from),
      q = await V.pickPose({
        start: u ? { ...from, a: G.norm(from.a - u.a) } : from,
        hint: trI18n("gaslands.UI.NuevoSitioDeLaLineaLa"),
        draw: ghost,
        ...acrossRoad,
      });
    if (!q) return;
    await openGate(q);
    await canvas.scene.updateEmbeddedDocuments("Drawing", [
      { _id: id, ...V.shapeData(G.box(q, 8, L)), rotation: 0, [`flags.${ID}.dir`]: q.a },
    ]);
  },
  async up(id) {
    const O = lines(),
      i = O.findIndex((x) => x.id === id);
    if (i > 0) [O[i - 1], O[i]] = [O[i], O[i - 1]];
    await renumber(O);
  },
  async remove(id) {
    await canvas.scene.deleteEmbeddedDocuments("Drawing", [id]);
    await renumber(lines());
  },
  async loop(id, v) {
    await canvas.scene.updateEmbeddedDocuments("Drawing", [{ _id: id, [`flags.${ID}.loop`]: Number(v) }]);
  },
};
const renumber = (O) => {
  const loop = O.find((x) => x.flags.loop)?.flags.loop ?? 0;
  return canvas.scene.updateEmbeddedDocuments(
    "Drawing",
    O.map((x, i) => ({ _id: x.id, [`flags.${ID}.gate`]: i, [`flags.${ID}.loop`]: i ? 0 : loop })),
  );
};
/** Los postes acompañan a su línea cuando el director la arrastra o la gira. */
export async function followLine(d, gone = false) {
  if (!d.flags?.[ID]?.surface || d.flags[ID].surface !== "meta") return;
  const T = d.parent.tokens.filter((t) => t.flags?.[ID]?.line === d.id);
  if (!T.length) return;
  if (gone)
    return d.parent.deleteEmbeddedDocuments(
      "Token",
      T.map((t) => t.id),
    );
  if (d.parent !== canvas.scene) return;
  const g = lines().find((x) => x.id === d.id),
    p = posts(poseOfLine(g.flags), postSize(T));
  await d.parent.updateEmbeddedDocuments(
    "Token",
    T.map((t) => ({ _id: t.id, ...V.docFrom(t, p[t.flags[ID].end]) })),
    { animate: false },
  );
}
export const linePanel = () => {
  const O = canvas.ready ? lines() : [],
    loop = O[0]?.flags.loop ?? 0;
  return O.map((x, i) => ({
    id: x.id,
    n: i,
    name: lineName(i, O.length, loop),
    first: !i,
    loops: i || O.length < 2 ? null : [[0, trI18n("gaslands.UI.SoloEsLaSalida")], [1, trI18n("gaslands.UI.TambienEsLaMeta")], [-1, trI18n("gaslands.UI.TambienEsLaMetaLlegandoDe")]].map(([v, label]) => ({ v, label, on: v === loop })), // prettier-ignore
  }));
};

/* ───── Parrilla de salida (p. 126) ───── */
const racing = () => !!P.race().round && !P.race().winner;
/** Vehículos apuntados, en el orden en que se colocan: por turnos desde la pole. */
export function entries() {
  const r = P.race(),
    cars = (r.grid ?? []).map((id) => game.actors.get(id)).filter((a) => a?.type === "vehicle" && a.team),
    order = [...r.order, ...cars.map((a) => a.system.teamId)].filter(
      (id, i, all) => all.indexOf(id) === i && cars.some((a) => a.system.teamId === id),
    ),
    i = Math.max(0, order.indexOf(r.pole));
  return arrange(
    [...order.slice(i), ...order.slice(0, i)],
    cars.map((a) => ({ id: a.id, team: a.system.teamId, a })),
  );
}
/** Apunta o quita vehículos de la carrera. */
export async function enter(ids, on) {
  const g = new Set(P.race().grid ?? []);
  for (const id of ids) {
    const a = game.actors.get(id);
    if (!a?.isMine()) continue;
    if (!a.system.teamId && on) ui.notifications.warn(trI18n("gaslands.UI.NameNoPerteneceANingunaEscuderia", { name: a.name }));
    else g[on ? "add" : "delete"](id);
  }
  await save({ grid: [...g] });
}
/** Adelanta un vehículo respecto a los demás de su escudería. */
export async function advance(id) {
  const g = [...P.race().grid],
    a = game.actors.get(id),
    i = g.indexOf(id),
    j = g.findLastIndex((x, k) => k < i && game.actors.get(x)?.system.teamId === a.system.teamId);
  if (j < 0 || !a.isMine()) return;
  [g[i], g[j]] = [g[j], g[i]];
  await save({ grid: g });
}
export async function drawPole() {
  const L = [...new Set(entries().map((e) => e.team))];
  if (L.length) await save({ pole: L[Math.floor(foundry.dice.MersenneTwister.random() * L.length)] });
}
const footprint = (a) => ({
  w: a.system.size.w,
  l: a.system.size.l + (a.hasTrailer ? (a.system.category === "camion-de-guerra" ? 150 : 80) : 0),
  nose: a.system.size.l,
});
/** Coloca a los apuntados tras la línea de salida o, si no la hay, los reparte por la mesa. */
export async function placeGrid() {
  if (!game.user.isGM || !canvas.ready) return false;
  if (racing()) return (ui.notifications.warn(trI18n("gaslands.UI.LaCarreraEstaEnMarchaTerminala")), false);
  if (!entries().length) return (ui.notifications.warn(trI18n("gaslands.UI.ApuntaAntesAlgunVehiculo")), false);
  if (!P.race().pole || !entries().some((e) => e.team === P.race().pole)) await drawPole();
  const L = entries(),
    line = lines()[0],
    T = V.tableRect(),
    ours = new Set(L.map((e) => e.id)),
    boxes = canvas.scene.tokens.filter((t) => t.actor?.type === "prop" && t.actor.system.solid).map(V.boxOf);
  const spots =
    line &&
    G.gridPoses(
      poseOfLine(line.flags),
      new Set(L.map((e) => e.team)).size,
      L.map((e) => footprint(e.a)),
    );
  if (spots) {
    const bad = spots.some(
      (p) => p.box.some(([x, y]) => x < T.x0 || y < T.y0 || x > T.x1 || y > T.y1) || boxes.some((b) => G.overlap(b, p.box)),
    );
    if (bad)
      return (
        ui.notifications.error(trI18n("gaslands.UI.LaParrillaNoCabeDetrasDe")),
        false
      );
  }
  // fuera de la escena quien no corre
  for (const t of canvas.scene.tokens.filter(
    (t) => t.actor?.type === "vehicle" && t.actor.team && !V.isTrailer(t) && !ours.has(t.actor.id),
  ))
    await t.delete();
  for (const [i, e] of L.entries()) {
    if (!e.a.alive) await upActor(e.a, { "system.status": "activo", "system.hull.value": e.a.system.hull.max });
    await upActor(e.a, { "system.gates": 0 });
    if (!spots) continue;
    const t = P.tokenFor(e.a);
    if (!t) await V.spawnVehicle(e.a, spots[i].pose);
    else {
      await V.placeToken(t, spots[i].pose);
      const tr = V.trailerOf(t);
      if (tr) await V.placeToken(tr, G.attachTrailer(spots[i].pose, V.sizeOf(t).l, V.sizeOf(tr).l));
    }
  }
  if (!spots) for (const id of new Set(L.map((e) => e.team))) await brain.deploy(team(id), ours);
  return true;
}

/* ───── Escenografía ───── */
const railTokens = () => canvas.scene.tokens.filter((t) => t.actor?.type === "prop" && RAILS.includes(t.actor.system.kind));
/** Contornos de lo que ya ocupa sitio en la mesa, salvo las fichas indicadas. */
export const solids = (skip = []) =>
  canvas.scene.tokens.filter((t) => t.actor?.type === "prop" && t.actor.system.solid && !skip.includes(t.id)).map(V.boxOf);
/** Arcén que le toca a una pieza, o null si no hay carretera cerca. */
export const toShoulder = (kind, p, { reach, skip, others = solids(skip) } = {}) =>
  K.shoulder(V.roads(), [p.x, p.y], { len: PROPS[kind][2], deep: PROPS[kind][3], reach, others });
export const railShape = (kind, p, ok = true) => ({ poly: G.box(p, PROPS[kind][3], PROPS[kind][2]), color: ok ? "#f2b705" : "#c4261d", alpha: 0.5 }); // prettier-ignore
/** Un quitamiedos arrastrado encima o al lado de una carretera va a su arcén; los colocados con Alt se quedan donde están. */
export async function settle(t) {
  const kind = t.actor?.system.kind;
  if (t.parent !== canvas.scene || !RAILS.includes(kind) || t.flags?.[ID]?.free) return;
  const p = V.poseOf(t),
    q = toShoulder(kind, p, { skip: [t.id] });
  if (!q || (G.dist([p.x, p.y], [q.x, q.y]) < 6 && Math.abs(G.norm(p.a - q.a)) < 4)) return;
  await t.parent.updateEmbeddedDocuments("Token", [{ _id: t.id, ...V.docFrom(t, q) }], { animate: false, [ID]: { fit: true } });
}
/** Guarda las carreteras y pone en su sitio lo que dependía de ellas: before y after son la que cambia (null si es nueva o se borra). */
export async function saveRoads(list, before = null, after = null) {
  const scene = canvas.scene,
    mine = (x, y) => before && K.closest(V.roads(), [x, y])?.road === before,
    opt = { animate: false, [ID]: { fit: true } },
    G0 = before && after ? lines().filter((g) => ((q) => mine(q.x, q.y) && underLine(q))(poseOfLine(g.flags))) : [],
    R0 = railTokens().filter((t) => !t.flags?.[ID]?.free),
    along = new Set(R0.filter((t) => ((p) => mine(p.x, p.y) && K.closest(V.roads(), [p.x, p.y]).gap < 40)(V.poseOf(t))).map((t) => t.id)),
    gone = [],
    moved = [];
  for (const g of G0) {
    const q = K.follow(before, after, poseOfLine(g.flags));
    await scene.updateEmbeddedDocuments("Drawing", [{ _id: g.id, ...V.shapeData(G.box(q, 8, L)), rotation: 0, [`flags.${ID}.dir`]: q.a }]);
    await followLine(scene.drawings.get(g.id));
  }
  await scene.update({ [`flags.${ID}.roads`]: list });
  const others = solids(R0.map((t) => t.id));
  for (const t of R0) {
    const kind = t.actor.system.kind,
      p = V.poseOf(t),
      at = along.has(t.id) ? (after ? K.follow(before, after, p) : null) : p,
      onIt = at && (along.has(t.id) || !K.fits(list, V.boxOf(t))),
      q = onIt ? toShoulder(kind, at, { others }) : at;
    if (!q) gone.push(t.id);
    else {
      others.push(G.box(q, PROPS[kind][3], PROPS[kind][2]));
      if (q !== p) moved.push({ _id: t.id, ...V.docFrom(t, q) });
    }
  }
  if (moved.length) await scene.updateEmbeddedDocuments("Token", moved, opt);
  if (gone.length) await scene.deleteEmbeddedDocuments("Token", gone);
}
export async function placeProp(kind) {
  const [n, , w, l, s] = PROPS[kind],
    rail = RAILS.includes(kind),
    others = s.solid === false ? [] : solids(),
    q = await V.pickPose({
      start: { x: 0, y: 0, a: 90 },
      hint: rail ? trI18n("gaslands.UI.NJuntoAUnaCarreteraSe", { n }) : trI18n("gaslands.UI.NClicParaColocarRuedaPara", { n }),
      snap: rail && V.roads().length ? (p) => toShoulder(kind, p, { others }) ?? p : null,
      valid: (p) => !others.some((o) => G.overlap(o, G.box(p, l, w))) && (!rail || p.free || K.fits(V.roads(), G.box(p, l, w))),
      draw: (p, ok) => [railShape(kind, p, ok)],
    });
  if (!q) return;
  const own = ["reaparicion", "bandera"].includes(kind)
      ? [...new Set([...P.race().order, ...V.vehicleTokens().map((t) => t.actor.system.teamId)].filter((id) => team(id)))]
      : [],
    teamId = own.length
      ? ((await choose(trI18n("gaslands.UI.NDeQuienEs", { n }), [
          { value: "", label: trI18n("gaslands.UI.DeNadie") },
          ...own.map((id) => ({ value: id, label: team(id).name })),
        ])) ?? "")
      : "";
  await spawnProp(kind, q, { teamId, flags: q.free ? { free: true } : {} });
  return true;
}
export async function placeSurface(kind) {
  if (canvas.drawings?.controlled?.length) return V.convertSelected(kind);
  const w = await askNumber(`${SURFACES[kind].name}: ancho (mm)`, {
      min: 20,
      max: 3000,
      value: 150,
      text: trI18n("gaslands.UI.TambienPuedesSeleccionarDibujosYaHechos"),
    }),
    l = w ? await askNumber(trI18n("gaslands.UI.LargoMm"), { min: 20, max: 3000, value: 150 }) : 0;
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
    hint: trI18n("gaslands.UI.ClicParaColocarRuedaParaGirar2"),
    draw: (p) => [{ poly: G.toWorld(shape, p), color: SURFACES[kind].color, alpha: 0.5 }],
  });
  if (q) await V.drawSurface(kind, G.toWorld(shape, q));
}

registraDatos({ MAPS });
