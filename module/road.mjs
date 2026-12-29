/** Geometría de las carreteras en milímetros. Sin dependencias de Foundry: se prueba con node --test. */
import * as G from "./geometry.mjs";
/** Una carretera es { kind, w, pts: [[x, y]…], loop }: puntos por los que pasa el eje. */
const STEP = 8, // mm entre muestras del eje
  RAIL = 4; // mm entre el asfalto y el quitamiedos
const lerp = (a, b, t) => a + (b - a) * t;

/* ───── Eje ───── */
const cache = new WeakMap();
/** Eje suavizado (Catmull-Rom centrípeta: pasa por los puntos sin bucles) y muestreado cada pocos milímetros: { P: [{x, y, a, s}], len, loop }. */
export function axis(road) {
  if (cache.has(road)) return cache.get(road);
  const loop = !!road.loop && road.pts.length > 2,
    K = road.pts.filter((p, i, all) => !i || G.dist(p, all[i - 1]) > 1);
  if (loop && G.dist(K[0], K.at(-1)) < 1) K.pop();
  const n = K.length,
    get = (i) =>
      loop
        ? K[(i + n) % n]
        : (K[i] ??
          (i < 0 ? [2 * K[0][0] - K[1][0], 2 * K[0][1] - K[1][1]] : [2 * K[n - 1][0] - K[n - 2][0], 2 * K[n - 1][1] - K[n - 2][1]])),
    raw = [];
  if (n < 2) return { P: [], len: 0, loop };
  for (let i = 0; i < (loop ? n : n - 1); i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => get(i + k)),
      t1 = Math.sqrt(G.dist(a, b)),
      t2 = t1 + Math.sqrt(G.dist(b, c)),
      t3 = t2 + Math.sqrt(G.dist(c, d)),
      m = Math.max(4, Math.ceil(G.dist(b, c) / 4)),
      mix = (p, q, u, v, t) => [0, 1].map((k) => lerp(p[k], q[k], (t - u) / (v - u)));
    for (let j = 0; j < m; j++) {
      const t = lerp(t1, t2, j / m),
        A1 = mix(a, b, 0, t1, t),
        A2 = mix(b, c, t1, t2, t),
        A3 = mix(c, d, t2, t3, t);
      raw.push(mix(mix(A1, A2, 0, t2, t), mix(A2, A3, t1, t3, t), t1, t2, t));
    }
  }
  raw.push(loop ? raw[0] : K[n - 1]);
  const S = [0];
  for (let i = 1; i < raw.length; i++) S.push(S[i - 1] + G.dist(raw[i - 1], raw[i]));
  const len = S.at(-1),
    q = Math.max(2, Math.round(len / STEP)),
    P = [];
  for (let i = 0, k = 1; i <= q; i++) {
    const s = (len * i) / q;
    while (k < S.length - 1 && S[k] < s) k++;
    const t = (s - S[k - 1]) / (S[k] - S[k - 1] || 1);
    P.push({ x: lerp(raw[k - 1][0], raw[k][0], t), y: lerp(raw[k - 1][1], raw[k][1], t), s });
  }
  P.forEach((p, i) => {
    const a = P[i - 1] ?? (loop ? P[q - 1] : p),
      b = P[i + 1] ?? (loop ? P[1] : p);
    p.a = G.angleTo([a.x, a.y], [b.x, b.y]);
  });
  const L = { P, len, loop };
  cache.set(road, L);
  return L;
}
/** Punto del eje a una distancia s del principio; en los circuitos cerrados da la vuelta. */
export function at(L, s) {
  s = L.loop ? ((s % L.len) + L.len) % L.len : Math.max(0, Math.min(L.len, s));
  const n = L.P.length - 1,
    f = (s / L.len) * n,
    i = Math.min(n - 1, Math.floor(f)),
    a = L.P[i],
    b = L.P[i + 1],
    t = f - i;
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), a: G.norm(a.a + G.norm(b.a - a.a) * t), s };
}
/** Punto del eje más cercano: { d, s, side } con side 1 a la derecha de la marcha y -1 a la izquierda. */
export function nearest(L, [x, y]) {
  let best = { d: Infinity, s: 0, side: 1 };
  for (let i = 1; i < L.P.length; i++) {
    const a = L.P[i - 1],
      b = L.P[i],
      dx = b.x - a.x,
      dy = b.y - a.y,
      t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))),
      d = Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
    if (d < best.d) best = { d, s: lerp(a.s, b.s, t), side: dx * (y - a.y) - dy * (x - a.x) >= 0 ? 1 : -1 };
  }
  return best;
}
/** Carretera más cercana a un punto, midiendo desde su borde (negativo: encima del asfalto). */
export const closest = (roads, p) =>
  roads.reduce((o, road) => {
    const n = nearest(axis(road), p),
      gap = n.d - road.w / 2;
    return !o || gap < o.gap ? { road, gap, ...n } : o;
  }, null);
