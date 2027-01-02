/** Diseñador de circuitos: pinta carreteras, las retoca y coloca quitamiedos, metas y obstáculos. */
import { ID, PROPS, ROADS, RAILS } from "./config.mjs";
import * as G from "./geometry.mjs";
import * as K from "./road.mjs";
import * as V from "./canvas.mjs";
import * as T from "./track.mjs";
import { spawnProp } from "./attack.mjs";
import { Panel } from "./ui.mjs";
import { t as tr } from "./i18n.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const DOT = 9; // mm de radio de los tiradores
const dot = (p, color = "#ffc22e", r = DOT) => ({ poly: G.circle(p, r, 16), color, alpha: 0.95, line: "#16181a", width: 4 });
const cm = (w) => (w / 10).toLocaleString("es");
const round = (pts) => pts.map((p) => p.map(Math.round));

/* ───── Pintar y retocar la carretera ───── */
/** Un cabo que cae sobre otra carretera se une a su eje. */
const joint = (p, skip) => {
  const c = K.closest(
    V.roads().filter((r) => r !== skip),
    p,
  );
  if (!c || c.gap > 0) return p;
  const q = K.at(K.axis(c.road), c.s);
  return [q.x, q.y];
};
/** Como mucho un repintado por fotograma. */
const live = () => {
  let list = null;
  return (l) => {
    if (!list) requestAnimationFrame(() => ((l = list), (list = null), l.length && V.drawRoads(l)));
    list = l;
  };
};
/** Pinta una carretera nueva: clics para ir poniendo puntos o un trazo a pulso sin soltar. app da el firme y el ancho, que cambia con la rueda. */
function paintRoad(app) {
  return new Promise((resolve) => {
    const show = live();
    let pts = [],
      raw = null,
      cur = null,
      last = 0;
    const road = (P, loop = false) => ({ kind: app.kind, w: app.w, loop, pts: round(P) }),
      closing = (p) => pts.length > 2 && G.dist(p, pts[0]) < Math.max(40, app.w / 3),
      draw = () => {
        const P = [...pts, ...(raw ?? (cur ? [cur] : []))],
          shut = !raw && cur && closing(cur);
        if (P.length > 1) show([...V.roads(), shut ? road(pts, true) : road(P)]);
        else V.drawRoads();
        V.preview([
          ...(cur && !shut ? [{ poly: G.circle(cur, app.w / 2, 40), color: "#ffc22e", alpha: 0.08, width: 3 }] : []),
          ...pts.map((p, i) => dot(p, i || pts.length < 3 ? "#efe3c8" : shut ? "#7ab51d" : "#ffc22e", !i && shut ? DOT * 2 : DOT)),
        ]);
      },
      finish = (r) => {
        end();
        requestAnimationFrame(() => V.drawRoads());
        resolve(r);
      },
      done = (loop) => {
        if (pts.length < 2) return finish(null);
        if (!loop) pts = [joint(pts[0]), ...pts.slice(1, -1), joint(pts.at(-1))];
        finish(road(pts, loop));
      };
    const end = V.grab(
      {
        cancel: () => finish(null),
        move: (p) => {
          cur = p;
          if (raw && G.dist(p, raw.at(-1)) > 6) raw.push(p);
          draw();
        },
        down: (p, e) => {
          if (e.button === 2) {
            pts.pop();
            return draw();
          }
          if (e.button) return;
          if (closing(p)) return done(true);
          if (e.timeStamp - last < 320 && pts.length > 1 && G.dist(p, pts.at(-1)) < 20) return done(false);
          last = e.timeStamp;
          raw = [p];
        },
        up: (p) => {
          if (!raw) return;
          const L = K.simplify(raw);
          // un trazo corto es un clic
          const add = raw.length > 5 ? L : [raw[0]];
          raw = null;
          for (const q of add) if (!pts.length || G.dist(q, pts.at(-1)) > 20) pts.push(q);
          if (add.length > 1 && closing(p)) {
            pts.pop();
            return done(true);
          }
          draw();
        },
        wheel: (e, stop) => {
          stop(e);
          app.setWidth(app.w - Math.sign(e.deltaY) * 5);
          draw();
        },
        key: (e) => {
          if (e.key === "Enter") done(false);
          else if (e.key === "Backspace") {
            pts.pop();
            draw();
          } else return false;
          return true;
        },
      },
      tr("gaslands.UI.PintaLaCarreteraArrastraAPulso"),
      [[tr("gaslands.UI.DobleClic"), "terminar"], [tr("gaslands.UI.ClicDerecho"), tr("gaslands.UI.QuitarUnPunto")], ["Rueda", "ancho"], ["Esc", "cancelar"]], // prettier-ignore
    );
  });
}
/** Arrastra los puntos de una carretera; un clic en medio añade otro y el derecho lo quita. Resuelve [antes, después] al soltar. */
function editRoad() {
  return new Promise((resolve) => {
    const show = live(),
      R = V.roads();
    let drag = null, // { road, i, next }
      hot = null;
    const node = (p) => {
        let best = null;
        for (const road of R)
          road.pts.forEach((q, i) => {
            const d = G.dist(p, q);
            if (d < 22 && (!best || d < best.d)) best = { road, i, d };
          });
        return best;
      },
      list = () => (drag ? R.map((r) => (r === drag.road ? drag.next : r)) : R),
      draw = () =>
        V.preview(
          list().flatMap((r) => {
            const P = K.axis(r).P.map((q) => [q.x, q.y]);
            return [
              { poly: P, open: true, color: "#ffc22e", width: 4, lineAlpha: 0.6 },
              ...r.pts.map((q, i) =>
                dot(q, (drag ? drag.next === r && drag.i === i : hot?.road === r && hot.i === i) ? "#7ab51d" : "#efe3c8", DOT * 1.3),
              ),
            ];
          }),
        ),
      finish = (r) => {
        end();
        if (!r) requestAnimationFrame(() => V.drawRoads());
        resolve(r);
      };
    const end = V.grab(
      {
        cancel: () => finish(null),
        move: (p) => {
          if (drag) {
            drag.next = { ...drag.next, pts: drag.next.pts.with(drag.i, round([p])[0]) };
            show(list());
          } else hot = node(p);
          draw();
        },
        down: (p, e) => {
          const n = node(p);
          if (e.button === 2) {
            if (!n) return finish(null);
            const pts = n.road.pts.toSpliced(n.i, 1);
            return finish([n.road, pts.length > 1 ? { ...n.road, pts, loop: n.road.loop && pts.length > 2 } : null]);
          }
          if (e.button) return;
          if (n) drag = { road: n.road, i: n.i, next: n.road };
          else {
            const c = K.closest(R, p);
            if (!c || c.gap > 0) return;
            // el punto nuevo entra entre los dos que lo rodean
            const L = K.axis(c.road),
              i = c.road.pts.filter((q, j) => (j ? K.nearest(L, q).s : 0) < c.s).length;
            drag = { road: c.road, i, next: { ...c.road, pts: c.road.pts.toSpliced(i, 0, round([p])[0]) } };
          }
          draw();
        },
        up: () => {
          if (!drag) return;
          const { road, next } = drag;
          if (next === road) {
            drag = null;
            return;
          }
          finish([road, next]);
        },
        wheel: (e, stop) => {
          const c = hot ?? null;
          if (!c || drag) return;
          stop(e);
          finish([c.road, { ...c.road, w: Math.max(80, Math.min(600, c.road.w - Math.sign(e.deltaY) * 10)) }]);
        },
      },
      tr("gaslands.UI.ArrastraUnPuntoParaMoverLa"),
      [[tr("gaslands.UI.ClicDerecho"), tr("gaslands.UI.QuitarUnPunto")], [tr("gaslands.UI.RuedaSobreUnPunto"), "ancho"], ["Esc", "terminar"]], // prettier-ignore
    );
    draw();
  });
}

