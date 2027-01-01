/** Ataques: tarjeta con dados, evasión y daño; y panel de disparo. */
import { ID, icon, esc, setting, GEARS, CATALOG as C, propData } from "./config.mjs";
import * as G from "./geometry.mjs";
import { countHits, countEvades, cancelHits } from "./rules.mjs";
import { upActor, upItem, asGM } from "./socket.mjs";
import { fx, impact } from "./fx.mjs";
import { d6, post, patch, notice, registerCard, shell, btn, docOf, attackDice, evadeDice, choose, askNumber } from "./chat.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import { postCollision } from "./collision.mjs";
import * as S from "./scenario.mjs";
import { Panel, once } from "./ui.mjs";
import { t as trI18n } from "./i18n.mjs";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** groups: [{ name, slug, n, bonus, crit, onda, fire, noDamage, hits? }] */
export async function postAttack({
  attacker,
  target,
  label,
  groups,
  ic = "targeting",
  rear = false,
  noEvade = false,
  visited = null,
  ranged = false,
}) {
  target = V.cabOf(target);
  if (attacker) {
    const p = V.poseOf(attacker),
      q = V.poseOf(target);
    for (const g of groups) fx("shot", { from: [p.x, p.y], to: [q.x, q.y], slug: g.slug, n: g.n });
    await impact();
  }
  const gs = [];
  for (const g of groups) {
    const dice = g.hits != null ? [] : await d6(g.n, "ataque"),
      bonus = g.bonus ?? 0;
    if (g.reroll) {
      const bad = dice.flatMap((d, i) => (d !== 6 && d + bonus < 4 ? [i] : [])),
        r = await d6(bad.length, "ataque");
      bad.forEach((i, k) => {
        dice[i] = r[k];
      });
    }
    gs.push({
      ...g,
      bonus,
      dice,
      hits: g.hits ?? countHits(dice, { bonus, crit: g.crit ?? 2 }),
      special: !!(g.onda || g.fire || g.noDamage || ["brazo-articulado", "proyector-de-arcos", "rayo-de-la-muerte"].includes(g.slug)),
    });
  }
  const total = gs.reduce((n, g) => n + g.hits, 0),
    st = {
      att: attacker?.uuid ?? null,
      tgt: target.uuid,
      label,
      ic,
      rear,
      groups: gs,
      total,
      noEvade,
      ranged,
      stage: total ? "evade" : "done",
      after: [],
      visited,
    };
  const m = await post("ataque", st, { actor: attacker?.actor });
  if (!total) return { total, m };
  if (noEvade) await applyHits(m, st, 0);
  else if (!mustAsk(target.actor)) await evade(m, st);
  return { total, m };
}
/** ¿Hay que preguntar antes de evadir? */
export const mustAsk = (a) =>
  !setting("autoEvade") || (a.type === "vehicle" && ["escurridizo", "simpatia-por-el-diablo"].some((s) => a.has(s)));
