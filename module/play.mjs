/** Efectos de juego: peligro, daño, votos, movimientos forzados, siniestros, explosiones y pérdidas de control. */
import { ID, GEARS, esc, setting, SURFACES } from "./config.mjs";
import * as G from "./geometry.mjs";
import { EXPLOSION, clockwise } from "./rules.mjs";
import { upActor, upItem, asGM } from "./socket.mjs";
import { d6, die, post, patch, notice, registerCard, shell, btn, docOf, choose } from "./chat.mjs";
import * as V from "./canvas.mjs";
import { postAttack } from "./attack.mjs";
import { postCollision } from "./collision.mjs";

export const race = () => setting("race");
export const tokenFor = a => canvas.ready ? canvas.scene.tokens.find(t => t.actor?.id === a.id && !V.isTrailer(t)) ?? null : null;
export const isActive = a => race().active === a.id;
export const used = (a, k, scope = "act") => !!a.system.used?.[scope]?.[k];
export const markUsed = (a, k, scope = "act") => upActor(a, { [`system.used.${scope}.${k}`]: true });

export async function addVotes(team, n, why) {
  if (!team || !n || !setting("votes")) return;
  if (team.system.revealed && n > 0) return;   // p. 160: tras gastar sabotaje ya no obtiene votos
  const u = { "system.votes": Math.max(0, team.system.votes + n) };
  if (n > 0 && race().scenario === "directo") u["system.vp"] = team.system.vp + n;   // p. 133
  await upActor(team, u);
  await notice(`${team.name}: ${n > 0 ? "+" : ""}${n} ${Math.abs(n) === 1 ? "voto" : "votos"}`, esc(why), { ic: n > 0 ? "thumb-up" : "tv", color: team.system.color });
}
/** Cambia los marcadores de peligro. Devuelve cuántos se aplicaron. */
export async function addHazards(actor, n, { why = "", quiet = false } = {}) {
  const s = actor.system; if (actor.type !== "vehicle" || !n || s.stare || s.traits.includes("sin-peligro")) return 0;
  const t = tokenFor(actor);
  if (n > 0 && t) for (const o of V.vehicleTokens()) if (o.actor.has("licor-maiz")) { const tr = V.trailerOf(o) ?? o; if (o.id === t.id || G.gap(V.boxOf(tr), V.boxOf(t)) <= G.RANGE_MM.medio) { n++; break; } }   // p. 94
  const v = Math.max(0, s.hazards.value + n), u = { "system.hazards.value": v };
  if (v === 0 && s.hazards.value > 0 && s.onFire) u["system.onFire"] = false;   // p. 81
  await upActor(actor, u);
  if (!quiet) V.floatText(t, `${n > 0 ? "+" : ""}${n} peligro${why ? ` · ${why}` : ""}`, n > 0 ? "#f2b705" : "#7ab51d");
  return n;
}
export const setGear = (actor, g) => upActor(actor, { "system.gear.value": Math.max(1, Math.min(actor.system.gear.max, g)) });
/** Aplica daño a un vehículo u obstáculo con PC. */
export async function damage(doc, n, { fire = 0, collision = false, by = null, raw = false } = {}) {
  const a = doc.actor; if (!a) return 0; const s = a.system; let total = n + fire;
  if (!total) return 0;
  if (a.type === "prop") {
    if (!s.hull.max) return 0; const v = Math.max(0, s.hull.value - total); await upActor(a, { "system.hull.value": v }); V.floatText(doc, `-${total} PC`, "#ff5b2e");
    if (!v) await destroyProp(doc, by); return total;
  }
  if (s.status !== "activo" || s.traits.includes("invulnerable")) return 0;
  if (!raw) {
    if (fire && a.has("camina-por-el-fuego")) { fire = Math.max(n ? 0 : 1, fire - 3); total = Math.max(1, n + fire); }
    if (a.has("cervezerker") && !isActive(a)) total = Math.max(1, total - 1);
  }
  const v = Math.max(0, s.hull.value - total), u = { "system.hull.value": v }; if (fire > 0 && !s.onFire) u["system.onFire"] = true;
  await upActor(a, u); V.floatText(V.cabOf(doc), `-${total} PC`, "#ff5b2e"); if (u["system.onFire"]) V.floatText(V.cabOf(doc), "¡EN LLAMAS!", "#e2571e");
  if (v > 0 && a.has("contraataque")) await notice(`${a.name}: Contraataque`, "Ha perdido PC: puede atacar con 1d6 a todos los vehículos a alcance medio al final de este paso (una vez por paso).", { ic: "anvil", color: a.team?.system.color });
  if (!v) await startWreck(V.cabOf(doc), { collision, by });
  return total;
}
async function destroyProp(doc, by) {
  const a = doc.actor, s = a.system; await notice(`${doc.name}: destruido`, "", { ic: "bright-explosion" });
  if (s.explodes || s.volatile) await blast(doc, s.weight, "Explosión");
  if (s.kind === "lanzacohetes" && by) await addVotes(docOf(by)?.actor?.team, 2, "Espectáculo de fuegos artificiales");
  await asGM("removeToken", { uuid: doc.uuid });
}
/** Explosión: ataque con Onda expansiva contra todo vehículo a alcance medio (pp. 44 y 87). */
export async function blast(doc, weight, label, { fire = false } = {}) {
  const box = V.boxOf(doc), hit = V.vehicleTokens().filter(t => t.id !== doc.id && G.gap(box, V.boxOf(t)) <= G.RANGE_MM.medio);
  for (const t of hit) if (!t.actor.system.ghost) await postAttack({ attacker: null, target: t, label: `${label}: ${doc.name}`, groups: [{ name: label, n: EXPLOSION[weight], onda: true, fire }], ic: "bright-explosion" });
  return hit.length;
}