/* ───── Quitamiedos ───── */
const RAIL = (kind) => ({ len: PROPS[kind][2], deep: PROPS[kind][3] });
const inTable = (kind) => {
  const T0 = V.tableRect();
  return (p) => G.box(p, PROPS[kind][3], PROPS[kind][2]).every(([x, y]) => x > T0.x0 && y > T0.y0 && x < T0.x1 && y < T0.y1);
};
async function spawnRails(kind, L) {
  for (const p of L) await spawnProp(kind, p);
  return L.length > 0;
}
/** Hilera entre dos clics por el mismo arcén. */
async function railsBetween(kind) {
  const roads = V.roads(),
    others = T.solids(),
    near = (p) => K.closest(roads, [p.x, p.y]);
  const a = await V.pickPose({
    step: 0,
    hint: tr("gaslands.UI.DondeEmpiezaElQuitamiedosAcercateAl"),
    valid: (p) => near(p)?.gap < 80,
    draw: (p) => {
      const q = near(p)?.gap < 80 && T.toShoulder(kind, p, { others, reach: 80 });
      return q ? [T.railShape(kind, q)] : [];
    },
  });
  if (!a) return false;
  const from = near(a),
    run = (p) =>
      K.railRun(roads, from.road, from.side, from.s, K.nearest(K.axis(from.road), [p.x, p.y]).s, { ...RAIL(kind), others }).filter(inTable(kind)); // prettier-ignore
  const b = await V.pickPose({ start: a, step: 0, hint: tr("gaslands.UI.YDondeAcaba"), draw: (p) => run(p).map((q) => T.railShape(kind, q)) });
  return b ? spawnRails(kind, run(b)) : false;
}
/** Protege el exterior de todas las curvas que aún no lo estén. */
async function railCurves(kind) {
  const roads = V.roads(),
    others = T.solids(),
    all = [];
  for (const r of roads)
    for (const c of K.curves(r))
      for (const p of K.railRun(roads, r, c.side, c.s0, c.s1, { ...RAIL(kind), others }).filter(inTable(kind))) {
        others.push(G.box(p, PROPS[kind][3], PROPS[kind][2]));
        all.push(p);
      }
  if (!all.length) ui.notifications.info(roads.length ? tr("gaslands.UI.NoQuedaNingunaCurvaPorProteger") : tr("gaslands.UI.PintaAntesUnaCarretera"));
  return spawnRails(kind, all);
}

