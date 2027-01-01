/** Reglas puras de Gaslands: Repostado. Sin dependencias de Foundry. Las páginas remiten al manual. */
import { TEMPLATES, MOVES } from "./data/templates.mjs";
import { WRECK_TABLE } from "./data/catalog.mjs";
import { t as tr } from "./i18n.mjs";

/** Legalidad de una plantilla: null si no se puede usar; si no "t" (trivial), "n" (normal) o "p" (peligrosa). pp. 18, 22, 38-40 */
export function legality(id, gear, { has = () => false, crew = 1, reverse = false } = {}) {
  const t = TEMPLATES[id],
    g = reverse ? 1 : gear;
  if (has("sobrepasar-limite")) {
    if (t.straight) return null;
    if (id === "viraje") return "t";
  } // p. 93
  let k = id === "larga" && (has("pisar-a-fondo") || has("motor-nuclear") || has("alma-que-lleva-el-diablo")) ? "n" : (t.gears[g] ?? null); // pp. 71, 84, 114
  if (!k && !reverse && has("trucos-de-conduccion")) {
    const o = [t.gears[g + 1], t.gears[g - 1]].filter(Boolean);
    if (o.length) k = o.includes("t") ? "t" : o.includes("n") ? "n" : "p";
  } // p. 110
  if (crew <= 0) return k === "p" ? "p" : hasHazard(gear, has) ? null : k; // p. 82
  return k;
}
/** ¿Existe alguna plantilla peligrosa en esta marcha? En 1ª y 2ª no la hay, así que Sin tripulación permite las demás. */
const hasHazard = (gear) => MOVES.some((m) => TEMPLATES[m].gears[gear] === "p");

/** Marcador de peligro que da la plantilla elegida (antes de tirar dados). pp. 38, 118 */
export function templateHazard(id, kind, has) {
  let n = kind === "p" && !has("volante-sensible") ? 1 : 0;
  if (has("articulado") && !TEMPLATES[id].straight && !has("voy-tan-recto")) n++;
  return n;
}
export const SKID = { 1: "peligro", 2: "trompo", 3: "patinazo", 4: "cambio", 5: "cambio", 6: "cambio" }; // p. 12
export const controlLimit = (has) => (has("temblores") ? 5 : has("coraje-liquido") ? 8 : 6); // pp. 34, 93, 163

/**
 * Aplica los cambios gastados y devuelve el estado tras los dados (p. 21-23).
 * dice: [{ face, cancelled }]; spends: [{ use: "up"|"down"|"hazard"|"none"|{cancel: i} }]
 */
export function spendShift(state, use, has) {
  const s = { ...state };
  if (use === "up") {
    if (s.gear >= s.max) return null;
    s.gear++;
    s.hazards++;
    s.shifted = (s.shifted ?? 0) + 1;
    s.ups = (s.ups ?? 0) + 1;
  } else if (use === "down") {
    if (s.gear <= 1 || has("impulso-suicida")) return null;
    s.gear--;
    s.shifted = (s.shifted ?? 0) + 1;
    s.downs = (s.downs ?? 0) + 1;
    s.hazards = has("autocontrol") ? Math.max(0, s.hazards - 1) : s.hazards + 1;
  } else if (use === "hazard") {
    if (s.hazards <= 0 || s.stare) return null;
    s.hazards--;
  }
  return s;
}
/** Peligro por resultados sin cancelar. Ronroneo: como mucho uno por tipo. */
export function diceHazards(faces, has) {
  const bad = faces.filter((f) => f !== "cambio");
  return has("ronroneo") ? new Set(bad).size : bad.length;
}
/** Impactos de una tirada de ataque: 4+ impacta (5+ con cobertura); el 6 natural vale doble. pp. 33, 42 */
export function countHits(rolls, { bonus = 0, crit = 2 } = {}) {
  return rolls.reduce((n, d) => n + (d === 6 ? crit : d + bonus >= 4 ? 1 : 0), 0);
}
export function countEvades(rolls, bonus = 0) {
  return rolls.filter((d) => d !== 1 && d + bonus >= 6).length;
}

/** Reparte las evasiones: primero lo que no dispara reglas especiales (p. 42). groups: [{hits, special}] */
export function cancelHits(groups, evades) {
  const g = groups.map((x) => ({ ...x, unsaved: x.hits }));
  for (const special of [false, true])
    for (const x of g)
      if (!!x.special === special) {
        const c = Math.min(evades, x.unsaved);
        x.unsaved -= c;
        evades -= c;
      }
  return g;
}
export const EXPLOSION = { 1: 2, 2: 4, 3: 6 }; // p. 44
export const effWeight = (v) => Math.max(1, Math.min(3, v.weight + (v.weightMod ?? 0)));