/** Tirada de evasión con todos los modificadores (pp. 33, 99, 103, 105, 106). Vale para disparos y embestidas. */
export async function evadeRoll(doc, { rear = false } = {}) {
  const a = doc.actor;
  let bonus = 0,
    ally = null,
    n = a.type === "prop" ? a.system.evadeGear : a.system.traits?.includes("criatura") ? 3 : a.system.gear.value;
  if (a.type === "vehicle") {
    if (a.sponsorHas("hombre-en-llamas") && a.system.onFire) bonus++;
    if (rear && a.sponsorHas("lapida")) bonus++;
    if (a.has("escurridizo")) {
      const k = await askNumber("Escurridizo", {
        max: 6,
        text: trI18n("gaslands.UI.CuantosMarcadoresDePeligroGanasCada"),
        who: a,
      });
      if (k) {
        bonus += k;
        await P.addHazards(a, k);
      }
    }
    if (a.has("simpatia-por-el-diablo")) {
      const L = V.within(doc, "medio", (x) => x.system.teamId === a.system.teamId);
      if (L.length) {
        const id = await choose(
          trI18n("gaslands.UI.SimpatiaPorElDiablo"),
          [
            { value: null, label: trI18n("gaslands.UI.NoUsarla") },
            ...L.map((t) => ({ value: t.uuid, label: `${t.name} (${GEARS[t.actor.system.gear.value]})` })),
          ],
          { who: a },
        );
        if (id) {
          ally = id;
          n += docOf(id).actor.system.gear.value;
        }
      }
    }
  }
  const r = await d6(n, "evasion");
  return { dice: r, bonus, n: countEvades(r, bonus), ally };
}
async function evade(m, s) {
  const doc = docOf(s.tgt),
    a = doc?.actor;
  if (!a) return;
  s.ev = await evadeRoll(doc, { rear: s.rear });
  s.ally = s.ev.ally;
  if (s.ev.n && a.has?.("mecanico") && !P.used(a, "mecanico", "phase")) {
    await P.markUsed(a, "mecanico", "phase");
    await upActor(a, { "system.hull.value": Math.min(a.system.hull.max, a.system.hull.value + 1) });
  }
  await applyHits(m, s, s.ev.n);
}
async function applyHits(m, s, evades) {
  const tgt = docOf(s.tgt),
    a = tgt?.actor,
    att = docOf(s.att),
    by = att?.actor;
  if (!a) return;
  s.groups = cancelHits(s.groups, evades);
  let left = s.groups.reduce((n, g) => n + g.unsaved, 0);
  s.stage = "done";
  s.out = [];
  if (left && left <= 2 && a.has?.("no-hay-dolor") && by && V.enemyOf(by, a)) {
    s.groups.forEach((g) => (g.unsaved = 0));
    left = 0;
    s.out.push(trI18n("gaslands.UI.NoHayDolorCancelaLosImpactos"));
  }
  let dmg = 0,
    fire = 0,
    hz = 0;
  const who = by?.uuid ?? "";
  for (const g of s.groups) {
    const u = g.unsaved;
    if (!u) continue;
    if (g.onda) hz += u;
    if (g.slug === "rayo-de-la-muerte" && a.id === S.sc().truck) {
      s.out.push(trI18n("gaslands.UI.ElCamionDeLosViajerosEs"));
      g.unsaved = 0;
      left -= u;
      continue;
    }
    if (g.slug === "rayo-de-la-muerte" && u >= 5) {
      s.dead = true;
      continue;
    }
    if (!g.noDamage) {
      if (g.fire) fire += u;
      else dmg += u;
    }
    if (a.type !== "vehicle") continue;
    if (g.slug === "granadas-de-gas") {
      await upActor(a, { "system.crewPhaseLoss": Math.min(a.system.crewMax, a.system.crewPhaseLoss + u) });
      s.out.push(trI18n("gaslands.UI.UTripulacionHastaElFinalDe", { u }));
    }
    if (g.slug === "multiplicador-cinetico") {
      await P.setGear(a, a.system.gear.value + u);
      s.out.push(`Sube ${u} marcha(s).`);
    }
    if (g.slug === "canon-gravitatorio") s.after.push(["peso", trI18n("gaslands.UI.MasPesado"), who, { v: 1 }], ["peso", trI18n("gaslands.UI.MasLigero"), who, { v: -1 }]);
    if (g.slug === "bateria-de-amplificadores")
      s.after.push(["amplifica", "+1 peligro", who, { v: 1 }], ["amplifica", "-1 peligro", who, { v: -1 }]);
    if (g.slug === "brazo-articulado" && by && a.weight <= by.weight)
      s.after.push(["recoloca", trI18n("gaslands.UI.RecolocarAAlcanceMedio"), who, { r: "medio" }]);
    if (g.slug === "arpon") s.after.push(["arpon", trI18n("gaslands.UI.RecogerLaCadenaU", { u }), who, { n: u }]);
    if (g.slug === "proyector-de-arcos") {
      const vis = new Set([...(s.visited ?? []), a.id]);
      s.visited = [...vis];
      const next = V.vehicleTokens().filter((t) => !vis.has(t.actor.id) && !t.actor.system.ghost && V.tokenGap(t, tgt) <= G.RANGE_MM.corto);
      if (next.length) s.after.push(["cadena", trI18n("gaslands.UI.SaltaElArco"), who, {}]);
    }
  }
  if (by && s.ranged && a.has?.("devolver-el-fuego") && !P.used(a, "back", "phase") && a.system.hull.value > dmg + fire)
    s.after.push(["devuelve", trI18n("gaslands.UI.DevolverElFuego2Peligro"), a.uuid, {}]);
  if (dmg + fire) s.out.push(`<b>${trI18n("gaslands.UI.FireDeDano", { fire: dmg + fire })}</b>${fire ? " (Fuego)" : ""}`);
  if (hz) s.out.push(trI18n("gaslands.UI.HzPeligroOndaExpansiva", { hz }));
  if (!left) s.out.push(trI18n("gaslands.UI.SinDano"));
  if (s.dead) s.out.push(trI18n("gaslands.UI.Desintegrado"));
  await patch(m, s);
  const both = [tgt, s.ally ? docOf(s.ally) : null].filter(Boolean);
  for (const t of both) {
    if (hz) {
      await P.addHazards(t.actor, hz);
      if (t.actor.type === "vehicle") await S.loseUpgrade(t, "mecanico", trI18n("gaslands.UI.GanaPeligroPorOndaExpansivaEl"));
    }
    if (dmg + fire) await P.damage(t, dmg, { fire, by: s.att, ranged: s.ranged });
  }
  if (s.dead) {
    await S.onWreck(tgt, { by: s.att, ranged: true });
    await P.wreckVotes(tgt, {});
    await upActor(a, { "system.hull.value": 0 });
    await P.finishWreck(tgt, true);
  }
  if (left && by?.has?.("guerrero-de-la-carretera") && V.enemyOf(by, a) && !P.used(by, "guerrero")) {
    await P.markUsed(by, "guerrero");
    await P.addHazards(by, -1, { why: trI18n("gaslands.UI.GuerreroDeLaCarretera") });
  }
}
async function harpoon(att, tgt, n) {
  let who = tgt,
    to = att;
  if (tgt.actor.weight > att.actor.weight) [who, to] = [att, tgt];
  const p = V.poseOf(who),
    q = V.poseOf(to),
    a = G.angleTo([p.x, p.y], [q.x, q.y]),
    f = G.norm(a - p.a),
    back = Math.abs(f) > 90,
    hits = await V.pivotBy(who, back ? G.norm(f + 180) : f);
  for (const h of hits) await postCollision(who, h);
  if (!hits.length) for (let i = 1; i < n; i++) if ((await P.forcedMove(who, "corta", { back })).interrupted) break;
}
registerCard("ataque", {
  actions: {
    devuelve: async (m, s) => {
      const t = docOf(s.tgt);
      s.after = s.after.filter((x) => x[0] !== "devuelve");
      await patch(m, s);
      await P.markUsed(t.actor, "back", "phase");
      await P.addHazards(t.actor, 2, { why: trI18n("gaslands.UI.DevolverElFuego") });
      new AttackApp(t).render({ force: true });
    },
    evade: (m, s) => evade(m, s),
    aplica: (m, s) => applyHits(m, s, 0),
    peso: async (m, s, d) => {
      const a = docOf(s.tgt).actor;
      await upActor(a, { "system.weightMod": Number(d.v), "system.used.grav": 2 });
      s.after = s.after.filter((x) => x[0] !== "peso");
      s.out.push(Number(d.v) > 0 ? trI18n("gaslands.UI.CuentaComoMasPesado") : trI18n("gaslands.UI.CuentaComoMasLigero"));
      await patch(m, s);
    },
    amplifica: async (m, s, d) => {
      s.after = [];
      s.out.push(`${Number(d.v) > 0 ? "+" : ""}${d.v} peligro.`);
      await patch(m, s);
      await P.addHazards(docOf(s.tgt).actor, Number(d.v));
    },
    recoloca: async (m, s, d) => {
      const t = docOf(s.tgt);
      if (!(await V.relocate(t, { range: d.r }))) return;
      s.after = [];
      await patch(m, s);
      const hit = V.obstacles(t).filter((o) => o.touch);
      for (const h of hit) await postCollision(t, h.id);
    },
    arpon: async (m, s, d) => {
      s.after = [];
      await patch(m, s);
      await harpoon(docOf(s.att), docOf(s.tgt), Number(d.n));
    },
    cadena: async (m, s) => {
      const from = docOf(s.tgt),
        L = V.vehicleTokens().filter(
          (t) => !s.visited.includes(t.actor.id) && !t.actor.system.ghost && V.tokenGap(t, from) <= G.RANGE_MM.corto,
        );
      if (!L.length) return;
      const id =
        L.length === 1
          ? L[0].uuid
          : await choose(
              trI18n("gaslands.UI.ProyectorDeArcos"),
              L.map((t) => ({ value: t.uuid, label: t.name })),
              { text: trI18n("gaslands.UI.ElArcoSaltaAOtroObjetivo") },
            );
      if (!id) return;
      s.after = [];
      await patch(m, s);
      await postAttack({
        attacker: docOf(s.att),
        target: docOf(id),
        label: trI18n("gaslands.UI.ProyectorDeArcosSalto"),
        groups: [{ name: trI18n("gaslands.UI.ProyectorDeArcos"), slug: "proyector-de-arcos", n: 6 }],
        visited: s.visited,
        ic: "chain-lightning",
      });
    },
  },
  render: (s) => {
    const t = docOf(s.tgt),
      a = docOf(s.att);
    const rows = s.groups
      .map(
        (g) =>
          `<div class="ghit"><span class="gname">${esc(g.name)}</span>${g.dice.length ? attackDice(g.dice, g.bonus) : ""}<b class="gn">${g.hits}</b></div>`,
      )
      .join("");
    const ev = s.ev
      ? `<div class="ghit save"><span class="gname">${trI18n("gaslands.UI.Evasion")}</span>${evadeDice(s.ev.dice, s.ev.bonus)}<b class="gn">${s.ev.n ? `-${s.ev.n}` : 0}</b></div>`
      : "";
    const bt =
      s.stage === "evade"
        ? btn("evade", "Evadir", { who: t?.actor?.uuid, ic: "speedometer" }) +
          btn("aplica", trI18n("gaslands.UI.EncajarLosImpactos"), { who: t?.actor?.uuid, ic: "broken-shield" })
        : s.after.map(([act, label, who, data]) => btn(act, label, { who, data })).join("");
    return shell(
      s.label,
      `<p class="gvs">${a ? `<b>${esc(a.name)}</b> → ` : ""}<b>${esc(t?.name ?? "?")}</b></p>${rows}${ev}${s.out?.length ? `<div class="gout">${s.out.map((x) => `<span>${x}</span>`).join("")}</div>` : s.total ? "" : `<div class="gout"><span>${trI18n("gaslands.UI.NiUnRasguno")}</span></div>`}${bt}`,
      { ic: s.ic, color: a?.actor?.team?.system.color, sub: `${s.total} ${s.total === 1 ? "impacto" : "impactos"}` },
    );
  },
});

