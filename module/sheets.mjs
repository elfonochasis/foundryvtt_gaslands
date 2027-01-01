import { ID, GEARS, esc, icon, token, portrait, itemData, vehicleData, CATALOG as C, VEHICLE, TEAM_COLORS, SPONSOR } from "./config.mjs";
import { wreckResult, handicapVotes } from "./rules.mjs";
import { upActor, asGM } from "./socket.mjs";
import { d6, notice, confirm } from "./chat.mjs";
import { auto, brain } from "./machine.mjs";
import { LEVELS } from "./plan.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import * as R from "./race.mjs";
import { enter } from "./track.mjs";
import { ManeuverApp, undoMove } from "./maneuver.mjs";
import { AttackApp } from "./attack.mjs";
import { voteActions } from "./scenario.mjs";
import { Panel, once } from "./ui.mjs";
import { t as trI18n } from "./i18n.mjs";
import { delFormulario } from "./guardado.mjs";
const { HandlebarsApplicationMixin, ApplicationV2, DialogV2 } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;
const TPL = (n) => `systems/${ID}/templates/${n}.hbs`;
const enrich = (h, o) => foundry.applications.ux.TextEditor.implementation.enrichHTML(h ?? "", { relativeTo: o });
const tokenOf = (sheet) => (sheet.token?.object ? V.cabOf(sheet.token) : P.tokenFor(sheet.document));
const tip = (n, d, p) => `<b>${esc(n)}</b><br>${esc(d)}${p ? `<br><i>${trI18n("gaslands.UI.ManualPP", { p })}</i>` : ""}`;

