/** Capa de unión con el lienzo: poses en milímetros, obstáculos, previsualizaciones y colocación interactiva. */
import { ID, SURFACES, ROADS, setting, icon } from "./config.mjs";
import { auto, brain } from "./machine.mjs";
import * as G from "./geometry.mjs";
import { axis, strip, edgeFree, onRoad, bend } from "./road.mjs";
import { upToken, asGM } from "./socket.mjs";
import { fx } from "./fx.mjs";
import { t as trI18n } from "./i18n.mjs";

/** Píxeles por milímetro de la escena vista. */
export const pxmm = () => (canvas.scene.grid.units === "mm" ? canvas.dimensions.distancePixels : canvas.dimensions.size / 10);
const col = (c) => Number.parseInt(String(c).replace("#", ""), 16) || 0;
export const sizeOf = (d) => {
  const s = canvas.dimensions.size,
    k = pxmm();
  return { w: (d.width * s) / k, l: (d.height * s) / k };
};
/** El arte mira hacia abajo con rotación 0, igual que espera Foundry: rumbo = rotación + 90. */
export function poseOf(d) {
  const s = canvas.dimensions.size,
    k = pxmm(),
    o = d._source ?? d;
  return { x: (o.x + (d.width * s) / 2) / k, y: (o.y + (d.height * s) / 2) / k, a: G.norm(o.rotation + 90) };
}
export function docFrom(d, p) {
  const s = canvas.dimensions.size,
    k = pxmm();
  return {
    x: Math.round(p.x * k - (d.width * s) / 2),
    y: Math.round(p.y * k - (d.height * s) / 2),
    rotation: (((p.a - 90) % 360) + 360) % 360,
  };
}
export const boxOf = (d) => {
  const { w, l } = sizeOf(d);
  return G.box(poseOf(d), l, w);
};
/** Una ficha retirada mientras tanto (explosión, salida de la mesa) ya no se mueve. */
export const placeToken = async (d, p, path = null) => d.parent?.tokens.get(d.id) && upToken(d, docFrom(d, p), path && thin(path));
/** Recorrido reducido a los puntos que hacen falta para animarlo en todas las pantallas. */
const thin = (path) => {
  const n = Math.min(24, path.length - 1);
  return Array.from({ length: n + 1 }, (_, i) => path[Math.round((i * (path.length - 1)) / n)]).map((p) =>
    [p.x, p.y, p.a].map((v) => Math.round(v * 10) / 10),
  );
};
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const lengths = (path) => path.reduce((L, p, i) => [...L, i ? L[i - 1] + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : 0], []);
/** Duración del recorrido en ms: lo justo para seguirlo con la vista. */
export const driveTime = (path) => (calm() || document.hidden ? 0 : Math.max(450, Math.min(1200, lengths(path).at(-1) * 3.5)));
/** Cada cliente ve al vehículo recorrer la plantilla: una copia de su arte viaja mientras la ficha espera ya en su sitio. */
export function animatePath(doc, path) {
  const o = doc.object,
    tex = o?.mesh?.texture ?? o?.texture,
    ms = driveTime(path);
  if (!o || !tex || !ms || o.visible === false) return;
  const L = lengths(path),
    total = L.at(-1),
    k = pxmm(),
    { w, l } = sizeOf(doc),
    box = new PIXI.Container(),
    marks = new PIXI.Graphics(),
    car = new PIXI.Sprite(tex),
    t0 = performance.now();
  if (!total) return;
  car.anchor.set(0.5);
  car.width = w * k;
  car.height = l * k;
  if (o.mesh?.tint != null) car.tint = o.mesh.tint;
  marks.lineStyle(2.5 * k, 0x16181a, 0.3);
  const wheels = [-1, 1].map((side) => [-l * 0.32, side * w * 0.36]);
  let last = null;
  const put = (x, y, a) => {
    car.position.set(x * k, y * k);
    car.angle = a - 90;
    const now = G.toWorld(wheels, { x, y, a }).map(([u, v]) => [u * k, v * k]); // rodada de las ruedas traseras
    if (last) now.forEach((p, i) => marks.moveTo(...last[i]).lineTo(...p));
    last = now;
  };
  box.addChild(marks, car);
  box.eventMode = "none";
  parent().addChild(box);
  const hide = (v) => {
    if (o.mesh && !o.mesh.destroyed) o.mesh.renderable = v;
    if (o._gas && !o._gas.destroyed) o._gas.visible = v;
  };
  hide(false);
  const tick = () => {
    if (box.destroyed) {
      hide(true); // cambio de escena a mitad de camino
      return canvas.app.ticker.remove(tick);
    }
    const t = (performance.now() - t0) / ms;
    if (t < 1) {
      const d = total * (1 - (1 - t) ** 2);
      let i = 1;
      while (i < L.length - 1 && L[i] < d) i++;
      const f = L[i] > L[i - 1] ? (d - L[i - 1]) / (L[i] - L[i - 1]) : 1,
        [p, q] = [path[i - 1], path[i]];
      put(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + G.norm(q[2] - p[2]) * f);
      return;
    }
    if (car.visible) {
      put(...path.at(-1));
      car.visible = false;
      hide(true);
    }
    marks.alpha = Math.max(0, 1 - (t - 1) * 0.5);
    if (marks.alpha > 0) return;
    canvas.app.ticker.remove(tick);
    box.destroy({ children: true });
  };
  tick();
  canvas.app.ticker.add(tick);
}

