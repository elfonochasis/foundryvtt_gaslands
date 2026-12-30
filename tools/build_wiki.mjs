/**
 * Genera wiki/index.html con los datos del sistema y los textos de tools/wiki/guia.mjs.
 *   node tools/build_wiki.mjs                 la escribe en wiki/ (usa ../assets, ../icons y ../fonts)
 *   node tools/build_wiki.mjs --salida <dir>  copia suelta con sus imágenes, para publicarla donde sea
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as C from "../module/data/catalog.mjs";
import { SCENARIOS, RANDOM } from "../module/data/scenarios.mjs";
import { TEMPLATES, MOVES, SLIDE } from "../module/data/templates.mjs";
import { RANGE_MM } from "../module/geometry.mjs";
import { GUIA, AUTOMATICO, LECTURAS, CORREGIDO } from "./wiki/guia.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(join(ROOT, f), "utf8");
const VERSION = JSON.parse(read("system.json")).version;
// config.mjs necesita Foundry: solo hacen falta tres constantes, que son literales
globalThis.foundry ??= { utils: {} };
const { PROPS, SURFACES } = await import("../module/config.mjs");

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const icon = (n) => `<img class="ico" src="../icons/${n}.svg" alt="" width="34" height="34" loading="lazy">`;
const pag = (n) => (n ? `<span class="pag">${/\D/.test(n) ? "pp." : "p."} ${n}</span>` : "");
const lista = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
/** Entrada revisable y con ancla propia. */
const entry = (id, cat, name, body, { page, cls = "", lead = "", tag = "article", side = "" } = {}) =>
  `<${tag} class="e ${cls}" id="${id}" data-cat="${cat}" data-n="${esc(name)}">${lead}<div class="txt"><h3><a href="#${id}">${esc(name)}</a>${pag(page)}</h3>${body}</div>${side}</${tag}>`;
const dato = (n, t) => `<span class="dato"><b>${n}</b> ${t}</span>`;
const table = (head, rows, cls = "") =>
  `<div class="rueda" tabindex="0"><table class="${cls}"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => (typeof r === "string" ? r : `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`)).join("")}</tbody></table></div>`;
const by = (L, f) => Object.entries(Object.groupBy(L, f));

/* ───── Vehículos ───── */
const MM = 1.3; // píxeles por milímetro: todas las fichas a la misma escala
function vehiculos() {
  const V = C.VEHICLES.toSorted((a, b) => a.weight - b.weight || a.size.l - b.size.l);
  const fila = `<div class="garaje">${V.map((v) => `<a href="#${v.slug}"><img src="../assets/tokens/${v.slug}.webp" alt="" width="${Math.round(v.size.w * MM)}" height="${Math.round(v.size.l * MM)}"><span>${v.name}</span></a>`).join("")}</div>`;
  const rows = V.map(
    (v) =>
      `<tr><th scope="row"><a href="#${v.slug}">${v.name}</a></th>${[C.WEIGHTS[v.weight], v.hull, v.handling, v.gear + "ª", v.crew, v.slots, v.cost].map((x) => `<td>${x}</td>`).join("")}</tr>`,
  );
  const fichas = V.map((v) =>
    entry(
      v.slug,
      "Vehículos",
      v.name,
      `<p class="datos">${peso(v.weight)}${dato(v.hull, "PC")}${dato(v.handling, "Maniobra")}${dato(v.gear + "ª", "marcha máxima")}${dato(v.crew, "Tripulación")}${dato(v.slots, "casillas")}${bidones(v.cost)}${dato(`${v.size.w} × ${v.size.l}`, "mm")}</p>${v.traits.length ? `<ul>${v.traits.map((t) => `<li><b>${C.VEHICLE_TRAITS[t][0]}.</b> ${esc(C.VEHICLE_TRAITS[t][1])}</li>`).join("")}</ul>` : ""}`,
      {
        page: v.page,
        lead: `<img class="retrato" src="../assets/retratos/${v.slug}.webp" alt="" width="240" height="180" loading="lazy">`,
      },
    ),
  ).join("");
  return `<h2 id="garaje">Todos, a la misma escala</h2>${fila}<h2 id="tabla-vehiculos">Tabla de vehículos</h2>${table(["Vehículo", "Peso", "PC", "Maniobra", "Marcha", "Tripulación", "Casillas", "Bidones"], rows, "num")}<h2 id="fichas-vehiculos">Reglas de cada uno</h2><div class="lista">${fichas}</div>`;
}

