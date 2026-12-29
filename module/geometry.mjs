/** Geometría pura en milímetros (y hacia abajo, ángulos horarios en grados). Sin dependencias de Foundry: se prueba con node --test. */
import { TEMPLATES, SLIDE, TEMPLATE_WIDTH } from "./data/templates.mjs";
export { TEMPLATES };
export const rad = (d) => (d * Math.PI) / 180;
export const norm = (a) => (((a % 360) + 540) % 360) - 180;
export const move = ([x, y], a, d) => [x + Math.cos(rad(a)) * d, y + Math.sin(rad(a)) * d];
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const angleTo = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
/** Lleva puntos locales a la pose {x, y, a}. */
export const toWorld = (pts, p) => {
  const c = Math.cos(rad(p.a)),
    s = Math.sin(rad(p.a));
  return pts.map(([x, y]) => [p.x + x * c - y * s, p.y + x * s + y * c]);
};
/** Rectángulo de un vehículo: pose = centro y rumbo; l en el eje de avance. */
export const box = (pose, l, w) =>
  toWorld(
    [
      [l / 2, -w / 2],
      [l / 2, w / 2],
      [-l / 2, w / 2],
      [-l / 2, -w / 2],
    ],
    pose,
  );
export const circle = ([x, y], r, n = 24) => Array.from({ length: n }, (_, i) => move([x, y], (i * 360) / n, r));

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export function segHit(a, b, c, d) {
  const d1 = cross(c, d, a),
    d2 = cross(c, d, b),
    d3 = cross(a, b, c),
    d4 = cross(a, b, d);
  return d1 > 0 !== d2 > 0 && d3 > 0 !== d4 > 0;
}
export function inside(p, poly) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i],
      [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) r = !r;
  }
  return r;
}
export const bounds = (P) => {
  let a = 1e9,
    b = 1e9,
    c = -1e9,
    d = -1e9;
  for (const [x, y] of P) {
    if (x < a) a = x;
    if (y < b) b = y;
    if (x > c) c = x;
    if (y > d) d = y;
  }
  return [a, b, c, d];
};
/** ¿Se solapan dos polígonos cualesquiera? */
export function overlap(A, B) {
  const a = bounds(A),
    b = bounds(B);
  if (a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1]) return false;
  for (let i = 0; i < A.length; i++)
    for (let j = 0; j < B.length; j++) if (segHit(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true;
  return inside(A[0], B) || inside(B[0], A);
}
const pointSeg = (p, a, b) => {
  const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2,
    t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)) : 0;
  return dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
};
/** Distancia mínima entre polígonos (0 si se solapan). */
export function gap(A, B) {
  if (overlap(A, B)) return 0;
  let m = Infinity;
  for (const [P, Q] of [
    [A, B],
    [B, A],
  ])
    for (const p of P) for (let j = 0; j < Q.length; j++) m = Math.min(m, pointSeg(p, Q[j], Q[(j + 1) % Q.length]));
  return m;
}
export const CONTACT = 1.5; // mm de tolerancia para considerar que dos piezas se tocan
export const touching = (A, B) => gap(A, B) <= CONTACT;

