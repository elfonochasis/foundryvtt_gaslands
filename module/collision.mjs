/** Colisiones (pp. 52-57): orientación, reacciones, embestidas, evasión, daño y peligro. */
import { esc } from "./config.mjs";
import * as G from "./geometry.mjs";
import { smashDice, orientation, countHits } from "./rules.mjs";
import { MOVES, TEMPLATES } from "./data/templates.mjs";
import { upActor, upItem, asGM } from "./socket.mjs";
import { d6, post, patch, notice, registerCard, shell, btn, docOf, attackDice, evadeDice, choose } from "./chat.mjs";
import { fx } from "./fx.mjs";
import * as V from "./canvas.mjs";
import * as P from "./play.mjs";
import { evadeRoll } from "./attack.mjs";
import * as S from "./scenario.mjs";
import { t as tr, registraDatos } from "./i18n.mjs";

const SIDES = { frontal: "su frontal", lateral: "su lateral", trasero: "su trasera" };
const isProp = (d) => d?.actor?.type === "prop" || d?.actor?.system.status === "siniestro";

/** aDoc: vehículo que provoca la colisión; bId: ficha con la que choca. move: para poder continuar tras destruir un obstáculo. */
export async function postCollision(aDoc, bId, { control = false, ball = false, move = null } = {}) {
  aDoc = V.cabOf(aDoc);
  const hit = canvas.scene.tokens.get(bId);
  if (!hit) return;
  const bDoc = V.cabOf(hit),
    a = aDoc.actor,
    b = bDoc.actor;
  if (a.type !== "vehicle" || a.system.ghost || b.system.ghost) return;
  if (b.type === "prop" && b.system.pickup && b.system.kind !== "bandera") return;
  for (const [d, o] of [
    [aDoc, a],
    [bDoc, b],
  ])
    if (o.system.traits?.includes("sonda")) {
      await P.damage(d, 1);
      return;
    } // p. 79: 1 de daño antes de resolver, y explota
  const prop = isProp(bDoc),
    sa = V.sizeOf(aDoc),
    sb = V.sizeOf(hit),
    A = [aDoc, V.trailerOf(aDoc)].filter(Boolean).map(V.boxOf),
    hb = V.boxOf(hit),
    touchBox = A.reduce((m, x) => (G.gap(x, hb) < G.gap(m, hb) ? x : m));
  let sideA = touchBox === A[0] ? G.contactSide(V.poseOf(aDoc), sa.l, sa.w, hb, a.system.reversed) : "lateral";
  let sideB = prop ? "frontal" : hit.id === bDoc.id ? G.contactSide(V.poseOf(hit), sb.l, sb.w, touchBox, b.system.reversed) : "lateral";
  let ori = prop ? "frontal" : ball ? "lateral" : a.system.lapida || b.system.lapida ? "frontal" : orientation(sideA, sideB);
  const s = {
    a: aDoc.uuid,
    b: bDoc.uuid,
    prop,
    sideA,
    sideB,
    ori,
    control,
    ball,
    move,
    ra: null,
    rb: prop ? "embiste" : null,
    bWeight: b.weight ?? b.system.weight,
    bName: bDoc.name,
    aName: aDoc.name,
    active: P.isActive(a) || !P.race().round,
    log: [],
  };
  // Obstáculo volátil: puede estallar antes de las reacciones (p. 87)
  if (b.type === "prop" && b.system.volatile) {
    const [r] = await d6(1);
    if (r >= 4) {
      await notice(tr("gaslands.UI.NameEstalla", { name: bDoc.name }), tr("gaslands.UI.SaleR", { r }), { ic: "bright-explosion" });
      await P.blast(bDoc, b.system.weight, tr("gaslands.UI.ObstaculoVolatil"));
      await asGM("removeToken", { uuid: bDoc.uuid });
      if (move) await post("sigue", { t: aDoc.uuid, move }, { actor: a });
      return;
    }
  }
  const c = V.poseOf(aDoc),
    c2 = V.poseOf(hit);
  fx("crash", { at: [(c.x + c2.x) / 2, (c.y + c2.y) / 2] });
  autoReact(s);
  const m = await post("colision", s, { actor: a });
  if (s.ra && s.rb) await resolve(m, s);
  return m;
}
/** Reacciones obligadas por las reglas. */
function autoReact(s) {
  const a = docOf(s.a).actor,
    b = docOf(s.b).actor,
    ram = (x, side) =>
      x.type === "vehicle" &&
      x.items.find((i) => i.system.slug === "ariete-explosivo" && i.system.facing === side && i.system.ammo.value > 0);
  s.exA = !s.ball && !!ram(a, s.sideA);
  s.exB = !s.prop && !s.ball && !!ram(b, s.sideB);
  if (s.ball) {
    s.ra = "embiste";
    s.rb = "evade";
    return;
  }
  if (!s.prop && s.ori === "trasera" && (s.sideB === "trasero") !== (s.sideA === "trasero")) {
    // el de delante va más rápido: ambos evaden (p. 53)
    const front = s.sideB === "trasero" ? b : a,
      back = front === a ? b : a;
    if (!s.exA && !s.exB && front.system.gear.value > back.system.gear.value) {
      s.ra = s.rb = "evade";
      s.log.push(tr("gaslands.UI.ElVehiculoDeDelanteSeAleja"));
      return;
    }
  }
  if (s.exA) s.ra = "embiste";
  else if (a.has("cobarde")) s.ra = "evade";
  if (!s.prop) {
    if (s.exB || b.system.traits.includes("criatura")) s.rb = "embiste";
    else if (b.has("cobarde")) s.rb = "evade";
  }
}
/** Reacciones disponibles para cada parte. */
function options(s, k) {
  const me = docOf(s[k])?.actor,
    ot = docOf(k === "a" ? s.b : s.a)?.actor;
  if (!me || me.type !== "vehicle") return [];
  const L = [
      ["embiste", "Embestir", "spikes"],
      ["evade", "Evadir", "speedometer"],
    ],
    lighter = (ot?.weight ?? s.bWeight) < me.weight;
  if (me.has("trituradora")) L.push(["tritura", tr("gaslands.UI.EmbestirConTrituradora"), "spiked-wall"]);
  if (k === "a" && s.active) {
    if (me.has("martinete") && lighter && !s.prop) L.push(["martinete", "Martinete", "warhammer"]);
    if (me.has("tip") && s.ori !== "frontal" && V.enemyOf(me, ot)) L.push(["tip", "TIP", "police-badge"]);
    if (me.has("rebufo") && s.ori === "trasera") L.push(["rebufo", "Rebufo", "fast-forward-button"]);
    if (me.has("pasar-por-encima") && lighter && !ot?.has?.("pasar-por-encima") && s.move)
      L.push(["encima", tr("gaslands.UI.PasarPorEncima"), "car-wheel"]);
    if (me.has("conductor-especialista") && s.move) L.push(["ignora", tr("gaslands.UI.ConductorEspecialistaIgnorar3Peligro"), "wingfoot"]);
  }
  return L;
}
const SMASH = ["embiste", "tritura", "martinete"]; // la TIP sustituye a la embestida: no tira dados (p. 109)
const NAMES = {
  embiste: "embiste",
  evade: "evade",
  tritura: "embiste (Trituradora)",
  martinete: "martinete",
  tip: "TIP",
  rebufo: "rebufo",
  nada: "sin reacción",
};
async function react(m, s, d) {
  const k = d.k,
    r = d.r;
  if (s[`r${k}`] || s.done) return;
  if (["encima", "ignora"].includes(r)) {
    s.done = true;
    s.log.push(r === "encima" ? tr("gaslands.UI.PasaPorEncimaIgnoraLaObstruccion") : tr("gaslands.UI.IgnoraLaObstruccion"));
    await patch(m, s);
    if (r === "ignora" && !P.used(docOf(s.a).actor, "stunt")) {
      await P.markUsed(docOf(s.a).actor, "stunt");
      await P.addHazards(docOf(s.a).actor, 3, { why: tr("gaslands.UI.ConductorEspecialista") });
    }
    return continueMove(docOf(s.a), s.move, [docOf(s.b)?.id]);
  }
  s[`r${k}`] = r;
  if (r === "rebufo") s.rb = "nada";
  if (r === "tip") {
    const g = docOf(s.b).actor.system.gear.value,
      L = MOVES.filter((t) => TEMPLATES[t].gears[g] === "p");
    s.tip = L.length
      ? await choose(
          tr("gaslands.UI.TipPlantillaPeligrosaParaElRival"),
          L.map((t) => ({ value: t, label: TEMPLATES[t].name })),
        )
      : null;
    s.tipM = s.tip
      ? await choose(tr("gaslands.UI.HaciaQueLado"), [
          { value: false, label: tr("gaslands.UI.UnLado") },
          { value: true, label: tr("gaslands.UI.ElOtro") },
        ])
      : false;
  }
  if (s.ra && s.rb) await resolve(m, s);
  else await patch(m, s);
}
const side = (doc, s, k) => {
  const a = doc?.actor,
    sd = k === "a" ? s.sideA : s.sideB,
    v = a?.type === "vehicle" && !(k === "b" && s.prop);
  return {
    gear: v ? a.system.gear.value : 0,
    weight: k === "b" ? s.bWeight : a.weight,
    weightMod: 0,
    hazards: v ? a.system.hazards.value : 0,
    overLimit: v && P.isActive(a) && (a.system.hazards.value >= 6 || P.used(a, "six")),
    has: v && !s.ball ? (x) => a.has(x) : () => false,
    ram:
      (v && !s.ball && a.items.some((i) => i.system.slug === "ariete" && i.system.facing === sd)) ||
      (v && a.system.traits.includes("ariete-total")),
    explosiveRam: k === "a" ? s.exA : s.exB,
  };
};