class GasSheet extends Panel(HandlebarsApplicationMixin(ActorSheetV2)) {
  /** Lo que el esquema rechazaría se ajusta o se queda como estaba: un solo valor malo no puede dejar la hoja sin guardar. */
  _processFormData(ev, form, fd) { return delFormulario(this, super._processFormData(ev, form, fd)); }
  static DEFAULT_OPTIONS = {
    classes: ["gaslands", "gsheet"],
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      gtab: function (e, t) {
        this.tab = t.dataset.tab;
        this.render();
      },
      itemEdit: function (e, t) {
        this.document.items.get(t.closest("[data-item-id]").dataset.itemId)?.sheet.render({ force: true });
      },
      itemDel: async function (e, t) {
        const i = this.document.items.get(t.closest("[data-item-id]").dataset.itemId);
        if (i && (e.shiftKey || (await confirm("Quitar", `${trI18n("gaslands.UI.Quitar")} <b>${esc(i.name)}</b>?`)))) await i.delete();
      },
      itemChat: function (e, t) {
        const i = this.document.items.get(t.closest("[data-item-id]").dataset.itemId);
        if (i)
          notice(i.name, esc(i.system.desc), {
            ic: i.img.split("/").pop().replace(".svg", ""),
            color: this.document.team?.system.color,
            sub: i.system.page ? trI18n("gaslands.UI.ManualPPage", { page: i.system.page }) : "",
          });
      },
      img: function (e, t) {
        return this._pickImg(e, t);
      },
    },
  };
  async _pickImg(e, t) {
    const d = this.document,
      FP = foundry.applications.apps.FilePicker.implementation,
      top = !!t?.dataset.token,
      both = d.type !== "vehicle",
      old = d.prototypeToken?.texture?.src; // el retrato y la ficha cenital de un vehículo son imágenes distintas
    new FP({
      type: "image",
      current: top ? old : d.img,
      callback: async (p) => {
        await d.update({ ...(top ? {} : { img: p }), ...(top || both ? { "prototypeToken.texture.src": p } : {}) });
        if (top || both)
          for (const k of d.getActiveTokens(true, true)) if (!V.isTrailer(k) && k.texture.src === old) await k.update({ "texture.src": p });
      },
    }).render({ force: true });
  }
}
/** Cuerpo de letra para que un nombre pintado quepa en `room` px, entre 22 y `max`. */
const fitName = (name, room, max) => Math.round(Math.max(22, Math.min(max, room / (0.47 * name.length))));
/** Esfera del salpicadero: 250º de recorrido, números pulsables y zona roja desde `red[0]` hasta `red[1]`. */
function dialOf(value, min, max, { step = 1, minor = 0, top = max, red, from = value } = {}) {
  const at = (v) => Math.round((Math.max(min, Math.min(max, v)) - min) * (2500 / (max - min || 1)) - 1250) / 10,
    range = (k) => Array.from({ length: Math.floor((max - min) / k + 1e-6) + 1 }, (_, i) => min + i * k),
    // el último número siempre sale; los que quedarían pegados a él, no
    big = [...range(step).filter((n) => max - n >= step * 0.6), max];
  return {
    value,
    at: at(value),
    from: at(from),
    r0: at(red[0]),
    r1: Math.round(at(red[1]) - at(red[0])),
    hot: value >= red[0] && value <= red[1],
    marks: [
      ...(minor ? range(minor).filter((n) => !big.includes(n)) : []).map((n) => ({ a: at(n) })),
      ...big.map((n) => ({ a: at(n), big: true })),
    ],
    nums: big.map((n) => ({ n, a: at(n), on: n === value, off: n > top || n === 0 })),
    less: min ? value - 1 : value, // PC y peligro bajan al volver a pulsar su valor
    more: value + 1,
    canLess: value > Math.min(min, 1),
    canMore: value < top,
  };
}
export class VehicleSheet extends GasSheet {
  static DEFAULT_OPTIONS = {
    classes: ["vehicle"],
    position: { width: 720, height: 840 },
    actions: {
      gear: function (e, t) {
        return P.setGear(this.document, Number(t.dataset.n));
      },
      hazard: function (e, t) {
        const n = Number(t.dataset.n),
          v = this.document.system.hazards.value;
        return P.addHazards(this.document, (n === v ? n - 1 : n) - v, { quiet: true });
      },
      hull: function (e, t) {
        const n = Number(t.dataset.n),
          v = this.document.system.hull.value;
        return this.document.update({ "system.hull.value": n === v ? n - 1 : n });
      },
      step: function (e, t) {
        const p = t.dataset.path;
        return this.document.update({ [p]: Math.max(0, foundry.utils.getProperty(this.document, p) + Number(t.dataset.v)) });
      },
      toggle: function (e, t) {
        const p = t.dataset.path;
        return this.document.update({ [p]: !foundry.utils.getProperty(this.document, p) });
      },
      ammo: function (e, t) {
        const i = this.document.items.get(t.closest("[data-item-id]").dataset.itemId),
          n = Number(t.dataset.n);
        return i.update({ "system.ammo.value": n === i.system.ammo.value ? n - 1 : n });
      },
      move: once(function () {
        return ManeuverApp.open(tokenOf(this));
      }),
      attack: function () {
        const t = tokenOf(this);
        t ? new AttackApp(t).render({ force: true }) : ui.notifications.warn(trI18n("gaslands.UI.ColocaLaFichaEnLaEscena"));
      },
      end: once(async function () {
        const t = tokenOf(this);
        if (t) await R.endActivation(t);
      }),
      control: once(async function () {
        const t = tokenOf(this);
        if (t) await P.startWipeout(t);
      }),
      wreck: once(async function () {
        const t = tokenOf(this);
        if (t && (await confirm("Siniestro", trI18n("gaslands.UI.DejarSiniestradoEsteVehiculo")))) {
          await upActor(this.document, { "system.hull.value": 0 });
          await P.startWreck(t);
        }
      }),
      ranges: function () {
        const t = tokenOf(this);
        if (t) V.toggleRanges(t);
      },
      undo: async function () {
        const t = tokenOf(this);
        if (t) await undoMove(t);
      },
      trailer: once(async function () {
        const t = tokenOf(this);
        if (t) await V.addTrailer(t);
      }),
      jump: once(async function () {
        const t = tokenOf(this);
        if (t) await P.jump(t);
      }),
      pivot: async function () {
        const t = tokenOf(this);
        if (t) await V.pivotTool(t);
      },
      shop: function (e, t) {
        new ShopApp(this.document, t.dataset.kind).render({ force: true });
      },
      restore: once(async function () {
        const a = this.document;
        if (!(await confirm(trI18n("gaslands.UI.PonerAPunto"), trI18n("gaslands.UI.RestauraPcYMunicion1Marcha")))) return;
        await a.update({
          "system.hull.value": a.system.hull.max,
          "system.gear.value": 1,
          "system.hazards.value": 0,
          "system.onFire": false,
          "system.status": "activo",
          "system.crewPhaseLoss": 0,
          "system.crewLoss": 0,
          "system.crewExtra": 0,
          "system.weightMod": 0,
          "system.ghost": false,
          "system.gates": 0,
        });
        await a.updateEmbeddedDocuments(
          "Item",
          a.items.filter((i) => i.system.ammo?.max).map((i) => ({ _id: i.id, "system.ammo.value": i.system.ammo.max })),
        );
        V.redraw(a);
      }),
      injury: once(async function (e, t) {
        const j = C.INJURIES.find((x) => x.slug === t.dataset.slug),
          a = this.document;
        if (a.system.dents < j.dents) return ui.notifications.warn(trI18n("gaslands.UI.NoTieneSuficientesAbolladuras"));
        await a.update({ "system.dents": a.system.dents - j.dents });
        await a.createEmbeddedDocuments("Item", [itemData("injury", j)]);
      }),
      team: function () {
        this.document.team?.sheet.render({ force: true });
      },
    },
  };
  static PARTS = { head: { template: TPL("vehicle-head") }, body: { template: TPL("vehicle-body"), scrollable: [""] } };
  tab = "combate";
  async _onDropItem(ev, item) {
    if (item?.type === "sponsor") {
      ui.notifications.warn(trI18n("gaslands.UI.SueltaElPatrocinadorSobreLaHoja"));
      return null;
    }
    return super._onDropItem(ev, item);
  }
  get title() {
    return `${this.document.name} · ${VEHICLE(this.document.system.category)?.name ?? trI18n("gaslands.UI.Vehiculo")}`;
  }
  async _prepareContext(o) {
    const c = await super._prepareContext(o),
      a = this.document,
      s = a.system,
      b = a.build,
      dots = (n, m) => Array.from({ length: Math.min(60, m) }, (_, i) => ({ n: i + 1, on: i < n })),
      lim = a.controlLimit,
      r = P.race();
    const row = (i) => {
      const y = i.system,
        tr = (y.traits ?? []).map((t) => C.TRAITS[t]?.[0]).filter(Boolean);
      return {
        id: i.id,
        name: i.name,
        img: i.img,
        sys: y,
        rangeName: C.RANGES[y.range],
        facingName: y.facing ? C.FACINGS[y.facing] : "",
        traits: tr.join(" · "),
        ammo: y.ammo?.max ? dots(y.ammo.value, Math.max(y.ammo.max, y.ammo.value)) : null,
        infinite: i.infinite && y.ammo?.max,
        tip: tip(i.name, [y.desc, ...(y.traits ?? []).map((t) => C.TRAITS[t]?.join(": "))].filter(Boolean).join(" "), y.page),
        cls: C.PERK_CLASSES[y.cls]?.[0],
        dice: y.slug === "escopeta" ? "3/2/1d6" : y.dice ? `${y.dice}d6` : "—",
        trailer: y.mount === "remolque",
      };
    };
    const I = (t) => a.items.filter((i) => i.type === t).map(row),
      spon = a.sponsor,
      weapons = I("weapon"),
      upgrades = I("upgrade"),
      old = this.needles ?? {}; // las agujas barren desde el valor que enseñaban
    this.needles = { hull: s.hull.value, gear: s.gear.value, haz: s.hazards.value };
    return Object.assign(c, {
      a,
      s,
      tab: this.tab,
      editable: this.isEditable,
      gm: game.user.isGM,
      cat: VEHICLE(s.category)?.name ?? trI18n("gaslands.UI.Vehiculo"),
      weight: C.WEIGHTS[a.weight],
      nameSize: fitName(a.name, 560, 38),
      weightOdd: a.weight !== s.weight,
      color: a.team?.system.color ?? "#77706a",
      team: a.team,
      sponsor: spon,
      dead: s.status !== "activo",
      status: { siniestro: "SINIESTRO", fuera: "FUERA DE JUEGO" }[s.status],
      now: r.active === a.id,
      trailerOk: a.hasTrailer,
      hull: dialOf(s.hull.value, 0, s.hull.max, {
        step: s.hull.max > 16 ? 5 : s.hull.max > 8 ? 2 : 1,
        minor: 1,
        red: [0, s.hull.max / 4],
        from: old.hull,
      }),
      gear: dialOf(s.gear.value, 1, 6, { minor: 0.25, top: s.gear.max, red: [s.gear.max + 0.35, 6.2], from: old.gear }),
      haz: dialOf(s.hazards.value, 0, lim, { minor: 0.5, red: [lim - 0.35, lim], from: old.haz }),
      crew: s.crew,
      crewMax: s.crewMax,
      weapons,
      upgrades,
      perks: I("perk"),
      injuries: I("injury"),
      build: b,
      slotsOver: b.slots > b.slotsMax,
      traits: [...new Set([...s.traits, ...(a.hasTrailer ? ["articulado", "ponderoso", "martinete"] : [])])]
        .map((t) => C.VEHICLE_TRAITS[t])
        .filter(Boolean)
        .map(([n, d, p]) => ({ n, d, p })),
      rules: spon?.rules.map(([slug, n, d]) => ({ n, d })) ?? [],
      states: [
        ["onFire", trI18n("gaslands.UI.EnLlamas"), "small-fire"],
        ["ghost", trI18n("gaslands.UI.MotoristaFantasma"), "ghost"],
        ["stare", trI18n("gaslands.UI.PeligroBloqueado"), "stopwatch"],
        ["zigzag", "Zigzagueo", "spray"],
        ["lapida", trI18n("gaslands.UI.Lapida"), "mechanic-garage"],
        ["jammed", trI18n("gaslands.UI.BloqueoMagnetico"), "magnet"],
        ["swagger", "Fanfarronada", "samurai-helmet"],
      ]
        .map(([k, l, ic]) => ({ k, l, on: s[k], img: icon(ic) }))
        .filter((x) => x.on || x.k === "onFire" || (x.k === "ghost" && a.sponsorHas("motorista-fantasma"))),
      counters: [
        ["crewLoss", trI18n("gaslands.UI.TripulacionPerdida")],
        ["gates", trI18n("gaslands.UI.MetasVolantes")],
        ["cargo", trI18n("gaslands.UI.CargaABordoBanderasContenedoresZombis")],
        ["souls", trI18n("gaslands.UI.MarcadoresDeAlma")],
      ]
        .filter(([k]) => k !== "souls" || a.sponsorHas("cosecha-de-almas"))
        .map(([k, l]) => ({ k, l, v: s[k] })),
      shopInj: C.INJURIES.filter((j) => !a.items.some((i) => i.system.slug === j.slug)).map((j) => ({ ...j, ok: s.dents >= j.dents })),
      teams: game.actors.filter((x) => x.type === "team").map((x) => ({ id: x.id, name: x.name, sel: x.id === s.teamId })),
      cats: C.VEHICLES.map((v) => ({ slug: v.slug, name: v.name, sel: v.slug === s.category })),
      notes: await enrich(s.notes, a),
    });
  }
  _onRender(c, o) {
    super._onRender?.(c, o);
    this.element.style.setProperty("--team", c.color);
    for (const e of this.element.querySelectorAll("[data-facing]"))
      e.addEventListener("change", (ev) => {
        ev.stopPropagation();
        this.document.items.get(e.dataset.facing)?.update({ "system.facing": e.value });
      });
    this.element.querySelector("[data-category]")?.addEventListener("change", async (e) => {
      e.stopPropagation();
      const v = VEHICLE(e.target.value);
      if (!v) return;
      const d = vehicleData(v).system;
      await this.document.update({
        system: {
          category: d.category,
          weight: d.weight,
          base: d.base,
          cost: d.cost,
          traits: d.traits,
          size: d.size,
          "hull.value": d.base.hull,
        },
        img: portrait(v.slug),
        prototypeToken: { width: v.size.w / 10, height: v.size.l / 10, texture: { src: token(v.slug) } },
      });
    });
  }
}
export class PropSheet extends GasSheet {
  static DEFAULT_OPTIONS = { classes: ["prop"], position: { width: 440, height: 560 } };
  static PARTS = { body: { template: TPL("prop"), scrollable: [""] } };
  async _prepareContext(o) {
    const c = await super._prepareContext(o),
      s = this.document.system;
    return Object.assign(c, {
      a: this.document,
      s,
      editable: this.isEditable,
      weights: Object.entries(C.WEIGHTS).map(([v, l]) => ({ v, l, sel: Number(v) === s.weight })),
      ranges: ["corto", "medio", "largo", "doble"].map((v) => ({ v, l: C.RANGES[v], sel: v === s.turret.range })),
      modes: [
        ["", trI18n("gaslands.UI.NoDisparaSola")],
        ["primero", trI18n("gaslands.UI.AlPrimeroQueAcabeCercaEn")],
        ["enemigos", trI18n("gaslands.UI.AEnemigosQueAcabenCerca")],
        ["control", trI18n("gaslands.UI.AlVehiculoActivoAntesDeLa")],
      ].map(([v, l]) => ({ v, l, sel: v === s.turret.mode })),
      flags: [
        ["solid", trI18n("gaslands.UI.Obstruccion")],
        ["destructible", "Destructible"],
        ["high", "Alto"],
        ["volatile", trI18n("gaslands.UI.Volatil")],
        ["pickup", trI18n("gaslands.UI.SePuedeRecoger")],
      ].map(([k, l]) => ({ k, l, on: s[k] })),
    });
  }
}
export class TeamSheet extends GasSheet {
  static DEFAULT_OPTIONS = {
    classes: ["team"],
    position: { width: 680, height: 780 },
    actions: {
      openV: (e, t) => {
        game.actors.get(t.closest("[data-id]").dataset.id)?.sheet.render({ force: true });
      },
      dropV: async function (e, t) {
        const v = game.actors.get(t.closest("[data-id]").dataset.id);
        if (await confirm(trI18n("gaslands.UI.SacarDeLaEscuderia"), `${trI18n("gaslands.UI.Quitar")} <b>${esc(v.name)}</b> ${trI18n("gaslands.UI.DeLaEscuderia")}`))
          await upActor(v, { "system.teamId": "" });
      },
      buy: function () {
        new ShopApp(this.document, "vehicle").render({ force: true });
      },
      sponsor: async function (e, t) {
        await this.document.update({ "system.sponsor": this.document.system.sponsor === t.dataset.slug ? "" : t.dataset.slug });
      },
      color: function (e, t) {
        return this.document.update({ "system.color": t.dataset.c });
      },
      tint: async function () {
        for (const v of this.document.vehicles) {
          await v.update({ "prototypeToken.texture.tint": this.document.system.color });
          for (const t of v.getActiveTokens(true, true)) await t.update({ "texture.tint": this.document.system.color });
        }
      },
      step: function (e, t) {
        const p = t.dataset.path;
        return this.document.update({ [p]: Math.max(0, foundry.utils.getProperty(this.document, p) + Number(t.dataset.v)) });
      },
      votes: once(function (e, t) {
        return R.spendVotes(this.document, t.dataset.key);
      }),
      sabotage: once(function () {
        return R.sabotage(this.document);
      }),
      buySab: once(async function () {
        const s = this.document.system;
        if (s.resistance < 3) return ui.notifications.warn(trI18n("gaslands.UI.HacenFalta3PuntosDeResistencia"));
        await this.document.update({ "system.resistance": s.resistance - 3, "system.sabotage": s.sabotage + 1 });
      }),
      contact: once(async function () {
        await this.document.update({ "system.resistance": this.document.system.resistance + 3 });
        ui.notifications.info(trI18n("gaslands.UI.N3PuntosDeResistenciaEnSecreto"));
      }),
      handicap: once(async function () {
        const best = Math.max(0, ...game.actors.filter((a) => a.type === "team").map((a) => a.system.championship)),
          n = handicapVotes(best - this.document.system.championship);
        await this.document.update({ "system.votes": this.document.system.votes + n });
        await notice(trI18n("gaslands.UI.NameBonificacionDeDesventaja", { name: this.document.name }), `${n} votos (p. 159).`, {
          ic: "scales",
          color: this.document.system.color,
        });
      }),
      damage: once(async function () {
        return postGame(this.document);
      }),
      loot: once(async function () {
        return loot(this.document);
      }),
      enter: once(async function () {
        const L = this.document.vehicles;
        if (!L.length) return ui.notifications.warn(trI18n("gaslands.UI.CompraAntesAlgunVehiculo"));
        await enter(
          L.map((v) => v.id),
          !L.every((v) => P.race().grid?.includes(v.id)),
        );
        this.render();
      }),
      deploy: once(async function () {
        return deploy(this.document);
      }),
      export: function () {
        return exportTeam(this.document);
      },
      import: function () {
        return importTeam(this.document);
      },
      print: function () {
        return chatTeam(this.document);
      },
    },
  };
  static PARTS = { head: { template: TPL("team-head") }, body: { template: TPL("team-body"), scrollable: [""] } };
  tab = "garaje";
  async _prepareContext(o) {
    const c = await super._prepareContext(o),
      a = this.document,
      s = a.system,
      b = a.teamBuild,
      sp = a.sponsor,
      vs = a.vehicles;
    return Object.assign(c, {
      nameSize: fitName(this.document.name, 330, 37),
      a,
      s,
      tab: this.tab,
      editable: this.isEditable,
      build: b,
      left: s.limit - b.cost,
      gm: game.user.isGM,
      drivers: R.drivers(a),
      entered: a.vehicles.length > 0 && a.vehicles.every((v) => P.race().grid?.includes(v.id)),
      levels: Object.entries(LEVELS).map(([id, l]) => ({ id, name: l.name, sel: s.ai === id })),
      over: b.cost > s.limit,
      sponsor: sp,
      img: sp ? icon(sp.img) : a.img,
      perks: sp?.perks.map((p) => C.PERK_CLASSES[p][0]).join(" · "),
      colors: [...new Set([...(sp ? [sp.color] : []), ...TEAM_COLORS])].map((x) => ({ c: x, on: x === s.color })),
      vehicles: vs.map((v) => {
        const d = v.build;
        return {
          id: v.id,
          name: v.name,
          img: v.topImg,
          cat: VEHICLE(v.system.category)?.name,
          driver: v.system.driver,
          cost: d.total,
          hull: v.system.hull,
          gear: GEARS[v.system.gear.value],
          hz: v.system.hazards.value,
          dents: v.system.dents,
          dead: v.system.status !== "activo",
          issues: d.issues,
          gearList: v.items
            .filter((i) => i.system.slug !== "arma-corta" && i.type !== "injury")
            .map((i) => i.name)
            .join(", "),
        };
      }),
      sponsors: C.SPONSORS.map((x) => ({
        ...x,
        icon: icon(x.img),
        on: x.slug === s.sponsor,
        cls: x.perks.map((p) => C.PERK_CLASSES[p][0]).join(" · "),
      })),
      rules: sp?.rules.map(([slug, n, d]) => ({ n, d })) ?? [],
      bandits:
        sp?.slug === "patrulla"
          ? game.actors
              .filter((v) => v.type === "vehicle" && v.system.teamId && v.system.teamId !== a.id)
              .map((v) => ({ id: v.id, name: v.name, sel: v.id === s.bandit }))
          : null,
      actions: Object.entries(voteActions()).map(([key, [name, cost, d, ic]]) => ({
        key,
        name,
        cost: key === "reaparicion" && a.sponsorHas("encrucijada") ? 1 : cost,
        d,
        img: icon(ic),
      })),
      notes: await enrich(s.notes, a),
    });
  }
  _onRender(c, o) {
    super._onRender?.(c, o);
    this.element.querySelector("[data-ai]")?.addEventListener("change", (e) => {
      e.stopPropagation();
      R.assign(this.document, e.target.value);
    });
    this.element.style.setProperty("--team", this.document.system.color);
  }
  async _onDropActor(ev, actor) {
    const a = actor?.documentName ? actor : await Actor.implementation.fromDropData(actor);
    if (a?.type !== "vehicle") return super._onDropActor?.(ev, actor);
    if (a.pack || a.compendium) {
      const d = a.toObject();
      delete d._id;
      await asGM("vehicle", {
        data: { ...d, system: { ...d.system, teamId: this.document.id } },
        teamId: this.document.id,
        userId: game.user.id,
      });
    } else await upActor(a, { "system.teamId": this.document.id });
    return a;
  }
  async _onDropItem(ev, item) {
    const i = item?.documentName ? item : await Item.implementation.fromDropData(item);
    if (i?.type === "sponsor") {
      await this.document.update({ "system.sponsor": i.system.slug, "system.color": i.system.color });
      return i;
    }
    ui.notifications.warn(trI18n("gaslands.UI.SueltaArmasMejorasYVentajasSobre"));
    return null;
  }
}