/* ───── Plantillas ───── */
/** Variante de una plantilla: mirror la voltea (izquierda/derecha); reverse la coloca por el otro extremo corto. */
export function variant(id, { mirror = false, reverse = false } = {}) {
  const t = TEMPLATES[id];
  let { poly, end, notch } = t;
  if (reverse && !t.straight && end) {
    const [ex, ey, ea] = end,
      back = ea + 180,
      c = Math.cos(rad(-back)),
      s = Math.sin(rad(-back));
    const f = ([x, y]) => [(x - ex) * c - (y - ey) * s, (x - ex) * s + (y - ey) * c];
    poly = poly.map(f);
    const o = f([0, 0]),
      n = f(notch);
    end = [o[0], o[1], norm(180 - back)];
    notch = [n[0], n[1], norm(notch[2] - back)];
  }
  if (mirror) {
    poly = poly.map(([x, y]) => [x, -y]);
    if (end) {
      end = [end[0], -end[1], -end[2]];
      notch = [notch[0], -notch[1], -notch[2]];
    }
  }
  return { ...t, poly, end, notch };
}
/** Punto y rumbo de la línea central de la plantilla en t∈[0,1] (Bézier cúbica tangente a ambos extremos). */
export function centerline(v, t) {
  const [x, y, a] = v.end;
  if (v.straight) return [x * t, 0, 0];
  const L = Math.hypot(x, y) * 0.36,
    P = [
      [0, 0],
      [L, 0],
      [x - L * Math.cos(rad(a)), y - L * Math.sin(rad(a))],
      [x, y],
    ],
    u = 1 - t;
  const B = (k) => u ** 3 * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t ** 3 * P[3][k];
  const D = (k) => 3 * u * u * (P[1][k] - P[0][k]) + 6 * u * t * (P[2][k] - P[1][k]) + 3 * t * t * (P[3][k] - P[2][k]);
  return [B(0), B(1), (Math.atan2(D(1), D(0)) * 180) / Math.PI];
}
/** Pose de la plantilla colocada en el frontal (o en la trasera si va marcha atrás). */
export const templatePose = (pose, l, back = false) => {
  const a = back ? pose.a + 180 : pose.a,
    [x, y] = move([pose.x, pose.y], a, l / 2);
  return { x, y, a };
};
/** Poses sucesivas del vehículo a lo largo de la plantilla: de la posición inicial a la final (la trasera queda en el extremo). */
export function path(pose, l, v, { back = false, until = 1 } = {}) {
  const tp = templatePose(pose, l, back),
    out = [],
    n = 60,
    turn = back ? 180 : 0;
  const put = (x, y, a) => {
    const [w] = toWorld([[x, y]], tp);
    out.push({ x: w[0], y: w[1], a: norm(tp.a + a + turn) });
  };
  for (let i = 0; i < 12; i++) put(-l / 2 + ((l / 2) * i) / 12, 0, 0);
  for (let i = 0; i <= n * until; i++) put(...centerline(v, i / n));
  if (until === 1)
    for (let i = 1; i <= 12; i++) {
      const [x, y, a] = v.end;
      put(...move([x, y], a, ((l / 2) * i) / 12), a);
    }
  return out;
}
/** Patinazo: posición final con el lateral centrado en el extremo de la plantilla de patinazo. side elige encaramiento en las rectas. */
export function slide(pose, l, w, v, { back = false, side = 1, reach = SLIDE.reach } = {}) {
  const tp = templatePose(pose, l, back),
    [nx, ny, na] = v.notch,
    dir = tp.a + na,
    [tip] = toWorld([[nx, ny]], tp);
  const c = move(tip, dir, reach + w / 2);
  let a;
  if (v.straight) a = dir + 90 * side;
  else {
    // el lateral más alejado del extremo es el que apoya: el rumbo se conserva
    const near = nearestHeading(v, nx, ny) + tp.a + (back ? 180 : 0);
    a = Math.abs(norm(dir + 90 - near)) < Math.abs(norm(dir - 90 - near)) ? dir + 90 : dir - 90;
  }
  const S = SLIDE.width / 2;
  return {
    pose: { x: c[0], y: c[1], a: norm(a) },
    poly: toWorld(
      [
        [0, 0],
        [SLIDE.tip, -S / 3.7],
        [SLIDE.tip, -S],
        [reach, -S],
        [reach, S],
        [SLIDE.tip, S],
        [SLIDE.tip, S / 3.7],
      ],
      { x: tip[0], y: tip[1], a: dir },
    ),
    tip,
    dir,
  };
}
function nearestHeading(v, x, y) {
  let b = [1e9, 0];
  for (let i = 0; i <= 40; i++) {
    const [cx, cy, a] = centerline(v, i / 40),
      d = Math.hypot(cx - x, cy - y);
    if (d < b[0]) b = [d, a, i / 40];
  }
  return b[1];
}
export const notchT = (v) => {
  if (v.straight) return v.notch[0] / v.end[0];
  let b = [1e9, 0];
  for (let i = 0; i <= 60; i++) {
    const [cx, cy] = centerline(v, i / 60),
      d = Math.hypot(cx - v.notch[0], cy - v.notch[1]);
    if (d < b[0]) b = [d, i / 60];
  }
  return b[1];
};