/** Rectángulo de la mesa en mm. */
export const tableRect = () => {
  const R = canvas.dimensions.sceneRect,
    k = pxmm();
  return { x0: R.x / k, y0: R.y / k, x1: (R.x + R.width) / k, y1: (R.y + R.height) / k };
};
export const isTrailer = (d) => !!d?.flags?.[ID]?.cab;
export const trailerOf = (d) => canvas.scene.tokens.find((t) => t.flags?.[ID]?.cab === d.id) ?? null;
export const cabOf = (d) => (isTrailer(d) ? (canvas.scene.tokens.get(d.flags[ID].cab) ?? d) : d);
export const vehicleTokens = () =>
  canvas.scene.tokens.filter((t) => t.actor?.type === "vehicle" && t.actor.system.status === "activo" && !isTrailer(t));
export const enemyOf = (a, b) => a.system.teamId !== b.system.teamId || !a.system.teamId;
/** Distancia en mm entre dos fichas contando sus remolques. */
export function tokenGap(a, b) {
  const A = [a, trailerOf(a)].filter(Boolean).map(boxOf),
    B = [b, trailerOf(b)].filter(Boolean).map(boxOf);
  return Math.min(...A.flatMap((x) => B.map((y) => G.gap(x, y))));
}
export const within = (a, range, filter = () => true) =>
  vehicleTokens().filter((t) => t.id !== a.id && filter(t.actor) && tokenGap(a, t) <= G.RANGE_MM[range]);

/** Obstrucciones para un vehículo: vehículos, chatarra y obstáculos (p. 45). Quien vuela ni bloquea ni se bloquea, salvo con obstáculos altos (p. 70). */
export function obstacles(self, { ignoreContact = true } = {}) {
  const r = setting("race"),
    me = self.actor,
    mine = new Set([self.id, trailerOf(self)?.id]),
    out = [],
    my = [self, trailerOf(self)].filter(Boolean).map(boxOf);
  for (const t of canvas.scene.tokens) {
    const a = t.actor;
    if (!a || mine.has(t.id) || t.hidden) continue;
    const s = a.system,
      wreck = a.type === "vehicle" && s.status === "siniestro";
    if (a.type === "vehicle" && !wreck && (s.status !== "activo" || a.flying || s.ghost || me.system.ghost || me.flying || s.zigzag))
      continue;
    if (
      a.type === "prop" &&
      (!s.solid || (s.kind === "bandera" && r.scenario === "choque-monster" && r.sc?.monster && r.sc.monster === me.system.teamId))
    )
      continue; // p. 148: el monstruo ignora las banderas
    if (!["vehicle", "prop"].includes(a.type)) continue;
    if (me.flying && !(a.type === "prop" && s.high)) continue;
    const poly = boxOf(t),
      touch = my.some((b) => G.touching(b, poly));
    out.push({ id: t.id, poly, ignored: ignoreContact && touch, touch, high: !!s.high, weight: a.weight ?? s.weight, name: t.name, wreck });
  }
  return out;
}
export const inContact = (d) => obstacles(d).filter((o) => o.touch);
/** Lo que puede tapar un disparo: obstrucciones y humo. */
export function shotBlockers(self, targetId) {
  const out = canvas.scene.tokens
    .filter(
      (t) =>
        t.id !== self.id &&
        t.id !== targetId &&
        t.flags?.[ID]?.cab !== self.id &&
        t.flags?.[ID]?.cab !== targetId &&
        !t.hidden &&
        t.actor &&
        (t.actor.type === "prop"
          ? t.actor.system.solid
          : t.actor.type === "vehicle" && t.actor.system.status !== "fuera" && !t.actor.flying && !t.actor.system.ghost),
    )
    .map((t) => ({ poly: boxOf(t), high: !!t.actor.system.high }));
  return [
    ...out,
    ...surfaces()
      .filter((s) => s.def.smoke)
      .map((s) => ({ poly: s.poly, high: s.kind === "toxica" })),
  ];
}
/* ───── Superficies: dibujos marcados con flags.gaslands.surface ───── */
export function drawingPoly(d) {
  const k = pxmm(),
    s = d.shape,
    cx = d.x + s.width / 2,
    cy = d.y + s.height / 2;
  let P;
  if (s.type === "p") {
    P = [];
    for (let i = 0; i < s.points.length; i += 2) P.push([d.x + s.points[i], d.y + s.points[i + 1]]);
    if (P.length > 2 && G.dist(P[0], P.at(-1)) < 0.5) P.pop();
  } else if (s.type === "e")
    P = Array.from({ length: 28 }, (_, i) => [
      cx + (Math.cos((i / 28) * 2 * Math.PI) * s.width) / 2,
      cy + (Math.sin((i / 28) * 2 * Math.PI) * s.height) / 2,
    ]);
  else
    P = [
      [d.x, d.y],
      [d.x + s.width, d.y],
      [d.x + s.width, d.y + s.height],
      [d.x, d.y + s.height],
    ];
  if (d.rotation) {
    const c = Math.cos(G.rad(d.rotation)),
      n = Math.sin(G.rad(d.rotation));
    P = P.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * n, cy + (x - cx) * n + (y - cy) * c]);
  }
  return P.map(([x, y]) => [x / k, y / k]);
}
export const surfaces = () =>
  canvas.scene.drawings
    .filter((d) => SURFACES[d.flags?.[ID]?.surface] && !d.hidden)
    .map((d) => ({
      id: d.id,
      uuid: d.uuid,
      sort: d.sort,
      kind: d.flags[ID].surface,
      def: SURFACES[d.flags[ID].surface],
      flags: d.flags[ID],
      poly: drawingPoly(d),
    }))
    .map((s) => (s.def.gate ? { ...s, flags: { ...s.flags, ...lineEnds(s) } } : s));
