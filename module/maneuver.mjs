/** Paso de movimiento guiado: elegir plantilla, colocarla, dados de derrape, resolución y final del paso (pp. 21-26, 38-51). */
import { ID, GEARS, esc, setting } from "./config.mjs";
import * as G from "./geometry.mjs";
import { legality, templateHazard, SKID, spendShift, diceHazards } from "./rules.mjs";
import { MOVES, TEMPLATES } from "./data/templates.mjs";
import { upActor, upItem } from "./socket.mjs";
import { d6, die, skidDice, notice, docOf, choose, askNumber } from "./chat.mjs";
import * as V from "./canvas.mjs";
import * as S from "./scenario.mjs";
import { Panel, once } from "./ui.mjs";
import * as P from "./play.mjs";
import { postCollision } from "./collision.mjs";
import { AttackApp } from "./attack.mjs";
import { auto } from "./machine.mjs";
import * as R from "./race.mjs";
import { t as trI18n } from "./i18n.mjs";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Miniatura SVG de una plantilla. */
export function thumb(id, mirror = false, reverse = false) {
  const v = G.variant(id, { mirror, reverse }),
    [x0, y0, x1, y1] = G.bounds(v.poly),
    p = 6;
  return {
    d: "M" + v.poly.map(([x, y]) => `${x} ${y}`).join("L") + "Z",
    box: `${y0 - p} ${-x1 - p} ${y1 - y0 + 2 * p} ${x1 - x0 + 2 * p}`,
  }; // girada: el avance apunta hacia arriba
}
/** Abre el panel en el lado de la pantalla donde no tapa al vehículo. */
function beside(doc) {
  const c = doc.object?.center;
  if (!c || !canvas.clientCoordinatesFromCanvas) return {};
  const free = innerWidth - 480 - (ui.sidebar?.element?.offsetWidth ?? 300) - 20;
  return { top: 80, left: canvas.clientCoordinatesFromCanvas(c).x < innerWidth / 2 ? Math.max(20, free) : 120 };
}
const STEPS = [
  ["pick", "Plantilla"],
  ["place", "Colocar"],
  ["dice", "Dados"],
  ["done", "Ataque"],
];
export class ManeuverApp extends Panel(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS = {
    id: "gas-maneuver",
    classes: ["gaslands", "gpanel"],
    tag: "div",
    window: { title: "gaslands.UI.PasoDeMovimiento2", icon: "fa-solid fa-road", resizable: true },
    position: { width: 480, height: 760 },
    actions: Object.fromEntries(
      [
        "pick",
        "dir",
        "clean",
        "flip",
        "reverseGear",
        "cancelPick",
        "roll",
        "count",
        "die",
        "use",
        "resetDice",
        "push",
        "go",
        "side",
        "pre",
        "post",
        "attack",
        "finish",
        "undo",
        "perk",
        "slideWith",
      ].map((k) => {
        const run = function (e, t) {
          return this[`_${k}`](t, e);
        };
        return [k, ["roll", "push", "pre", "post", "finish", "undo", "perk", "slideWith"].includes(k) ? once(run) : run];
      }),
    ),
  };
  static PARTS = { body: { template: `systems/${ID}/templates/maneuver.hbs`, scrollable: [""] } };
  constructor(doc) {
    super({ position: beside(doc) });
    this.doc = V.cabOf(doc);
    this.stage = "pick";
    this.s = {};
    this.log = [];
  }
  static async open(doc, { free = false } = {}) {
    if (!canvas.ready || !doc) return ui.notifications.warn(trI18n("gaslands.UI.SeleccionaLaFichaDeUnVehiculo"));
    doc = V.cabOf(doc);
    const a = doc.actor;
    if (a?.type !== "vehicle") return ui.notifications.warn(trI18n("gaslands.UI.SeleccionaUnVehiculo"));
    if (!a.isMine()) return ui.notifications.warn(trI18n("gaslands.UI.NoControlasEseVehiculo"));
    if (!a.running) return ui.notifications.warn(trI18n("gaslands.UI.EseVehiculoEstaFueraDeCombate"));
    if (!(await R.allowed(a, { free }))) return;
    foundry.applications.instances.get("gas-maneuver")?.close();
    const app = new ManeuverApp(doc);
    await R.startActivation(doc, { free });
    if (a.running) app.render({ force: true });
    else if (P.isActive(a)) await R.endActivation(doc); // el fuego puede acabar con él antes de moverse
    return app;
  }
  get actor() {
    return this.doc.actor;
  }
  has = (s) => this.actor.has(s);
  _onClose(o) {
    super._onClose?.(o);
    window.removeEventListener("pointerdown", this.onCanvas, true);
    V.clearPreview();
  }
  /** Pulsar la silueta tenue sobre el lienzo cambia el lado de la curva. */
  onCanvas = (e) => {
    if (!this.other || e.button || e.target !== (canvas.app.view ?? canvas.app.canvas)) return;
    const p = canvas.canvasCoordinatesFromClient({ x: e.clientX, y: e.clientY }),
      k = V.pxmm();
    if (!G.inside([p.x / k, p.y / k], this.other)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.s.mirror = !this.s.mirror;
    this.render();
  };
  /** Teclas del panel: flechas para el lado, cifras para los dados e Intro para seguir. */
  onKey = (e) => {
    if (e.target.closest("input, select, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
    const click = (q) => {
      const b = this.element.querySelector(`${q}:not(:disabled)`);
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      b.click();
    };
    if (e.key === "ArrowLeft") click("[data-dir=left]");
    else if (e.key === "ArrowRight") click("[data-dir=right]");
    else if (/^\d$/.test(e.key)) click(`[data-action=count][data-n="${e.key}"]`);
    else if (e.key === "Enter" && !e.target.closest("button")) click(".dock .big");
  };
  /** Pose base: marcha atrás con remolque empuja con la trasera del remolque como si fuera el morro (p. 119). */
  base() {
    const tr = V.trailerOf(this.doc),
      p = V.poseOf(this.doc),
      z = V.sizeOf(this.doc);
    if (this.s.back && tr) {
      const q = V.poseOf(tr),
        t = V.sizeOf(tr);
      return { pose: { ...q, a: G.norm(q.a + 180) }, l: t.l, w: t.w, back: false, push: tr };
    }
    return { pose: p, l: z.l, w: z.w, back: !!this.s.back, push: null };
  }
  spec(extra = {}) {
    const b = this.base();
    return { pose: b.pose, l: b.l, w: b.w, id: this.s.id, mirror: this.s.mirror, reverse: this.s.reverse, back: b.back, ...extra };
  }
  crewless() {
    return this.actor.system.crew <= 0;
  }
  opponentPicks() {
    return this.crewless() && !MOVES.some((m) => TEMPLATES[m].gears[this.actor.system.gear.value] === "p");
  }
  kind(id) {
    const a = this.actor;
    return legality(id, a.system.gear.value, { has: this.has, crew: a.system.crew, reverse: this.s.back });
  }
  async _prepareContext() {
    const a = this.actor,
      s = a.system,
      at = STEPS.findIndex(([k]) => k === this.stage),
      c = {
        stage: this.stage,
        steps: STEPS.map(([, label], i) => ({ label, now: i === at, past: i < at })),
        name: this.doc.name,
        color: a.team?.system.color,
        gear: GEARS[s.gear.value],
        gearN: s.gear.value,
        hazards: s.hazards.value,
        limit: a.controlLimit,
        handling: s.handling,
        log: this.log,
        back: this.s.back,
        canBack: s.gear.value === 1 && !P.used(a, "nitro"),
        touch: V.inContact(this.doc)
          .map((o) => o.name)
          .join(", "),
      };
    if (this.stage === "pick") {
      const all = MOVES.map((id) => {
        const k = this.kind(id),
          t = TEMPLATES[id],
          hz = k ? templateHazard(id, k, this.has) : 0;
        return {
          id,
          name: t.name,
          kind: k,
          legal: !!k,
          label: k === "t" ? trI18n("gaslands.UI.CambioGratis") : hz ? `+${hz} peligro` : trI18n("gaslands.UI.SinEfecto"),
          when: Object.keys(t.gears)
            .map((g) => `${g}ª`)
            .join(", "),
          ...thumb(id),
          gears: [1, 2, 3, 4, 5, 6].map((g) => ({ g, k: t.gears[g] ?? "x", now: g === s.gear.value })),
        };
      });
      c.moves = all.filter((m) => m.legal);
      c.others = all.filter((m) => !m.legal);
      c.pre = this.preOptions();
      c.crewless = this.crewless();
      c.opponent = this.opponentPicks();
      c.mustNitro = this.has("motor-de-turbina") && !P.used(a, "nitro");
      c.taunt = s.used?.taunt;
    }
    if (this.stage === "place") {
      const t = TEMPLATES[this.s.id];
      c.t = { ...t, free: this.s.kind === "t", kind: this.s.kind };
      c.dirs = t.straight
        ? null
        : [false, true]
            .map((mirror) => ({
              mirror,
              on: mirror === this.s.mirror,
              ...this.towards(mirror),
              ...thumb(this.s.id, mirror, this.s.reverse),
            }))
            .sort((x, y) => (x.dir < y.dir ? -1 : 1));
      c.reverse = this.s.reverse;
      c.canCancel = !setting("touchUse") || game.user.isGM;
      c.lock = setting("touchUse");
      c.maxDice = this.maxDice();
      c.dice = this.s.n ?? c.maxDice;
      c.counts = Array.from({ length: c.maxDice + 1 }, (_, n) => ({ n, on: n === c.dice, extra: n > s.handling }));
      c.hz = this.s.hz;
      c.noDice = this.opponentPicks();
    }
    if (this.stage === "dice") {
      const w = this.w;
      c.w = w;
      c.dice = this.dice.map((d, i) => ({
        ...d,
        i,
        bad: d.f !== "cambio",
        can: this.canCancel(d) && this.shifts() > 0,
      }));
      c.shifts = this.shifts();
      c.gearNow = GEARS[w.gear];
      c.willLose = this.projected() >= a.controlLimit;
      c.projected = this.projected();
      c.canUp = !!spendShift(w, "up", this.has);
      c.canDown = !!spendShift(w, "down", this.has);
      c.canHaz = !this.eyed && !!spendShift(w, "hazard", this.has);
      c.clean = this.toClean().length;
      c.canClean = c.clean > 0 && c.shifts >= c.clean;
      c.special = !!this.mode;
      c.canPush = this.canPush();
      c.selected = this.dice.some((d) => d.sel);
      c.straight = TEMPLATES[this.s.id].straight;
      c.slides = this.count("patinazo");
      c.spins = this.count("trompo");
      c.side = this.side;
      c.ponder = this.has("ponderoso");
      c.perks = this.dicePerks();
      c.eyed = this.eyed;
      c.noCancel = this.has("trastornado");
      c.power = c.slides && !c.ponder && this.has("derrape-poderoso");
      c.max = c.slides > 1 && this.has("giro-maxximo");
      c.over = this.over?.name;
    }
    if (this.stage === "done") c.post = this.postOptions();
    return c;
  }
  _onRender(ctx, o) {
    super._onRender?.(ctx, o);
    this.other = null;
    window.addEventListener("pointerdown", this.onCanvas, true);
    this.element.addEventListener("keydown", this.onKey);
    // el botón pulsado desaparece al cambiar de paso: el foco se queda en el panel para seguir con el teclado
    if (this.shown !== this.stage && document.activeElement === document.body) {
      this.element.tabIndex = -1;
      this.element.focus({ preventScroll: true });
    }
    this.shown = this.stage;
    if (["place", "dice"].includes(this.stage)) !this.running && this.draw();
    else if (this.stage === "pick") V.clearPreview();
    if (this.stage !== "pick" || setting("touchUse")) return; // medir antes de elegir solo si la mesa lo acepta (p. 38)
    for (const b of this.element.querySelectorAll(".tpl")) {
      const peek = () => {
        const s = this.s;
        this.s = { ...s, id: b.dataset.id, mirror: false, reverse: false };
        this.draw();
        this.s = s;
      };
      b.addEventListener("pointerenter", peek);
      b.addEventListener("focus", peek);
      b.addEventListener("pointerleave", V.clearPreview);
    }
  }
  /* ── Inicio de la activación ── */
  preOptions() {
    const a = this.actor,
      s = a.system,
      L = [],
      add = (k, ok, label, tip) => {
        if (ok) L.push({ key: k, label, tip });
      };
    add(
      "pivot",
      this.has("pivotar") && (s.gear.value === 1 || s.traits.includes("invulnerable")),
      "Pivotar",
      "En 1ª, encárate hacia donde quieras.",
    );
    add("ace", this.has("as-del-aire") && !P.used(a, "ace"), "As del aire", "Hasta 90º por 2 marcadores de peligro.");
    const n = a.items.find((i) => i.system.slug === "nitro");
    add(
      "nitro",
      !P.used(a, "nitro") && (this.has("motor-de-turbina") || n?.system.ammo.value > 0),
      "¡Nitro!",
      "Recta Larga forzada y peligro al límite.",
    );
    add("tele", this.has("teleportador") && !P.used(a, "tele"), "Teleportador", "+3 peligro y un dado de derrape.");
    add(
      "anchor",
      this.has("ponderoso") && !(S.is("autopistas-3") && a.id === S.sc().truck),
      "Anclar la cisterna",
      "+1 peligro y salta el movimiento.",
    );
    add(
      "flames",
      this.has("llamas-purificadoras") && !P.used(a, "flames"),
      "Llamas purificadoras",
      "Daño propio para reparar a un aliado.",
    );
    add("vision", this.has("visiones-euforicas") && !P.used(a, "vision"), "Visiones eufóricas", "Absorbe peligro de un aliado.");
    add("stare", this.has("ahora-no-vengas") && !s.stare, "Ahora no vengas a buscarme", "+4 peligro y bloquea el contador.");
    add(
      "wild",
      this.has("salvaje") && s.hazards.value > 0 && s.hull.value > 0 && !P.used(a, "wild"),
      "Salvaje",
      "-1 PC y descarta todo el peligro.",
    );
    return L;
  }
  async _pre(t) {
    const a = this.actor,
      k = t.dataset.key,
      ally = async (title) => {
        const L = V.vehicleTokens().filter((x) => x.id !== this.doc.id && x.actor.system.teamId === a.system.teamId);
        return L.length
          ? docOf(
              await choose(
                title,
                L.map((x) => ({ value: x.uuid, label: x.name })),
              ),
            )
          : (ui.notifications.warn(trI18n("gaslands.UI.NoHayAliadosEnJuego")), null);
      };
    if (k === "pivot") await V.pivotTool(this.doc);
    if (k === "ace" && (await V.pivotTool(this.doc, { limit: 90 }))) {
      await P.markUsed(a, "ace");
      await P.addHazards(a, 2);
    }
    if (k === "nitro") {
      await this.nitro();
    }
    if (k === "tele") {
      await P.markUsed(a, "tele");
      await P.addHazards(a, 3);
      const [r] = await d6(1, "derrape"),
        left = r === 1;
      await notice(
        `${a.name}: teleportador`,
        `${die(r, left ? "miss" : "save")} ${left ? trI18n("gaslands.UI.PeligroPEligeElDestinoA", { p: esc(P.leftOf(a.team)?.name ?? trI18n("gaslands.UI.ElJugadorDeLaIzquierda")) }) : trI18n("gaslands.UI.SaltoAAlcanceMedio")}`,
        { ic: "teleport", color: a.team?.system.color },
      );
      await V.relocate(this.doc, { range: left ? "largo" : "medio", keepFacing: true });
    }
    if (k === "anchor") {
      await P.addHazards(a, 1);
      if (
        await choose(trI18n("gaslands.UI.AnclarLaCisterna"), [
          { value: true, label: trI18n("gaslands.UI.SubirUnaMarcha") },
          { value: false, label: trI18n("gaslands.UI.MantenerLaMarcha") },
        ])
      )
        await P.setGear(a, a.system.gear.value + 1);
      await P.markUsed(a, "moved");
      this.log.push(trI18n("gaslands.UI.AnclaLaCisternaSeSaltaEl"));
      this.stage = "done";
      this.res = null;
    }
    if (k === "flames") {
      const x = await ally(trI18n("gaslands.UI.LlamasPurificadoras")),
        n = x ? await askNumber(trI18n("gaslands.UI.DanoQueSufres"), { max: 3 }) : 0;
      if (n) {
        await P.markUsed(a, "flames");
        await P.damage(this.doc, 0, { fire: n, raw: true });
        await upActor(x.actor, { "system.hull.value": Math.min(x.actor.system.hull.max, x.actor.system.hull.value + n) });
      }
    }
    if (k === "vision") {
      const x = await ally(trI18n("gaslands.UI.VisionesEuforicas")),
        n = x ? await askNumber(trI18n("gaslands.UI.MarcadoresDePeligroQueAbsorbes"), { max: Math.min(3, x.actor.system.hazards.value) }) : 0;
      if (n) {
        await P.markUsed(a, "vision");
        await P.addHazards(a, n);
        await P.addHazards(x.actor, -n);
      }
    }
    if (k === "stare") {
      await P.addHazards(a, 4);
      await upActor(a, { "system.stare": true });
    }
    if (k === "wild") {
      await P.markUsed(a, "wild");
      await P.damage(this.doc, 1, { raw: true });
      await P.addHazards(a, -a.system.hazards.value);
    }
    if (!this.actor.running) return this.close();
    this.render();
  }
  async nitro() {
    const a = this.actor,
      cap = a.sponsorHas("demonio-velocidad") ? 3 : 5,
      n = a.items.find((i) => i.system.slug === "nitro");
    await P.markUsed(a, "nitro");
    if (!this.has("motor-de-turbina") && n) await upItem(n, { "system.ammo.value": n.system.ammo.value - 1 });
    if (a.sponsorHas("iglesia-velocidad") && a.system.gear.value <= 3) await P.addVotes(a.team, 1, trI18n("gaslands.UI.LaIglesiaDeLaVelocidadNitro"));
    const from = V.poseOf(this.doc),
      r = await P.forcedMove(this.doc, "larga");
    await P.gates(this.doc, [from, ...r.path]);
    await P.addHazards(a, Math.max(0, cap - a.system.hazards.value), { why: "Nitro" });
    this.s.nitro = cap;
    this.log.push(trI18n("gaslands.UI.NitroRectaLargaForzada"));
    if (r.hits.length) ui.notifications.warn(trI18n("gaslands.UI.ResuelveLaColisionDelNitroAntes"));
  }
  /* ── Elegir y colocar ── */
  _reverseGear() {
    this.s.back = !this.s.back;
    this.render();
  }
  async _pick(t) {
    const id = t.dataset.id,
      k = this.kind(id),
      a = this.actor,
      church = a.sponsorHas("iglesia-velocidad") && id === "larga" && a.system.gear.value <= 3;
    if (!k) {
      if (church) await P.addVotes(a.team, 1, trI18n("gaslands.UI.LaIglesiaDeLaVelocidad"));
      return ui.notifications.warn(
        setting("touchUse")
          ? trI18n("gaslands.UI.PlantillaIlegalSegunSiLaTocas")
          : trI18n("gaslands.UI.EsaPlantillaNoEstaPermitidaEn"),
      );
    }
    Object.assign(this.s, { id, kind: k, mirror: false, reverse: false, hz: templateHazard(id, k, this.has), start: V.poseOf(this.doc) });
    if (church) await P.addVotes(a.team, 1, trI18n("gaslands.UI.LaIglesiaDeLaVelocidad"));
    this.stage = "place";
    if (k === "p") await S.event("peligrosa");
    this.render();
  }
  /** Hacia dónde dobla la plantilla vista desde el sentido de la marcha. */
  towards(mirror) {
    const left = G.variant(this.s.id, { mirror, reverse: this.s.reverse }).end[1] < 0;
    return { dir: left ? "left" : "right", label: left ? trI18n("gaslands.UI.Izquierda") : trI18n("gaslands.UI.Derecha") };
  }
  _dir(t) {
    this.s.mirror = this.towards(false).dir !== t.dataset.dir;
    this.render();
  }
  _flip() {
    this.s.reverse = !this.s.reverse;
    this.render();
  }
  _cancelPick() {
    if (setting("touchUse") && !game.user.isGM) return ui.notifications.warn(trI18n("gaslands.UI.SiLaTocasLaUsasP"));
    this.stage = "pick";
    V.clearPreview();
    this.render();
  }
  maxDice() {
    const a = this.actor;
    return this.opponentPicks() || a.system.traits.includes("criatura") ? 0 : a.system.handling + (this.has("sobrepeso") ? 1 : 0);
  }
  _count(t) {
    this.s.n = Number(t.dataset.n);
    this.render();
  }
  sliding() {
    return this.stage === "dice" && this.count("patinazo") > 0 && !this.has("ponderoso");
  }
  /** Dibuja plantilla, patinazo y posición final prevista. */
  /** Plantillas tal como quedan sobre la mesa. */
  pieces(sp, r) {
    const v = G.variant(sp.id, { mirror: sp.mirror, reverse: sp.reverse }),
      tp = G.templatePose(sp.pose, sp.l, sp.back),
      [x, y, a] = G.centerline(v, 0.3),
      kind = this.kind(sp.id),
      color = { t: "#ffb347", p: "#d63f20" }[kind] ?? "#e9dbb9", // los tonos de la tarjeta de plantilla del panel
      piece = { line: "#15100c", shadow: true };
    return [
      ...(r.slidePoly ? [{ ...piece, poly: r.slidePoly, color: "#2f8fc4", alpha: 0.55, width: 4 }] : []),
      { ...piece, poly: r.templatePoly, color, alpha: 0.82, width: 6 },
      ...(r.interrupted
        ? []
        : [
            {
              text: v.name.toUpperCase(),
              at: G.toWorld([[x, y]], tp)[0],
              a: tp.a + a,
              size: 9,
              color: "#15100c",
            },
          ]),
    ];
  }
  draw() {
    const sp = this.spec(),
      sliding = this.sliding(),
      obs = this.obstacles(),
      r = G.resolveMove({ ...sp, obstacles: obs, sliding, side: this.side, slideOver: this.over?.make(sp) ?? null });
    const danger = r.interrupted,
      opts = { mirror: sp.mirror, reverse: sp.reverse },
      v = G.variant(sp.id, opts),
      tp = G.templatePose(sp.pose, sp.l, sp.back),
      hit = r.hits.map((id) => obs.find((o) => o.id === id)).filter(Boolean),
      art = (this.base().push ?? this.doc).texture.src,
      head = [r.final.x, r.final.y],
      nose = G.move(head, r.final.a + (sp.back ? 180 : 0), sp.l * 0.72);
    this.other = this.stage === "place" && !v.straight ? G.toWorld(G.variant(sp.id, { ...opts, mirror: !sp.mirror }).poly, tp) : null;
    V.preview([
      ...(this.other ? [{ poly: this.other, color: "#ffffff", alpha: 0.12, line: "#ffffff", lineAlpha: 0.55, width: 3 }] : []),
      ...this.pieces(sp, r),
      { poly: r.path.map((p) => [p.x, p.y]), open: true, color: "#7a1d0c", width: 5 },
      ...(danger ? [{ poly: G.box(r.target, sp.l, sp.w), color: "#77706a", alpha: 0.12, width: 2 }] : []),
      ...hit.map((o) => ({ poly: o.poly, color: "#c4161c", alpha: 0.35, width: 6 })),
      { sprite: art, pose: r.final, l: sp.l, w: sp.w, alpha: 0.85 },
      { poly: G.box(r.final, sp.l, sp.w), color: danger ? "#d63f20" : "#ffb347", alpha: 0.12, width: 6 },
      {
        poly: [head, nose].map((p, i) => (i ? p : G.move(head, r.final.a + (sp.back ? 180 : 0), sp.l * 0.52))),
        open: true,
        color: "#ffc22e",
        width: 8,
      },
      ...(hit.length
        ? [{ text: trI18n("gaslands.UI.ChoqueConName", { name: hit[0].name }), at: G.move(head, -90, sp.l * 0.75), size: 11, color: "#ffffff", stroke: "#c4161c" }]
        : []),
    ]);
    return r;
  }
  obstacles() {
    return V.obstacles(this.doc).map((o) => ({ ...o, ignored: o.ignored }));
  }
  /* ── Dados de derrape ── */
  get eyed() {
    const a = this.actor;
    return V.vehicleTokens().some(
      (t) => t.id !== this.doc.id && V.enemyOf(t.actor, a) && t.actor.has("contacto-visual") && V.tokenGap(t, this.doc) <= G.RANGE_MM.corto,
    );
  }
  async _roll() {
    const a = this.actor,
      n = Math.min(this.s.n ?? this.maxDice(), this.maxDice()),
      r = await d6(n, "derrape");
    this.dice = r.map((x) => ({ f: SKID[x], n: x }));
    this.s.heavy = n > a.system.handling;
    if (this.s.kind === "t") this.dice.push({ f: "cambio", free: true });
    const t = a.system.used?.taunt;
    if (t) {
      this.dice.push({ f: t, locked: true, fixed: true });
      await upActor(a, { "system.used.taunt": "" });
    }
    this.pushes = 0;
    this.pushHz = 0;
    this.side = 1;
    this.over = null;
    this.snap();
    this.stage = "dice";
    this.render();
  }
  snap() {
    const s = this.actor.system;
    for (const d of this.dice) {
      d.cancelled = d.spent = d.sel = false;
    }
    this.w = {
      gear: s.gear.value,
      max: s.gear.max,
      hazards: s.hazards.value + (s.stare ? 0 : this.s.hz + this.pushHz),
      stare: s.stare,
      ups: 0,
      downs: 0,
      shifted: 0,
      saved: 0,
    };
  }
  canCancel(d) {
    return d.f !== "cambio" && !d.cancelled && !d.locked && !(d.f !== "peligro" && this.has("trastornado"));
  }
  toClean() {
    return this.dice.filter((d) => this.canCancel(d));
  }
  /** Gasta un cambio en cada resultado malo que se pueda cancelar. */
  _clean() {
    const L = this.toClean();
    if (!L.length || this.shifts() < L.length) return;
    for (const d of L) d.cancelled = this.spend();
    this.render();
  }
  _resetDice() {
    this.snap();
    this.over = null;
    this.render();
  }
  count(f) {
    return this.dice.filter((d) => d.f === f && !d.cancelled).length;
  }
  shifts() {
    return this.dice.filter((d) => d.f === "cambio" && !d.spent).length;
  }
  spend() {
    const d = this.dice.find((d) => d.f === "cambio" && !d.spent);
    if (d) d.spent = true;
    return !!d;
  }
  projected() {
    const f = this.dice.filter((d) => !d.cancelled).map((d) => d.f);
    return this.w.stare ? this.w.hazards : this.w.hazards + diceHazards(f, this.has) + (this.s.heavy && !this.w.ups ? 1 : 0);
  }
  _die(t) {
    const d = this.dice[Number(t.dataset.i)];
    if (this.mode === "glory") {
      if (!d.free) {
        const o = ["cambio", "patinazo", "trompo", "peligro"];
        d.f = o[(o.indexOf(d.f) + 1) % 4];
      }
      this.snap();
      return this.render();
    }
    if (this.mode === "drop") {
      this.dice.splice(Number(t.dataset.i), 1);
      this.mode = null;
      this.snap();
      return this.render();
    }
    if (this.mode === "lock") {
      if (["patinazo", "trompo"].includes(d.f) && !d.locked) {
        d.locked = true;
        this.mode = "impetus";
      }
      return this.render();
    }
    if (this.mode === "impetus") {
      if (d.free || d.locked) return;
      return d6(1, "derrape").then(([r]) => {
        d.f = SKID[r];
        d.n = r;
        this.mode = null;
        this.snap();
        this.render();
      });
    }
    if (d.f === "cambio" || t.dataset.sel) {
      if (!d.free && !d.fixed) d.sel = !d.sel;
      return this.render();
    }
    if (d.cancelled) return ui.notifications.info(trI18n("gaslands.UI.UsaRehacerElRepartoParaRecuperar"));
    if (d.locked) return ui.notifications.warn(trI18n("gaslands.UI.EseResultadoNoSePuedeCancelar"));
    if (d.f !== "peligro" && this.has("trastornado")) return ui.notifications.warn(trI18n("gaslands.UI.TrastornadoNoPuedeCancelarTromposNi"));
    if (!this.spend()) return ui.notifications.warn(trI18n("gaslands.UI.NoQuedanCambios"));
    d.cancelled = true;
    this.render();
  }
  _use(t) {
    const u = t.dataset.use;
    if (u === "hazard" && this.eyed) return;
    const n = u === "save" ? { ...this.w, saved: this.w.saved + 1 } : spendShift(this.w, u, this.has);
    if (!n || !this.spend()) return;
    this.w = n;
    this.render();
  }
  canPush() {
    return (
      !this.has("espasmos") &&
      !this.opponentPicks() &&
      (this.pushes === 0 || this.has("encantador-del-cromo")) &&
      this.dice.some((d) => !d.free && !d.fixed)
    );
  }
  async _push() {
    const S = this.dice.filter((d) => d.sel);
    if (!S.length) return ui.notifications.info(trI18n("gaslands.UI.MarcaConMayusClicOEl"));
    if (!this.canPush()) return;
    const free = this.pushes === 0 && this.has("virtuoso") && !P.used(this.actor, "pushed");
    if (!free) this.pushHz++;
    this.pushes++;
    await P.markUsed(this.actor, "pushed");
    const r = await d6(S.length, "derrape");
    S.forEach((d, i) => {
      d.f = SKID[r[i]];
      d.n = r[i];
    });
    this.snap();
    this.render();
  }
  dicePerks() {
    const a = this.actor,
      t = a.team,
      L = [],
      add = (k, ok, label, tip) => {
        if (ok) L.push({ key: k, label, tip, on: this.mode === { glory: "glory", relax: "drop", fuel: "drop", impetus: "lock" }[k] });
      };
    add(
      "glory",
      this.has("momento-de-gloria") && (!P.used(a, "glory", "game") || this.mode === "glory"),
      this.mode === "glory" ? "Terminar Momento de gloria" : "Momento de gloria",
      "Una vez por partida: pulsa cada dado para cambiarlo.",
    );
    add("relax", this.has("conduccion-relajada") && !P.used(a, "relax", "round"), "Conducción relajada", "Descarta un resultado.");
    add("fuel", this.has("reserva-combustible") && !P.used(a, "fuel", "phase"), "Reserva: descartar un dado", "Una vez por fase.");
    add("refuel", this.has("reserva-combustible") && !P.used(a, "fuel", "phase"), "Reserva: repetir un dado", "Una vez por fase.");
    add("impetus", this.has("impetu"), "Ímpetu", "Aparta un trompo o patinazo y repite otro dado.");
    add("sails", a.sponsorHas("izad-las-velas") && a.system.crew > 0, "¡Izad las velas!", "-1 Tripulación permanente, +1 cambio.");
    add("sat", (t?.system.shifts ?? 0) > 0, `Cambio reservado (${t?.system.shifts})`, "Navegación por satélite.");
    add("save", this.has("navegacion-satelite") && this.shifts() > 0, "Reservar un cambio", "Navegación por satélite.");
    return L;
  }
  async _perk(t) {
    const a = this.actor,
      k = t.dataset.key;
    if (k === "glory") {
      if (this.mode === "glory") {
        this.mode = null;
      } else {
        await P.markUsed(a, "glory", "game");
        this.mode = "glory";
      }
    }
    if (k === "relax") {
      await P.markUsed(a, "relax", "round");
      this.mode = "drop";
    }
    if (k === "fuel" || k === "refuel") {
      await P.markUsed(a, "fuel", "phase");
      this.mode = k === "fuel" ? "drop" : "impetus";
    }
    if (k === "impetus") this.mode = this.mode ? null : "lock";
    if (k === "sails") {
      await upActor(a, { "system.crewLoss": a.system.crewLoss + 1 });
      this.dice.push({ f: "cambio", free: true });
    }
    if (k === "sat") {
      await upActor(a.team, { "system.shifts": a.team.system.shifts - 1 });
      this.dice.push({ f: "cambio", free: true });
    }
    if (k === "save" && this.spend()) await upActor(a.team, { "system.shifts": a.team.system.shifts + 1 });
    this.render();
  }
  _side() {
    this.side *= -1;
    this.render();
  }
  /** Derrape poderoso (p. 106) y Giro Máxximo (p. 96): otra plantilla hace de patinazo. */
  async _slideWith(t) {
    if (this.over) {
      this.over = null;
      return this.render();
    }
    const n = this.count("patinazo");
    let id,
      mirror = false;
    if (t.dataset.kind === "max") id = n >= 3 ? "larga" : "media";
    else {
      id = await choose(
        trI18n("gaslands.UI.DerrapePoderoso"),
        MOVES.filter((m) => m !== "larga").map((m) => ({ value: m, label: TEMPLATES[m].name })),
      );
      if (id && !TEMPLATES[id].straight)
        mirror =
          (await choose(trI18n("gaslands.UI.HaciaQueLado"), [
            { value: false, label: trI18n("gaslands.UI.UnLado") },
            { value: true, label: trI18n("gaslands.UI.ElOtro") },
          ])) ?? false;
    }
    if (!id) return;
    this.over = {
      name: TEMPLATES[id].name,
      make: (sp) => {
        const v = G.variant(sp.id, sp),
          s0 = G.slide(sp.pose, sp.l, sp.w, v, { back: sp.back, side: this.side }),
          u = G.variant(id, { mirror }),
          pose = { x: s0.tip[0], y: s0.tip[1], a: s0.dir },
          [e] = G.toWorld([[u.end[0], u.end[1]]], pose),
          d = s0.dir + u.end[2],
          c = G.move(e, d, sp.w / 2);
        return { pose: { x: c[0], y: c[1], a: G.norm(d + G.norm(s0.pose.a - s0.dir)) }, poly: G.toWorld(u.poly, pose) };
      },
    };
    this.render();
  }
  /* ── Ejecutar ── */
  async _go() {
    if (this.running) return;
    this.running = true;
    this.mode = null;
    try {
      const a = this.actor,
        s = a.system,
        w = this.w,
        slides = this.count("patinazo"),
        spins = this.count("trompo"),
        b = this.base(),
        sliding = this.sliding(),
        hz = this.projected(),
        tr = V.trailerOf(this.doc),
        before = { pose: V.poseOf(this.doc), gear: s.gear.value, hazards: s.hazards.value };
      const sp = this.spec({ sliding, side: this.side, reach: undefined }),
        over = this.over?.make(sp) ?? null,
        r = G.resolveMove({ ...sp, slideOver: over, obstacles: this.obstacles() });
      V.preview(this.pieces(sp, r)); // las plantillas siguen en la pista mientras el vehículo las recorre
      await this.doc
        .setFlag?.(ID, "undo", {
          x: this.doc._source.x,
          y: this.doc._source.y,
          rotation: this.doc._source.rotation,
          gear: before.gear,
          hazards: before.hazards,
          tr: tr ? { x: tr._source.x, y: tr._source.y, rotation: tr._source.rotation } : null,
        })
        ?.catch?.(() => {});
      await upActor(a, {
        "system.gear.value": w.gear,
        "system.reversed": !!this.s.back,
        "system.used.act.moved": true,
        "system.used.act.slid": slides > 0,
        "system.used.act.style": P.used(a, "style") || (spins > 0 && slides > 0 && w.shifted > 0),
      });
      const diff = hz - before.hazards;
      if (diff) await P.addHazards(a, diff);
      if (b.push) {
        const c = V.poseOf(this.doc),
          z = V.sizeOf(this.doc),
          q = G.tow({ ...c, a: G.norm(c.a + 180) }, z.l, r.path, b.l);
        await V.placeToken(b.push, { ...r.final, a: G.norm(r.final.a + 180) });
        await V.placeToken(this.doc, { ...q, a: G.norm(q.a + 180) });
      } else await P.applyPath(this.doc, r, b.back);
      V.clearPreview();
      const faces = this.dice.filter((d) => !d.cancelled && d.f !== "cambio").map((d) => d.f);
      this.log.push(
        `${TEMPLATES[this.s.id].name}${this.s.back ? trI18n("gaslands.UI.MarchaAtras3") : ""}: ${GEARS[before.gear]} → ${GEARS[w.gear]}, peligro ${before.hazards} → ${a.system.hazards.value}.`,
      );
      await notice(
        `${a.name}: ${TEMPLATES[this.s.id].name}`,
        `${skidDice(this.dice.map((d) => ({ f: d.f, free: d.free, off: d.cancelled || d.spent })))}<br>${GEARS[before.gear]} → <b>${GEARS[w.gear]}</b> ${trI18n("gaslands.UI.PeligroHazards", { hazards: before.hazards })} <b>${a.system.hazards.value}</b>${faces.length ? ` · ${faces.join(", ")}` : ""}${r.interrupted ? `<br><b>${trI18n("gaslands.UI.MovimientoInterrumpido")}</b>` : ""}`,
        { ic: "steering-wheel", color: a.team?.system.color },
      );
      this.res = r;
      this.w0 = w;
      this.stage = "done";
      const mv = {
        pose: sp.pose,
        id: sp.id,
        mirror: sp.mirror,
        reverse: sp.reverse,
        back: sp.back,
        sliding,
        side: this.side,
        ignore: this.obstacles()
          .filter((o) => o.ignored)
          .map((o) => o.id),
      };
      for (const h of r.hits) await postCollision(this.doc, h, { move: b.push || over ? null : mv });
      if (spins && !r.interrupted) {
        const lim = this.has("freno-de-mano") ? 360 : a.sponsorHas("hipnotico") ? 90 * spins : 90,
          obs = V.obstacles(this.doc);
        this.render();
        let hits;
        if (
          this.has("traccion-trasera") &&
          !auto(a) &&
          (await choose(trI18n("gaslands.UI.TraccionTrasera"), [
            { value: true, label: trI18n("gaslands.UI.PivotarSobreElMorro") },
            { value: false, label: trI18n("gaslands.UI.PivotarSobreElCentro") },
          ]))
        ) {
          const p = V.poseOf(this.doc),
            z = V.sizeOf(this.doc),
            f = G.move([p.x, p.y], p.a, z.l / 2),
            q = await V.pickPose({
              start: { x: f[0], y: f[1], a: p.a },
              fixed: true,
              hint: trI18n("gaslands.UI.TrompoSobreElMorro"),
              valid: (x) => Math.abs(G.norm(x.a - p.a)) <= lim,
              draw: (x) => [{ poly: G.box(G.spinAbout(p, f, G.norm(x.a - p.a)), z.l, z.w), color: "#f2b705", alpha: 0.45 }],
            });
          hits = q ? await V.pivotBy(this.doc, G.norm(q.a - p.a), obs, f) : [];
        } else
          hits =
            (await V.pivotTool(this.doc, {
              limit: lim,
              hint: trI18n("gaslands.UI.TrompoGiraHastaLimYHaz", { lim: Math.min(360, lim) }),
            })) ?? [];
        for (const h of hits) await postCollision(this.doc, h);
        if (hits.length) r.interrupted = true;
      }
      if (
        (spins || sliding) &&
        !r.interrupted &&
        a.sponsorHas("demencial") &&
        V.within(this.doc, "medio", (x) => x.system.teamId === a.system.teamId).length
      )
        await P.addVotes(a.team, 1, "Demencial");
      if (spins || sliding)
        for (const t of V.within(this.doc, "corto", (x) => V.enemyOf(x, a) && x.has("pisar-los-talones")))
          await P.addHazards(a, 1, { why: trI18n("gaslands.UI.PisarLosTalonesName", { name: t.name }) });
      await this.endStep(before.pose, r);
    } finally {
      this.running = false;
    }
    if (!this.gone) this.render();
  }
  async endStep(from, r) {
    const a = this.actor,
      push = this.base().push;
    if (a.sponsorHas("cosecha-de-almas")) await this.souls(r);
    const log = await P.terrain(this.doc, { zone: r.zone, slidePoly: r.slidePoly, final: push ? V.poseOf(this.doc) : r.final });
    this.log.push(
      ...log,
      ...(await P.pickups(this.doc, { zone: r.zone, slidePoly: r.slidePoly, final: push ? V.poseOf(this.doc) : r.final })),
    );
    if (await S.onMove(this.doc, { ...r, final: push ? V.poseOf(this.doc) : r.final })) {
      this.gone = true;
      await this.close();
      await R.closeActivation(this.doc);
      return;
    }
    await P.offTable(this.doc, r);
    await P.gates(this.doc, [from, ...r.path]);
    if (this.s.nitro) {
      const n = this.s.nitro - a.system.hazards.value;
      if (n > 0) await P.addHazards(a, n, { why: "Nitro" });
    } // p. 84
    await P.turrets(this.doc, "enemigos");
    await P.turrets(this.doc, "primero");
    if (a.has("reactor-malta") && a.system.hazards.value >= 5) {
      this.log.push(trI18n("gaslands.UI.ReactorAceleradorRectaLargaForzada"));
      await P.forcedMove(this.doc, "larga");
    }
  }
  async souls(r) {
    const a = this.actor,
      T = V.vehicleTokens().filter((t) => t.id !== this.doc.id && G.overlap(r.zone, V.boxOf(t))),
      foes = T.filter((t) => V.enemyOf(t.actor, a)),
      pals = T.filter((t) => !V.enemyOf(t.actor, a) && !t.actor.system.ghost);
    if (foes.length) await upActor(a, { "system.souls": a.system.souls + foes.length });
    if (pals.length && a.system.souls) {
      const n = a.system.souls,
        v = await choose(
          trI18n("gaslands.UI.CosechaDeAlmas"),
          [
            { value: "votes", label: `${n} votos` },
            { value: "fix", label: trI18n("gaslands.UI.RepararNPcAName", { n: 2 * n, name: pals[0].name }) },
          ],
          { who: a },
        );
      if (!v) return;
      await upActor(a, { "system.souls": 0 });
      if (v === "votes") await P.addVotes(a.team, n, trI18n("gaslands.UI.CosechaDeAlmas"));
      else {
        const p = pals[0].actor;
        await upActor(p, { "system.hull.value": Math.min(p.system.hull.max, p.system.hull.value + 2 * n) });
      }
    }
  }
  /* ── Final del paso ── */
  postOptions() {
    const a = this.actor,
      s = a.system,
      L = [],
      add = (k, ok, label, tip) => {
        if (ok && !this[`_did_${k}`]) L.push({ key: k, label, tip });
      };
    add("brake", this.has("cambio-descendente") && this.w0?.downs > 0, "Cambio descendente", "Recta Corta forzada.");
    add(
      "hell",
      this.has("autopista-al-infierno") && this.res && TEMPLATES[this.s.id]?.straight,
      "Autopista al infierno",
      "2 de daño y deja la plantilla en llamas.",
    );
    add("zig", this.has("zigzagueo") && s.handling >= 3 && this.res, "Zigzagueo", "+3 peligro: los demás te ignoran al moverse.");
    add("frenzy", this.has("frenetico") && s.hazards.value >= 4, "Frenético", "Pasa 1 peligro a otro vehículo a alcance medio.");
    const bd = a.team?.system.bandit,
      bt = bd && V.vehicleTokens().find((t) => t.actor.id === bd);
    add(
      "chase",
      a.sponsorHas("pisar-talones-patrulla") &&
        bt &&
        V.tokenGap(this.doc, bt) > G.RANGE_MM.doble &&
        Math.abs(G.norm(G.angleTo([V.poseOf(this.doc).x, V.poseOf(this.doc).y], [V.poseOf(bt).x, V.poseOf(bt).y]) - V.poseOf(this.doc).a)) <
          60,
      "Pisar los talones",
      "Segundo paso de movimiento si ves al bandido.",
    );
    add(
      "pinball",
      a.sponsorHas("pinball") && this.res?.interrupted,
      "Pinball: segundo movimiento",
      "Tras embestir en una colisión lateral-lateral.",
    );
    add(
      "drop",
      s.cargo > 0 && s.cargoKind === "bandera" && S.is("capturar-bandera", "incursion"),
      "Soltar una bandera",
      "Al final de la activación, a alcance corto.",
    );
    add(
      "pass",
      s.cargo > 0 && s.cargoKind === "bandera" && S.is("choque-monster") && S.passTargets(this.doc).length > 0,
      "Pasar una bandera",
      "A un vehículo en contacto, al final de la activación.",
    );
    add(
      "jump",
      V.surfaces().some((x) => x.kind === "rampa" && G.touching(x.poly, V.boxOf(this.doc))),
      "Salto en rampa",
      "1d6 contra tu marcha.",
    );
    return L;
  }
  async _post(t) {
    const k = t.dataset.key,
      a = this.actor;
    if (k === "drop" || k === "pass") {
      await (k === "drop" ? S.dropFlag : S.passFlag)(this.doc);
      return this.render();
    }
    this[`_did_${k}`] = true;
    if (k === "brake") await P.forcedMove(this.doc, "corta");
    if (k === "jump") await P.jump(this.doc);
    if (k === "zig") {
      await P.addHazards(a, 3);
      await upActor(a, { "system.zigzag": true });
    }
    if (k === "hell") {
      const hp = a.system.hull.value;
      await P.damage(this.doc, 0, { fire: 2 });
      if (a.system.hull.value < hp)
        await V.drawSurface("napalm", this.res.templatePoly, { flags: { teamId: a.system.teamId, hell: this.doc.id } });
    }
    if (k === "frenzy") {
      const L = V.within(this.doc, "medio"),
        id = L.length
          ? await choose(
              trI18n("gaslands.UI.Frenetico"),
              L.map((x) => ({ value: x.uuid, label: x.name })),
            )
          : null;
      if (id) {
        await P.addHazards(a, -1);
        await P.addHazards(docOf(id).actor, 1);
      }
    }
    if (["chase", "pinball"].includes(k)) {
      this.stage = "pick";
      this.s = {};
      this.over = null;
    }
    this.render();
  }
  async _attack() {
    if (!(await R.mayAttack(this.actor))) return;
    new AttackApp(this.doc).render({ force: true });
  }
  async _finish() {
    if (await R.finishTurn(this.doc)) this.close();
  }
  async _undo() {
    await undoMove(this.doc);
    this.stage = "pick";
    this.s = {};
    this.log = [];
    this.render();
  }
}
export async function undoMove(doc) {
  doc = V.cabOf(doc);
  const u = doc.flags?.[ID]?.undo;
  if (!u) return ui.notifications.info(trI18n("gaslands.UI.NoHayMovimientoQueDeshacer"));
  await doc.update({ x: u.x, y: u.y, rotation: u.rotation });
  const tr = V.trailerOf(doc);
  if (tr && u.tr) await tr.update(u.tr);
  await upActor(doc.actor, { "system.gear.value": u.gear, "system.hazards.value": u.hazards, "system.used.act.moved": false });
  await notice(
    `${doc.name}: movimiento deshecho`,
    trI18n("gaslands.UI.VuelveASuPosicionMarchaY"),
    { ic: "return-arrow" },
  );
}
