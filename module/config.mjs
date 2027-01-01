import * as C from "./data/catalog.mjs";
import { registraDatos, D } from "./i18n.mjs";
export const ID = "gaslands";
export const ROOT = `systems/${ID}`;
export const icon = (n) => `${ROOT}/icons/${n}.svg`;
export const token = (n) => `${ROOT}/assets/tokens/${n}.webp`;
export const portrait = (n) => `${ROOT}/assets/retratos/${n}.webp`;
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const setting = (k) => game.settings.get(ID, k);
export const GEARS = ["", "1ª", "2ª", "3ª", "4ª", "5ª", "6ª"];
export const by = (list, slug) => list.find((x) => x.slug === slug);
export const VEHICLE = (s) => by(C.VEHICLES, s),
  WEAPON = (s) => by(C.WEAPONS, s),
  UPGRADE = (s) => by(C.UPGRADES, s),
  PERK = (s) => by(C.PERKS, s),
  SPONSOR = (s) => by(C.SPONSORS, s);
export const TEAM_COLORS = ["#c4261d", "#2c6fa8", "#e0a30f", "#4f8f3a", "#8a4bb0", "#d9622b", "#2e9c95", "#c43d7d"];

/** Convierte una entrada del catálogo en datos de Item para Foundry. */
export function itemData(type, e, extra = {}) {
  const base = { slug: e.slug, desc: e.desc ?? "", page: e.page ?? 0, cost: e.cost ?? 0 };
  let img, system;
  if (type === "weapon") {
    img = icon(e.img);
    const facing =
      extra.facing ?? e.facings?.[0] ?? (e.kind === "personal" ? "tripulacion" : e.kind === "descarga" ? "trasero" : "frontal");
    system = {
      ...base,
      kind: e.kind,
      range: e.range,
      dice: e.dice,
      traits: [...e.traits],
      slots: e.slots,
      noDamage: e.noDamage,
      area: !!e.area,
      blast: e.blast ?? "",
      deploy: e.deploy ?? "",
      restricted: !!e.restricted,
      facing,
      ammo: { value: e.ammo, max: e.ammo },
    };
  } else if (type === "upgrade") {
    img = icon(e.img);
    system = {
      ...base,
      category: e.category,
      slots: e.slots,
      facing: extra.facing ?? (e.facing ? "frontal" : ""),
      ammo: { value: e.ammo, max: e.ammo },
      mods: { hull: 0, handling: 0, gear: 0, crew: 0, ...(e.mods ?? {}) },
      restricted: !!e.restricted,
    };
  } else if (type === "perk") {
    img = icon(C.PERK_CLASSES[e.cls][1]);
    system = { ...base, cls: e.cls, mods: { hull: 0, handling: 0, gear: 0, crew: 0, ...(e.mods ?? {}) } };
  } else if (type === "injury") {
    img = icon("bandaged");
    system = { ...base, cost: 0, dents: e.dents };
  } else if (type === "sponsor") {
    img = icon(e.img);
    system = { ...base, cost: 0, desc: e.rules.map(([, n, t]) => `${n}: ${t}`).join("\n"), color: e.color };
  }
  const { facing: _f, ...sys } = extra;
  return { name: e.name, type, img, system: { ...system, ...sys } };
}
/** Datos de Actor para una categoría de vehículo. */
export function vehicleData(v, extra = {}) {
  return {
    name: extra.name ?? v.name,
    type: "vehicle",
    img: portrait(v.slug),
    prototypeToken: { texture: { src: token(v.slug) } },
    items: [itemData("weapon", WEAPON("arma-corta"))],
    system: {
      category: v.slug,
      weight: v.weight,
      base: { hull: v.hull, handling: v.handling, gear: v.gear, crew: v.crew, slots: v.slots },
      cost: v.cost,
      traits: [...v.traits],
      size: { ...v.size },
      hull: { value: v.hull },
      page: v.page,
      ...(extra.system ?? {}),
    },
  };
}
/** Piezas de escenografía y marcadores (pp. 87, 124-152). [nombre, imagen, w, l, sistema] */
export const PROPS = {
  roca: ["Roca", "roca", 40, 40, { weight: 3, high: false }],
  caseta: ["Choza de hojalata", "caseta", 80, 60, { weight: 3, high: true }],
  escombros: ["Escombros", "escombros", 120, 80, { weight: 3, high: false }],
  muro: ["Muro", "muro", 80, 20, { weight: 3, high: true }],
  bidones: ["Bidones de aceite", "bidones", 30, 30, { weight: 2, destructible: true }],
  cajas: ["Cajas", "cajas", 40, 40, { weight: 2, destructible: true }],
  barrera: ["Barrera de protección", "barrera", 95, 20, { weight: 2 }],
  quitamiedos: ["Quitamiedos", "quitamiedos", 95, 15, { weight: 2 }],
  puesto: ["Puesto de fruta", "puesto", 30, 30, { weight: 1, destructible: true }],
  cristalera: ["Trabajadores con una cristalera", "cristalera", 40, 20, { weight: 1, destructible: true }],
  volatil: ["Bidones volátiles", "volatil", 30, 30, { weight: 2, destructible: true, volatile: true }],
  bombonas: ["Bombonas de gas", "bombonas", 30, 30, { weight: 2, destructible: true, volatile: true }],
  municion: ["Cajas de munición", "municion", 30, 20, { weight: 2, destructible: true, volatile: true }],
  meta: ["Poste de meta volante", "meta", 30, 30, { weight: 2 }],
  torreta: [
    "Torreta de la arena",
    "torreta",
    30,
    30,
    { weight: 2, destructible: true, hull: { value: 4, max: 4 }, turret: { dice: 2, range: "medio", mode: "primero" }, page: 130 },
  ],
  lanzacohetes: [
    "Torreta lanzacohetes",
    "lanzacohetes",
    30,
    30,
    {
      weight: 2,
      destructible: true,
      hull: { value: 7, max: 7 },
      evadeGear: 6,
      turret: { dice: 6, range: "largo", mode: "control" },
      explodes: true,
      page: 146,
    },
  ],
  centinela: [
    "Torreta centinela",
    "centinela",
    20,
    20,
    { weight: 1, destructible: true, hull: { value: 2, max: 2 }, turret: { dice: 2, range: "medio", mode: "enemigos" }, page: 80 },
  ],
  bandera: ["Bandera", "bandera", 20, 20, { weight: 1, destructible: true, pickup: true }],
  contenedor: ["Contenedor", "contenedor", 20, 20, { solid: false, pickup: true }],
  zombi: ["Zombi", "zombi", 10, 10, { solid: false, pickup: true }],
  reciclaje: ["Marcador de reciclaje", "reciclaje", 10, 10, { solid: false, pickup: true }],
  reaparicion: ["Punto de reaparición", "reaparicion", 20, 20, { solid: false }],
};
export const propData = (k) => {
  const [name, img, w, l, s] = PROPS[k];
  return { name, type: "prop", img: token(img), system: { kind: k, solid: true, ...s, size: { w, l } } };
};
/** Protagonistas de los eventos especiales (pp. 144 y 152). */
const RAMS = () => ["frontal", "trasero", "lateral"].map((facing) => itemData("upgrade", UPGRADE("ariete"), { facing })),
  special = (name, img, items, system) => ({
    name,
    type: "vehicle",
    img: portrait(img),
    prototypeToken: { texture: { src: token(img) } },
    items,
    system: { category: img, weight: 3, cost: 0, ...system },
  });