/** Extremos y sentido de una línea según dónde está ahora su dibujo: el director puede arrastrarlo o girarlo. */
const lineEnds = ({ id, poly: p, flags }) => {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return { a: mid(p[0], p[3]), b: mid(p[1], p[2]), dir: G.norm(flags.dir + (canvas.scene.drawings.get(id)?.rotation ?? 0)) };
};
/** Líneas del circuito en orden. En un circuito en bucle, la de salida cuenta otra vez al final como meta. */
export const circuit = () => {
  const L = surfaces()
      .filter((s) => s.def.gate)
      .map((s) => ({ id: s.id, gate: s.flags.gate, a: s.flags.a, b: s.flags.b, dir: s.flags.dir, loop: s.flags.loop }))
      .sort((a, b) => a.gate - b.gate),
    s = L[0];
  return s?.loop && L.length > 1 ? [...L, { ...s, gate: L.at(-1).gate + 1, dir: G.norm(s.dir + (s.loop < 0 ? 180 : 0)) }] : L;
};
/** Posición y forma de un dibujo a partir de un polígono en mm. */
export const shapeData = (poly, k = pxmm()) => {
  const px = poly.map(([x, y]) => [x * k, y * k]),
    [x0, y0, x1, y1] = G.bounds(px);
  return {
    x: Math.round(x0),
    y: Math.round(y0),
    shape: {
      type: "p",
      width: Math.max(1, Math.round(x1 - x0)),
      height: Math.max(1, Math.round(y1 - y0)),
      points: [...px, px[0]].flatMap(([x, y]) => [Math.round(x - x0), Math.round(y - y0)]),
    },
  };
};
/** Crea un dibujo a partir de un polígono en mm. */
export async function drawSurface(kind, poly, extra = {}) {
  const def = SURFACES[kind],
    k = pxmm();
  const data = {
    ...shapeData(poly),
    fillType: 1,
    fillColor: def.color,
    fillAlpha: def.gate ? 0.15 : 0.55,
    strokeColor: def.gate ? "#f2b705" : "#0d0c0b",
    strokeWidth: 4,
    strokeAlpha: 0.9,
    text: extra.text ?? def.name.toUpperCase(),
    fontFamily: trI18n("gaslands.UI.SairaCondensed"),
    fontSize: Math.max(14, Math.round(6 * k)),
    textColor: "#efe3c8",
    textAlpha: 0.8,
    interface: false,
    flags: { [ID]: { surface: kind, ...(extra.flags ?? {}) } },
  };
  return asGM("spawn", { sceneId: canvas.scene.id, type: "Drawing", data: [data] });
}
export const convertSelected = (kind) =>
  canvas.scene.updateEmbeddedDocuments(
    "Drawing",
    canvas.drawings.controlled.map((d) => ({
      _id: d.id,
      [`flags.${ID}.surface`]: kind,
      text: SURFACES[kind].name.toUpperCase(),
      fillType: 1,
      fillAlpha: 0.55,
      fillColor: SURFACES[kind].color,
    })),
  );

/** Pinta la línea sobre su dibujo: cuadros en salida y meta, franjas en las volantes, nombre y flechas de sentido. */
export function paintLine(o) {
  const id = o.document?.id,
    all = o.document?.flags?.[ID]?.surface === "meta" && !o.isPreview ? circuit() : [],
    g = all.find((x) => x.id === id);
  if (!g) return;
  const last = all.at(-1).gate,
    flag = !g.gate || g.gate === last,
    name = !g.gate ? (g.loop && last ? trI18n("gaslands.UI.SalidaYMeta") : "Salida") : g.gate === last ? "Meta" : trI18n("gaslands.UI.MetaVolanteGate", { gate: g.gate }),
    { x, y } = o.position, // Foundry 13 mueve el objeto; el 14 lo deja en el origen
    key = [x, y, g.dir, name, ...g.a, ...g.b].join();
  if (o._gasLine?.key === key && !o._gasLine.destroyed) return;
  o._gasLine?.destroy({ children: true });
  if (o.text) o.text.renderable = false; // rótulo de las versiones anteriores
  const k = pxmm(),
    box = new PIXI.Container(),
    p = new PIXI.Graphics(),
    len = G.dist(g.a, g.b),
    n = Math.max(2, 2 * Math.round(len / 8 / 2)),
    c = len / n;
  // en local: x a lo ancho de la línea, y en contra de la marcha
  p.beginFill(0x16181a)
    .drawRect((-len / 2 - 1) * k, -5 * k, (len + 2) * k, 10 * k)
    .endFill();
  for (let i = 0; i < n; i++)
    for (const row of flag ? [0, 1] : [0]) {
      if ((i + row) % 2) continue;
      p.beginFill(flag ? 0xffffff : 0xf2b705);
      p.drawRect((-len / 2 + i * c) * k, (flag ? row * 4 - 4 : -4) * k, c * k, (flag ? 4 : 8) * k).endFill();
    }
  for (const s of [-1, 0, 1]) {
    const u = (s * len * k) / 3;
    p.beginFill(0xf2b705, 0.9).drawPolygon([u - 7 * k, -8 * k, u, -15 * k, u + 7 * k, -8 * k, u + 7 * k, -11 * k, u, -18 * k, u - 7 * k, -11 * k]).endFill(); // prettier-ignore
  }
  const t = new PIXI.Text(name.toUpperCase(), {
    fontFamily: trI18n("gaslands.UI.SairaCondensed"),
    fontWeight: "800",
    fontSize: 72,
    fill: "#ffffff",
    letterSpacing: 4,
    stroke: "#16181a",
    strokeThickness: 12,
  });
  t.anchor.set(0.5);
  t.scale.set((11 * k) / 72);
  t.position.set(0, -27 * k);
  if (Math.abs(G.norm(g.dir + 90)) > 90) t.angle = 180; // siempre legible
  box.addChild(p, t);
  box.position.set(((g.a[0] + g.b[0]) / 2) * k - x, ((g.a[1] + g.b[1]) / 2) * k - y);
  box.angle = g.dir + 90;
  box.eventMode = "none";
  box.key = key;
  o._gasLine = o.addChild(box);
}