/* ───── Borrar ───── */
async function erase() {
  const find = ([x, y]) => {
    const t = canvas.scene.tokens.contents.findLast(
      (t) => t.actor?.type === "prop" && !t.flags?.[ID]?.line && G.inside([x, y], V.boxOf(t)),
    );
    if (t) return { poly: V.boxOf(t), go: () => t.delete() };
    const s = V.surfaces().findLast((s) => G.inside([x, y], s.poly));
    if (s) return { poly: s.poly, go: () => (s.def.gate ? T.lineAction.remove(s.id) : canvas.scene.drawings.get(s.id).delete()) };
    const c = K.closest(V.roads(), [x, y]);
    if (c?.gap > 0 || !c) return null;
    const { v } = K.strip(K.axis(c.road), -c.road.w / 2, c.road.w / 2, 1),
      side = (k) => v.flatMap((_, i) => (i % 4 === k ? [[v[i], v[i + 1]]] : []));
    return {
      poly: [...side(0), ...side(2).reverse()],
      go: () =>
        T.saveRoads(
          V.roads().filter((r) => r !== c.road),
          c.road,
        ),
    };
  };
  let hit = null;
  const p = await V.pickPose({
    step: 0,
    hint: tr("gaslands.UI.ClicEnLoQueQuierasQuitar"),
    valid: () => !!hit,
    draw: (p) => {
      hit = find([p.x, p.y]);
      return hit ? [{ poly: hit.poly, color: "#c4261d", alpha: 0.4 }] : [];
    },
  });
  if (!p) return false;
  await hit.go();
  return true;
}

/* ───── Deshacer ───── */
const copy = (L) => L.map((d) => foundry.utils.deepClone(d.toObject()));
const stash = () => ({
  roads: V.roads(),
  draws: copy(canvas.scene.drawings.filter((d) => d.flags?.[ID]?.surface)),
  toks: copy(canvas.scene.tokens.filter((t) => t.actor?.type === "prop")),
});
async function restore(z) {
  const scene = canvas.scene,
    opt = { animate: false, keepId: true, [ID]: { fit: true } },
    now = stash();
  for (const [type, was, is] of [
    ["Drawing", z.draws, now.draws],
    ["Token", z.toks, now.toks],
  ]) {
    const had = new Set(was.map((d) => d._id)),
      has = new Map(is.map((d) => [d._id, d])),
      gone = is.filter((d) => !had.has(d._id) && scene[type === "Token" ? "tokens" : "drawings"].has(d._id)).map((d) => d._id),
      back = was.filter((d) => !has.has(d._id)),
      same = foundry.utils.equals ?? foundry.utils.objectsEqual, // v13: objectsEqual
      changed = was.filter((d) => has.has(d._id) && !same(d, has.get(d._id)));
    if (gone.length) await scene.deleteEmbeddedDocuments(type, gone, opt);
    if (back.length) await scene.createEmbeddedDocuments(type, back, opt);
    if (changed.length)
      await scene.updateEmbeddedDocuments(
        type,
        changed.map(({ _id, x, y, rotation, shape, flags }) => ({ _id, x, y, rotation, flags, ...(shape ? { shape } : {}) })),
        opt,
      );
  }
  await scene.update({ [`flags.${ID}.roads`]: z.roads });
}