/* ───── Armas y mejoras ───── */
const KIND = { vehiculo: "Armas de vehículo", personal: "Armas de tripulación", descarga: "Armas de descarga" };
const TOP = RANGE_MM.doble;
const alcance = (w) => {
  const mm = RANGE_MM[w.range];
  return `<div class="alcance">${mm ? `<i style="--v:${((mm / TOP) * 100).toFixed(1)}%"></i>` : ""}<span>${C.RANGES[w.range]}${mm ? ` · ${Math.round(mm / 10)} cm` : ""}</span></div>`;
};
const bidones = (n) => dato(n, n === 1 ? "bidón" : "bidones");
const peso = (n) => `<span class="dato">Peso <b>${C.WEIGHTS[n].toLowerCase()}</b></span>`;
const casillas = (n) => (n < 0 ? dato(`+${-n}`, "casillas") : dato(n, n === 1 ? "casilla" : "casillas"));
function armas() {
  const rasgos = Object.entries(C.TRAITS)
    .map(([k, [n, d]]) => `<dt id="rasgo-${k}">${n}</dt><dd>${esc(d)}</dd>`)
    .join("");
  return (
    by(C.WEAPONS, (w) => w.kind)
      .map(
        ([g, L]) =>
          `<h2 id="armas-${g}">${KIND[g]}</h2><div class="lista">${L.map((w) =>
            entry(
              w.slug,
              "Armas",
              w.name,
              `<p class="datos">${w.dice ? dato(`${w.dice}d6`, "") : ""}${casillas(w.slots)}${bidones(w.cost)}${w.ammo ? dato(w.ammo, "de munición") : ""}${w.traits.map((t) => `<a class="rasgo" href="#rasgo-${t}">${C.TRAITS[t][0]}</a>`).join("")}</p>${w.desc ? `<p>${esc(w.desc)}</p>` : ""}`,
              { page: w.page, lead: icon(w.img), side: alcance(w) },
            ),
          ).join("")}</div>`,
      )
      .join("") + `<h2 id="rasgos">Reglas especiales</h2><dl class="ficha">${rasgos}</dl>`
  );
}
const GRUPO = { mejora: "Mejoras", remolque: "Remolques", carga: "Cargas" };
const mejoras = () =>
  by(C.UPGRADES, (u) => u.category)
    .map(
      ([g, L]) =>
        `<h2 id="grupo-${g}">${GRUPO[g] ?? g}</h2><div class="lista">${L.map((u) =>
          entry(
            u.slug,
            "Mejoras",
            u.name,
            `<p class="datos">${casillas(u.slots)}${bidones(u.cost)}${u.ammo ? dato(u.ammo, "de munición") : ""}</p><p>${esc(u.desc)}</p>`,
            { page: u.page, lead: icon(u.img) },
          ),
        ).join("")}</div>`,
    )
    .join("");

/* ───── Ventajas y patrocinadores ───── */
const quien = (cls) => C.SPONSORS.filter((s) => s.perks.includes(cls)).map((s) => `<a href="#${s.slug}">${s.name}</a>`);
const ventajas = () =>
  Object.entries(C.PERK_CLASSES)
    .map(
      ([c, [n, img]]) =>
        `<section class="clase"><header>${icon(img)}<h2 id="clase-${c}">${n}</h2><p>${quien(c).join(", ") || "Sin patrocinador fijo"}</p></header><div class="lista">${C.PERKS.filter(
          (p) => p.cls === c,
        )
          .map((p) =>
            entry(p.slug, "Ventajas", p.name, `<p>${esc(p.desc)}</p>`, {
              page: p.page,
              lead: `<b class="coste" title="Bidones">${p.cost}</b>`,
            }),
          )
          .join("")}</div></section>`,
    )
    .join("");
const patrocinadores = () =>
  `<h2 id="todos-los-patrocinadores">Reglas de cada patrocinador</h2><div class="lista patro">${C.SPONSORS.map((s) =>
    entry(
      s.slug,
      "Patrocinadores",
      s.name,
      `<p class="datos">${s.perks.map((p) => `<a class="rasgo" href="#clase-${p}">${C.PERK_CLASSES[p][0]}</a>`).join("")}</p><dl class="ficha">${s.rules.map(([, n, t]) => `<dt>${esc(n)}</dt><dd>${esc(t)}</dd>`).join("")}</dl>`,
      { page: s.page, lead: `<span class="placa" style="--team:${s.color}">${icon(s.img)}</span>` },
    ),
  ).join("")}</div>`;