/* ───── Carreteras ───── */
export const roads = (scene = canvas.scene) => scene?.flags?.[ID]?.roads ?? [];
const TEX = {};
export async function loadRoads() {
  await Promise.all(
    [...Object.keys(ROADS).flatMap((k) => [k, `${k}-fin`]), "linea", "piano"].map(async (n) => {
      if (TEX[n]?.valid) return;
      const t = await foundry.canvas.loadTexture(`systems/${ID}/assets/pista/${n}.webp`);
      if (!t) return;
      t.baseTexture.wrapMode = n.endsWith("-fin") ? PIXI.WRAP_MODES.CLAMP : PIXI.WRAP_MODES.REPEAT;
      t.baseTexture.mipmap = PIXI.MIPMAP_MODES.ON;
      t.baseTexture.update();
      TEX[n] = t;
    }),
  );
}
let ground = null;
/** Pinta las carreteras entre el mapa y todo lo demás. Primero todos los firmes y luego la pintura, para que los cruces queden limpios. */
export function drawRoads(list = roads()) {
  if (ground && !ground.destroyed) ground.destroy({ children: true });
  ground = null;
  if (!canvas.ready || !list.length) return;
  const box = new PIXI.Container(),
    k = pxmm(),
    mesh = ({ v, uv, idx }, tex) => {
      if (!idx.length || !TEX[tex]) return;
      const g = new PIXI.Geometry()
        .addAttribute("aVertexPosition", new Float32Array(v.map((n) => n * k)), 2)
        .addAttribute("aTextureCoord", new Float32Array(uv), 2)
        .addIndex(new Uint16Array(idx));
      box.addChild(new PIXI.Mesh(g, new PIXI.MeshMaterial(TEX[tex])));
    },
    A = list
      .filter((r) => r.pts.length > 1 && ROADS[r.kind])
      .map((r) => ({ r, L: axis(r), def: ROADS[r.kind] }))
      .filter(({ L }) => L.P.length > 1)
      .sort((a, b) => !!a.def.paint - !!b.def.paint); // la tierra pasa por debajo del asfalto
  for (const { r, L, def } of A) {
    const h = r.w / 2 + 25; // la textura lleva 25 mm de arcén roto por lado
    mesh(strip(L, -h, h, (1200 * h) / (def.w / 2 + 25)), r.kind);
    if (!L.loop)
      for (const [p, s] of [
        [L.P[0], -1],
        [L.P.at(-1), 1],
      ]) {
        const end = [p.x, p.y],
          out = G.move(end, p.a, s * 50),
          c = (o, d) => G.move(o, p.a + 90, d);
        if (!onRoad(list.filter((x) => x !== r), end) && !L.P.some((q) => Math.abs(q.s - p.s) > r.w && G.dist([q.x, q.y], end) < r.w / 2))
          mesh({ v: [c(end, -h), c(end, h), c(out, -h), c(out, h)].flat(), uv: [0, 1, 1, 1, 0, 0, 1, 0], idx: [0, 1, 2, 1, 3, 2] }, `${r.kind}-fin`); // prettier-ignore
      }
  }
  for (const { r, L, def } of A)
    for (const side of def.paint ? [-1, 1] : []) {
      const free = edgeFree(list, L, side, r.w),
        e = r.w / 2;
      mesh(strip(L, side * (e - 10), side * (e - 6), 240, free), "linea");
      mesh(
        strip(L, side * (e - 15), side * (e - 4), 176, (i) => free(i) && Math.abs(bend(L, L.P[i].s, 60)) > 0.15),
        "piano",
      );
    }
  // Foundry ordena por elevación y capa: encima del fondo (0) y debajo de losetas (500), dibujos y fichas
  Object.assign(box, { elevation: 0, sortLayer: 100, sort: 0, eventMode: "none" });
  ground = (canvas.primary ?? canvas.stage).addChild(box);
  if (canvas.primary) canvas.primary.sortDirty = canvas.primary.renderDirty = true;
}