/* ───── Campaña (pp. 159-164) ───── */
async function postGame(team) {
  const L = team.vehicles.filter((v) => v.system.status === "siniestro");
  if (!L.length) return ui.notifications.info(trI18n("gaslands.UI.NingunVehiculoDeLaEscuderiaQuedo"));
  for (const v of L)
    for (let k = 0; k < (v.has("sigue-de-una-pieza") ? 2 : 1); k++) {
      const [r] = await d6(1),
        s = v.system,
        w = wreckResult(r, s.dents, s.weight, v.has("leyenda-viva"));
      let extra = "";
      if (w.destroyed) {
        extra = trI18n("gaslands.UI.RetiraElVehiculoDeLaEscuderia");
        await notice(`${v.name}: ${w.name}`, `${trI18n("gaslands.UI.N1d6RTotalTotalText", { r, total: w.total, text: w.text })}<br>${extra}`, {
          ic: "skull-crossed-bones",
          color: team.system.color,
        });
        await v.update({ "system.status": "fuera" });
        break;
      }
      const u = { "system.dents": Math.max(0, s.dents + (w.dents ?? 0)), "system.status": "activo", "system.hull.value": s.hull.max };
      if (w.crew) u["system.base.crew"] = Math.max(1, s.base.crew - 1);
      if (w.flag === "chasisEndeble") u["system.flimsy"] = true;
      if (w.flag === "favorito") u["system.favourite"] = true;
      if (w.lose) {
        const pool = v.items.filter((i) =>
            w.lose === "perk" ? i.type === "perk" : ["weapon", "upgrade"].includes(i.type) && i.system.slug !== "arma-corta",
          ),
          i = pool[Math.floor(foundry.dice.MersenneTwister.random() * pool.length)];
        if (i) {
          extra = `${trI18n("gaslands.UI.Pierde")} <b>${esc(i.name)}</b>.`;
          await i.delete();
        }
      }
      await v.update(u);
      if (w.championship) await team.update({ "system.championship": team.system.championship + w.championship });
      await notice(`${v.name}: ${w.name}`, `1d6 = ${r}, abolladuras ${s.dents}, total ${w.total}. ${w.text} ${extra}`, {
        ic: "bandaged",
        color: team.system.color,
        sub: trI18n("gaslands.UI.VehiculosSiniestradosP162"),
      });
    }
}
async function loot(team) {
  const r = await DialogV2.wait({
    classes: ["gaslands", "gdialog"],
    window: { title: trI18n("gaslands.UI.BotinP161") },
    rejectClose: false,
    position: { width: 460 },
    content: `<div class="form-group"><label>${trI18n("gaslands.UI.TipoDePartida")}</label><select name="kind"><option value="tv">${trI18n("gaslands.UI.EventoTelevisado")}</option><option value="yermo">${trI18n("gaslands.UI.EscaramuzaEnElYermo1d6Bidones")}</option></select></div><div class="form-group"><label>${trI18n("gaslands.UI.PuestoEnElPodio")}</label><select name="pos"><option value="0">${trI18n("gaslands.UI.SinPodio")}</option><option value="10">1.º (+10)</option><option value="5">2.º (+5)</option><option value="2">3.º (+2)</option><option value="1">4.º (+1)</option></select></div>${[
      ["gates", trI18n("gaslands.UI.MetasVolantesCruzadas1")],
      ["w1", trI18n("gaslands.UI.LigerosSiniestrados1")],
      ["w2", trI18n("gaslands.UI.MediosSiniestrados2")],
      ["w3", trI18n("gaslands.UI.PesadosSiniestrados3")],
      ["rig", trI18n("gaslands.UI.CamionesDeGuerraSiniestrados5")],
      ["cans", trI18n("gaslands.UI.BidonesDelBotinDelEscenario")],
    ]
      .map(([k, l]) => `<div class="form-group"><label>${l}</label><input type="number" name="${k}" value="0" min="0"></div>`)
      .join(
        "",
      )}<div class="form-group"><label>${trI18n("gaslands.UI.EscuderiaPintadaPorPrimeraVez5")}</label><input type="checkbox" name="paint"></div><div class="form-group"><label>${trI18n("gaslands.UI.ModeloConversionadoPorPrimeraVez5")}</label><input type="checkbox" name="conv"></div>`,
    buttons: [
      {
        action: "ok",
        label: trI18n("gaslands.UI.Repartir"),
        default: true,
        callback: (e, b) => {
          const f = b.form.elements,
            n = (k) => Number(f[k].value) || 0;
          return {
            kind: f.kind.value,
            cp:
              n("pos") +
              n("gates") +
              n("w1") +
              2 * n("w2") +
              3 * n("w3") +
              5 * n("rig") +
              (f.paint.checked ? 5 : 0) +
              (f.conv.checked ? 5 : 0),
            cans: n("cans"),
          };
        },
      },
    ],
  });
  if (!r?.kind) return;
  let cans = r.cans;
  if (r.kind === "yermo") {
    const [d] = await d6(1);
    cans += d;
    r.cp = 0;
  }
  await team.update({
    "system.stash": team.system.stash + cans,
    "system.championship": team.system.championship + r.cp,
    "system.votes": 0,
  });
  await notice(trI18n("gaslands.UI.NameBotin", { name: team.name }), trI18n("gaslands.UI.CansBidonesYCpPuntosDe", { cans, cp: r.cp }), {
    ic: "jerrycan",
    color: team.system.color,
  });
}
/** Despliega en la escena los vehículos de la escudería que falten. */
export async function deploy(team) {
  if (!canvas.ready) return ui.notifications.warn(trI18n("gaslands.UI.AbreUnaEscena"));
  const L = team.vehicles.filter((v) => v.system.status === "activo" && !P.tokenFor(v));
  if (!L.length) return ui.notifications.info(trI18n("gaslands.UI.TodosSusVehiculosEstanYaDesplegados"));
  if (auto(team)) return brain.deploy(team);
  const { box, toWorld } = await import("./geometry.mjs");
  for (const v of L) {
    const z = v.system.size,
      q = await V.pickPose({
        start: { x: 0, y: 0, a: -90 },
        hint: trI18n("gaslands.UI.DespliegaNameRuedaParaGirarClic", { name: v.name }),
        draw: (p) => [
          { poly: box(p, z.l, z.w), color: team.system.color, alpha: 0.55 },
          {
            poly: toWorld(
              [
                [z.l / 2, -z.w / 2],
                [z.l / 2 + 12, 0],
                [z.l / 2, z.w / 2],
              ],
              p,
            ),
            color: "#efe3c8",
            alpha: 0.7,
          },
        ],
      });
    if (!q) continue;
    await V.spawnVehicle(v, q);
  }
}
const KEEP = ["category", "weight", "cost", "page", "traits", "size", "base", "driver", "dents", "hullLost", "flimsy", "favourite"];
function exportTeam(team) {
  const s = team.system,
    d = {
      gaslands: 1,
      name: team.name,
      sponsor: s.sponsor,
      color: s.color,
      limit: s.limit,
      motto: s.motto,
      vehicles: team.vehicles.map((v) => ({
        name: v.name,
        img: v.img,
        system: Object.fromEntries(KEEP.map((k) => [k, v.toObject().system[k]])),
        items: v.toObject().items.map(({ name, type, img, system }) => ({ name, type, img, system })),
      })),
    };
  foundry.utils.saveDataToFile(JSON.stringify(d, null, 1), "application/json", `escuderia-${team.name.slugify()}.json`);
}
async function importTeam(team) {
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = ".json";
  inp.onchange = async () => {
    try {
      const d = JSON.parse(await inp.files[0].text());
      if (!d.gaslands || !Array.isArray(d.vehicles)) throw new Error("formato");
      if (!(await confirm(trI18n("gaslands.UI.ImportarEscuderia"), `${trI18n("gaslands.UI.SeAnadiranLengthVehiculosDe", { length: d.vehicles.length })} <b>${esc(d.name)}</b>.`))) return;
      await team.update({
        name: String(d.name),
        "system.sponsor": SPONSOR(d.sponsor) ? d.sponsor : "",
        "system.color": /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : "#c4261d",
        "system.limit": Number(d.limit) || 50,
        "system.motto": String(d.motto ?? ""),
      });
      for (const v of d.vehicles)
        await asGM("vehicle", {
          data: {
            name: String(v.name),
            type: "vehicle",
            img: v.img,
            items: v.items,
            system: { ...v.system, teamId: team.id, hull: { value: v.system.base?.hull ?? 1 } },
          },
          teamId: team.id,
          userId: game.user.id,
        });
    } catch (e) {
      console.error(e);
      ui.notifications.error(trI18n("gaslands.UI.EseArchivoNoEsUnaEscuderia"));
    }
  };
  inp.click();
}
const chatTeam = (team) =>
  notice(
    team.name,
    `<p>${trI18n("gaslands.UI.PCostLimitBidones", { p: esc(team.sponsor?.name ?? trI18n("gaslands.UI.SinPatrocinador")), cost: team.teamBuild.cost, limit: team.system.limit })}</p><ul>${team.vehicles
      .map(
        (v) =>
          `<li><b>${esc(v.name)}</b> (${esc(VEHICLE(v.system.category)?.name)}, ${v.build.total}): ${esc(
            v.items
              .filter((i) => i.system.slug !== "arma-corta")
              .map(
                (i) =>
                  i.name +
                  (i.system.facing && i.type === "weapon" && i.system.kind === "vehiculo" ? ` [${C.FACINGS[i.system.facing]}]` : ""),
              )
              .join(", ") || trI18n("gaslands.UI.DeSerie2"),
          )}</li>`,
      )
      .join("")}</ul>`,
    { ic: team.sponsor?.img ?? "checkered-flag", color: team.system.color },
  );