/**
 * Movimiento completo con interrupciones (pp. 25 y 45-50).
 * obstacles: [{ id, poly, ignored }]. Devuelve { final, path, hits, interrupted, templatePoly, slidePoly }.
 */
export function resolveMove({
  pose,
  l,
  w,
  id,
  mirror,
  reverse,
  back = false,
  sliding = false,
  side = 1,
  reach,
  obstacles = [],
  slideOver = null,
}) {
  const v = variant(id, { mirror, reverse }),
    tp = templatePose(pose, l, back);
  const poly = toWorld(v.poly, tp),
    solid = obstacles.filter((o) => !o.ignored);
  let steps = path(pose, l, v, { back, until: sliding ? notchT(v) : 1 }),
    final = steps.at(-1),
    s = null;
  if (sliding) {
    s = slide(pose, l, w, v, { back, side, reach });
    if (slideOver) s = { ...s, ...slideOver };
    const from = steps.at(-1),
      n = 24,
      da = norm(s.pose.a - from.a);
    if (v.straight) for (let i = 1; i <= 8; i++) steps.push({ x: from.x, y: from.y, a: norm(from.a + (da * i) / 8) });
    const o = steps.at(-1),
      dd = norm(s.pose.a - o.a);
    for (let i = 1; i <= n; i++)
      steps.push({ x: o.x + ((s.pose.x - o.x) * i) / n, y: o.y + ((s.pose.y - o.y) * i) / n, a: norm(o.a + (dd * i) / n) });
    final = s.pose;
    steps[steps.length - 1] = final;
  }
  // La plantilla más allá del punto de desvío no cuenta si hay patinazo
  const zone = sliding ? toWorld(clipAt(v), tp) : poly;
  const area = (b) => overlap(zone, b) || (s && overlap(s.poly, b));
  const finalBox = box(final, l, w);
  const blockers = solid.filter((o) => area(o.poly) || overlap(finalBox, o.poly));
  const res = {
    template: v,
    templatePoly: poly,
    zone,
    slidePoly: s?.poly ?? null,
    target: final,
    final,
    path: steps,
    hits: [],
    interrupted: false,
  };
  if (!blockers.length) return res;
  let k = steps.findIndex((p, i) => i > 0 && solid.some((o) => overlap(box(p, l, w), o.poly)));
  if (k < 0) return res;
  const at = box(steps[k], l, w);
  res.hits = solid.filter((o) => overlap(at, o.poly)).map((o) => o.id);
  let q = refine(steps[k - 1], steps[k], l, w, solid);
  // Múltiples obstrucciones: retrocede hasta no solapar con nada, ni siquiera con lo ignorado
  if (obstacles.some((o) => overlap(box(q, l, w), o.poly))) {
    let j = k - 1;
    while (j > 0 && obstacles.some((o) => overlap(box(steps[j], l, w), o.poly))) j--;
    q = steps[j];
    res.hits = solid.filter((o) => touching(box(q, l, w), o.poly)).map((o) => o.id);
    k = j + 1;
  }
  res.final = q;
  res.path = [...steps.slice(0, k), q];
  res.interrupted = true;
  return res;
}
function refine(a, b, l, w, solid) {
  let lo = 0,
    hi = 1;
  const at = (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: norm(a.a + norm(b.a - a.a) * t) });
  for (let i = 0; i < 10; i++) {
    const m = (lo + hi) / 2;
    solid.some((o) => overlap(box(at(m), l, w), o.poly)) ? (hi = m) : (lo = m);
  }
  return at(lo);
}
function clipAt(v) {
  // franja de la plantilla hasta el punto de desvío
  const T = notchT(v),
    L = [],
    R = [];
  for (let i = 0; i <= 16; i++) {
    const [x, y, a] = centerline(v, (T * i) / 16);
    L.push(move([x, y], a - 90, TEMPLATE_WIDTH / 2));
    R.unshift(move([x, y], a + 90, TEMPLATE_WIDTH / 2));
  }
  return [...L, ...R];
}