/* ───── Previsualización ───── */
let layer = null;
export const parent = () => canvas.interface ?? canvas.stage;
export function clearPreview() {
  layer?.destroy({ children: true });
  layer = null;
}
/** shapes: polígonos { poly (mm), color, alpha, line, width, open, shadow }, siluetas { sprite, pose, l, w, alpha } y rótulos { text, at, a, size, color } */
export function preview(shapes, key) {
  if (!canvas.ready) return null;
  if (!key) {
    clearPreview();
  }
  const g = new PIXI.Graphics(),
    k = pxmm();
  for (const s of shapes) {
    if (s.sprite) {
      const c = PIXI.Sprite.from(s.sprite);
      c.anchor.set(0.5);
      c.width = s.w * k;
      c.height = s.l * k;
      c.position.set(s.pose.x * k, s.pose.y * k);
      c.angle = s.pose.a - 90;
      c.alpha = s.alpha ?? 0.75;
      g.addChild(c);
      continue;
    }
    if (s.text) {
      const t = new PIXI.Text(s.text, {
        fontFamily: trI18n("gaslands.UI.SairaCondensed"),
        fontWeight: "800",
        fontSize: 72,
        fill: s.color ?? "#16181a",
        letterSpacing: 3,
        stroke: s.stroke ?? "#16181a",
        strokeThickness: s.stroke ? 14 : 0,
      });
      t.anchor.set(0.5);
      t.scale.set(((s.size ?? 9) * 0.85 * k) / 72);
      t.position.set(s.at[0] * k, s.at[1] * k);
      t.angle = Math.abs(G.norm(s.a ?? 0)) > 90 ? s.a + 180 : (s.a ?? 0); // siempre legible
      g.addChild(t);
      continue;
    }
    if (!s.poly?.length) continue;
    const P = s.poly.flatMap(([x, y]) => [x * k, y * k]);
    if (s.shadow) {
      g.lineStyle(0).beginFill(0x000000, 0.28);
      g.drawPolygon(P.map((v) => v + 1.6 * k));
      g.endFill();
    }
    g.lineStyle(s.width ?? 3, col(s.line ?? s.color), s.lineAlpha ?? 0.95);
    if (s.open) {
      g.moveTo(P[0], P[1]);
      for (let i = 2; i < P.length; i += 2) g.lineTo(P[i], P[i + 1]);
    } else {
      g.beginFill(col(s.color), s.alpha ?? 0.3);
      g.drawPolygon(P);
      g.endFill();
    }
  }
  g.eventMode = "none";
  parent().addChild(g);
  if (!key) layer = g;
  return g;
}
/** Instrucciones fijas mientras se elige algo sobre el lienzo. Sin texto, se retiran. */
let helpBox = null;
function help(text, keyList = []) {
  helpBox?.remove();
  helpBox = null;
  if (!text) return;
  helpBox = document.createElement("div");
  helpBox.className = "gas-help";
  helpBox.setAttribute("role", "status");
  const p = document.createElement("p");
  p.textContent = text;
  helpBox.append(p);
  const keys = document.createElement("ul");
  for (const [k, what] of keyList) {
    const li = document.createElement("li"),
      b = document.createElement("kbd");
    b.textContent = k;
    li.append(b, ` ${what}`);
    keys.append(li);
  }
  helpBox.append(keys);
  document.body.append(helpBox);
}
export const floatText = (d, text, color) => d && fx("text", { id: d.id, text, color });
/** Texto que sube desde una ficha; fx("text") lo enseña en todas las pantallas. */
export function drawText(tokenDoc, text, color = "#f2b705") {
  const o = tokenDoc?.object;
  if (!o) return;
  try {
    canvas.interface.createScrollingText(o.center, text, {
      anchor: CONST.TEXT_ANCHOR_POINTS.TOP,
      fill: color,
      fontSize: 36,
      stroke: 0,
      strokeThickness: 5,
    });
  } catch {
    /* sin texto flotante */
  }
}
/**
 * Toma el ratón sobre el lienzo hasta que se llame a lo que devuelve. h: { move, down, up, wheel, key, cancel }, con el punto en mm.
 * Empezar otra herramienta cancela la anterior. Ctrl + rueda sigue siendo el zoom.
 */
let release = null;
export function grab(h, hint, keys) {
  release?.();
  const view = canvas.app.view ?? canvas.app.canvas;
  let done = false;
  const at = (e) => {
    const p = canvas.canvasCoordinatesFromClient({ x: e.clientX, y: e.clientY }),
      k = pxmm();
    return [p.x / k, p.y / k];
  };
  const stop = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const on = (fn, mute) => (e) => {
    if (e.target !== view) return;
    if (mute) stop(e);
    if (!done) fn?.(e);
  };
  const o = { capture: true, passive: false },
    L = [
      ["pointermove", on((e) => h.move?.(at(e), e))],
      ["pointerdown", on((e) => h.down?.(at(e), e), true)],
      ["pointerup", on((e) => h.up?.(at(e), e), true)],
      ["contextmenu", on(null, true)],
      ["wheel", (e) => e.target === view && h.wheel && !e.ctrlKey && !done && h.wheel(e, stop)],
      [
        "keydown",
        (e) => {
          if (done || e.target.closest?.("input, select, textarea")) return;
          if (e.key === "Escape") h.cancel();
          else if (!h.key?.(e)) return;
          stop(e);
        },
      ],
    ];
  const end = () => {
    if (done) return;
    done = true;
    release = null;
    setTimeout(() => L.forEach(([t, f]) => window.removeEventListener(t, f, o)), 50); // el pointerup de este clic no llega al lienzo
    clearPreview();
    help();
    document.body.classList.remove("gas-picking");
  };
  document.body.classList.add("gas-picking"); // las ventanas dejan ver la mesa mientras se coloca algo
  release = h.cancel;
  L.forEach(([t, f]) => window.addEventListener(t, f, o));
  help(hint, keys);
  return end;
}
/** Suelta la herramienta que esté en marcha. */
export const cancelTool = () => release?.();
/**
 * Coloca algo con el ratón. draw(pose) → formas; valid(pose) → bool. Rueda: gira. Clic: acepta. Clic derecho o Esc: cancela.
 * fixed ancla el centro (solo se elige el rumbo hacia el cursor). snap(pose) la lleva a su sitio natural; con Alt pulsado no actúa.
 */