export const SPECIALS = {
  criatura: special(
    D("gaslands.Datos._.CriaturaRadiactivaGigante", "Criatura radiactiva gigante"),
    "criatura",
    [itemData("weapon", WEAPON("lanzallamas"), { facing: "torreta" }), ...RAMS()],
    {
      page: 144,
      base: { hull: 20, handling: 0, gear: 6, crew: 1, slots: 0 },
      hull: { value: 20 },
      size: { w: 60, l: 80 },
      traits: ["criatura", "sin-peligro", "municion-infinita"],
      notes: "<p>Su marcha es siempre la de la fase en curso. Evade como en 3ª y siempre embiste.</p>",
    },
  ),
  camionsaurio: special(
    "Camionsaurio",
    "camionsaurio",
    [
      ...["lanzallamas", "canon-125", "arpon"].map((s) => itemData("weapon", WEAPON(s), { facing: "torreta" })),
      itemData("weapon", WEAPON("bola-de-demolicion")),
      ...RAMS(),
      itemData("perk", PERK("tractor-asesino")),
      itemData("perk", PERK("peloton-de-abordaje")),
    ],
    {
      page: 152,
      base: { hull: 1, handling: 2, gear: 6, crew: 4, slots: 0 },
      hull: { value: 1 },
      size: { w: 50, l: 100 },
      traits: ["pivotar", "pasar-por-encima", "invulnerable", "sin-peligro", "municion-infinita"],
      notes: "<p>PC infinitos. Se activa por 3 votos en la marcha de la fase en curso.</p>",
    },
  ),
};
/** Superficies dibujables (p. 86) y plantillas de descarga (p. 78). */
/** Piezas que van en el arcén: se pegan solas a la carretera. */
export const RAILS = ["quitamiedos", "barrera"];
/** Firmes de las carreteras: ancho en mm (el normal deja los postes de una meta justo en el borde) y si llevan rayas y pianos. */
export const ROADS = {
  asfalto: { name: "Asfalto", w: 205, paint: true },
  autopista: { name: "Autopista", w: 560, paint: true },
  tierra: { name: "Tierra", w: 205 },
};
export const SURFACES = {
  accidentada: { name: "Accidentada", color: "#8a5a2b", hazard: 1 },
  traicionera: { name: "Traicionera", color: "#5b2f6e", hazard: 2 },
  pavimento: { name: "Pavimento", color: "#77736c" },
  rampa: { name: "Rampa", color: "#d9a514" },
  abrojos: { name: "Abrojos", color: "#a9a296", hazard: 2, dice: 2, once: true, icon: "caltrops" },
  aceite: { name: "Aceite", color: "#171513", hazard: 2, icon: "barrel-leak" },
  humo: { name: "Humo", color: "#c9c4b8", smoke: true, icon: "fog" },
  minas: { name: "Minas", color: "#c4261d", dice: 4, onda: true, once: true, icon: "land-mine" },
  napalm: { name: "Napalm", color: "#e2571e", dice: 4, fire: true, once: true, icon: "small-fire" },
  pegamento: { name: "Pegamento", color: "#7ab51d", hazard: 2, glue: true, icon: "gooey-impact" },
  toxica: { name: "Nube tóxica", color: "#8fae3a", hazard: 2, smoke: true, noFly: true },
  meta: { name: "Meta volante", color: "#f2b705", gate: true },
};
export { C as CATALOG };

registraDatos({ PROPS, SPECIALS, ROADS, SURFACES });