/* ───── Panel de disparo ───── */
const RANGE_ORDER = ["corto", "medio", "largo", "doble"];
export class AttackApp extends Panel(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS = {
    id: "gas-attack",
    classes: ["gaslands", "gpanel"],
    tag: "div",
    window: { title: "gaslands.UI.PasoDeAtaque", icon: "fa-solid fa-crosshairs", resizable: true },
    position: { width: 560, height: 640 },
    actions: {
      fire: once(function () {
        return this.fire();
      }),
      toggle: function (e, t) {
        const r = this.rows.find((r) => r.id === t.closest("[data-id]").dataset.id);
        if (r) {
          r.on = !r.on;
          this.render();
        }
      },
      show: function (e, t) {
        const r = this.rows.find((r) => r.id === t.closest("[data-id]").dataset.id),
          s = r?.shots.find((s) => s.uuid === r.target);
        if (s?.poly) {
          V.preview([{ poly: s.poly, color: s.cover ? "#f2b705" : "#7ab51d", alpha: 0.35 }]);
          setTimeout(V.clearPreview, 2500);
        }
      },
      special: once(function (e, t) {
        return this.special(t.dataset.key);
      }),
      area: once(function (e, t) {
        return this.area(t.closest("[data-id]").dataset.id);
      }),
    },
  };
  static PARTS = { body: { template: `systems/${ID}/templates/attack.hbs`, scrollable: [""] } };
  constructor(doc, { only = null, extra = false } = {}) {
    super();
    this.doc = V.cabOf(doc);
    this.only = only;
    this.extra = extra;
    this.mods = {};
    this.scan();
  }
  get actor() {
    return this.doc.actor;
  }
  get distracted() {
    return (
      !this.actor.has("peloton-de-abordaje") &&
      (V.inContact(this.doc).length > 0 ||
        V.surfaces().some(
          (s) => s.def.smoke && !(s.flags.own === this.doc.id && P.used(this.actor, "dropped")) && G.touching(s.poly, V.boxOf(this.doc)),
        ))
    );
  }
  get inactive() {
    const r = P.race();
    return !!r.round && r.scenario === "carrera-mortal" && this.actor.system.gates < 1;
  } // p. 128
  scan() {
    const a = this.actor,
      me = this.doc,
      tr = V.trailerOf(me),
      on = new Map((this.rows ?? []).map((r) => [r.id, r]));
    const targets = canvas.scene.tokens.filter(
      (t) =>
        t.id !== me.id &&
        t.id !== tr?.id &&
        !t.hidden &&
        !V.isTrailer(t) &&
        t.actor &&
        ((t.actor.alive && !t.actor.system.ghost) || (t.actor.type === "prop" && t.actor.system.hull.max > 0)),
    );
    this.rows = a.items
      .filter((i) => i.type === "weapon" && (!this.only || i.id === this.only))
      .map((i) => {
        const s = i.system,
          base = s.mount === "remolque" && tr ? tr : me,
          { w, l } = V.sizeOf(base),
          pose = V.poseOf(base),
          indirect = s.traits.includes("indirecto"),
          facing = this.mods.bullet === i.id || this.mods.eureka === i.id ? "torreta" : s.facing;
        const shots =
          s.kind === "descarga" || s.area
            ? []
            : targets
                .map((t) => {
                  let r = { ok: false },
                    band = null;
                  const tv = [t, V.trailerOf(t)].filter(Boolean).map(V.boxOf);
                  for (const b of RANGE_ORDER.includes(s.range) ? RANGE_ORDER.slice(0, RANGE_ORDER.indexOf(s.range) + 1) : [s.range]) {
                    for (const poly of tv) {
                      const q = G.findShot({ pose, l, w, facing, range: b, target: poly, blockers: V.shotBlockers(base, t.id), indirect });
                      if (q.ok && (!r.ok || (r.cover && !q.cover && b === band))) {
                        r = q;
                        band = b;
                      }
                    }
                    if (r.ok) break;
                  }
                  return r.ok && !(t.actor.type === "prop" && t.actor.system.kind === "lanzacohetes" && !["corto", "medio"].includes(band))
                    ? { uuid: t.uuid, name: t.name, cover: r.cover, band, poly: r.poly, mine: t.actor.system.teamId === a.system.teamId }
                    : null;
                })
                .filter(Boolean)
                .sort((x, y) => x.mine - y.mine);
        const p = on.get(i.id),
          user = [...game.user.targets].map((t) => t.document.uuid),
          pref = shots.find((x) => user.includes(x.uuid)) ?? shots[0],
          keep = shots.find((x) => x.uuid === p?.target);
        return {
          id: i.id,
          item: i,
          name: i.name,
          img: i.img,
          shots,
          on: !!p?.on,
          target: (keep ?? pref)?.uuid ?? "",
          cover: p?.cover ?? null,
          count: p?.count ?? 1,
          facing,
        };
      });
  }
  async _prepareContext() {
    const a = this.actor,
      crew = a.system.crew,
      order = { frontal: 0, torreta: 1, lateral: 2, trasero: 3, tripulacion: 4 };
    const rows = this.rows
      .map((r) => {
        const s = r.item.system,
          shot = r.shots.find((x) => x.uuid === r.target),
          salva = s.traits.includes("salva"),
          n = salva ? (r.item.infinite ? 20 : s.ammo.value) : r.item.system.slug === "arma-corta" ? crew : 1;
        return {
          ...r,
          sys: s,
          shot,
          cover: r.cover ?? shot?.cover ?? false,
          salva,
          multi: n > 1,
          max: n,
          dry: !r.item.canFire,
          special: s.area || s.kind === "descarga",
          facingName: C.FACINGS[r.facing],
          rangeName: C.RANGES[s.range],
          traits: s.traits
            .map((t) => C.TRAITS[t]?.[0])
            .filter(Boolean)
            .join(", "),
          infinite: r.item.infinite,
          targets: r.shots.map((x) => ({
            ...x,
            sel: x.uuid === r.target,
            label: `${x.name} · ${C.RANGES[x.band]}${x.cover ? " · cobertura" : ""}`,
          })),
        };
      })
      .sort((x, y) => (order[x.facing] ?? 9) - (order[y.facing] ?? 9));
    return {
      actor: a,
      name: this.doc.name,
      color: a.team?.system.color,
      crew,
      spent: this.spent,
      over: this.spent > crew && !this.extra,
      distracted: this.distracted,
      inactive: this.inactive,
      blockedAll: this.distracted || this.inactive || a.system.ghost,
      ghost: a.system.ghost,
      rows,
      extra: this.extra,
      perks: this.perkButtons(),
    };
  }
  get spent() {
    return this.rows.filter((r) => r.on).reduce((n, r) => n + (r.item.system.traits.includes("salva") ? 1 : r.count), 0);
  }
  perkButtons() {
    const a = this.actor,
      L = [],
      add = (k, slug, label, ok = true) => {
        if (a.has(slug) && ok && !this.mods[k]) L.push({ key: k, label, tip: C.PERKS.find((p) => p.slug === slug)?.desc ?? "" });
      };
    add("weight", "peso-muerto", "Peso muerto (+2 peligro)");
    add("lapida", "lapida", "Lápida (+2 peligro)", !a.system.lapida);
    add("mech", "mecanico-a-bordo", "Reparar 1 PC", !P.used(a, "mech") && a.system.crew > 0);
    add("quick", "cargador-rapido", "Cargador rápido", !P.used(a, "quick", "game") && a.system.crew > 0);
    add("angel", "angel-de-la-muerte", "Ángel de la muerte");
    add("eureka", "eureka", "¡Eureka!", !P.used(a, "eureka", "game"));
    add("bullet", "tiempo-bala", "Tiempo bala", P.used(a, "slid"));
    add("syphon", "bomba-sifon", "Bomba sifón", !P.used(a, "syphon"));
    add("taunt", "provocar", "Provocar", !P.used(a, "taunt"));
    add("over", "aventajar", "Aventajar", !P.used(a, "over"));
    add("board", "al-abordaje", "¡Al abordaje!", a.system.crew > 0);
    add("cover", "cubreme", "¡Cúbreme!", !P.used(a, "cover") && a.system.hazards.value > 0);
    if (a.has("fuego-rapido") && !P.used(a, "rapid", "round") && P.used(a, "lastWeapon"))
      L.push({ key: "rapid", label: trI18n("gaslands.UI.FuegoRapido"), tip: trI18n("gaslands.UI.SegundoPasoDeAtaqueSoloCon") });
    return L;
  }
  _onRender(ctx, opts) {
    super._onRender?.(ctx, opts);
    for (const e of this.element.querySelectorAll("[data-field]"))
      e.addEventListener("change", () => {
        const r = this.rows.find((r) => r.id === e.closest("[data-id]").dataset.id);
        if (!r) return;
        const f = e.dataset.field;
        if (f === "target") {
          r.target = e.value;
          r.cover = null;
        } else if (f === "cover") r.cover = e.checked;
        else r.count = Math.max(1, Math.min(Number(e.max) || 1, Number(e.value) || 1));
        this.render();
      });
  }
  _onClose(o) {
    super._onClose?.(o);
    V.clearPreview();
  }
  pickWeapon(title) {
    return choose(
      title,
      this.rows.filter((r) => !["descarga"].includes(r.item.system.kind)).map((r) => ({ value: r.id, label: r.name })),
    );
  }
  async special(k) {
    const a = this.actor,
      near = (r, f) => V.within(this.doc, r, f);
    this.mods[k] = true;
    if (k === "weight") {
      await P.addHazards(a, 2);
      await upActor(a, { "system.weightMod": 1 });
    }
    if (k === "lapida") {
      await P.addHazards(a, 2);
      await upActor(a, { "system.lapida": true });
    }
    if (k === "mech") {
      await P.markUsed(a, "mech");
      await upActor(a, {
        "system.crewPhaseLoss": a.system.crewPhaseLoss + 1,
        "system.hull.value": Math.min(a.system.hull.max, a.system.hull.value + 1),
        "system.used.act.mechCrew": true,
      });
    }
    if (k === "quick") {
      const w = await this.pickWeapon(trI18n("gaslands.UI.CargadorRapidoQueArma"));
      this.mods.quick = w;
      if (w) {
        await P.markUsed(a, "quick", "game");
        await upActor(a, { "system.crewPhaseLoss": a.system.crewPhaseLoss + 1, "system.used.act.quickCrew": true });
      }
    }
    if (k === "angel") {
      const n = await askNumber(trI18n("gaslands.UI.AngelDeLaMuerte"), { max: 3, text: trI18n("gaslands.UI.SufreDanoParaSumarEsosDados") }),
        w = n ? await this.pickWeapon(trI18n("gaslands.UI.QueArma")) : null;
      this.mods.angel = w ? { w, n } : null;
      if (w) await P.damage(this.doc, n);
    }
    if (k === "eureka") {
      this.mods.eureka = await this.pickWeapon(trI18n("gaslands.UI.EurekaArmaAunNoUsada"));
      if (this.mods.eureka) await P.markUsed(a, "eureka", "game");
    }
    if (k === "bullet") this.mods.bullet = await this.pickWeapon(trI18n("gaslands.UI.TiempoBalaQueArmaVaEn"));
    if (k === "syphon") {
      await P.markUsed(a, "syphon");
      for (const t of near("corto", (x) => x.system.hazards.value > 0)) {
        await P.addHazards(t.actor, -1);
        await P.addHazards(a, 1);
      }
    }
    if (k === "over") {
      await P.markUsed(a, "over");
      for (const t of near("corto", (x) => x.system.gear.value < a.system.gear.value)) await P.addHazards(t.actor, 1, { why: "Aventajar" });
    }
    if (k === "taunt") {
      await P.markUsed(a, "taunt");
      const [r] = await d6(1, "derrape");
      const face = { 1: "peligro", 2: "trompo", 3: "patinazo" }[r];
      if (!face) await notice(`${a.name}: Provocar`, trI18n("gaslands.UI.SaleUnCambioSinEfecto"), { ic: "police-badge" });
      else {
        const L = near("corto"),
          id = L.length
            ? await choose(
                trI18n("gaslands.UI.ProvocarFace", { face }),
                L.map((t) => ({ value: t.uuid, label: t.name })),
              )
            : null;
        if (id) {
          const v = docOf(id).actor;
          await upActor(v, { "system.used.taunt": face });
          await notice(`${a.name} provoca a ${v.name}`, `${trI18n("gaslands.UI.ResolveraUn")} <b>${face}</b> ${trI18n("gaslands.UI.EnSuSiguienteMovimiento")}`, { ic: "police-badge" });
        }
      }
    }
    if (k === "cover") {
      const L = near("doble", (x) => x.system.teamId === a.system.teamId),
        id = L.length
          ? await choose(
              trI18n("gaslands.UI.Cubreme"),
              L.map((t) => ({ value: t.uuid, label: t.name })),
            )
          : null;
      if (id) {
        await P.markUsed(a, "cover");
        await P.addHazards(a, -1);
        await P.addHazards(docOf(id).actor, 1);
      }
    }
    if (k === "board") {
      const L = V.vehicleTokens().filter((t) => t.id !== this.doc.id && V.tokenGap(t, this.doc) <= G.CONTACT),
        id = L.length
          ? await choose(
              trI18n("gaslands.UI.AlAbordaje"),
              L.map((t) => ({ value: t.uuid, label: t.name })),
            )
          : (ui.notifications.warn(trI18n("gaslands.UI.NoHayVehiculosEnContacto")), null),
        n = id ? await askNumber(trI18n("gaslands.UI.CuantaTripulacionSalta"), { max: a.system.crew }) : 0;
      if (n) {
        await upActor(a, { "system.crewLoss": a.system.crewLoss + n });
        await P.damage(docOf(id), n, { by: this.doc.uuid });
      }
    }
    if (k === "rapid") {
      await P.markUsed(a, "rapid", "round");
      return new AttackApp(this.doc, { only: a.system.used.act.lastWeapon, extra: true }).render({ force: true });
    }
    this.scan();
    this.render();
  }
  async useAmmo(i, n = 1) {
    if (i.system.traits.includes("municion") && !i.infinite) await upItem(i, { "system.ammo.value": Math.max(0, i.system.ammo.value - n) });
  }
  async toy(i) {
    const t = this.actor.team;
    if (t?.sponsorHas("todos-los-juguetes") && i.system.restricted && !t.system.toys.includes(i.system.slug)) {
      await upActor(t, { "system.toys": [...t.system.toys, i.system.slug] });
      await P.addVotes(t, 1, trI18n("gaslands.UI.TodosLosJuguetesName", { name: i.name }));
    }
  }
  async fire() {
    const a = this.actor,
      me = this.doc,
      by = {};
    let personal = 0,
      total = 0;
    if (this.distracted || this.inactive || a.system.ghost) return ui.notifications.warn(trI18n("gaslands.UI.EsteVehiculoNoPuedeAtacarAhora"));
    if (this.spent > a.system.crew && !this.extra) return ui.notifications.warn(trI18n("gaslands.UI.SoloPuedeHacerCrewAtaques", { crew: a.system.crew }));
    await P.setStep(2);
    const rows = this.rows.filter((r) => r.on && r.target && !r.item.system.area && r.item.system.kind !== "descarga");
    if (!rows.length) return ui.notifications.warn(trI18n("gaslands.UI.MarcaAlMenosUnArmaCon"));
    if (a.system.jammed && rows.some((r) => r.item.system.traits.includes("municion")))
      return ui.notifications.warn(trI18n("gaslands.UI.BloqueadorMagneticoNoPuedeGastarMunicion"));
    for (const r of rows) {
      const i = r.item,
        s = i.system,
        shot = r.shots.find((x) => x.uuid === r.target);
      if (!i.canFire) {
        ui.notifications.warn(trI18n("gaslands.UI.NameSinMunicion", { name: i.name }));
        continue;
      }
      const full = a.has("carga-completa") && s.ammo.value >= 3,
        shots = s.traits.includes("salva") ? Math.min(r.count, i.infinite ? 20 : s.ammo.value) : r.count;
      await this.useAmmo(i, s.traits.includes("salva") ? shots : 1);
      if (!P.used(a, i.id, "game")) await P.markUsed(a, i.id, "game");
      if (s.slug === "bloqueador-magnetico") {
        await upActor(docOf(r.target).actor, { "system.jammed": true });
        await notice(
          trI18n("gaslands.UI.NameBloqueadorMagnetico", { name: a.name }),
          trI18n("gaslands.UI.NameNoPuedeGastarMunicionEn", { name: esc(docOf(r.target).name) }),
          { ic: "magnet", color: a.team?.system.color },
        );
        await this.toy(i);
        continue;
      }
      const cover = r.cover ?? shot.cover,
        targets = s.traits.includes("salpicadura") ? this.splash(r, shot) : [r.target];
      for (const t of targets) {
        let n = s.slug === "escopeta" ? { corto: 3, medio: 2, largo: 1 }[shot.band] : s.dice,
          bonus = cover ? -1 : 0;
        if (full) n++;
        if (this.mods.angel?.w === i.id) n += this.mods.angel.n;
        if (this.mods.quick === i.id) bonus++;
        if (a.has("punteria") && shot.band === "doble") bonus++;
        let k = shots;
        while (k-- > 0) {
          let b = bonus;
          if (s.traits.includes("personal") && a.has("canon-doble") && personal < 3) {
            b++;
            personal++;
          }
          (by[t] ??= []).push({
            name: i.name,
            slug: s.slug,
            n,
            bonus: b,
            reroll: S.is("comandante") && ["corto", "medio"].includes(shot.band),
            open: cover ? 0 : 1,
            crit: a.has("tiro-a-la-cabeza") ? 3 : 2,
            onda: s.traits.includes("onda"),
            fire: s.traits.includes("fuego"),
            noDamage: s.noDamage,
          });
        }
      }
      if (s.slug === "ajg") this.recoil = true;
      if (s.slug === "canon-125" && a.system.category !== "tanque" && !a.system.traits.includes("invulnerable"))
        await P.addHazards(a, 2, { why: trI18n("gaslands.UI.CanonDe125Mm") });
      await upActor(a, { "system.used.act.lastWeapon": i.id });
      await this.toy(i);
    }
    for (const [t, groups] of Object.entries(by)) {
      const doc = docOf(t),
        merged = Object.values(
          groups.reduce((o, g) => {
            const k = `${g.slug}|${g.bonus}`;
            if (o[k]) {
              o[k].n += g.n;
              o[k].open += g.open;
            } else o[k] = { ...g };
            return o;
          }, {}),
        );
      const p = V.poseOf(doc),
        q = V.poseOf(me),
        rear = Math.abs(G.norm(G.angleTo([p.x, p.y], [q.x, q.y]) - p.a)) > 135;
      total += (await postAttack({ attacker: me, target: doc, label: trI18n("gaslands.UI.Ataque"), groups: merged, rear, ranged: true })).total;
      await S.openShots(
        doc,
        merged.reduce((n, g) => n + g.open, 0),
      );
    }
    if (total >= 6 && a.sponsorHas("masacre-televisada")) await P.addVotes(a.team, 1, trI18n("gaslands.UI.MasacreTelevisada"));
    if (this.recoil) {
      await P.forcedMove(me, "media", { back: true });
      await upActor(a, { "system.gear.value": 1 });
      await P.addHazards(a, 3, { why: trI18n("gaslands.UI.RetrocesoDelAjg") });
    }
    await this.crewBack();
    this.close();
    if (a.has("fuego-rapido") && !P.used(a, "rapid", "round"))
      ui.notifications.info(trI18n("gaslands.UI.FuegoRapidoDisponibleVuelveAAbrir"));
  }
  async crewBack() {
    const a = this.actor,
      u = a.system.used?.act ?? {},
      n = (u.mechCrew ? 1 : 0) + (u.quickCrew ? 1 : 0);
    if (n)
      await upActor(a, {
        "system.crewPhaseLoss": Math.max(0, a.system.crewPhaseLoss - n),
        "system.used.act.mechCrew": false,
        "system.used.act.quickCrew": false,
      });
  }
  splash(r, shot) {
    return canvas.scene.tokens
      .filter(
        (t) =>
          t.id !== this.doc.id &&
          !V.isTrailer(t) &&
          t.actor?.alive &&
          !t.actor.system.ghost &&
          [t, V.trailerOf(t)].filter(Boolean).some((x) => G.overlap(shot.poly, V.boxOf(x))),
      )
      .map((t) => t.uuid);
  }
  /** Armas de área y de descarga: se resuelven una a una. */
  async area(id) {
    const a = this.actor,
      me = this.doc,
      r = this.rows.find((r) => r.id === id),
      i = r.item,
      s = i.system,
      name = i.name;
    if (this.distracted || a.system.ghost || this.inactive) return ui.notifications.warn(trI18n("gaslands.UI.EsteVehiculoNoPuedeAtacarAhora"));
    if (!i.canFire) return ui.notifications.warn(trI18n("gaslands.UI.NameSinMunicion", { name }));
    if (a.system.jammed && s.traits.includes("municion")) return ui.notifications.warn(trI18n("gaslands.UI.BloqueadorMagneticoActivo"));
    if (s.kind === "descarga" && P.used(a, "dropped") && !a.has("bombas-fuera") && !a.has("maletero"))
      return ui.notifications.warn(trI18n("gaslands.UI.SoloUnaArmaDeDescargaPor"));
    const all = V.within(me, s.range === "corto" ? "corto" : "medio", (x) => !x.system.ghost);
    if (s.slug === "bateria-de-amplificadores")
      for (const t of all)
        await postAttack({
          attacker: me,
          target: t,
          label: name,
          groups: [{ name, slug: s.slug, n: 0, hits: 1, noDamage: true }],
          ic: "speaker",
        });
    else if (s.slug === "bola-de-demolicion") for (const t of all) await postCollision(me, t.id, { ball: true });
    else if (s.slug === "martilleador")
      for (const t of all) {
        const g = Math.min(6, t.actor.system.gear.value + 2),
          [d] = await d6(1),
          flip = d < g;
        await notice(`${t.name}: martilleador`, `${d} contra ${GEARS[g]}: ${flip ? `<b>${trI18n("gaslands.UI.Vuelca")}</b>` : "aguanta."}`, {
          ic: "sonic-boom",
          color: t.actor.team?.system.color,
        });
        if (flip) {
          if (t.actor.has("articulado"))
            await postAttack({ attacker: null, target: t, label: trI18n("gaslands.UI.Crujido"), groups: [{ name: trI18n("gaslands.UI.EfectoTijera"), n: 4 }], noEvade: true });
          else {
            await P.forcedMove(t, "media", { ignore: true });
            if (!t.actor.has("jaula-de-seguridad")) await P.damage(t, 2, { by: me.uuid });
          }
        }
      }
    else if (s.slug === "lanzachatarra") {
      if (!(await this.junk(r))) return;
    } else if (!(await this.drop(r))) return;
    await this.useAmmo(i);
    await this.toy(i);
    if (s.kind === "descarga") await P.markUsed(a, "dropped");
    this.scan();
    this.render();
  }
  async drop(r) {
    const a = this.actor,
      me = this.doc,
      s = r.item.system,
      base = s.mount === "remolque" ? (V.trailerOf(me) ?? me) : me,
      p = V.poseOf(base),
      { w, l } = V.sizeOf(base),
      tube = a.has("tubo-lanzamierdas"),
      team = a.system.teamId;
    if (s.deploy) {
      const probe = s.deploy === "sonda",
        z = probe ? { w: 10, l: 20 } : { w: 20, l: 20 },
        home = V.boxOf(base);
      const q = await V.pickPose({
        start: { x: p.x, y: p.y, a: p.a },
        hint: trI18n("gaslands.UI.ColocaLaPiezaAAlcanceCorto"),
        valid: (x) => G.gap(home, G.box(x, z.l, z.w)) <= G.RANGE_MM.corto && !G.overlap(home, G.box(x, z.l, z.w)),
        draw: (x, ok) => [
          { poly: V.ring(p, l, w, G.RANGE_MM.corto), color: "#f2b705", alpha: 0.06 },
          { poly: G.box(x, z.l, z.w), color: ok ? "#7ab51d" : "#c4261d", alpha: 0.6 },
        ],
      });
      if (!q) return false;
      await deployPiece(s.deploy, q, a.team);
      return true;
    }
    const shape = G.TEMPLATES[s.blast].poly,
      len = Math.max(...shape.map((x) => x[0]));
    let poly;
    if (tube) {
      const home = V.boxOf(base),
        q = await V.pickPose({
          start: { ...p },
          hint: trI18n("gaslands.UI.ColocaLaPlantillaAAlcanceMedio"),
          valid: (x) => G.gap(home, G.toWorld(shape, x)) <= G.RANGE_MM.medio,
          draw: (x, ok) => [{ poly: G.toWorld(shape, x), color: ok ? "#7ab51d" : "#c4261d", alpha: 0.45 }],
        });
      if (!q) return false;
      poly = G.toWorld(shape, q);
    } else {
      const opts =
          r.facing === "lateral"
            ? G.shotPlacements(p, l, w, "lateral", s.blast)
            : r.facing === "torreta"
              ? G.shotPlacements(p, l, w, "torreta", s.blast, G.move([p.x, p.y], p.a + 180, 500))
              : G.shotPlacements(p, l, w, "trasero", s.blast),
        center = (q) => q.reduce((o, x) => [o[0] + x[0] / q.length, o[1] + x[1] / q.length], [0, 0]);
      const near = (x) =>
        opts.reduce(
          (b, o) => {
            const d = G.dist(center(o), [x.x, x.y]);
            return d < b[0] ? [d, o] : b;
          },
          [1e9, null],
        )[1];
      const start = center(opts[Math.floor(opts.length / 2)]),
        q = await V.pickPose({
          start: { x: start[0], y: start[1], a: 0 },
          hint: trI18n("gaslands.UI.MueveElRatonParaElegirEl"),
          who: a,
          draw: (x) => [{ poly: near(x), color: "#f2b705", alpha: 0.45 }],
        });
      if (!q) return false;
      poly = near(q);
    }
    await V.drawSurface(s.slug, poly, { flags: { teamId: team, own: me.id } });
    return true;
  }
  async junk(r) {
    const me = this.doc,
      a = this.actor,
      p = V.poseOf(me),
      { w, l } = V.sizeOf(me),
      mode = await choose("Lanzachatarra", [
        { value: "cata", label: trI18n("gaslands.UI.Catapulta") },
        { value: "volq", label: trI18n("gaslands.UI.VolqueteDescargaTrasera") },
      ]);
    if (!mode) return false;
    const put = (x, y, ang) => spawnWreck({ x, y, a: ang });
    if (mode === "volq") {
      const [x, y] = G.move([p.x, p.y], p.a + 180, l / 2 + 31);
      await put(x, y, p.a);
      return true;
    }
    const q = await V.pickPose({
      start: { x: p.x, y: p.y, a: p.a },
      hint: trI18n("gaslands.UI.MarcaElPuntoDeCaidaA"),
      valid: (x) => {
        const c = G.circle([x.x, x.y], 10);
        return G.findShot({ pose: p, l, w, facing: r.facing, range: "doble", target: c, indirect: true }).ok;
      },
      draw: (x, ok) => [{ poly: G.circle([x.x, x.y], 10), color: ok ? "#7ab51d" : "#c4261d", alpha: 0.6 }],
    });
    if (!q) return false;
    const [d] = await d6(1, "derrape"),
      face = d >= 4 ? "Cambio" : d === 3 ? "Patinazo" : d === 2 ? "Trompo" : "Peligro",
      left = P.leftOf(a.team);
    await notice(
      `${a.name}: lanzachatarra`,
      `${face}. ${d >= 4 ? trI18n("gaslands.UI.LaChatarraCaeEnElPunto") : trI18n("gaslands.UI.PColocaLaChatarraP2Arrastra", { p: esc(left?.name ?? trI18n("gaslands.UI.ElJugadorDeLaIzquierda")), p2: d === 1 ? trI18n("gaslands.UI.EnContactoConElAtacante") : trI18n("gaslands.UI.AAlcanceCortoDelPunto") })}`,
      { ic: "catapult", color: a.team?.system.color },
    );
    await put(q.x, q.y, q.a);
    return true;
  }
}
const folder = async () =>
  game.folders.find((f) => f.type === "Actor" && f.flags?.[ID]?.props) ??
  (game.user.isGM
    ? await Folder.implementation.create({ name: trI18n("gaslands.UI.GaslandsEscenografia"), type: "Actor", flags: { [ID]: { props: true } } })
    : null);
