/** Efectos sobre la pista que ven todas las pantallas: disparos, explosiones, choques y textos. */
import { ID } from "./config.mjs";
import * as V from "./canvas.mjs";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Lo muestra aquí y en los demás clientes. Los puntos van en milímetros. */
export function fx(kind, d) {
  if (!canvas.ready) return;
  show(kind, d);
  game.socket.emit(`system.${ID}`, { fx: kind, d, scene: canvas.scene.id });
}
export function registerFx() {
  game.socket.on(`system.${ID}`, (m) => {
    if (m.fx && canvas.ready && m.scene === canvas.scene?.id) show(m.fx, m.d);
  });
}
const show = (kind, d) => {
  try {
    if (!document.hidden || kind === "text") FX[kind]?.(d);
  } catch (e) {
    console.warn("Gaslands |", e); // un adorno nunca detiene la jugada
  }
};
/** Dibuja cada fotograma con draw(g, t), t de 0 a 1, y se retira solo. */
function run(ms, draw) {
  const g = new PIXI.Graphics(),
    t0 = performance.now();
  g.eventMode = "none";
  V.parent().addChild(g);
  const tick = () => {
    if (g.destroyed) return canvas.app.ticker.remove(tick);
    const t = (performance.now() - t0) / ms;
    if (t >= 1) {
      canvas.app.ticker.remove(tick);
      return g.destroy();
    }
    g.clear();
    draw(g, t);
  };
  canvas.app.ticker.add(tick);
}
const STYLE = {
  lanzallamas: "fuego",
  molotov: "fuego",
  cohetes: "cohete",
  bazuca: "cohete",
  mortero: "obus",
  "canon-125": "obus",
  granadas: "obus",
  "granadas-de-gas": "obus",
  arpon: "arpon",
  "brazo-articulado": "arpon",
  "laser-militar": "rayo",
  "rayo-de-la-muerte": "rayo",
  "proyector-de-arcos": "rayo",
  "canon-gravitatorio": "rayo",
  "multiplicador-cinetico": "rayo",
  "bateria-de-amplificadores": "rayo",
  "bloqueador-magnetico": "rayo",
};
/** Cuánto tarda en llegar el disparo: el resultado se enseña después. */
export const SHOT = 420;
const FX = {
  text({ id, text, color }) {
    V.drawText(canvas.scene.tokens.get(id), text, color);
  },
  shot({ from, to, slug, n = 3 }) {
    const k = V.pxmm(),
      [ax, ay, bx, by] = [from[0] * k, from[1] * k, to[0] * k, to[1] * k],
      len = Math.hypot(bx - ax, by - ay) || 1,
      [ux, uy] = [(bx - ax) / len, (by - ay) / len],
      p = (t, off = 0) => [ax + (bx - ax) * t - uy * off, ay + (by - ay) * t + ux * off],
      style = STYLE[slug] ?? "balas",
      seg = (g, t0, t1, off, w, c, a = 1) => {
        if (t1 <= 0 || t0 >= 1) return;
        g.lineStyle(w * k, c, a);
        g.moveTo(...p(Math.max(0, t0), off)).lineTo(...p(Math.min(1, t1), off));
      };
    if (calm()) return run(500, (g, t) => seg(g, 0, 1, 0, 1.2, 0xffc22e, 1 - t));
    const jag = Array.from({ length: 9 }, () => (Math.random() - 0.5) * 12 * k),
      shots = Array.from({ length: Math.min(8, Math.max(2, n)) }, (_, i) => [i * 0.07, (Math.random() - 0.5) * 9 * k]);
    run(SHOT + 180, (g, T) => {
      const t = (T * (SHOT + 180)) / SHOT;
      if (style === "balas") for (const [d, off] of shots) seg(g, (t - d) * 1.8 - 0.14, (t - d) * 1.8, off, 1.3, 0xffd35c);
      else if (style === "rayo") {
        for (const [w, c, a] of [
          [4, 0x5cc8ff, 0.35],
          [1.4, 0xe8f8ff, 1],
        ]) {
          g.lineStyle(w * k, c, a * Math.max(0, 1.3 - t));
          jag.forEach((o, i) => g[i ? "lineTo" : "moveTo"](...p(i / 8, i % 8 ? o : 0)));
        }
      } else if (style === "fuego")
        for (let i = 0; i < 42; i++) {
          const q = i / 42;
          if (q > t * 1.3) break;
          g.lineStyle(0).beginFill([0xc4161c, 0xf27405, 0xffd35c][i % 3], 0.5 * Math.max(0, 1.35 - t));
          g.drawCircle(...p(q, Math.sin(i * 7 + t * 20) * 9 * k * q), (2 + (5 + (i % 3) * -1.5 + 4) * q) * k);
          g.endFill();
        }
      else {
        const s = Math.min(1, t ** 1.5);
        if (style === "arpon") seg(g, 0, s, 0, 1, 0x2a2d2f);
        else for (let i = 1; i < 8; i++) seg(g, s - i * 0.05, s - (i - 1) * 0.05, 0, 3 + i * 0.7, 0xd9d4c5, 0.5 - i * 0.055);
        if (t < 1) seg(g, s - 0.05, s, 0, style === "obus" ? 5 : 3.5, 0x16181a);
      }
      if (t > 0.05 && t < 0.35 && style !== "arpon") {
        g.lineStyle(0)
          .beginFill(0xfff1b8, 0.9)
          .drawCircle(...p(0.02), 5 * k)
          .endFill();
      }
      if (t > 0.9) star(g, bx, by, 9 * k, (t - 0.9) * 2, 0xffc22e);
    });
  },
  boom({ at: [x, y], size = 2 }) {
    const k = V.pxmm(),
      R = [45, 60, 80, 105][size] * k,
      [cx, cy] = [x * k, y * k];
    if (calm()) return run(700, (g, t) => g.beginFill(0xf27405, 0.6 * (1 - t)).drawCircle(cx, cy, R * 0.7));
    const bits = Array.from({ length: 16 }, () => [Math.random() * 6.28, 0.5 + Math.random() * 0.9, 2 + Math.random() * 4]);
    run(900, (g, t) => {
      const e = 1 - (1 - t) ** 3;
      bits.forEach(([a, v, r], i) => {
        // humo detrás, fuego delante
        g.beginFill(0x2a2623, 0.5 * (1 - t)).drawCircle(cx + Math.cos(a) * R * 0.6 * v * e, cy + Math.sin(a) * R * 0.6 * v * e, R * 0.28 * (0.5 + e)).endFill(); // prettier-ignore
        if (i % 2) g.lineStyle(r * k * 0.4, 0xffd35c, 1 - t).moveTo(cx + Math.cos(a) * R * v * e * 0.8, cy + Math.sin(a) * R * v * e * 0.8).lineTo(cx + Math.cos(a) * R * v * e, cy + Math.sin(a) * R * v * e).lineStyle(0); // prettier-ignore
      });
      for (const [c, s] of [
        [0xc4161c, 0.62],
        [0xf27405, 0.46],
        [0xffd35c, 0.28],
      ])
        g.beginFill(c, Math.max(0, 0.95 - t * 1.6))
          .drawPolygon(
            bits
              .flatMap(([, v], i) =>
                [i, i + 0.5].map((j) => [((j / bits.length) * 2 + s) * Math.PI, R * s * (0.4 + e) * (j % 1 ? 0.72 : 0.7 + v * 0.45)]),
              )
              .flatMap(([a, r]) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r]),
          ) // prettier-ignore
          .endFill();
      g.lineStyle(4 * k * (1 - t), 0xfff1b8, 0.8 * (1 - t)).drawCircle(cx, cy, R * 1.25 * e);
    });
  },
  crash({ at: [x, y] }) {
    const k = V.pxmm();
    run(calm() ? 500 : 380, (g, t) => star(g, x * k, y * k, 26 * k, calm() ? 0.4 : t, 0xffc22e, 1 - t));
  },
};
/** Estrella de golpe, de tebeo. */
function star(g, x, y, r, t, color, alpha = 1 - t) {
  const R = r * (0.5 + t),
    P = Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * Math.PI * 2,
        q = i % 2 ? R * 0.5 : R * (i % 4 ? 0.8 : 1);
      return [x + Math.cos(a) * q, y + Math.sin(a) * q];
    }).flat();
  g.lineStyle(r * 0.08, 0x16181a, Math.max(0, alpha))
    .beginFill(color, Math.max(0, alpha))
    .drawPolygon(P)
    .endFill();
}
/** Espera a que el disparo llegue, sin animación si no toca. */
export const impact = () => new Promise((ok) => setTimeout(ok, calm() || document.hidden ? 0 : SHOT));