export const onRoad = (roads, p, tol = 0) => roads.some((r) => nearest(axis(r), p).d < r.w / 2 - tol);
const beside = (L, s, d) => {
  const q = at(L, s);
  return [...G.move([q.x, q.y], q.a + 90, d), q.a];
};
/** Giro en grados por milímetro alrededor de s: positivo a la derecha. */
export const bend = (L, s, h = 40) => {
  if (!L.loop) h = Math.min(h, Math.max(1, s), Math.max(1, L.len - s));
  return G.norm(at(L, s + h).a - at(L, s - h).a) / (2 * h);
};

/* ───── Lo que se pinta ───── */
/** Vértices de una tira que sigue el eje entre dos distancias laterales (izquierda negativa). keep(i) descarta tramos. */
export function strip(L, o0, o1, tile, keep = () => true) {
  const v = [],
    uv = [],
    idx = [],
    T = L.loop ? L.len / Math.max(1, Math.round(L.len / tile)) : tile;
  L.P.forEach((p, i) => {
    for (const [o, u] of [
      [o0, 0],
      [o1, 1],
    ]) {
      v.push(...G.move([p.x, p.y], p.a + 90, o));
      uv.push(u, -p.s / T);
    }
    if (i && keep(i)) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  });
  return { v, uv, idx };
}
/** ¿Se ve la pintura del borde aquí? No, si cae dentro de otro tramo: así los cruces y las bifurcaciones quedan limpios. */
export const edgeFree = (roads, L, side, w) => (i) => {
  const s = (L.P[i - 1].s + L.P[i].s) / 2,
    [x, y] = beside(L, s, side * (w / 2 - 8));
  return !onRoad(roads, [x, y], 12);
};

/* ───── Quitamiedos ───── */
/** ¿Cabe la pieza ahí? Ni pisa el asfalto de ningún tramo ni se monta sobre lo que ya hay. */
export const fits = (roads, box, others = []) =>
  !box.some((p, i) => {
    const q = box[(i + 1) % 4];
    return [0, 0.25, 0.5, 0.75].some((t) => onRoad(roads, [lerp(p[0], q[0], t), lerp(p[1], q[1], t)], 2));
  }) && !others.some((o) => G.overlap(o, box));
/**
 * Pieza rígida apoyada en el arcén que empieza en s: su cuerda mide justo lo que ella, y se separa lo necesario para no pisar la
 * calzada en las curvas. Mira al asfalto. Devuelve también dónde acaba.
 */