/** Coloca una pieza de escenografía creando su actor base la primera vez. */
export async function spawnProp(kind, pose, { teamId = "", overrides = {}, flags = {} } = {}) {
  const data = propData(kind);
  let base = game.actors.find((a) => a.type === "prop" && a.system.kind === kind);
  if (!base) {
    if (!game.user.isGM) {
      const u = await asGM("vehicle", { data, teamId, userId: game.user.id });
      base = u ? await fromUuid(u) : null;
    } else base = await Actor.implementation.create({ ...data, folder: (await folder())?.id });
  }
  if (!base) return null;
  const s = canvas.dimensions.size,
    u = V.pxmm() / s,
    z = overrides.size ?? data.system.size,
    d = { width: Math.max(0.5, Math.round(z.w * u * 2) / 2), height: Math.max(0.5, Math.round(z.l * u * 2) / 2) };
  return asGM("spawn", {
    sceneId: canvas.scene.id,
    type: "Token",
    data: [
      {
        name: data.name,
        actorId: base.id,
        actorLink: false,
        ...d,
        ...V.docFrom(d, pose),
        texture: { src: data.img },
        displayBars: 0,
        displayName: 30,
        disposition: 0,
        delta: { system: { teamId, ...overrides } },
        flags: { [ID]: flags },
      },
    ],
  });
}
export async function spawnWreck(pose) {
  return spawnProp("roca", pose).then(async (u) => {
    const t = u?.[0] ? await fromUuid(u[0]) : null;
    if (t && game.user.isGM)
      await t.update({
        name: trI18n("gaslands.UI.Chatarra"),
        width: 3,
        height: 6,
        ...V.docFrom({ width: 3, height: 6 }, pose),
        "texture.src": `systems/${ID}/assets/tokens/chatarra.webp`,
        "delta.system": { weight: 2, destructible: true, kind: "chatarra", size: { w: 30, l: 60 } },
      });
    return u;
  });
}
async function deployPiece(kind, pose, team) {
  if (kind === "centinela") return spawnProp("centinela", pose, { teamId: team?.id ?? "" });
  const data = {
    name: trI18n("gaslands.UI.SondaExplosiva"),
    type: "vehicle",
    img: `systems/${ID}/assets/retratos/sonda.webp`,
    prototypeToken: { texture: { src: `systems/${ID}/assets/tokens/sonda.webp` } },
    system: {
      category: "sonda",
      weight: 1,
      base: { hull: 1, handling: 0, gear: 3, crew: 1, slots: 0 },
      hull: { value: 1 },
      gear: { value: 3 },
      size: { w: 10, l: 20 },
      traits: ["sonda"],
      teamId: "",
      notes: `<p>${trI18n("gaslands.UI.SondaPorControlRemotoP78")}</p>`,
    },
  };
  const u = await asGM("vehicle", { data, teamId: team?.id ?? "", userId: game.user.id }),
    a = u ? await fromUuid(u) : null;
  if (!a) return;
  const d = { width: 1, height: 2 };
  return asGM("spawn", {
    sceneId: canvas.scene.id,
    type: "Token",
    data: [
      {
        name: a.name,
        actorId: a.id,
        actorLink: true,
        ...d,
        ...V.docFrom(d, pose),
        texture: { src: `systems/${ID}/assets/tokens/sonda.webp` },
        displayBars: 0,
        disposition: 0,
      },
    ],
  });
}