/* ───── Movimiento forzado (p. 39) ───── */
export async function forcedMove(doc, id, { mirror = false, reverse = false, back = false, ignore = false, control = false, from = null } = {}) {
  const pose = from ?? V.poseOf(doc), { w, l } = V.sizeOf(doc), obs = V.obstacles(doc), before = new Set(obs.filter(o => o.touch).map(o => o.id));
  const r = G.resolveMove({ pose, l, w, id, mirror, reverse, back, obstacles: ignore ? [] : obs });
  let hits = r.hits; if (ignore) hits = obs.filter(o => !before.has(o.id) && G.overlap(G.box(r.final, l, w), o.poly)).map(o => o.id);
  await applyPath(doc, r, back);
  for (const h of hits) await postCollision(doc, h, { control });
  return { ...r, hits };
}
/** Mueve la ficha y arrastra el remolque si lo lleva. */
export async function applyPath(doc, r, back = false) {
  const tr = V.trailerOf(doc);
  if (tr) { const z = V.sizeOf(tr), s = V.sizeOf(doc); await V.placeToken(tr, back ? G.attachTrailer(r.final, s.l, z.l, V.poseOf(tr).a) : G.tow(V.poseOf(tr), z.l, r.path, s.l)); }
  await V.placeToken(doc, r.final);
}