/* ───── Panel ───── */
const OBSTACLES = ["roca", "escombros", "muro", "caseta", "cajas", "bidones", "puesto", "cristalera", "volatil", "bombonas", "municion"];
const HANDS = {
  paint: async (app) => {
    const r = await paintRoad(app);
    if (r) await T.saveRoads([...V.roads(), r]);
    return !!r;
  },
  edit: async () => {
    const r = await editRoad();
    if (r) await T.saveRoads(V.roads().flatMap((x) => (x === r[0] ? (r[1] ?? []) : x)), r[0], r[1]); // prettier-ignore
    return !!r;
  },
  rails: (app) => railsBetween(app.rail),
  gate: () => T.placeGate(),
  prop: (app) => T.placeProp(app.prop),
  erase,
};
export class DesignApp extends Panel(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS = {
    id: "gas-design",
    classes: ["gaslands", "gpanel", "gdesign"],
    tag: "div",
    window: { title: "gaslands.UI.DisenarCircuito", icon: "fa-solid fa-road", resizable: true },
    position: { width: 430, height: 760, left: 120, top: 80 },
    actions: {
      hand(e, t) {
        this.take(t.dataset.k, t.dataset.kind);
      },
      kind(e, t) {
        this.kind = t.dataset.kind;
        this.w = ROADS[this.kind].w;
        this.take("paint");
      },
      rail(e, t) {
        this.rail = t.dataset.kind;
        this.render();
      },
      async curves() {
        V.cancelTool();
        await this.step(() => railCurves(this.rail));
      },
      async undo() {
        V.cancelTool();
        const z = this.past.pop();
        if (z?.scene === canvas.scene.id) await restore(z);
        this.render();
      },
    },
  };
  static PARTS = { body: { template: `systems/${ID}/templates/design.hbs`, scrollable: [""] } };
  static open() {
    if (!game.user.isGM) return;
    if (!canvas.ready || !canvas.scene) return ui.notifications.warn(tr("gaslands.UI.AbreUnaEscena"));
    return (foundry.applications.instances.get("gas-design") ?? new DesignApp()).render({ force: true });
  }
  kind = "asfalto";
  w = ROADS.asfalto.w;
  rail = RAILS[0];
  prop = "";
  tool = "";
  past = [];
  async _prepareContext() {
    const roads = V.roads(),
      art = (k) => ({ kind: k, name: PROPS[k][0], img: `systems/${ID}/assets/tokens/${PROPS[k][1]}.webp` });
    return {
      kinds: Object.entries(ROADS).map(([k, r]) => ({ k, name: r.name, on: k === this.kind })),
      w: this.w,
      cm: cm(this.w),
      has: roads.length > 0,
      on: { [this.tool]: true },
      rails: RAILS.map((k) => ({ ...art(k), on: k === this.rail })),
      props: OBSTACLES.map((k) => ({ ...art(k), on: this.tool === "prop" && k === this.prop })),
      lines: T.linePanel().length,
      pave: !!canvas.scene.flags?.[ID]?.pave,
      undo: this.past.length > 0,
    };
  }
  _onRender(c, o) {
    super._onRender?.(c, o);
    const w = this.element.querySelector("[name=w]");
    w?.addEventListener("input", () => this.setWidth(Number(w.value)));
    this.element
      .querySelector("[name=pave]")
      ?.addEventListener("change", (e) => canvas.scene.update({ [`flags.${ID}.pave`]: e.currentTarget.checked }));
  }
  setWidth(w) {
    this.w = Math.max(80, Math.min(600, Math.round(w) || ROADS[this.kind].w));
    const i = this.element?.querySelector("[name=w]"),
      o = this.element?.querySelector("output");
    if (i) i.value = this.w;
    if (o) o.textContent = `${cm(this.w)} cm`;
  }
  /** Hace un paso y, si cambió algo, deja cómo volver atrás. */
  async step(fn) {
    const z = { ...stash(), scene: canvas.scene.id },
      r = await fn();
    if (r) this.past = [...this.past.slice(-29), z];
    this.render();
    return r;
  }
  /** Coge una herramienta y la repite hasta que se suelte con Esc, se vuelva a pulsar o se coja otra. */
  async take(k, kind) {
    const same = this.tool === k && (k !== "prop" || kind === this.prop) && k !== "paint";
    V.cancelTool();
    if (kind) this.prop = kind;
    this.tool = same ? "" : k;
    const turn = (this.turn = {});
    this.render();
    if (same) return;
    try {
      while (this.turn === turn && canvas.ready && (await this.step(() => HANDS[k](this))));
    } finally {
      if (this.turn === turn) {
        this.tool = "";
        this.render();
      }
    }
  }
  async close(o) {
    this.turn = null;
    V.cancelTool();
    return super.close(o);
  }
  static refresh = foundry.utils.debounce(() => foundry.applications.instances.get("gas-design")?.render(), 80);
}