export function pickPose({
  start = { x: 0, y: 0, a: 0 },
  draw,
  valid = () => true,
  fixed = false,
  hint = "",
  step = 15,
  who = null,
  snap = null,
}) {
  if (auto(who)) return Promise.resolve(firstValid(start, valid));
  return new Promise((resolve) => {
    const pose = { ...start };
    let ok, now;
    const show = (e) => {
      now = snap && !e?.altKey ? snap({ ...pose }) : { ...pose, ...(snap ? { free: true } : {}) };
      ok = valid(now);
      preview(draw(now, ok));
    };
    const finish = (r) => {
      end();
      resolve(r);
    };
    const end = grab(
      {
        cancel: () => finish(null),
        move: (p, e) => {
          if (fixed) pose.a = G.norm(G.angleTo([pose.x, pose.y], p));
          else [pose.x, pose.y] = p;
          show(e);
        },
        down: (p, e) => {
          if (e.button === 2) return finish(null);
          if (e.button) return;
          if (!ok) return ui.notifications.warn(trI18n("gaslands.UI.AhiNoSePuedeColocar"));
          finish(now);
        },
        wheel: (e, stop) => {
          if (fixed) return;
          stop(e);
          const s = typeof step === "function" ? step(pose) : step;
          pose.a = G.norm(pose.a + Math.sign(e.deltaY || e.deltaX) * (e.shiftKey && s < 90 ? 3 : s));
          show(e);
        },
      },
      hint,
      [
        ["Clic", "aceptar"],
        ...(fixed || !step ? [] : [["Rueda", "girar"]]),
        ...(snap ? [[trI18n("gaslands.UI.Alt"), trI18n("gaslands.UI.SinAjustar")]] : []),
        ["Esc", "cancelar"],
      ],
    );
    show();
  });
}
/** Sitio válido más cercano al de partida, para cuando coloca la máquina. */
function firstValid(p, valid) {
  if (valid(p)) return p;
  for (let r = 15; r <= 1500; r += r < 150 ? 15 : 60)
    for (let i = 0; i < 24; i++)
      for (const a of [p.a, p.a + 90]) {
        const [x, y] = G.move([p.x, p.y], i * 15, r);
        if (valid({ x, y, a: G.norm(a) })) return { x, y, a: G.norm(a) };
      }
  return null;
}
/** Recoloca un vehículo a mano dentro de un alcance de su posición original (martinete, brazo articulado, teleportador…). */
export async function relocate(doc, { range = null, keepFacing = false, hint = "" } = {}) {
  const p0 = poseOf(doc),
    { w, l } = sizeOf(doc),
    home = boxOf(doc),
    max = range ? G.RANGE_MM[range] : Infinity,
    others = obstacles(doc, { ignoreContact: false });
  const r = await pickPose({
    start: p0,
    step: keepFacing ? 0 : 15,
    hint: hint || trI18n("gaslands.UI.ClicParaColocarRuedaParaGirar"),
    valid: (p) => G.gap(home, G.box(p, l, w)) <= max && !others.some((o) => G.overlap(G.box(p, l, w), o.poly)),
    draw: (p, ok) => [
      ...(range ? [{ poly: ring(p0, l, w, max), color: "#f2b705", alpha: 0.06, width: 2 }] : []),
      { poly: G.box(p, l, w), color: ok ? "#7ab51d" : "#c4261d", alpha: 0.5 },
    ],
  });
  if (r) await placeToken(doc, r);
  return r;
}
/** Contorno a distancia fija de un vehículo. */
export function ring(p, l, w, d) {
  const out = [];
  for (const [sx, sy, a0] of [
    [1, 1, 0],
    [-1, 1, 90],
    [-1, -1, 180],
    [1, -1, 270],
  ])
    for (let i = 0; i <= 8; i++) {
      const a = G.rad(a0 + (i * 90) / 8);
      out.push([(sx * l) / 2 + Math.cos(a) * d, (sy * w) / 2 + Math.sin(a) * d]);
    }
  return G.toWorld(out, p);
}
/** Encara un vehículo (o conjunto articulado, que gira como una pieza, p. 119) hacia el cursor. */
export async function pivotTool(doc, { limit = 360, hint = trI18n("gaslands.UI.MueveElRatonParaEncararEl"), who = doc.actor } = {}) {
  if (auto(who)) return pivotBy(doc, brain.pivot(doc, limit, who));
  const tr = trailerOf(doc),
    p0 = poseOf(doc),
    s = sizeOf(doc),
    others = obstacles(doc);
  const c = tr ? mid(p0, poseOf(tr)) : [p0.x, p0.y];
  const lim = (a) => {
    const d = G.norm(a - p0.a);
    return p0.a + Math.max(-limit, Math.min(limit, d));
  };
  const r = await pickPose({
    start: { x: c[0], y: c[1], a: p0.a },
    fixed: true,
    hint,
    draw: (p) => {
      const q = G.spinAbout(p0, c, G.norm(lim(p.a) - p0.a));
      return [
        { poly: G.box(q, s.l, s.w), color: "#f2b705", alpha: 0.45 },
        { poly: [[q.x, q.y], G.move([q.x, q.y], q.a, s.l)], open: true, color: "#efe3c8", width: 4 },
      ];
    },
  });
  if (!r) return null;
  return pivotBy(doc, G.norm(lim(r.a) - p0.a), others);
}
const mid = (a, b) => [(a.x + b.x) / 2, (a.y + b.y) / 2];
/** Gira y devuelve las obstrucciones con las que entra en contacto por el giro (p. 25). */
export async function pivotBy(doc, deg, others = obstacles(doc), pivot = null) {
  const tr = trailerOf(doc),
    p0 = poseOf(doc),
    s = sizeOf(doc),
    c = pivot ?? (tr ? mid(p0, poseOf(tr)) : [p0.x, p0.y]);
  const q = G.spinAbout(p0, c, deg),
    B = [G.box(q, s.l, s.w)];
  if (tr) {
    const t = G.spinAbout(poseOf(tr), c, deg),
      z = sizeOf(tr);
    B.push(G.box(t, z.l, z.w));
    await placeToken(tr, t);
  }
  await placeToken(doc, q);
  return others.filter((o) => !o.touch && B.some((b) => G.overlap(b, o.poly))).map((o) => o.id);
}
/** Engancha una ficha de remolque a la cabina (mismo actor, imagen y tamaño propios). */
export async function addTrailer(cab) {
  if (trailerOf(cab)) return ui.notifications.info(trI18n("gaslands.UI.EseVehiculoYaLlevaElRemolque"));
  const rig = cab.actor.system.category === "camion-de-guerra",
    size = rig ? { w: 50, l: 150 } : { w: cab.actor.system.size.w, l: 80 },
    s = canvas.dimensions.size,
    u = pxmm() / s;
  const d = { width: Math.round(size.w * u), height: Math.round(size.l * u) },
    { l } = sizeOf(cab),
    p = G.attachTrailer(poseOf(cab), l, (d.height * s) / pxmm());
  return asGM("spawn", {
    sceneId: canvas.scene.id,
    type: "Token",
    data: [
      {
        name: `${cab.name} (remolque)`,
        actorId: cab.actorId,
        actorLink: true,
        ...d,
        ...docFrom(d, p),
        texture: { src: `systems/${ID}/assets/tokens/remolque.webp`, tint: cab.texture?.tint },
        displayBars: 0,
        displayName: 0,
        disposition: cab.disposition,
        flags: { [ID]: { cab: cab.id } },
      },
    ],
  });
}
/** Coloca la ficha de un vehículo (y su remolque) con el arte y el tinte de su actor. */
export async function spawnVehicle(a, pose) {
  const z = a.system.size,
    u = pxmm() / canvas.dimensions.size,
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
          ...docFrom(d, pose),
          texture: { src: a.topImg, tint: a.prototypeToken?.texture?.tint },
          displayBars: 0,
          displayName: 30,
          disposition: 0,
        },
      ],
    }),
    t = r?.[0] ? await fromUuid(r[0]) : null;
  if (t && a.hasTrailer) await addTrailer(t);
  return t;
}
/* ───── Arcos y alcances de consulta ───── */
let rangeKey = null,
  rangeGfx = null;
