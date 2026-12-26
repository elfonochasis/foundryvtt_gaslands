/** La pista: mapas, líneas de salida y meta, circuitos de ejemplo, parrilla y escenografía. */
import { ID, SURFACES, PROPS } from "./config.mjs";
import * as G from "./geometry.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import { askNumber, choose } from "./chat.mjs";
import { asGM, upActor } from "./socket.mjs";
import { spawnProp } from "./attack.mjs";
import { brain } from "./machine.mjs";
import { arrange } from "./rules.mjs";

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
    ? { levels: [{ _id: LEVEL(), name: "Pista", background: { src, color: EARTH } }], initialLevel: LEVEL() }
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
  if (!LEVEL()) return;
  for (const s of game.scenes)
    if (s.grid.units === "mm" && s.grid.distance === 10 && s.grid.size === 50 && !mapOf(s)) await setMap(s, YERMO);
}
/** Circuitos de ejemplo del manual (p. 125), en milímetros sobre una mesa de 120 × 120 cm: líneas [x, y, rumbo], barreras y escombros. */
const CIRCUITS = {
  ocho: {
    name: "Figura de ocho (p. 125)",
    lines: [
      [290, 275, 45],
      [885, 870, 45],
      [855, 285, 135],
      [270, 870, 135],
    ],
    walls: [
      [820, 95, -20],
      [950, 55, -3],
      [1080, 95, 40],
      [975, 670, 90],
      [135, 685, 70],
      [480, 980, 0],
      [810, 1080, 50],
      [915, 1150, 5],
      [1040, 1110, -25],
    ],
    rocks: [
      [410, 615],
      [765, 505],
      [660, 820],
    ],
  },
  lagrima: {
    name: "Forma de lágrima (p. 125)",
    loop: -1, // vuelve a la salida por el otro lado
    lines: [
      [256, 274, 45],
      [645, 823, 45],
      [797, 414, 180],
    ],
    walls: [
      [446, 195, 8],
      [166, 470, 85],
      [185, 607, 90],
      [806, 176, -25],
      [934, 138, -5],
      [1062, 171, 40],
      [593, 1027, 50],
      [697, 1099, 10],
      [825, 1075, -20],
    ],
    rocks: [
      [550, 257],
      [1129, 304],
      [626, 533],
      [858, 652],
    ],
  },
};
/** Crea una pista: mapa propio o el yermo, y si se quiere uno de los circuitos del manual ya montado. */
export async function createTrack() {
  if (!game.user.isGM) return;
  const r = await foundry.applications.api.DialogV2.wait({
    classes: ["gaslands", "gdialog"],
    window: { title: "Nueva pista" },
    rejectClose: false,
    position: { width: 480 },
    content: `<div class="form-group"><label for="gt-n">Nombre</label><input id="gt-n" name="n" value="Pista de Gaslands"></div>
      <div class="form-group"><label for="gt-c">Circuito</label><select id="gt-c" name="c"><option value="">Vacía</option>${Object.entries(
        CIRCUITS,
      )
        .map(([k, c]) => `<option value="${k}">${c.name}</option>`)
        .join("")}</select></div>
      <div class="form-group"><label>Mapa</label><file-picker name="src" type="imagevideo" placeholder="El yermo de Gaslands"></file-picker></div>
      <div class="form-group"><label for="gt-w">Ancho (cm)</label><input id="gt-w" type="number" name="w" value="120" min="40" max="300"></div>
      <div class="form-group"><label for="gt-h">Alto (cm)</label><input id="gt-h" type="number" name="h" value="120" min="40" max="300"></div>
      <p>Con un mapa propio, el alto se ajusta solo a la imagen. Los circuitos del manual usan una mesa de 120 × 120 cm.</p>`,
    buttons: [
      {
        action: "ok",
        label: "Crear la pista",
        default: true,
        callback: (e, b) => {
          const f = b.form.elements;
          return {
            n: f.n.value.trim() || "Pista de Gaslands",
            c: f.c.value,
            src: f.src?.value ?? "",
            w: Number(f.w.value),
            h: Number(f.h.value),
          };
        },
      },
    ],
  });
  if (!r?.w) return;
  const w = r.c ? 120 : size(r.w),
    h = r.c ? 120 : await heightFor(r.src, w, r.h || 120);
  const s = await Scene.implementation.create({
    name: r.n,
    width: w * 50,
    height: h * 50,
    padding: 0,
    ...background(r.src || YERMO),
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
  for (const [i, [x, y, a]] of c.lines.entries()) await drawLine({ x, y, a }, i, i ? 0 : (c.loop ?? 0));
  for (const [x, y, a] of c.walls) await spawnProp("barrera", { x, y, a: a + 90 });
  for (const [x, y] of c.rocks) await spawnProp("roca", { x, y, a: 90 });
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
  if (!canvas.ready) return ui.notifications.warn("Abre una escena.");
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
  if (!canvas.ready) return ui.notifications.warn("Abre una escena.");
  const w = await askNumber("Ajustar la escala", {
    min: 40,
    max: 300,
    value: size(tableSize().w),
    text: "¿Cuántos centímetros de mesa representa el ancho del mapa? Un coche mide 3 × 6 cm y una Recta Larga, 18. El manual juega «Autopistas salvajes» en 120 × 120 cm. Lo que ya esté colocado conserva su sitio en el mapa.",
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
      if (s.def.gate) home[s.id] = posts({ x: q[0], y: q[1], a: s.flags.dir });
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
  await scene.update({ width: w * 50, height: h * 50, padding: 0, grid: GRID });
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
  i === 0 ? (loop ? "Línea de salida y meta" : "Línea de salida") : i === n - 1 && !loop ? "Línea de meta" : `Meta volante ${i}`;
const ghost = (p) => [
  { poly: G.box(p, 8, L), color: "#f2b705", alpha: 0.6, line: "#16181a", shadow: true },
  { poly: [[p.x, p.y], G.move([p.x, p.y], p.a, 40)], open: true, color: "#ffc22e", width: 8 },
];
async function drawLine(q, gate, loop = 0) {
  const r = await V.drawSurface("meta", G.box(q, 8, L), { text: "", flags: { gate, dir: q.a, loop } }),
    d = r?.[0] && (await fromUuid(r[0]));
  if (d) for (const [end, p] of Object.entries(posts(q))) await spawnProp("meta", p, { flags: { line: d.id, end } });
}
const posts = (q) => ({
  a: { ...at(G.move([q.x, q.y], q.a - 90, L / 2 + 5)), a: 90 },
  b: { ...at(G.move([q.x, q.y], q.a + 90, L / 2 + 5)), a: 90 },
});
const at = ([x, y]) => ({ x, y });
export async function placeGate() {
  const n = lines().length,
    q = await V.pickPose({
      hint: `${n ? `Línea ${n + 1} del circuito` : "Línea de salida"}: la flecha marca el sentido de la carrera.`,
      draw: ghost,
    });
  if (q) await drawLine(q, n);
}
export const lineAction = {
  async move(id) {
    const g = lines().find((x) => x.id === id);
    if (!g) return;
    const q = await V.pickPose({
      start: poseOfLine(g.flags),
      hint: "Nuevo sitio de la línea: la flecha marca el sentido de la carrera.",
      draw: ghost,
    });
    if (!q) return;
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
    p = posts(poseOfLine(g.flags));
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
    loops: i || O.length < 2 ? null : [[0, "Solo es la salida"], [1, "También es la meta"], [-1, "También es la meta, llegando de vuelta"]].map(([v, label]) => ({ v, label, on: v === loop })), // prettier-ignore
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
    if (!a.system.teamId && on) ui.notifications.warn(`${a.name} no pertenece a ninguna escudería.`);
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
  if (racing()) return (ui.notifications.warn("La carrera está en marcha: termínala antes de rehacer la parrilla."), false);
  if (!entries().length) return (ui.notifications.warn("Apunta antes algún vehículo."), false);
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
        ui.notifications.error("La parrilla no cabe detrás de la salida: aleja la línea del borde o despeja la escenografía."),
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
export async function placeProp(kind) {
  const [n, , w, l] = PROPS[kind],
    q = await V.pickPose({
      start: { x: 0, y: 0, a: 90 },
      hint: `${n}: clic para colocar, rueda para girar.`,
      draw: (p) => [{ poly: G.box(p, l, w), color: "#f2b705", alpha: 0.5 }],
    });
  if (!q) return;
  const own = ["reaparicion", "bandera"].includes(kind)
      ? [...new Set([...P.race().order, ...V.vehicleTokens().map((t) => t.actor.system.teamId)].filter((id) => team(id)))]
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