/** Dados de embestida. a embiste a b. orientation: frontal | lateral | trasera. pp. 55-56 */
export function smashDice(a, b, orientation, { control = false } = {}) {
  let n = orientation === "frontal" ? a.gear + b.gear : orientation === "lateral" ? a.gear : Math.abs(a.gear - b.gear);
  const parts = [[tr("gaslands.UI.ColisionOrientation", { orientation }), n]],
    add = (t, k) => {
      if (k) {
        parts.push([t, k]);
        n += k;
      }
    };
  const d = effWeight(a) - effWeight(b),
    mul = a.has?.("mas-grande-que-tu") || b.has?.("mas-grande-que-tu") ? 2 : 1;
  add("Diferencia de peso", (d > 0 ? d * 2 : d) * mul);
  if (a.ram) add("Ariete", 2);
  if (a.explosiveRam) add("Ariete explosivo", 6);
  if (a.has?.("martillo-de-guerra")) add("Martillo de guerra", a.hazards ?? 0);
  if (control && a.has?.("exaltado")) add("Exaltado", 2);
  if (a.has?.("guardabarros")) add("Guardabarros", -2);
  if (b.has?.("guardabarros")) add("Guardabarros del rival", -2);
  if (a.has?.("de-perdidos-al-rio") && a.overLimit) add("De perdidos al río (×2)", Math.max(0, n));
  return { dice: Math.max(0, n), parts };
}
/** Orientación de una colisión según el borde de contacto de cada parte (p. 52). */
export const orientation = (a, b) =>
  a === "trasero" || b === "trasero" ? "trasera" : a === "lateral" || b === "lateral" ? "lateral" : "frontal";