/* ───── Plantillas ───── */
const G = { t: ["trivial", "Trivial"], n: ["normal", "Normal"], p: ["peligrosa", "Peligrosa"] };
function plantillas() {
  const svg = (t) => {
    const P = t.poly.map(([x, y]) => [y, -x]), // el morro mira hacia arriba
      X = P.map((p) => p[0]),
      Y = P.map((p) => p[1]),
      x = Math.min(...X) - 3,
      y = Math.min(...Y) - 3,
      w = Math.max(...X) - x + 3,
      h = Math.max(...Y) - y + 3;
    return `<svg viewBox="${[x, y, w, h].map((n) => n.toFixed(1)).join(" ")}" width="${Math.round(w * 1.25)}" height="${Math.round(h * 1.25)}" aria-hidden="true"><path d="M${P.map((p) => p.join(" ")).join("L")}Z"/></svg>`;
  };
  const marchas = (t) =>
    `<ol class="marchas">${[1, 2, 3, 4, 5, 6].map((g) => (t.gears[g] ? `<li class="${G[t.gears[g]][0]}"><b>${g}ª</b> ${G[t.gears[g]][1]}</li>` : `<li class="no"><b>${g}ª</b> No</li>`)).join("")}</ol>`;
  return `<h2 id="nueve-plantillas">Las nueve plantillas</h2><p>El dibujo está a escala: el largo de cada una es el que recorre el vehículo. <b class="trivial">Trivial</b> da un cambio gratis; <b class="peligrosa">peligrosa</b> suma 1 marcador de peligro. Las marchas vienen de la tabla de la p. 18 y las formas, de las pp. 189-191.</p><div class="plantillas">${MOVES.map((m) => entry(`plantilla-${m}`, "Plantillas", TEMPLATES[m].name, marchas(TEMPLATES[m]), { page: 18, lead: `<div class="forma">${svg(TEMPLATES[m])}</div>` })).join("")}</div><p>La plantilla de <b>patinazo</b> mide ${Math.round(SLIDE.width)} × ${Math.round(SLIDE.length)} mm y se coloca sola al sacar ese resultado (p. 24).</p>`;
}

/* ───── Escenarios y pista ───── */
const nombre = Object.fromEntries(SCENARIOS.map((s) => [s.id, s.name]));
function escenarios() {
  const azar = Object.entries(RANDOM)
    .map(
      ([g, L]) =>
        `<div><h3>${g}</h3>${table(
          ["1d6", "Escenario"],
          L.map(([a, b, id]) => [a === b ? a : `${a}-${b}`, `<a href="#${id}">${nombre[id]}</a>`]),
        )}</div>`,
    )
    .join("");
  return (
    by(SCENARIOS, (s) => s.group)
      .map(
        ([g, L], i) =>
          `<h2 id="grupo-escenario-${i}">${g}</h2><div class="lista">${L.map((s) =>
            entry(
              s.id,
              "Escenarios",
              s.name,
              `<p class="gana"><b>Victoria.</b> ${esc(s.win)}</p>${s.rounds ? `<p class="datos">${dato(s.rounds, "rondas")}</p>` : ""}<details><summary>Preparación y reglas</summary><h4>Preparación</h4>${lista(s.setup)}${s.special.length ? `<h4>Reglas especiales</h4>${lista(s.special)}` : ""}</details>`,
              { page: s.page },
            ),
          ).join("")}</div>`,
      )
      .join("") + `<h2 id="al-azar">Elegir al azar</h2><div class="tres">${azar}</div>`
  );
}
function obstaculos() {
  const P = Object.entries(PROPS);
  const props = P.map(([k, [n, img, w, l, s]]) =>
    entry(
      `pieza-${k}`,
      "Obstáculos",
      n,
      `<p class="datos">${s.weight ? peso(s.weight) : ""}${dato(`${w} × ${l}`, "mm")}${s.hull ? dato(s.hull.max, "PC") : ""}${s.turret ? dato(`${s.turret.dice}d6`, C.RANGES[s.turret.range].toLowerCase()) : ""}${s.high ? '<span class="rasgo">Alto: corta la visión</span>' : ""}${s.destructible ? '<span class="rasgo">Destructible</span>' : ""}${s.volatile || s.explodes ? '<span class="rasgo">Explota</span>' : ""}${s.solid === false ? '<span class="rasgo">No bloquea el paso</span>' : ""}</p>`,
      {
        page: s.page,
        lead: `<span class="pieza"><img src="../assets/tokens/${img}.webp" alt="" loading="lazy" width="${w}" height="${l}"></span>`,
      },
    ),
  ).join("");
  const sup = Object.entries(SURFACES)
    .filter(([k]) => k !== "meta")
    .map(([k, s]) =>
      entry(
        `superficie-${k}`,
        "Superficies",
        s.name,
        `<p>${[s.hazard && `${s.hazard} de peligro`, s.dice && `ataque de ${s.dice}d6`, s.onda && "onda expansiva", s.fire && "fuego", s.smoke && "tapa la visión", s.glue && "frena", s.once && "un solo uso", k === "pavimento" && "descarta 1 marcador de peligro", k === "rampa" && "salto o voltereta"].filter(Boolean).join(", ")}</p>`,
        { lead: `<i class="muestra" style="--c:${s.color}"></i>` },
      ),
    )
    .join("");
  return `<p>Medidas de la ficha que coloca el sistema. Las que el manual no da están en <a href="#lecturas">Lecturas del manual</a>.</p><h2 id="piezas">Obstáculos y marcadores</h2><div class="lista dos">${props}</div><h2 id="superficies">Superficies (pp. 78-79 y 86-87)</h2><div class="lista dos">${sup}</div>`;
}