/* ───── Siniestro (p. 43) ───── */
export async function startWreck(doc, { collision = false, by = null, auto = false, weight = null } = {}) {
  const st = { t: doc.uuid, collision, by, auto, weight, step: 1, log: [] }, m = await post("siniestro", st, { actor: doc.actor });
  if (setting("autoWreck") && doc.actor.isMine()) await wreckActions.derrapa(m, st);
}
const wreckActions = {
  derrapa: async (m, s) => {
    const doc = docOf(s.t); if (!doc) return; const r = await forcedMove(doc, "corta"); s.step = 2; s.log.push(r.hits.length ? "Derrapa y choca: resuelve antes esa colisión." : "Derrapa hasta frenar."); s.collision ||= r.hits.length > 0; await patch(m, s);
    if (!r.hits.length && setting("autoWreck")) await wreckActions.explota(m, s);
  },
  explota: async (m, s) => {
    const doc = docOf(s.t), a = doc?.actor; if (!a || s.step > 2) return; s.step = 3;
    const ammo = a.items.filter(i => i.system.ammo?.max).reduce((n, i) => n + i.system.ammo.value, 0), probe = a.system.traits.includes("sonda"), auto = s.auto || probe || a.has("motor-de-turbina") || a.items.some(i => i.infinite && i.system.ammo?.max), bonus = a.has("polvorin") ? 1 : 0;
    const [r] = await d6(1), total = r + ammo + bonus, boom = auto || total >= 6; let w = s.weight ?? (probe ? 2 : a.weight); if (bonus) w = Math.min(3, w + 1);
    s.log.push(auto ? "Explota automáticamente." : `¿Explota? ${r} + ${ammo} de munición${bonus ? " + 1" : ""} = <b>${total}</b>: ${boom ? "¡BOOM!" : "se queda en chatarra."}`); s.boom = boom;
    await upActor(a, { "system.gear.value": 1, "system.hazards.value": 0, "system.hull.value": 0, "system.onFire": false, "system.swagger": false, "system.souls": 0 });
    await patch(m, s); await wreckVotes(doc, { boom, w, by: s.by });
    if (boom) { await blast(doc, w, "Explosión"); if (a.sponsorHas("fuegos-artificiales")) for (const i of a.items) if (i.system.ammo?.value) await upItem(i, { "system.ammo.value": 0 }); }
    await finishWreck(doc, boom || s.collision);
  }
};
export async function wreckVotes(doc, { boom = false, w = 2, by = null } = {}) {
  const a = doc.actor, t = a.team; await addVotes(t, 1, `${a.name} queda siniestrado`);
  if (boom && a.sponsorHas("fuegos-artificiales") && w > 1) await addVotes(t, w === 3 ? 2 : 1, "Fuegos artificiales");
  if (a.system.favourite) await addVotes(t, -3, "Favorito de los telespectadores");
  for (const o of teams()) { if (o.system.bandit === a.id && o.sponsorHas("justicia-acerada")) await addVotes(o, 4, `Justicia acerada: ${a.name} siniestrado`); }
  for (const x of V.vehicleTokens()) if (x.actor.sponsorHas("unete-a-nosotros") && x.actor.id !== a.id && V.tokenGap(x, doc) <= G.CONTACT) await post("unete", { t: x.uuid, victim: a.name }, { actor: x.actor });
}
export async function finishWreck(doc, remove) {
  const a = doc.actor, tr = V.trailerOf(doc); await upActor(a, { "system.status": "siniestro" });
  if (tr) await asGM("removeToken", { uuid: tr.uuid }); if (remove) await asGM("removeToken", { uuid: doc.uuid });
  V.redraw(a);
}
registerCard("siniestro", { actions: wreckActions, render: s => { const d = docOf(s.t), a = d?.actor; return shell(`¡${a?.name ?? "Vehículo"} siniestrado!`, `<ol class="gsteps">${s.log.map(x => `<li>${x}</li>`).join("")}</ol>${s.step === 1 ? btn("derrapa", "Derrapa hasta frenar", { who: a?.uuid, ic: "tire-tracks" }) : s.step === 2 ? btn("explota", "Reinicio y ¿explota?", { who: a?.uuid, ic: "bright-explosion" }) : ""}`, { ic: "skull-crossed-bones", color: a?.team?.system.color, sub: "Siniestro (p. 43)" }); } });
registerCard("unete", { render: s => shell("¡Únete a nosotros o te pasamos por la quilla!", s.done ? `<p>${s.done}</p>` : `<p>${esc(s.victim)} cae junto a tu vehículo. Elige:</p>${btn("crew", "+1 Tripulación temporal", { who: docOf(s.t)?.actor?.uuid, ic: "character" })}${btn("votes", "2 votos", { who: docOf(s.t)?.actor?.uuid, ic: "thumb-up" })}`, { ic: "pirate-skull" }),
  actions: { crew: async (m, s) => { const a = docOf(s.t).actor; await upActor(a, { "system.crewExtra": a.system.crewExtra + 1 }); s.done = `${esc(a.name)}: +1 Tripulación.`; await patch(m, s); }, votes: async (m, s) => { const a = docOf(s.t).actor; s.done = "+2 votos."; await patch(m, s); await addVotes(a.team, 2, "¡Únete a nosotros!"); } } });