/** Coste y validación de un vehículo. sponsor: slug o "" (sin patrocinador). */
export function vehicleCost(v) {
  const { items, sponsorRules: has } = v;
  let base = v.cost,
    slots = 0,
    extra = 0,
    total = 0;
  const lines = [];
  if (items.some((i) => i.slug === "vehiculo-carcelario")) base = Math.max(5, base - 4); // p. 91
  total += base;
  lines.push([tr("gaslands.UI.Vehiculo"), base]);
  let freeTurret = v.has("torreta") ? 1 : 0;
  const weapons = items.filter((i) => i.type === "weapon"),
    turretCosts = weapons.filter((i) => i.facing === "torreta" && i.kind === "vehiculo" && !i.fixed360).sort((a, b) => b.cost - a.cost);
  const free = new Set(turretCosts.slice(0, freeTurret));
  for (const i of items) {
    if (i.gift || i.slug === "vehiculo-carcelario") continue;
    let c = i.cost,
      s = i.slots;
    if (i.type === "weapon") {
      if (i.facing === "torreta" && i.kind === "vehiculo" && !i.fixed360 && !free.has(i)) c *= 3;
      if (i.kind === "descarga" && v.has("bombas-fuera")) s = 0;
    } // pp. 70, 85
    if (i.slug === "nitro" && has("adicto-n2o")) c = c / 2; // p. 95
    if (i.slug === "tripulante-adicional" && has("camarotes")) c = c / 2; // p. 101
    if (i.slug === "ariete" && has("pinchos")) s = 0; // p. 102
    total += c;
    if (s < 0) extra -= s;
    else slots += s;
    lines.push([i.name, c, s]);
  }
  return { total, slots, extraSlots: extra, base, lines };
}
/** Avisos de construcción: qué incumple el vehículo según el manual. */
export function vehicleIssues(v) {
  const { items, sponsorRules: has, sponsor, perkClasses } = v,
    out = [],
    n = (s) => items.filter((i) => i.slug === s).length;
  if (v.slotsUsed > v.slotsMax) out.push(tr("gaslands.UI.OcupaSlotsusedCasillasYSoloTiene", { slotsUsed: v.slotsUsed, slotsMax: v.slotsMax }));
  if (sponsor) {
    if (v.has("restringido") && !has("equipamiento-militar"))
      out.push(tr("gaslands.UI.CategorynameVehiculoRestringidoParaEsteP", { categoryName: v.categoryName }));
    if (has("poderio") && v.weight === 1) out.push(tr("gaslands.UI.RutherfordNoPermiteVehiculosLigerosP"));
    if (has("elegancia") && v.baseHandling <= 2) out.push(tr("gaslands.UI.MiyazakiNoPermiteVehiculosConManiobra"));
    if (has("besa-mi-asfalto") && v.category === "girocoptero") out.push(tr("gaslands.UI.IdrisNoPermiteGirocopterosP95"));
  }
  const seen = {};
  for (const i of items) {
    if (i.gift) continue;
    const key = i.slug + (i.facingUp && i.max !== 1 ? i.facing : ""); // el explosivo es uno por vehículo (p. 83)
    seen[key] = (seen[key] ?? 0) + 1;
    if (i.type === "perk") {
      if (seen[key] === 2) out.push(tr("gaslands.UI.NameCadaVentajaSoloSeCompra", { name: i.name }));
      if (sponsor && !perkClasses.includes(i.cls)) out.push(tr("gaslands.UI.NameSuPatrocinadorNoDaAcceso", { name: i.name }));
      if (i.maxWeight && v.weight > i.maxWeight) out.push(tr("gaslands.UI.NameSoloVehiculosLigerosOMedios", { name: i.name }));
      if (i.minHandling && v.handling < i.minHandling) out.push(tr("gaslands.UI.NameRequiereManiobraMinhandling", { name: i.name, minHandling: i.minHandling }));
    }
    if (i.type === "upgrade") {
      if (i.category === "mejora" && i.max === 1 && seen[key] === 2) out.push(tr("gaslands.UI.NameSoloUnaVezPorVehiculo", { name: i.name }));
      if (i.slug === "ariete" && seen[key] === 2) out.push(tr("gaslands.UI.SoloUnArietePorEncaramientoP"));
      if (i.minWeight && v.weight < i.minWeight) out.push(tr("gaslands.UI.NameElVehiculoEsDemasiadoLigero", { name: i.name }));
      if (i.onlyWeight && v.weight !== i.onlyWeight) out.push(tr("gaslands.UI.NameSoloVehiculosDePesoMedio", { name: i.name }));
      if (i.forbid?.includes(v.category)) out.push(tr("gaslands.UI.NameNoSePuedeMontarEn", { name: i.name, categoryName: v.categoryName }));
      if (i.sponsor && sponsor !== i.sponsor) out.push(tr("gaslands.UI.NameExclusivaDeOtroPatrocinador", { name: i.name }));
    }
    if ((i.restricted || i.electric || i.traits?.includes("electrico")) && !has("locos-del-voltaje"))
      out.push(tr("gaslands.UI.NameSoloParaEscuderiasDeMishkin", { name: i.name }));
    if (i.type === "weapon") {
      if (i.kind === "descarga" && i.facing === "frontal") out.push(tr("gaslands.UI.NameUnArmaDeDescargaNo", { name: i.name }));
      if (i.slug === "ajg" && i.facing !== "frontal") out.push("AJG: solo montaje frontal (p. 73).");
    }
  }
  if (n("tripulante-adicional") > v.baseCrew) out.push(tr("gaslands.UI.TripulanteAdicionalComoMuchoBasecrewVece", { baseCrew: v.baseCrew }));
  if (items.filter((i) => i.category === "remolque").length > 1) out.push(tr("gaslands.UI.SoloUnRemolquePorVehiculoP"));
  if (items.some((i) => i.category === "carga") && !v.has("articulado"))
    out.push(tr("gaslands.UI.UnaCargaNecesitaRemolqueOCamion"));
  if (items.filter((i) => i.category === "carga").length > 1) out.push(tr("gaslands.UI.SoloUnaCargaPorRemolqueP"));
  return [...new Set(out)];
}
/** Avisos de la escudería completa. vehicles: [{category, weight, has}] */
export function teamIssues(sponsor, vehicles, cost, limit) {
  const out = [];
  if (limit && cost > limit) out.push(tr("gaslands.UI.GastaCostBidonesYElLimite", { cost, limit }));
  if (sponsor === "rutherford")
    for (const [k, n] of [
      ["tanque", "tanque"],
      ["helicoptero", tr("gaslands.UI.Helicoptero")],
    ])
      if (vehicles.filter((v) => v.category === k).length > 1) out.push(tr("gaslands.UI.RutherfordSoloPermiteUnNP", { n }));
  if (sponsor === "rusty" && vehicles.length && !vehicles.some((v) => v.category === "camion-de-guerra" || (v.weight > 1 && v.trailer)))
    out.push(tr("gaslands.UI.RustyExigeUnVehiculoMedioO"));
  return out;
}
/** Tabla de vehículos siniestrados (p. 162): ligeros +1, pesados -1. */
export function wreckResult(d6, dents, weight, legend = false) {
  const total = legend ? 1 : Math.max(0, d6 + dents + (weight === 1 ? 1 : weight === 3 ? -1 : 0));
  const row = WRECK_TABLE.find(([a, b]) => total >= a && total <= b);
  return { total, name: row[2], text: row[3], ...row[4] };
}
/** Votos de desventaja (p. 159). */
export const handicapVotes = (diff) => (diff <= 10 ? 0 : Math.min(5, Math.ceil((diff - 10) / 5)));

/* ───── Carrera: orden de activación (pp. 19-20) ───── */
/** state: { phase, order: [teamId], pole, turn, activated: [vehicleId] }; vehicles: [{id, team, gear, active}] */
export const eligible = (state, vehicles, team) =>
  vehicles.filter((v) => v.team === team && v.active && v.gear >= state.phase && !state.activated.includes(v.id));
export function nextTurn(state, vehicles, from = state.turn, { canSpend = () => false } = {}) {
  const n = state.order.length,
    i = state.order.indexOf(from);
  for (let k = 1; k <= n; k++) {
    const t = state.order[(i + k + n) % n];
    if (state.passed?.includes(t) && !eligible(state, vehicles, t).length) continue;
    if (eligible(state, vehicles, t).length || canSpend(t)) return t;
  }
  return null;
}
export const clockwise = (order, id) => order[(order.indexOf(id) + 1) % order.length];

/** Reparte por turnos: el primero de cada escudería, luego el segundo… en el orden dado. */
export function arrange(order, cars) {
  const out = [],
    crews = order.map((id) => cars.filter((c) => c.team === id));
  for (let i = 0; crews.some((c) => c[i]); i++) for (const c of crews) if (c[i]) out.push(c[i]);
  return out;
}