/** Deflector delantero (p. 167): una vez por ronda trata una pieza de escenografía como destructible. */
async function deflect(s, a, b) {
  if (!s.prop || !s.active || !a.has("deflector-delantero") || P.used(a, "deflect", "round")) return false;
  if (
    !(await choose(
      tr("gaslands.UI.DeflectorDelantero"),
      [
        { value: true, label: tr("gaslands.UI.TratarNameComoDestructible", { name: b.name }) },
        { value: false, label: tr("gaslands.UI.Reservarlo") },
      ],
      { who: a },
    ))
  )
    return false;
  await P.markUsed(a, "deflect", "round");
  return true;
}
async function resolve(m, s) {
  if (s.done) return;
  s.done = true;
  const A = docOf(s.a),
    B = docOf(s.b),
    a = A?.actor,
    b = B?.actor;
  if (!a || !b) return patch(m, s);
  const x = side(A, s, "a"),
    y = side(B, s, "b"),
    smashA = SMASH.includes(s.ra),
    smashB = SMASH.includes(s.rb),
    out = { a: 0, b: 0 },
    fireA = a.system.onFire,
    fireB = b.system.onFire,
    self = { a: 0, b: 0 },
    ally = [];
  s.rows = [];
  for (const [k, me, ot, smash, name, foe, rx] of [
    ["a", x, y, smashA, s.aName, b, s.rb],
    ["b", y, x, smashB, s.bName, a, s.ra],
  ]) {
    if (!smash) continue;
    const c = smashDice(me, ot, s.ori, { control: s.control && k === "a" });
    if (s.ball && k === "a") {
      c.dice += 2;
      c.parts.push([tr("gaslands.UI.BolaDeDemolicion"), 2]);
    }
    s[`n${k.toUpperCase()}`] = c.dice;
    const dice = await d6(c.dice, "ataque"),
      bonus = foe.type === "vehicle" && foe.has?.("resbaladizo") && !s.ball ? -2 : 0,
      crit = 2;
    out[k] = countHits(dice, { bonus, crit });
    if (me.explosiveRam) self[k] = dice.filter((d) => d <= 2).length;
    s.rows.push({ name, dice, bonus, hits: out[k], tip: c.parts.map(([t, n]) => `${t}: ${n > 0 ? "+" : ""}${n}`).join(" · ") });
    if (rx === "evade" && out[k]) {
      const e = await evadeRoll(k === "a" ? B : A),
        n = e.n;
      if (e.ally && out[k] > n) ally.push([e.ally, out[k] - n]);
      s.rows.push({ name: k === "a" ? s.bName : s.aName, ev: e.dice, bonus: e.bonus, hits: -n });
      out[k] = Math.max(0, out[k] - n);
    }
  }
  for (const [d, k] of [
    [a, "A"],
    [b, "B"],
  ])
    if (s[`ex${k}`]) {
      const r = d.items.find((i) => i.system.slug === "ariete-explosivo" && i.system.ammo.value > 0);
      if (r) await upItem(r, { "system.ammo.value": 0 });
    }
  /* Peligro (p. 54) */
  const both = s.ra === "evade" && s.rb === "evade",
    hz = both ? 1 : 2;
  let ha = hz,
    hb = s.prop ? 0 : hz;
  if (s.ra === "rebufo") ha = hb = 0;
  if (x.ram || s.ball || a.items.some((i) => i.system.slug === "ariete" && i.system.facing === s.sideA)) ha = 0;
  if (y.ram) hb = 0;
  if (smashA && b.has?.("musiquilla-irritante")) ha = 0;
  if (smashB && a.has("musiquilla-irritante")) hb = 0;
  if (smashA && a.has("depresivos") && !s.prop && s.active) {
    hb = -2;
    await upActor(b, { "system.crewPhaseLoss": b.system.crewPhaseLoss + 1 });
    s.log.push(tr("gaslands.UI.DepresivosBnamePierde1DeTripulacion", { bName: s.bName }));
  }
  if (a.system.flimsy) ha++;
  if (b.system.flimsy) hb++;
  if (!s.prop && V.enemyOf(a, b)) {
    if (a.has("maton") && s.ra !== "evade") hb++;
    if (b.has?.("maton") && s.rb !== "evade") ha++;
  }
  const stims = both && (a.has("estimulantes") || b.has?.("estimulantes"));
  if (out.a || out.b || self.a || self.b)
    s.log.push(
      [
        out.a ? `${s.bName}: ${s.ra === "tritura" ? `+${out.a} peligro` : `-${out.a} PC`}` : "",
        out.b ? `${s.aName}: ${s.rb === "tritura" ? `+${out.b} peligro` : `-${out.b} PC`}` : "",
        self.a ? `${s.aName} (ariete explosivo): -${self.a} PC` : "",
        self.b ? `${s.bName} (ariete explosivo): -${self.b} PC` : "",
      ]
        .filter(Boolean)
        .join(" · "),
    );
  s.log.push(tr("gaslands.UI.PeligroAnamePHaP2", { aName: s.aName, p: ha >= 0 ? "+" : "", ha, p2: s.prop ? "" : `, ${s.bName} ${hb >= 0 ? "+" : ""}${hb}` }));
  if (["martinete"].includes(s.ra) && !s.prop) s.follow = "martinete";
  if (s.tip) s.follow = "tip";
  if (s.ra === "rebufo") s.follow = "rebufo";
  const lateral = !s.prop && s.sideA === "lateral" && s.sideB === "lateral" && smashA;
  if (lateral && a.sponsorHas("pinball") && s.active)
    s.log.push(`<b>${tr("gaslands.UI.Pinball")}</b>${tr("gaslands.UI.PuedeResolverUnSegundoPasoDe")}`);
  if (b.has?.("esfumarse") && s.ori === "trasera" && s.sideB === "trasero" && smashA && s.rb === "evade") {
    s.log.push(`<b>${tr("gaslands.UI.Esfumarse")}</b>${tr("gaslands.UI.BnameHaraUnaActivacionGratuitaAl", { bName: s.bName })}`);
    await upActor(b, { "system.used.vanish": true });
  }
  await patch(m, s);
  const cap = async (d, n) => {
    if (d.has?.("hielo-en-las-venas") && n > 0) {
      const u = d.system.used?.act?.ice ?? 0;
      n = Math.min(n, Math.max(0, 2 - u));
      await upActor(d, { "system.used.act.ice": u + n });
    }
    if (n) await P.addHazards(d, n);
  };
  if (ha) await cap(a, ha);
  if (hb && !s.prop) await cap(b, hb);
  if (stims)
    for (const d of [a, b]) {
      await P.setGear(d, d.system.gear.value + 1);
      await P.addHazards(d, 1, { why: "Estimulantes" });
    }
  if (s.rb === "tritura") {
    if (out.b) await P.addHazards(a, out.b);
    out.b = 0;
  }
  if (s.ra === "tritura") {
    if (out.a && !s.prop) await P.addHazards(b, out.a);
    out.a = 0;
  }
  for (const [u, n] of ally) await P.damage(docOf(u), n, { collision: true }); // Simpatía por el diablo
  const wreckedProp = s.prop && (b.type === "vehicle" || b.system.destructible || (await deflect(s, a, b)));
  await S.onCollide(s, A, B, { a: smashA, b: smashB });
  const crushB = !s.prop && smashA && out.a > 0 && S.isMonster(a) && b.team && !S.isMonster(b),
    crushA = !s.prop && smashB && out.b > 0 && S.isMonster(b) && a.team && !S.isMonster(a); // Aplastado (p. 149)
  if (crushB) await S.crush(A, B);
  else if (out.a + self.b && !s.prop)
    await P.damage(B, self.b + (fireA ? 0 : out.a), { fire: fireA ? out.a : 0, collision: true, by: s.a });
  if (crushA) await S.crush(B, A);
  else if (out.b + self.a) await P.damage(A, self.a + (fireB ? 0 : out.b), { fire: fireB ? out.b : 0, collision: true, by: s.b });
  if (wreckedProp) {
    // pp. 44, 49
    const junk = b.type === "vehicle" || b.system.kind === "chatarra",
      l = a.items.find((i) => i.system.slug === "lanzachatarra");
    if (junk && l && l.system.ammo.value < l.system.ammo.max) await upItem(l, { "system.ammo.value": l.system.ammo.value + 1 });
    if (b.type === "prop" && b.system.kind === "bandera") await S.onFlag(A, B);
    await asGM("removeToken", { uuid: B.uuid });
    if (s.move && a.running) await post("sigue", { t: s.a, move: s.move }, { actor: a });
  }
}
/** Retoma un movimiento interrumpido tras desaparecer o ignorar la obstrucción (p. 49). */
export async function continueMove(doc, mv, ignore = []) {
  if (!doc || !mv) return;
  const ign = [...(mv.ignore ?? []), ...ignore].filter(Boolean),
    { w, l } = V.sizeOf(doc),
    obs = V.obstacles(doc, { ignoreContact: false }).map((o) => ({ ...o, ignored: ign.includes(o.id) }));
  const spec = { ...mv, ignore: ign },
    r = G.resolveMove({ ...mv, l, w, obstacles: obs });
  await P.applyPath(doc, r, mv.back);
  for (const h of r.hits) await postCollision(doc, h, { move: spec });
  return r;
}
registerCard("sigue", {
  render: (s) =>
    shell(
      tr("gaslands.UI.ViaLibre"),
      s.done
        ? `<p>${tr("gaslands.UI.MovimientoCompletado")}</p>`
        : `<p>${tr("gaslands.UI.LaObstruccionYaNoEstaEl")}</p>${btn("go", tr("gaslands.UI.ContinuarElMovimiento"), { who: docOf(s.t)?.actor?.uuid, ic: "steering-wheel" })}`,
      { ic: "arrow-up" },
    ),
  actions: {
    go: async (m, s) => {
      s.done = true;
      await patch(m, s);
      await continueMove(docOf(s.t), s.move);
    },
  },
});
registerCard("colision", {
  actions: {
    react,
    ori: async (m, s) => {
      const o = ["frontal", "lateral", "trasera"];
      s.ori = o[(o.indexOf(s.ori) + 1) % 3];
      await patch(m, s);
    },
    martinete: async (m, s) => {
      const t = docOf(s.b);
      if (!t || !(await V.relocate(t, { range: "corto", hint: tr("gaslands.UI.RecolocaALaVictimaAAlcance") }))) return;
      s.follow = null;
      await patch(m, s);
    },
    tip: async (m, s) => {
      s.follow = null;
      await patch(m, s);
      await P.forcedMove(docOf(s.b), s.tip, { mirror: s.tipM });
    },
    rebufo: async (m, s, d) => {
      const a = docOf(s.a).actor;
      s.follow = null;
      await patch(m, s);
      await P.setGear(a, a.system.gear.value + Number(d.v));
      await P.addHazards(a, 1, { why: "Rebufo" });
    },
  },
  render: (s) => {
    const w = (k) => docOf(s[k])?.actor?.uuid ?? "",
      col = docOf(s.a)?.actor?.team?.system.color,
      pick = (k) =>
        s[`r${k}`]
          ? `<p class="greact"><b>${esc(k === "a" ? s.aName : s.bName)}</b> ${NAMES[s[`r${k}`]]}</p>`
          : `<div class="greact"><b>${esc(k === "a" ? s.aName : s.bName)}</b>${options(s, k)
              .map(([r, l, ic]) => btn("react", l, { who: w(k), ic, data: { k, r } }))
              .join("")}</div>`;
    // El vehículo activo declara primero (p. 53)
    const reacts =
      s.done && !s.rows ? "" : pick("a") + (s.ra || s.rb ? pick("b") : `<p class="ghint">${tr("gaslands.UI.DespuesReaccionaBname", { bName: esc(s.bName) })}</p>`);
    const rows = (s.rows ?? [])
      .map(
        (r) =>
          `<div class="ghit ${r.ev ? "save" : ""}" ${r.tip ? `title="${esc(r.tip)}"` : ""}><span class="gname">${esc(r.name)}${r.ev ? " evade" : ""}</span>${r.ev ? evadeDice(r.ev, r.bonus) : attackDice(r.dice, r.bonus)}<b class="gn">${r.hits}</b></div>`,
      )
      .join("");
    const f =
      s.follow === "martinete"
        ? btn("martinete", tr("gaslands.UI.RecolocarALaVictima"), { who: w("a"), ic: "warhammer" })
        : s.follow === "tip"
          ? btn("tip", `TIP: ${TEMPLATES[s.tip]?.name}`, { who: w("a"), ic: "police-badge" })
          : s.follow === "rebufo"
            ? btn("rebufo", tr("gaslands.UI.SubirMarcha"), { who: w("a"), data: { v: 1 } }) +
              btn("rebufo", tr("gaslands.UI.BajarMarcha"), { who: w("a"), data: { v: -1 } })
            : "";
    return shell(
      tr("gaslands.UI.ColisionOri", { ori: s.ori }),
      `${s.done ? "" : `<p class="gwindow">${tr("gaslands.UI.VentanaDeColision")}</p>`}<p class="gvs"><b>${esc(s.aName)}</b> ${tr("gaslands.UI.GolpeaConSidea", { sideA: SIDES[s.sideA] })} <b>${esc(s.bName)}</b>${s.prop ? tr("gaslands.UI.Obstaculo") : tr("gaslands.UI.RecibeEnSideb", { sideB: SIDES[s.sideB] })}</p>${!s.done && !s.prop ? btn("ori", tr("gaslands.UI.CambiarOrientacion"), { who: w("a"), cls: "mini" }) : ""}${reacts}${rows}${s.log.length ? `<div class="gout">${s.log.map((x) => `<span>${x}</span>`).join("")}</div>` : ""}${f}`,
      { ic: "bright-explosion", color: col, sub: s.control ? tr("gaslands.UI.DuranteUnaPerdidaDeControl") : "" },
    );
  },
});

registraDatos({ SIDES, NAMES });