/* ───── Taller: compra con coste, casillas y permisos ───── */
export class ShopApp extends Panel(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS = {
    id: "gas-shop-{id}",
    classes: ["gaslands", "gpanel", "gshop"],
    tag: "div",
    window: { title: "gaslands.UI.Taller", icon: "fa-solid fa-gas-pump", resizable: true },
    position: { width: 640, height: 720 },
    actions: {
      buy: once(function (e, t) {
        return this.buy(t.closest("[data-slug]").dataset.slug, t);
      }),
      kind: function (e, t) {
        this.kind = t.dataset.kind;
        this.render();
      },
    },
  };
  static PARTS = { body: { template: TPL("shop"), scrollable: [""] } };
  constructor(actor, kind) {
    super();
    this.actor = actor;
    this.kind = kind;
    this.q = "";
    this.all = false;
  }
  async _prepareContext() {
    const a = this.actor,
      isTeam = a.type === "team",
      team = isTeam ? a : a.team,
      sp = a.sponsor,
      h = (x) => a.sponsorHas(x),
      b = isTeam ? null : a.build,
      tb = team?.teamBuild,
      traits = (x) => a.system.traits?.includes(x);
    let groups = [];
    const ok = (e) => {
      if (!sp) return true;
      if (e.restricted === "mishkin" || e.electric || e.traits?.includes?.("electrico")) return h("locos-del-voltaje");
      if (e.sponsor) return e.sponsor === sp.slug;
      return true;
    };
    const wrap = (e, img, cost, slots, legal, info) => ({
      slug: e.slug,
      name: e.name,
      img,
      cost,
      slots,
      legal,
      info,
      desc: e.desc,
      car: e.car,
      page: e.page,
      facing: (this.kind === "weapon" && e.kind !== "personal" && !e.facings) || e.facing === true,
      facings: Object.entries(C.FACINGS)
        .filter(
          ([k]) =>
            !["tripulacion", "izquierda", "derecha"].includes(k) &&
            !(e.kind === "descarga" && k === "frontal") &&
            !(e.facing === true && k === "torreta"),
        )
        .map(([k, l]) => ({
          k,
          l: k === "torreta" && this.kind === "weapon" && e.kind === "vehiculo" && !traits("torreta") ? `${l} ×3` : l,
        })),
    });
    if (this.kind === "vehicle")
      groups = [
        [trI18n("gaslands.UI.Basicos"), true],
        ["Avanzados", false],
      ].map(([n, basic]) => ({
        n,
        list: C.VEHICLES.filter((v) => v.basic === basic).map((v) => {
          const legal =
            !sp ||
            !(
              (h("poderio") && v.weight === 1) ||
              (h("elegancia") && v.handling <= 2) ||
              (h("besa-mi-asfalto") && v.slug === "girocoptero") ||
              (v.traits.includes("restringido") && !h("equipamiento-militar"))
            );
          return wrap(
            {
              ...v,
              desc: v.traits
                .map((t) => C.VEHICLE_TRAITS[t]?.[0])
                .filter(Boolean)
                .join(", "),
              car: true,
            },
            portrait(v.slug),
            v.cost,
            v.slots,
            legal,
            trI18n("gaslands.UI.WeightPcHullManHandlingMarcha", { weight: C.WEIGHTS[v.weight], hull: v.hull, handling: v.handling, gear: v.gear, crew: v.crew }),
          );
        }),
      }));
    if (this.kind === "weapon")
      groups = [
        [trI18n("gaslands.UI.ArmasDeVehiculo"), "vehiculo"],
        [trI18n("gaslands.UI.ArmasDeDescarga"), "descarga"],
        [trI18n("gaslands.UI.ArmasDeTripulacion"), "personal"],
      ].map(([n, k]) => ({
        n,
        list: C.WEAPONS.filter((w) => w.kind === k && w.slug !== "arma-corta").map((w) =>
          wrap(
            w,
            icon(w.img),
            w.cost,
            k === "descarga" && traits("bombas-fuera") ? 0 : w.slots,
            ok(w),
            [
              C.RANGES[w.range],
              w.slug === "escopeta" ? "3/2/1d6" : w.dice ? `${w.dice}d6` : null,
              w.ammo ? trI18n("gaslands.UI.MunicionAmmo", { ammo: w.ammo }) : null,
              ...w.traits.filter((t) => !["municion", "descarga"].includes(t)).map((t) => C.TRAITS[t][0]),
            ]
              .filter(Boolean)
              .join(" · "),
          ),
        ),
      }));
    if (this.kind === "upgrade")
      groups = [
        ["Mejoras", "mejora"],
        ["Remolques", "remolque"],
        [trI18n("gaslands.UI.CargasDeRemolque"), "carga"],
        [trI18n("gaslands.UI.AutopistasSalvajes"), "autopistas"],
      ].map(([n, k]) => ({
        n,
        list: C.UPGRADES.filter((u) => u.category === k).map((u) =>
          wrap(
            u,
            icon(u.img),
            u.slug === "nitro" && h("adicto-n2o") ? 3 : u.slug === "tripulante-adicional" && h("camarotes") ? 2 : u.cost,
            u.slug === "ariete" && h("pinchos") ? 0 : u.slots,
            ok(u) &&
              !(u.minWeight > a.system.weight) &&
              !(u.onlyWeight && u.onlyWeight !== a.system.weight) &&
              !u.forbid?.includes(a.system.category) &&
              !(k === "carga" && !a.hasTrailer),
            "",
          ),
        ),
      }));
    if (this.kind === "perk")
      groups = Object.entries(C.PERK_CLASSES)
        .filter(([k]) => this.all || !sp || sp.perks.includes(k))
        .map(([k, [n]]) => ({
          n,
          list: C.PERKS.filter((p) => p.cls === k).map((p) =>
            wrap(
              p,
              icon(C.PERK_CLASSES[k][1]),
              p.cost,
              0,
              (!sp || sp.perks.includes(k)) &&
                !a.items.some((i) => i.type === "perk" && i.system.slug === p.slug) &&
                !(p.maxWeight < a.system.weight) &&
                !(p.minHandling > a.system.handling),
              "",
            ),
          ),
        }));
    if (!this.all) groups = groups.map((g) => ({ ...g, list: g.list.filter((x) => x.legal) }));
    groups = groups.filter((g) => g.list.length);
    return {
      kind: this.kind,
      isTeam,
      actor: a,
      sponsor: sp?.name,
      groups,
      all: this.all,
      q: this.q,
      build: b,
      tb,
      limit: team?.system.limit,
      color: team?.system.color,
      kinds: isTeam
        ? null
        : [
            ["weapon", "Armas"],
            ["upgrade", "Mejoras"],
            ["perk", "Ventajas"],
          ].map(([k, l]) => ({ k, l, on: k === this.kind })),
    };
  }
  _onRender(c, o) {
    super._onRender?.(c, o);
    const q = this.element.querySelector("[name=q]"),
      f = () => {
        this.q = q.value;
        const s = q.value
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        for (const r of this.element.querySelectorAll("[data-slug]"))
          r.hidden =
            !!s &&
            !r.dataset.name
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .includes(s);
        for (const g of this.element.querySelectorAll(".sgroup")) g.hidden = !g.querySelector("[data-slug]:not([hidden])");
        this.element.querySelector(".nohits").hidden = !s || !!this.element.querySelector(".sgroup:not([hidden])");
      };
    q?.addEventListener("input", f);
    f();
    this.element.querySelector("[name=all]")?.addEventListener("change", (e) => {
      this.all = e.target.checked;
      this.render();
    });
  }
  async buy(slug, btn) {
    const a = this.actor,
      facing = btn.closest("[data-slug]").querySelector("select")?.value;
    if (this.kind === "vehicle") {
      const v = VEHICLE(slug),
        name = `${v.name} ${a.vehicles.filter((x) => x.system.category === slug).length + 1}`,
        u = await asGM("vehicle", { data: vehicleData(v, { name, system: { teamId: a.id } }), teamId: a.id, userId: game.user.id });
      if (u) ui.notifications.info(trI18n("gaslands.UI.NameSeUneAName2", { name, name2: a.name }));
    } else {
      const e = (this.kind === "weapon" ? C.WEAPONS : this.kind === "upgrade" ? C.UPGRADES : C.PERKS).find((x) => x.slug === slug);
      await a.createEmbeddedDocuments("Item", [itemData(this.kind, e, facing ? { facing } : {})]);
      const h = e.mods?.hull;
      if (h) await a.update({ "system.hull.value": Math.min(a.system.hull.max, a.system.hull.value + Math.max(0, h)) });
    }
    this.render();
    a.sheet.rendered && a.sheet.render();
  }
}
export class GasItemSheet extends Panel(HandlebarsApplicationMixin(ItemSheetV2)) {
  /** Lo que el esquema rechazaría se ajusta o se queda como estaba: un solo valor malo no puede dejar la hoja sin guardar. */
  _processFormData(ev, form, fd) { return delFormulario(this, super._processFormData(ev, form, fd)); }
  static DEFAULT_OPTIONS = {
    classes: ["gaslands", "gsheet", "item"],
    position: { width: 480, height: 600 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
  };
  static PARTS = { body: { template: TPL("item"), scrollable: [""] } };
  async _prepareContext(o) {
    const c = await super._prepareContext(o),
      i = this.document,
      s = i.system,
      opt = (m, v) => Object.entries(m).map(([k, l]) => ({ k, l: Array.isArray(l) ? l[0] : l, sel: k === v }));
    return Object.assign(c, {
      i,
      s,
      editable: this.isEditable,
      w: i.type === "weapon",
      u: i.type === "upgrade",
      p: i.type === "perk",
      j: i.type === "injury",
      regalo: "gift" in s,
      ammo: !!s.ammo,
      ranges: opt(C.RANGES, s.range),
      facings: opt({ "": "—", ...C.FACINGS }, s.facing),
      classes: opt(C.PERK_CLASSES, s.cls),
      mounts: opt({ cabina: trI18n("gaslands.UI.Cabina"), remolque: trI18n("gaslands.UI.Remolque") }, s.mount),
      rig: i.actor?.hasTrailer,
      traits: (s.traits ?? [])
        .map((t) => C.TRAITS[t])
        .filter(Boolean)
        .map(([n, d]) => ({ n, d })),
    });
  }
}