/* ───── Pérdida de control (p. 34) ───── */
export const teams = () => (race().order?.length ? race().order.map(i => game.actors.get(i)).filter(Boolean) : game.actors.filter(a => a.type === "team"));
/** Escudería situada a la izquierda (siguiente en el orden). */
export const leftOf = team => { const o = race().order ?? []; if (!team || o.length < 2) return null; return game.actors.get(clockwise(o, team.id)); };
export async function startWipeout(doc) {
  const st = { t: doc.uuid, step: 1, log: [], haz: doc.actor.system.hazards.value };
  await post("control", st, { actor: doc.actor });
}
const controlActions = {
  vuelco: async (m, s) => {
    const doc = docOf(s.t), a = doc?.actor; if (!a || s.step !== 1) return; let gear = a.system.gear.value;
    if (a.has("martillo-matadero")) gear = await choose("Martillo de matadero", Array.from({ length: a.system.gear.max }, (_, i) => ({ value: i + 1, label: GEARS[i + 1] })), { text: "¿Qué marcha cuenta en este paso?" }) ?? gear;
    const [r] = await d6(1), flip = r < gear, rig = a.has("articulado"); s.log.push(`Tirada de vuelco: ${die(r, flip ? "miss" : "save")} contra ${GEARS[gear]}. ${flip ? (rig ? "<b>¡Efecto tijera!</b>" : "<b>¡Vuelca!</b>") : "Aguanta."}`); s.step = 2; s.flip = flip; s.rig = rig;
    await patch(m, s); if (flip) await doFlip(m, s, doc);
  },
  reinicio: async (m, s) => {
    const doc = docOf(s.t), a = doc?.actor; if (!a || s.step !== 2) return; s.step = a.has("ponderoso") ? 4 : 3;
    const fire = a.system.onFire && a.system.hazards.value > 0;
    await upActor(a, { "system.gear.value": 1, "system.hazards.value": 0, "system.swagger": false, ...(fire ? { "system.onFire": false } : {}) });
    s.log.push(`Reinicio: 1ª marcha y sin peligro.${s.step === 4 ? " Ponderoso: conserva su encaramiento." : ""}`); await patch(m, s);
  },
  pivota: async (m, s) => { const doc = docOf(s.t); if (!doc) return; const hits = await V.pivotTool(doc, { hint: `Encara ${doc.name} hacia donde quieras.` }); if (!hits) return; s.step = 4; s.log.push("Cambio de dirección."); await patch(m, s); for (const h of hits) await postCollision(doc, h, { control: true }); },
  remolque: async (m, s) => { const tr = V.trailerOf(docOf(s.t)); if (!tr) return; const cab = docOf(s.t), cs = V.sizeOf(cab), ts = V.sizeOf(tr), others = V.obstacles(cab), p0 = V.poseOf(cab);
    const r = await V.pickPose({ start: { ...V.poseOf(tr) }, fixed: true, hint: "Gira el remolque sin soltarlo de la cabina.", draw: p => [{ poly: G.box(G.attachTrailer(p0, cs.l, ts.l, p.a), ts.l, ts.w), color: "#f2b705", alpha: .45 }], valid: p => Math.abs(G.norm(p.a - p0.a)) <= 100 }); if (!r) return;
    const q = G.attachTrailer(p0, cs.l, ts.l, r.a); await V.placeToken(tr, q); s.jack = true; s.log.push("Giro del remolque."); await patch(m, s); const b = G.box(q, ts.l, ts.w); for (const o of others) if (!o.touch && G.overlap(b, o.poly)) await postCollision(cab, o.id, { control: true }); },
  tijera: async (m, s) => { const doc = docOf(s.t); if (!doc) return; const hits = await V.pivotTool(doc, { hint: "Encara todo el conjunto." }); if (!hits) return; s.crunch = true; s.log.push("El conjunto gira."); await patch(m, s); for (const h of hits) await postCollision(doc, h, { control: true }); await postAttack({ attacker: null, target: doc, label: "Crujido", groups: [{ name: "Efecto tijera", n: 4 }], noEvade: true, ic: "broken-shield" }); }
};
async function doFlip(m, s, doc) {
  const a = doc.actor;
  if (a.has("motor-nuclear")) { s.log.push("El motor nuclear revienta."); s.step = 9; await patch(m, s); return startWreck(doc, { auto: true, weight: 3 }); }   // p. 84
  if (s.rig) return;
  let id = "media", mirror = false, reverse = false, from = null;
  if (a.has("cohetes-propulsores")) id = await choose("Cohetes propulsores", [{ value: "media", label: "Recta Media" }, { value: "larga", label: "Recta Larga" }, { value: "suave", label: "Suave" }, { value: "viraje", label: "Viraje" }]) ?? id;
  if (!["media", "larga"].includes(id)) mirror = await choose("¿Hacia qué lado?", [{ value: false, label: "Uno" }, { value: true, label: "El otro" }]) ?? false;
  if (a.has("barrena")) { const side = await choose("Barrena", [{ value: 0, label: "De frente" }, { value: 90, label: "Lateral derecho" }, { value: -90, label: "Lateral izquierdo" }, { value: 180, label: "Hacia atrás" }]) ?? 0; if (side) from = side; }
  const pose = V.poseOf(doc), sz = V.sizeOf(doc);
  if (from) { // la plantilla sale de otro borde; el vehículo conserva su encaramiento
    const dir = pose.a + from, half = Math.abs(from) === 90 ? sz.w / 2 : sz.l / 2, q = G.move([pose.x, pose.y], dir, half * 2 + G.TEMPLATES[id].end[0]), box = G.box({ x: q[0], y: q[1], a: pose.a }, sz.l, sz.w), obs = V.obstacles(doc);
    await V.placeToken(doc, { x: q[0], y: q[1], a: pose.a }); for (const o of obs) if (G.overlap(box, o.poly)) await postCollision(doc, o.id, { control: true });
  } else { const r = await forcedMove(doc, id, { mirror, reverse, ignore: true, control: true }); if (r.hits.length) s.log.push("Choca al volcar: resuelve la colisión antes de seguir."); }
  if (a.has("jaula-de-seguridad")) s.log.push("La jaula de seguridad absorbe los 2 impactos."); else s.log.push("Pierde 2 PC (sin evasión).");
  await patch(m, s); if (!a.has("jaula-de-seguridad")) await damage(doc, 2);
}
registerCard("control", { actions: controlActions, render: s => {
  const a = docOf(s.t)?.actor, left = leftOf(a?.team), who = left?.uuid ?? "", w = a?.uuid; let b = "";
  if (s.step === 1) b = btn("vuelco", "Tirada de vuelco", { who: w, ic: "rolling-dices" });
  else if (s.step === 2) { if (s.rig && s.flip && !s.crunch) b = (s.jack ? "" : btn("remolque", "Girar el remolque", { who, ic: "caravan" })) + btn("tijera", "Pivotar y crujido", { who, ic: "clockwise-rotation" }); else b = btn("reinicio", "Reinicio", { who: w, ic: "gear-stick" }); }
  else if (s.step === 3) b = btn("pivota", `Cambio de dirección${left ? ` (${left.name})` : ""}`, { who, ic: "clockwise-rotation" });
  return shell(`${a?.name ?? "Vehículo"} pierde el control`, `<ol class="gsteps">${s.log.map(x => `<li>${x}</li>`).join("")}</ol>${b}`, { ic: "tire-tracks", color: a?.team?.system.color, sub: `${s.haz} marcadores de peligro (p. 34)` });
} });
/** Paso de pérdida de control: comprueba todos los vehículos, primero el activo (p. 34). */
export async function controlStep(activeDoc) {
  const all = V.vehicleTokens(), list = [activeDoc, ...all.filter(t => t.id !== activeDoc?.id)].filter(t => t?.actor?.alive && t.actor.system.hull.value > 0 && t.actor.system.hazards.value >= t.actor.controlLimit);
  for (const t of list) {
    const a = t.actor; if (a.system.traits.includes("sonda")) { await damage(t, 1); continue; }   // p. 79
    await startWipeout(t);
    if (a.has("manipular-audiencia")) await addVotes(a.team, 1, "Manipular a la audiencia");
    for (const o of teams()) if (o.system.bandit === a.id && o.sponsorHas("justicia-acerada")) await addVotes(o, 2, `Justicia acerada: ${a.name} pierde el control`);
    for (const x of all) if (x.id !== t.id && x.actor.has("regodearse") && x.actor.system.hazards.value && V.tokenGap(x, t) <= G.RANGE_MM.corto) { await addHazards(x.actor, -x.actor.system.hazards.value, { why: "Regodearse" }); }
  }
  return list.length;
}