export function toggleRanges(doc) {
  rangeGfx?.destroy();
  rangeGfx = null;
  if (rangeKey === doc.id) {
    rangeKey = null;
    return;
  }
  rangeKey = doc.id;
  const p = poseOf(doc),
    { w, l } = sizeOf(doc),
    C = { corto: "#c4261d", medio: "#e2571e", largo: "#f2b705", doble: "#7ab51d" };
  rangeGfx = preview(
    Object.entries(C)
      .reverse()
      .map(([r, c]) => ({ poly: ring(p, l, w, G.RANGE_MM[r]), color: c, alpha: 0.05, width: 3 }))
      .concat(
        ["frontal", "trasero"].map((f) => {
          const a = p.a + (f === "frontal" ? 0 : 180),
            c = G.move([p.x, p.y], a, l / 2),
            L = G.RANGE_MM.doble,
            h = w / 2 + 15;
          return {
            poly: G.toWorld(
              [
                [0, -h],
                [L, -h],
                [L, h],
                [0, h],
              ],
              { x: c[0], y: c[1], a },
            ),
            color: f === "frontal" ? "#2c9ad1" : "#8a4bb0",
            alpha: 0.1,
            width: 2,
          };
        }),
      ),
    "ranges",
  );
}
export function hideRanges() {
  rangeGfx?.destroy();
  rangeGfx = null;
  rangeKey = null;
}