/* ───── Revisión ───── */
/** Tabla de erratas del README, para no tenerla escrita dos veces. */
const ERRATAS = read("README.md")
  .split("## Erratas y lecturas del manual")[1]
  .split("\n##")[0]
  .split("\n")
  .filter((l) => /^\| (?!Tema)/.test(l))
  .map((l) => l.slice(2, -2).split(" | "));
const slug = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const lectura = ([id, tema, manual, aqui]) =>
  entry(`lectura-${id}`, "Lecturas", tema, `<dl class="ficha"><dt>Manual</dt><dd>${manual}</dd><dt>Sistema</dt><dd>${aqui}</dd></dl>`);
const revision = () => `<div class="tablero" id="tablero" aria-live="polite"></div>
<div class="mandos"><button type="button" class="cromo" id="copiar-informe">Copiar informe</button><a class="goma" id="abrir-incidencia" href="https://github.com/elfonochasis/foundryvtt_gaslands/issues/new">Enviar las dudas a GitHub</a><button type="button" class="goma" id="borrar-revision">Borrar mis marcas</button></div>
<textarea id="informe" readonly hidden rows="10" aria-label="Informe de revisión"></textarea>
<p>Con el modo revisión encendido, cada entrada de la wiki lleva dos botones: <b>Correcto</b> o <b>Duda</b>, y una nota. Se guardan en este navegador.</p>
<h2 id="comprobado">Lo que ya está comparado</h2>
<ul><li>897 valores contrastados con el texto del manual: costes, casillas, dados, alcances, rasgos, estadísticas, clases de ventajas y páginas.</li><li>La tabla de plantillas por marcha, a ojo contra la p. 18.</li><li>Embestidas, pesos, explosiones, siniestros, votos, premios, regalos y escenarios, leídos junto al código.</li></ul>
<h3 id="corregido">Corregido en este repaso</h3>${lista(CORREGIDO)}
<h3 id="probado">Probado en Foundry 14.371</h3><ul><li>Una carrera completa en la figura de ocho, con director y jugador conectados y un rival automático: seis rondas, choques, vuelcos, una explosión y llegada a meta.</li><li>La preparación de los 18 escenarios que la necesitan, el diseñador de circuitos con el ratón, la tienda y los pasos de campaña.</li></ul>
<h3 id="multijugador">Probado en una mesa simulada</h3><ul><li>Carreras con dos, tres y cuatro jugadores conectados a la vez, con retardo de red y los permisos de Foundry: Carrera mortal, Carrera callejera, Arena mortal, Capturar la bandera y Cacería de zombis.</li><li>Con rivales automáticos, con un segundo director y con un jugador que pierde la conexión y vuelve.</li></ul>
<h3 id="sin-probar">Lo que falta por probar</h3><ul><li>Foundry 13.</li><li>Varios jugadores en ordenadores distintos.</li><li>El paso a la versión actual de pistas creadas con la 1.9.</li></ul>
<h2 id="automatico">Reglas automáticas, una a una</h2><p>Qué hace el sistema y cómo comprobarlo en Foundry en menos de un minuto.</p>
<div class="lista">${AUTOMATICO.map(([id, n, p, q, t]) => entry(`auto-${id}`, "Reglas automáticas", n, `<p>${q}</p><p class="prueba"><b>Pruébalo.</b> ${t}</p>`, { page: p })).join("")}</div>
<h2 id="lecturas">Lecturas del manual</h2><p>Donde el manual se contradice o calla, esto es lo que hace el sistema. Marca <b>Duda</b> si tu mesa lo lee de otra forma.</p>
<div class="lista">${[...LECTURAS, ...ERRATAS.map((r) => [slug(r[0]), ...r])].map(lectura).join("")}</div>`;