/* ───── Vehículo articulado ───── */
export const hitch = (pose, l) => move([pose.x, pose.y], pose.a + 180, l / 2);
/** Arrastra el remolque por el recorrido de la cabina: su enganche sigue a la trasera de la cabina y la caja la persigue. */
export function tow(trailer, tl, cabPath, cl) {
  let tail = hitch(trailer, tl),
    a = trailer.a;
  for (const p of cabPath) {
    const h = hitch(p, cl);
    a = angleTo(tail, h);
    tail = move(h, a + 180, tl);
  }
  const h = hitch(cabPath.at(-1), cl),
    c = move(h, a + 180, tl / 2);
  return { x: c[0], y: c[1], a: norm(a) };
}
export const attachTrailer = (cab, cl, tl, a = cab.a) => {
  const [x, y] = move(hitch(cab, cl), a + 180, tl / 2);
  return { x, y, a: norm(a) };
};
export const spinAbout = (pose, pivot, deg) => {
  const c = Math.cos(rad(deg)),
    s = Math.sin(rad(deg)),
    dx = pose.x - pivot[0],
    dy = pose.y - pivot[1];
  return { x: pivot[0] + dx * c - dy * s, y: pivot[1] + dx * s + dy * c, a: norm(pose.a + deg) };
};

/* ───── Disparo: alcance, arco, cobertura ───── */
export const RANGE_MM = {
  corto: TEMPLATES.corta.end[0],
  medio: TEMPLATES.media.end[0],
  largo: TEMPLATES.larga.end[0],
  doble: TEMPLATES.larga.end[0] + TEMPLATES.media.end[0],
};
/** Plantillas de disparo posibles para un arco: rectángulos (o ráfagas) apoyados en el borde correspondiente. */
export function shotPlacements(pose, l, w, facing, range, targetCenter) {
  const shape =
    range === "pequena" || range === "grande"
      ? TEMPLATES[range].poly
      : [
          [0, -TEMPLATE_WIDTH / 2],
          [RANGE_MM[range], -TEMPLATE_WIDTH / 2],
          [RANGE_MM[range], TEMPLATE_WIDTH / 2],
          [0, TEMPLATE_WIDTH / 2],
        ];
  const out = [],
    edge = (dir, half, off) => {
      for (let i = -6; i <= 6; i++) {
        const m = move([pose.x, pose.y], pose.a + dir, half),
          [x, y] = move(m, pose.a + dir + 90, (i / 6) * off);
        out.push(toWorld(shape, { x, y, a: pose.a + dir }));
      }
    };
  if (facing === "frontal") edge(0, l / 2, w / 2 + 14.5);
  else if (facing === "trasero") edge(180, l / 2, w / 2 + 14.5);
  else if (facing === "lateral") {
    edge(90, w / 2, l / 2 + 14.5);
    edge(-90, w / 2, l / 2 + 14.5);
  } else if (facing === "derecha" || facing === "izquierda") edge(facing === "derecha" ? 90 : -90, w / 2, l / 2 + 14.5);
  else {
    const B = box(pose, l, w),
      pts = [];
    for (let i = 0; i < 4; i++)
      for (const t of [0, 0.25, 0.5, 0.75])
        pts.push([B[i][0] + (B[(i + 1) % 4][0] - B[i][0]) * t, B[i][1] + (B[(i + 1) % 4][1] - B[i][1]) * t]);
    for (const p of pts) {
      const outA = angleTo([pose.x, pose.y], p),
        a = angleTo(p, targetCenter);
      for (const d of [0, -12, 12]) if (Math.abs(norm(a + d - outA)) < 100) out.push(toWorld(shape, { x: p[0], y: p[1], a: a + d }));
    }
  }
  return out;
}
/** Busca la mejor colocación contra un objetivo: { ok, cover, poly }. Una obstrucción alta corta la línea de visión (p. 87). */
export function findShot({ pose, l, w, facing, range, target, blockers = [], indirect = false }) {
  const c = target.reduce((s, p) => [s[0] + p[0] / target.length, s[1] + p[1] / target.length], [0, 0]);
  let best = { ok: false, cover: false, blocked: false, poly: null };
  for (const poly of shotPlacements(pose, l, w, facing, range, c)) {
    if (!overlap(poly, target)) continue;
    const o = poly[0],
      e = poly.at(-1),
      from = [(o[0] + e[0]) / 2, (o[1] + e[1]) / 2],
      reach = gap([from, from], target);
    const between = blockers.filter((b) => overlap(poly, b.poly) && gap([from, from], b.poly) < reach);
    if (!indirect && between.some((b) => b.high)) {
      if (!best.ok) best = { ...best, blocked: true, poly };
      continue;
    }
    const cover = !indirect && between.length > 0;
    if (!best.ok || (best.cover && !cover)) best = { ok: true, cover, blocked: false, poly };
    if (!cover) break;
  }
  return best;
}
/** Borde de un vehículo donde se produce el contacto. Solo si el contacto es en una esquina se aplica la regla de esquinas (p. 53). */
export function contactSide(pose, l, w, other, reversing = false) {
  const B = box(pose, l, w),
    edges = [
      ["f", B[0], B[1]],
      ["s", B[1], B[2]],
      ["r", B[2], B[3]],
      ["s", B[3], B[0]],
    ],
    n = { f: 0, s: 0, r: 0 };
  for (const [k, a, b] of edges) {
    const L = dist(a, b);
    for (let d = 4; d <= L - 4; d += 1) {
      const q = [a[0] + ((b[0] - a[0]) * d) / L, a[1] + ((b[1] - a[1]) * d) / L];
      if (inside(q, other) || gap([q, q], other) <= CONTACT) n[k]++;
    }
  }
  if (reversing) [n.f, n.r] = [n.r, n.f];
  const top = Math.max(n.f, n.s, n.r);
  if (top) return n.f === top ? "frontal" : n.s === top ? "lateral" : "trasero";
  const near = (p, q) => Math.min(gap([p, p], other), gap([q, q], other)),
    front = reversing ? near(B[2], B[3]) : near(B[0], B[1]),
    rear = reversing ? near(B[0], B[1]) : near(B[2], B[3]);
  return front <= rear ? "frontal" : "lateral";
}