/* ───── Ficha en el lienzo: silueta girada e indicadores ───── */
export class GasToken extends (foundry.canvas?.placeables?.Token ?? Token) {
  getShape() {
    const t = this.actor?.type;
    if ((t !== "vehicle" && t !== "prop") || !setting("rotatedShape")) return super.getShape();
    const s = canvas.dimensions.size,
      w = this.document.width * s,
      h = this.document.height * s,
      r = this.document.rotation;
    return new PIXI.Polygon(
      G.toWorld(
        [
          [-w / 2, -h / 2],
          [w / 2, -h / 2],
          [w / 2, h / 2],
          [-w / 2, h / 2],
        ],
        { x: w / 2, y: h / 2, a: r },
      ).flat(),
    );
  }
  _refreshRotation() {
    super._refreshRotation();
    if (["vehicle", "prop"].includes(this.actor?.type)) this.renderFlags.set({ refreshShape: true });
  }
}
export function drawBadge(tk) {
  tk._gas?.destroy({ children: true });
  tk._gas = null;
  const a = tk.actor;
  if (!a || !setting("badges") || isTrailer(tk.document)) return;
  if (a.type === "prop") {
    // marcas de equipo y emisor
    const mark = a.team && ["bandera", "reaparicion"].includes(a.system.kind),
      em = setting("race").sc?.emitter === tk.document.id;
    if (mark || em) {
      const c = new PIXI.Container(),
        g = new PIXI.Graphics(),
        W = tk.document.width * canvas.dimensions.size,
        H = tk.document.height * canvas.dimensions.size,
        u = Math.max(0.8, pxmm() / 3.2);
      c.addChild(g);
      g.lineStyle(4 * u, em ? 0xf2b705 : col(a.team.system.color), 1).drawRect(-2, -2, W + 4, H + 4);
      if (em) {
        const t = new PIXI.Text("EMISOR", {
          fontFamily: trI18n("gaslands.UI.SairaCondensed"),
          fontWeight: "800",
          fontSize: 54,
          fill: "#f2b705",
          stroke: "#16181a",
          strokeThickness: 12,
        });
        t.scale.set(u / 3);
        t.anchor.set(0.5, 1);
        t.position.set(W / 2, -6 * u);
        c.addChild(t);
      }
      c.eventMode = "none";
      tk.addChild(c);
      tk._gas = c;
      return;
    }
  }
  if (a.type === "prop" && !a.system.hull.max) return;
  if (!["vehicle", "prop"].includes(a.type)) return;
  const s = a.system,
    c = new PIXI.Container(),
    g = new PIXI.Graphics(),
    u = Math.max(0.8, pxmm() / 3.2),
    W = 104,
    K = 0x16181a;
  const text = (t, x, y, size, fill) => {
    const m = new PIXI.Text(t, { fontFamily: trI18n("gaslands.UI.SairaCondensed"), fontWeight: "800", fontSize: size * 3, fill });
    m.scale.set(1 / 3);
    m.anchor.set(0.5);
    m.position.set(x, y + size * 0.05);
    c.addChild(m);
  };
  c.addChild(g);
  if (a.type === "vehicle" && s.status === "siniestro") {
    g.lineStyle(1.5, 0x000000).beginFill(0xd63f20).drawRect(-52, -11, 104, 22).endFill();
    text("SINIESTRADO", 0, 0, 18, "#ffffff");
  } else {
    // Como la tarjeta del manual: marcha, casillas de PC y triángulo de peligro
    const f = s.hull.max ? Math.max(0, Math.min(1, s.hull.value / s.hull.max)) : 0,
      V0 = a.type === "vehicle",
      x0 = V0 ? -W / 2 + 26 : -26,
      x1 = V0 ? W / 2 - 28 : 26;
    g.lineStyle(0)
      .beginFill(K, 0.35)
      .drawRect(x0 - 1, -9, x1 - x0 + 4, 24)
      .endFill();
    g.lineStyle(2, 0x8d7b5f)
      .beginFill(0x140e0a)
      .drawRect(x0, -12, x1 - x0, 24)
      .endFill();
    g.lineStyle(0)
      .beginFill(0x4d3927)
      .drawRect(x0 + 4, 6, x1 - x0 - 8, 3)
      .endFill()
      .beginFill(f > 0.34 ? 0xffb347 : 0xd63f20)
      .drawRect(x0 + 4, 6, (x1 - x0 - 8) * f, 3)
      .endFill();
    text(String(s.hull.value), (x0 + x1) / 2, -3, 19, "#ffcf7d");
    if (V0) {
      g.lineStyle(2, K)
        .beginFill(col(a.team?.system.color ?? "#5f6668"))
        .drawRect(-W / 2, -14, 27, 28)
        .endFill();
      text(String(s.gear.value), -W / 2 + 13.5, 0, 25, "#ffffff");
      const danger = s.hazards.value >= a.controlLimit;
      g.lineStyle({ width: 2, color: K, join: "round" })
        .beginFill(danger ? 0xd63f20 : 0xffb347)
        .drawPolygon([W / 2 - 13, -17, W / 2 + 6, 14, W / 2 - 32, 14])
        .endFill();
      text(String(s.hazards.value), W / 2 - 13, 5, 18, "#000000");
      if (s.onFire) {
        g.lineStyle(2, K).beginFill(0xe2571e).drawCircle(0, -24, 10).endFill();
        const f2 = PIXI.Sprite.from(icon("small-fire"));
        f2.width = f2.height = 15;
        f2.anchor.set(0.5);
        f2.position.set(0, -24);
        c.addChild(f2);
      }
    }
  }
  const { w: tw, h: th } = { w: tk.document.width * canvas.dimensions.size, h: tk.document.height * canvas.dimensions.size };
  c.position.set(tw / 2, th / 2 - Math.max(tw, th) / 2 - 20 * u);
  c.scale.set(u);
  c.eventMode = "none";
  tk.addChild(c);
  tk._gas = c;
}
export const redraw = (actor) => {
  if (canvas.ready) for (const t of canvas.tokens.placeables) if (t.actor?.id === actor.id || t.actor === actor) drawBadge(t);
};