function piece(road, s, side, len, deep) {
  const L = axis(road),
    d = side * (road.w / 2 + RAIL + deep / 2),
    p = beside(L, s, d);
  let e = s + 2;
  while (e - s < len * 3 && G.dist(p, beside(L, e, d)) < len) e += 2;
  const q = beside(L, e, d),
    a = G.angleTo(p, q),
    pose = { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, a: G.norm(a - side * 90) };
  for (let i = 0; i < 15 && !fits([road], G.box(pose, deep, len)); i++) [pose.x, pose.y] = G.move([pose.x, pose.y], a + side * 90, 2);
  return { pose, box: G.box(pose, deep, len), end: e, ok: L.loop || (s >= 0 && e <= L.len) };
}
/** Sitio libre en un arcén más cercano a un punto. null si la carretera queda a más de reach o no cabe en ninguna parte. */
export function shoulder(roads, p, { len, deep, others = [], reach = 60 }) {
  const near = closest(roads, p);
  if (!near || near.gap > reach) return null;
  const C = [];
  for (const road of roads) {
    const L = axis(road),
      s0 = nearest(L, p).s % 12; // el punto justo enfrente es siempre candidato
    for (let s = s0; s <= L.len; s += 12)
      for (const side of [1, -1]) C.push({ road, s, side, d: G.dist(p, beside(L, s, side * (road.w / 2 + RAIL + deep / 2))) });
  }
  for (const c of C.sort((a, b) => a.d - b.d).slice(0, 80)) {
    const r = piece(c.road, c.s - len / 2, c.side, len, deep);
    if (r.ok && fits(roads, r.box, others)) return r.pose;
  }
  return null;
}
/** Hilera de piezas por un arcén entre dos distancias; salta los cruces y lo que ya ocupa el sitio. En un circuito cerrado va por el camino corto. */
export function railRun(roads, road, side, s0, s1, { len, deep, others = [] }) {
  const L = axis(road),
    out = [];
  if (L.loop && Math.abs(s1 - s0) > L.len / 2) s1 += s1 < s0 ? L.len : -L.len;
  if (s1 < s0) [s0, s1] = [s1, s0];
  for (let s = s0, n = 0; (!n || s < s1 - len / 3) && n < 200; n++) {
    const r = piece(road, s, side, len, deep);
    if (r.ok && fits(roads, r.box, [...others, ...out.map((o) => o.box)])) {
      out.push(r);
      s = r.end + 2;
    } else s += 12;
  }
  return out.map((r) => r.pose);
}
/** Tramos en curva y su lado exterior, que es por donde se sale uno: [{ side, s0, s1 }]. */
export function curves(road, radius = 420, turn = 35) {
  const L = axis(road),
    out = [];
  let c = null;
  for (const p of L.P) {
    const b = bend(L, p.s),
      side = Math.abs(b) > 180 / Math.PI / radius ? -Math.sign(b) : 0;
    if (c && c.side !== side) {
      out.push(c);
      c = null;
    }
    if (side) c = c ? { ...c, s1: p.s, sum: c.sum + Math.abs(b) * STEP } : { side, s0: p.s, s1: p.s, sum: 0 };
  }
  if (c) out.push(c);
  // en un circuito cerrado, la curva que pasa por el origen es una sola
  if (L.loop && out.length > 1 && !out[0].s0 && out.at(-1).s1 > L.len - STEP && out[0].side === out.at(-1).side) {
    const z = out.pop();
    out[0] = { side: z.side, s0: z.s0 - L.len, s1: out[0].s1, sum: z.sum + out[0].sum };
  }
  return out.filter((x) => x.sum > turn).map(({ side, s0, s1 }) => ({ side, s0, s1 }));
}

/* ───── Trazar a mano ───── */
/** Deja los puntos que hacen falta de un trazo a pulso (Douglas-Peucker). */
export function simplify(P, tol = 9) {
  if (P.length < 3) return P;
  const [a, b] = [P[0], P.at(-1)],
    n = G.dist(a, b) || 1;
  let far = 0,
    k = 0;
  P.forEach((p, i) => {
    const d = G.dist(a, b) < 1 ? G.dist(a, p) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / n;
    if (d > far) [far, k] = [d, i];
  });
  return far <= tol ? [a, b] : [...simplify(P.slice(0, k + 1), tol).slice(0, -1), ...simplify(P.slice(k), tol)];
}
/** Lleva una pose de una carretera a su versión retocada: conserva la fracción del recorrido, la separación del eje y el giro relativo. */
export function follow(before, after, pose) {
  const A = axis(before),
    B = axis(after),
    n = nearest(A, [pose.x, pose.y]),
    u = at(A, n.s),
    v = at(B, (n.s / A.len) * B.len),
    d = n.side * (n.d + (after.w - before.w) / 2),
    [x, y] = G.move([v.x, v.y], v.a + 90, d);
  return { x, y, a: G.norm(pose.a + v.a - u.a) };
}