/* ───── Fin del paso de movimiento: terreno, descargas y torretas ───── */
export async function terrain(doc, { zone, slidePoly, final }) {
  const a = doc.actor, { w, l } = V.sizeOf(doc), box = G.box(final, l, w), shapes = [zone, slidePoly, box].filter(Boolean), log = []; let hz = 0;
  const S = V.surfaces().sort((x, y) => (y.sort ?? 0) - (x.sort ?? 0)), hit = s => shapes.some(p => G.overlap(p, s.poly));
  const immune = a.has("todoterreno") || a.has("orugas"), seen = new Set();
  for (const s of S) {
    if (a.flying && !s.def.noFly) continue; if (!hit(s)) continue;
    if (s.kind === "pavimento" || s.def.gate || s.kind === "rampa") continue;
    if (s.def.hazard && !(immune && s.kind !== "toxica")) { const k = s.def.dice || s.def.icon ? s.id : s.kind; if (!seen.has(k)) { seen.add(k); hz += s.def.hazard; log.push(`${s.def.name}: +${s.def.hazard}`); } }
    if (s.kind === "humo") { hz++; log.push("Humo: +1"); }
    if (s.def.glue && !a.system.glued) { await setGear(a, a.system.gear.value - 2); await upActor(a, { "system.glued": true }); log.push("Pegamento: -2 marchas"); }
    if (s.def.dice) await postAttack({ attacker: null, target: doc, label: s.def.name, groups: [{ name: s.def.name, n: s.def.dice, onda: s.def.onda, fire: s.def.fire }], ic: s.def.icon });
    if (s.def.once) { await asGM("removeDrawing", { uuid: s.uuid }); const t = game.actors.get(s.flags.teamId); if (t?.sponsorHas("esto-si-es-espectaculo")) await addVotes(t, 1, "¡Esto sí que es espectáculo!"); }
  }
  const road = S.filter(s => s.kind === "pavimento").map(s => s.poly);
  if (road.length && !a.flying && shapes.every(p => p.every(q => road.some(r => G.inside(q, r)))) && a.system.hazards.value + hz > 0) { hz--; log.push("Pavimento: -1"); }   // p. 86
  for (const t of V.vehicleTokens()) if (t.id !== doc.id && V.enemyOf(t.actor, a) && t.actor.has("lunatico-aterrador") && V.tokenGap(t, doc) <= G.RANGE_MM.corto) { hz++; log.push(`Lunático aterrador (${t.name}): +1`); }
  if (hz) await addHazards(a, hz);
  const ramp = S.find(s => s.kind === "rampa" && hit(s)); if (ramp && !a.flying) log.push("Rampa: si la plantilla sale por otro borde que no sea el de entrada, usa <b>Salto</b> en la ficha.");
  return log;
}
export async function turrets(doc, mode) {
  const a = doc.actor, box = V.boxOf(doc), key = (race().round ?? 0) * 10 + (race().phase ?? 0);
  if (a.system.ghost) return;
  for (const t of canvas.scene.tokens.filter(t => t.actor?.type === "prop" && t.actor.system.turret.dice && t.actor.system.turret.mode === mode)) {
    const s = t.actor.system; if (mode === "enemigos" && s.teamId && s.teamId === a.system.teamId) continue; if (mode === "primero" && race().round && s.fired === key) continue;
    if (G.gap(V.boxOf(t), box) > G.RANGE_MM[s.turret.range]) continue;
    if (mode === "primero") await upActor(t.actor, { "system.fired": key });
    await postAttack({ attacker: t, target: doc, label: t.name, groups: [{ name: t.name, n: s.turret.dice }], ic: "walking-turret" });
  }
}
/** Salto o voltereta desde una rampa (p. 87). */
export async function jump(doc) {
  const a = doc.actor, [r] = await d6(1), ok = r <= a.system.gear.value, id = ok ? (a.system.gear.value >= 5 ? "larga" : "media") : "corta";
  await notice(ok ? `¡${a.name} salta!` : `${a.name} da una voltereta`, `${die(r, ok ? "save" : "miss")} con marcha ${GEARS[a.system.gear.value]}.`, { ic: ok ? "arrow-up" : "broken-shield", color: a.team?.system.color });
  const pose = V.poseOf(doc), { w, l } = V.sizeOf(doc), v = G.variant(id), steps = G.path(pose, l, v), obs = V.obstacles(doc);
  let k = steps.length - 1; while (k > 0 && obs.some(o => G.overlap(G.box(steps[k], l, w), o.poly))) k--;
  await applyPath(doc, { final: steps[k], path: steps.slice(0, k + 1) });
  if (k < steps.length - 1) for (const o of obs) if (G.gap(G.box(steps[k], l, w), o.poly) <= 6 && !o.touch) await postCollision(doc, o.id);
  if (ok) { await addHazards(a, 2); await addVotes(a.team, 1, "Salto espectacular"); } else { await postAttack({ attacker: null, target: doc, label: "Voltereta", groups: [{ name: "Voltereta", n: 4 }], ic: "broken-shield" }); await addHazards(a, 6); }
}
/** Cruce de metas volantes en orden y dirección (p. 127). */
export async function gates(doc, path) {
  const a = doc.actor, G0 = V.surfaces().filter(s => s.def.gate), { w, l } = V.sizeOf(doc); if (!G0.length) return;
  let n = a.system.gates;
  for (let i = 1; i < path.length; i++) {
    const g = G0.find(g => g.flags.gate === n + 1); if (!g) break;
    const { a: A, b: B, dir } = g.flags, A1 = [A[0], A[1]], B1 = [B[0], B[1]], p = [path[i - 1].x, path[i - 1].y], q = path[i], nose = G.box(q, l, w);
    const crosses = G.segHit(p, [q.x, q.y], A1, B1) || nose.some((c, j) => G.segHit(c, nose[(j + 1) % 4], A1, B1));
    const heading = G.angleTo(p, [q.x, q.y]); if (crosses && Math.abs(G.norm(heading - dir)) < 90) n++;
  }
  if (n === a.system.gates) return;
  const first = !game.actors.some(x => x.type === "vehicle" && x.id !== a.id && x.system.gates >= n); await upActor(a, { "system.gates": n });
  const last = Math.max(...G0.map(g => g.flags.gate)), win = n >= last && !a.flying;
  await notice(win ? `¡${a.name} cruza la línea de meta!` : `${a.name} cruza la meta volante ${n}`, win ? `Victoria de <b>${esc(a.team?.name ?? a.name)}</b>. Bandera a cuadros.` : a.has("tiempo-extra") ? "¡Tiempo extra!: puede quitarse todo el peligro que quiera." : "", { ic: "checkered-flag", color: a.team?.system.color });
  if (win) return;
  if (a.has("tiempo-extra")) await addHazards(a, -a.system.hazards.value, { why: "¡Tiempo extra!" });
  if (first && setting("votes")) for (const t of teams().filter(t => t.id !== a.system.teamId)) {   // p. 128
    const best = Math.max(0, ...t.vehicles.filter(v => v.alive).map(v => v.system.gates)), behind = Math.max(0, n - best), [r] = await d6(1); if (r + behind >= 6) await addVotes(t, 1, `Mecánica de igualación: ${r} + ${behind}`); }
  if (race().pole === a.system.teamId && race().scenario === "carrera-mortal") await notice("Cambio de pole", `${esc(a.team.name)} debe entregar la pole a otra escudería.`, { ic: "flag-objective", color: a.team.system.color });
}
registerCard("sirena", { render: s => shell("¡Sirena!", s.done ? `<p>${s.done}</p>` : `<p>${esc(s.by)} acosa a <b>${esc(docOf(s.t)?.name)}</b>. Elige:</p>${btn("slow", "Bajar una marcha", { who: docOf(s.t)?.actor?.uuid, ic: "gear-stick" })}${btn("haz", "+2 marcadores de peligro", { who: docOf(s.t)?.actor?.uuid, ic: "hazard-sign" })}`, { ic: "siren", sub: "La Patrulla de la Autopista (p. 100)" }),
  actions: { slow: async (m, s) => { const a = docOf(s.t).actor; s.done = "Baja una marcha."; await patch(m, s); await setGear(a, a.system.gear.value - 1); }, haz: async (m, s) => { s.done = "+2 marcadores de peligro."; await patch(m, s); await addHazards(docOf(s.t).actor, 2, { why: "Sirena" }); } } });