const FINGER = 15; // un dedo de separación (p. 126)
/** Parrilla de salida: filas tan anchas como jugadores, la primera tocando la línea. cars: [{ w, l, nose }], l con remolque → [{ pose, box }]. */
export function gridPoses(line, cols, cars) {
  const col = Math.max(...cars.map((c) => c.w)) + FINGER,
    out = [];
  let back = 4; // medio grosor de la línea
  for (let i = 0; i < cars.length; i += cols) {
    const row = cars.slice(i, i + cols);
    row.forEach((c, j) => {
      const side = move([line.x, line.y], line.a + 90, (j - (cols - 1) / 2) * col),
        put = (d) => {
          const [x, y] = move(side, line.a + 180, back + d);
          return { x, y, a: line.a };
        };
      out.push({ pose: put(c.nose / 2), box: box(put(c.l / 2), c.l, c.w) });
    });
    back += Math.max(...row.map((c) => c.l)) + FINGER;
  }
  return out;
}

/** Centros de los dos postes de una puerta: entre uno y otro queda exactamente una Recta Larga (p. 124), midan lo que midan. */
export function gatePosts({ x, y, a }, w) {
  const at = (d) => {
    const [px, py] = move([x, y], a + d, (RANGE_MM.largo + w) / 2);
    return { x: px, y: py, a: 90 };
  };
  return { a: at(-90), b: at(90) };
}