/* ───── Página ───── */
const lesiones = () =>
  C.INJURIES.map((i) =>
    entry(i.slug, "Lesiones", i.name, `<p>${esc(i.desc)}</p>`, {
      page: i.page,
      lead: `<b class="coste" title="Abolladuras">${i.dents}</b>`,
    }),
  ).join("");
const rellena = (h) =>
  h
    .replace("{{votos}}", () =>
      table(
        ["Votos", "Beneficio", "Qué hace"],
        Object.values(C.VOTE_ACTIONS).map(([n, c, d]) => [c, `<b>${n}</b>`, esc(d)]),
      ),
    )
    .replace("{{siniestros}}", () =>
      table(
        ["Tirada", "Resultado", "Efecto"],
        C.WRECK_TABLE.map(([a, b, n, d]) => [b === 99 ? `${a}+` : a === b ? a : `${a}-${b}`, `<b>${n}</b>`, esc(d)]),
      ),
    )
    .replace("{{lesiones}}", () => `<div class="lista">${lesiones()}</div>`);

const MANUAL = [
  ["vehiculos", "Vehículos", "Garaje", "monster-truck", `${C.VEHICLES.length} vehículos, con las cifras que usa el sistema.`, vehiculos],
  ["armas", "Armas", "Armas", "tanque", `${C.WEAPONS.length} armas. La barra compara alcances.`, armas],
  ["mejoras", "Mejoras", "Tuneo", "buggy", `${C.UPGRADES.length} mejoras, remolques y cargas.`, mejoras],
  [
    "ventajas",
    "Ventajas",
    "Ventajas",
    "sidecar",
    `${C.PERKS.length} ventajas en ${Object.keys(C.PERK_CLASSES).length} clases. La cifra es el coste en bidones.`,
    ventajas,
  ],
  [
    "patrocinadores",
    "Patrocinadores",
    "Quién paga",
    "helados",
    `${C.SPONSORS.length} patrocinadores, sus reglas y las clases que abren.`,
    patrocinadores,
  ],
  ["plantillas", "Plantillas", "Maniobras", "vaina", "Las nueve maniobras y en qué marcha se puede usar cada una.", plantillas],
  ["escenarios", "Escenarios", "Escenarios", "autobus", `${SCENARIOS.length} escenarios del manual, con su preparación.`, escenarios],
  ["obstaculos", "Obstáculos", "Estorbos", "camionsaurio", "Lo que se puede poner en la pista y lo que pasa al tocarlo.", obstaculos],
];
const view = ([id, , title, img, lead, body]) =>
  `<section class="v" id="${id}"><header class="cab"><img src="../assets/retratos/${img}.webp" alt="" width="960" height="720"><h1 tabindex="-1">${title}</h1><p>${lead}</p></header><div class="cuerpo">${rellena(typeof body === "function" ? body() : body)}</div></section>`;

/** La estarcida parte la L («GASI.ANDS»): esa letra va en la de rótulo. */
const GASLANDS = "Gas<i>l</i>ands";
const inicio = `<section class="v" id="inicio"><header class="portada"><img src="img/portada.webp" alt="Cinco coches en la línea de salida de un circuito de Gaslands en Foundry" width="1490" height="1000"><h1 tabindex="-1"><small>Wiki del sistema para Foundry VTT</small>${GASLANDS}</h1></header><div class="cuerpo salidas">
<a class="salida" href="#primera-carrera"><img src="../assets/tokens/coche.webp" alt="" width="60" height="120"><b>Quiero jugar</b><span>Instala, monta la pista y corre tu primera carrera.</span></a>
<a class="salida" href="#revision"><img src="../assets/tokens/ambulancia.webp" alt="" width="60" height="120"><b>Quiero revisarlo</b><span>Comprueba cada valor y regla con el manual y apunta las dudas.</span></a>
<div class="cuenta"><h2>Lo que lleva dentro</h2><p>${[
  [C.VEHICLES.length, "vehículos", "vehiculos"],
  [C.WEAPONS.length, "armas", "armas"],
  [C.UPGRADES.length, "mejoras", "mejoras"],
  [C.PERKS.length, "ventajas", "ventajas"],
  [C.SPONSORS.length, "patrocinadores", "patrocinadores"],
  [SCENARIOS.length, "escenarios", "escenarios"],
]
  .map(([n, t, h]) => `<a href="#${h}"><b>${n}</b> ${t}</a>`)
  .join("")}</p></div></div></section>`;

const REV = [
  "revision",
  "Revisión",
  "Revisión",
  "ambulancia",
  "Lo comprobado, lo que hace solo y lo que conviene que decidas tú.",
  revision,
];
const nav = (t, L) => `<h2>${t}</h2><ul>${L.map(([id, n]) => `<li><a href="#${id}">${n}</a></li>`).join("")}</ul>`;
const DESC =
  "Guía de uso y referencia del sistema no oficial de Gaslands: Repostado para Foundry VTT, con modo de revisión contra el manual.";

export const html = () => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Wiki de Gaslands para Foundry</title>
<meta name="claude:search" content="Wiki en español del sistema de Gaslands: Repostado para Foundry VTT. Guía de uso con capturas, fichas de vehículos, armas, ventajas y escenarios, buscador y un modo para marcar cada entrada como correcta o dudosa. Aspecto de carretera vista desde arriba.">
<meta name="description" content="${DESC}"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#1d140f">
<link rel="icon" href="../icons/checkered-flag.svg"><link rel="stylesheet" href="wiki.css"></head><body data-version="${VERSION}">
<a class="salto" href="#contenido">Saltar al contenido</a>
<aside id="carretera"><a class="logo" href="#inicio">${GASLANDS}</a><button type="button" id="menu" aria-expanded="false" aria-controls="indice">Índice</button>
<nav id="indice" aria-label="Índice"><img id="copiloto" src="../assets/tokens/coche.webp" alt="" width="42" height="84">${nav("Jugar", GUIA)}${nav("Manual", MANUAL)}${nav("Revisar", [REV])}</nav></aside>
<main id="contenido"><div class="barra"><div class="buscar"><label for="busca">Buscar</label><input id="busca" type="search" placeholder="bazuca, rebufo, votos…" autocomplete="off"><div id="resultados" hidden></div></div><label class="llave"><input type="checkbox" id="modo-revision"> <span>Modo revisión</span></label></div>
${inicio}${[...GUIA, ...MANUAL, REV].map(view).join("\n")}
<footer class="pie"><p>Sistema no oficial ${VERSION.replace(/\.0$/, "")}. <i>Gaslands</i> es de Mike Hutchinson (Planet Smasher Games), publicado por Osprey Games y, en español, por HT Publishers. Sin relación con ellos. Hace falta el manual.</p><p>Iconos de <a href="https://game-icons.net">game-icons.net</a> (CC BY 3.0). Texturas de Poly Haven (CC0). <a href="https://github.com/elfonochasis/foundryvtt_gaslands">Código en GitHub</a>.</p></footer></main>
<script src="wiki.js"></script></body></html>
`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const out = process.argv[process.argv.indexOf("--salida") + 1 || 1e9];
  const page = html().replace(/[ \t]+$/gm, "");
  if (!out) writeFileSync(join(ROOT, "wiki/index.html"), page);
  else {
    const files = { "index.html": page, "wiki.css": read("wiki/wiki.css"), "wiki.js": read("wiki/wiki.js") };
    const put = (from, to) => (mkdirSync(dirname(join(out, to)), { recursive: true }), copyFileSync(join(ROOT, from), join(out, to)));
    mkdirSync(out, { recursive: true });
    // los iconos van dentro de la página: son un centenar de ficheros diminutos
    files["index.html"] = page.replace(/\.\.\/(icons\/[\w-]+\.svg)/g, (_, f) => `data:image/svg+xml,${encodeURIComponent(read(f))}`);
    for (const [f, t] of Object.entries(files)) {
      for (const [, a] of t.matchAll(/\.\.\/((?:assets|icons|fonts)\/[\w./-]+)/g)) put(a, a);
      writeFileSync(join(out, f), t.replaceAll("../", ""));
    }
    for (const f of readdirSync(join(ROOT, "wiki/img"))) put(`wiki/img/${f}`, `img/${f}`);
  }
}
