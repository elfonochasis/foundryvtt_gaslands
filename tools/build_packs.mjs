/** Genera los compendios LevelDB de packs/ a partir del catálogo (module/data). Uso: npm run build:packs */
import { compilePack } from "@foundryvtt/foundryvtt-cli";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import * as C from "../module/data/catalog.mjs";
import { TEMPLATES, MOVES } from "../module/data/templates.mjs";
import { SCENARIOS, RANDOM } from "../module/data/scenarios.mjs";
import { itemData, vehicleData, PROPS, SPECIALS, propData, WEAPON, UPGRADE, PERK, icon, token, portrait } from "../module/config.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "gaslands-"));
const AB = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  id = (s) =>
    [...crypto.createHash("sha256").update(s).digest()]
      .slice(0, 16)
      .map((b) => AB[b % 62])
      .join("");
const stats = { systemId: "gaslands", systemVersion: "1.10.0", coreVersion: "13.346" },
  P = {};
const put = (pack, coll, key, d, sort = 0) => {
  const _id = id(`${pack}/${key}`);
  (P[pack] ??= []).push({
    _id,
    _key: `!${coll}!${_id}`,
    folder: null,
    sort: sort * 1000,
    ownership: { default: 0 },
    flags: {},
    _stats: stats,
    ...d,
  });
  return _id;
};
const folder = (pack, type, name, color, sort) => {
  const _id = id(`${pack}/folder/${name}`);
  (P[pack] ??= []).push({
    _id,
    _key: `!folders!${_id}`,
    type,
    name,
    color,
    sorting: "m",
    sort: sort * 1000,
    folder: null,
    flags: {},
    _stats: stats,
  });
  return _id;
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const actor = (pack, key, d, sort, f = null) => {
  const aid = id(`${pack}/${key}`),
    z = d.system.size,
    items = (d.items ?? []).map((i, n) => {
      const _id = id(`${pack}/${key}/${i.name}/${n}`);
      return {
        _id,
        _key: `!actors.items!${aid}.${_id}`,
        effects: [],
        folder: null,
        sort: n * 1000,
        ownership: { default: 0 },
        flags: {},
        _stats: stats,
        ...i,
      };
    });
  put(
    pack,
    "actors",
    key,
    {
      effects: [],
      ...d,
      items,
      folder: f,
      prototypeToken: {
        name: d.name,
        width: Math.max(0.5, z.w / 10),
        height: Math.max(0.5, z.l / 10),
        actorLink: d.type === "vehicle",
        displayName: 30,
        displayBars: 0,
        bar1: { attribute: "hull" },
        disposition: 0,
        lockRotation: false,
        texture: { src: d.prototypeToken?.texture?.src ?? d.img },
        sight: { enabled: false },
      },
    },
    sort,
  );
};
/* Vehículos */
const fb = folder("vehiculos", "Actor", "Básicos (p. 66)", "#4a453c", 0),
  fa = folder("vehiculos", "Actor", "Avanzados (p. 68)", "#a8431c", 1),
  fi = folder("vehiculos", "Actor", "Carrera callejera (p. 62)", "#55621a", 2),
  fe = folder("vehiculos", "Actor", "Eventos especiales", "#7a2a1c", 3);
C.VEHICLES.forEach((v, n) => actor("vehiculos", v.slug, vehicleData(v), n, v.basic ? fb : fa));
for (const s of ["coche", "buggy"]) {
  const v = C.VEHICLES.find((x) => x.slug === s),
    d = vehicleData(v, { name: `${v.name} con ametralladora` });
  d.items.push(itemData("weapon", WEAPON("ametralladora"), { facing: "frontal" }));
  actor("vehiculos", `intro-${s}`, d, 50, fi);
}
for (const [k, d] of Object.entries(SPECIALS)) actor("vehiculos", k, d, 60, fe);
Object.keys(PROPS).forEach((k, n) => actor("escenografia", k, propData(k), n));
/* Objetos */
const item = (pack, key, d, sort, f) => put(pack, "items", key, { effects: [], ...d, folder: f }, sort);
const wf = {
  vehiculo: folder("armamento", "Item", "Vehículo", "#a8431c", 0),
  personal: folder("armamento", "Item", "Tripulación", "#4a453c", 1),
  descarga: folder("armamento", "Item", "Descarga", "#55621a", 2),
};
C.WEAPONS.forEach((w, n) => item("armamento", w.slug, itemData("weapon", w), n, wf[w.kind]));
const uf = {
  mejora: folder("mejoras", "Item", "Mejoras", "#a8431c", 0),
  remolque: folder("mejoras", "Item", "Remolques", "#8a5a2b", 1),
  carga: folder("mejoras", "Item", "Cargas de remolque", "#8a5a2b", 2),
  autopistas: folder("mejoras", "Item", "Autopistas salvajes", "#4a453c", 3),
};
C.UPGRADES.forEach((u, n) => item("mejoras", u.slug, itemData("upgrade", u), n, uf[u.category]));
const pf = Object.fromEntries(Object.entries(C.PERK_CLASSES).map(([k, [n]], i) => [k, folder("ventajas", "Item", n, "#4a453c", i)]));
C.PERKS.forEach((p, n) => item("ventajas", p.slug, itemData("perk", p), n, pf[p.cls]));
C.SPONSORS.forEach((s, n) => item("patrocinadores", s.slug, itemData("sponsor", s), n, null));
C.INJURIES.forEach((j, n) => item("lesiones", j.slug, itemData("injury", j), n, null));
/* Diarios */
const journal = (key, name, pages, sort) => {
  const jid = id(`reglas/${key}`);
  put(
    "reglas",
    "journal",
    key,
    {
      name,
      pages: pages.map(([t, html], n) => {
        const _id = id(`reglas/${key}/${n}`);
        return {
          _id,
          _key: `!journal.pages!${jid}.${_id}`,
          name: t,
          type: "text",
          title: { show: true, level: 1 },
          text: { format: 1, content: html },
          sort: n * 1000,
          ownership: { default: -1 },
          flags: {},
          _stats: stats,
        };
      }),
    },
    sort,
  );
};
const ul = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`,
  table = (h, rows) =>
    `<table><thead><tr>${h.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table>`,
  dl = (L) => L.map(([n, d, p]) => `<h3>${esc(n)}</h3><p>${esc(d)}${p ? ` <em>(p. ${p})</em>` : ""}</p>`).join("");
const K = { t: "Cambio", n: "Sí", p: "Peligro" };
journal(
  "consulta",
  "Consulta rápida",
  [
    [
      "Secuencia de la ronda",
      `<p>Seis fases de marcha por ronda, de 1ª a 6ª. En cada una se activan los vehículos que vayan en esa marcha o superior, empezando por la pole y en sentido horario (pp. 19-20).</p><ol><li><strong>Movimiento</strong>: elige y coloca plantilla, tira hasta Maniobra dados de derrape, gasta los cambios, gana peligro y mueve.</li><li><strong>Ataque</strong>: un arma por punto de Tripulación. Impacta con 4+, el 6 vale dos. El objetivo evade con tantos dados como su marcha y cancela con 6.</li><li><strong>Pérdida de control</strong>: todo vehículo con 6 o más marcadores de peligro.</li></ol>`,
    ],
    [
      "Plantillas de movimiento",
      `<p>«Cambio» indica maniobra trivial; «Peligro», maniobra peligrosa; el guion, marcha no permitida (p. 18).</p>${table(
        ["Plantilla", "1ª", "2ª", "3ª", "4ª", "5ª", "6ª"],
        MOVES.map((m) => [TEMPLATES[m].name, ...[1, 2, 3, 4, 5, 6].map((g) => K[TEMPLATES[m].gears[g]] ?? "—")]),
      )}`,
    ],
    [
      "Dados de derrape",
      `${table(
        ["1d6", "Resultado", "Efecto"],
        [
          ["1", "Peligro", "+1 marcador de peligro."],
          ["2", "Trompo", "Gira hasta 90º en la posición final. +1 peligro."],
          ["3", "Patinazo", "Coloca la plantilla de patinazo en el punto de desvío. +1 peligro."],
          ["4-6", "Cambio", "Cancela otro resultado, sube o baja una marcha (+1 peligro) o quita 1 marcador."],
        ],
      )}<p>Forzar la máquina: una vez por paso, repite los dados que quieras por 1 marcador de peligro (p. 40).</p>`,
    ],
    [
      "Pérdida de control y siniestro",
      `<h3>Pérdida de control (p. 34)</h3><ol><li>Tira 1d6: si sale menos que la marcha actual, vuelca: 2 de daño sin evasión y Recta Media hacia delante ignorando obstrucciones.</li><li>Pasa a 1ª y descarta todo el peligro.</li><li>El jugador de la izquierda lo encara como quiera.</li></ol><h3>Siniestro (p. 43)</h3><ol><li>Recta Corta forzada.</li><li>1ª marcha y sin peligro.</li><li>1d6 + munición a bordo: explota con 6 o más (2d6, 4d6 o 6d6 según peso, con Onda expansiva).</li><li>Queda como chatarra. Si cayó en una colisión, se retira.</li></ol>`,
    ],
    [
      "Colisiones",
      `${table(
        ["Orientación", "Dados de embestida"],
        [
          ["Frontal", "Suma de ambas marchas"],
          ["Lateral", "Marcha de quien embiste"],
          ["Trasera", "Diferencia entre marchas"],
        ],
      )}${table(
        ["Peso", "Dados"],
        [
          ["1 categoría más pesado", "+2"],
          ["2 categorías más pesado", "+4"],
          ["1 categoría más ligero", "-1"],
          ["2 categorías más ligero", "-2"],
        ],
      )}<p>Cada parte elige embestir o evadir, primero el vehículo activo. Todos ganan 2 marcadores de peligro, o 1 si todos evaden (pp. 52-57).</p>`,
    ],
    [
      "Terreno",
      dl([
        ["Accidentada", "+1 marcador de peligro al final del movimiento.", 86],
        ["Traicionera", "+2 marcadores de peligro.", 86],
        ["Pavimento", "-1 marcador si toda la plantilla y la posición final están sobre él.", 86],
        ["Borde de la mesa", "Si la plantilla sale del área de juego, el vehículo queda descalificado. No cuenta como siniestrado.", 86],
        ["Alto", "Corta la línea de visión.", 87],
        ["Volátil", "Al chocar explota con 4+ antes de las reacciones.", 87],
        [
          "Rampa",
          "Al salir por otro borde, tira 1d6: igual o menos que la marcha es salto (Media en 1ª-4ª o Larga en 5ª-6ª, 2 de peligro y 1 voto); más es voltereta (Corta, 4d6 y 6 de peligro).",
          87,
        ],
      ]),
    ],
    [
      "Votos de la audiencia",
      `<p>Ganas 1 voto cuando un vehículo tuyo queda siniestrado y 2 si empiezas la ronda sin vehículos activos, además de lo que diga tu patrocinador (pp. 88-90).</p>${dl(Object.values(C.VOTE_ACTIONS).map(([n, c, d]) => [`${n} (${c})`, d]))}`,
    ],
    ["Reglas especiales de armas", dl(Object.values(C.TRAITS))],
    ["Reglas especiales de vehículos", dl(Object.values(C.VEHICLE_TRAITS))],
  ],
  0,
);
journal(
  "patrocinadores",
  "Patrocinadores",
  C.SPONSORS.map((s) => [
    s.name,
    `<p><strong>Ventajas:</strong> ${s.perks.map((p) => C.PERK_CLASSES[p][0]).join(", ")}. <em>Manual, p. ${s.page}.</em></p>${dl(s.rules.map(([, n, d]) => [n, d]))}`,
  ]),
  1,
);
for (const [n, g] of ["Introducción", "Evento televisado", "Escaramuza en el yermo", "Evento especial", "Autopistas salvajes"].entries())
  journal(
    `esc-${n}`,
    `Escenarios: ${g}`,
    SCENARIOS.filter((s) => s.group === g).map((s) => [
      s.name,
      `<p><em>Manual, p. ${s.page}.</em></p><h3>Preparación</h3>${ul(s.setup)}${s.special.length ? `<h3>Reglas especiales</h3>${ul(s.special)}` : ""}<h3>Victoria</h3><p>${esc(s.win)}</p><h3>Pole</h3><p>${{ fase: "Al azar al empezar; pasa al siguiente jugador al final de cada fase.", meta: "Al azar al empezar; se entrega al cruzar una meta volante.", fija: "Siempre la tiene el monstruo.", bandos: "La empiezan los pandilleros y alterna entre bandos al final de cada fase." }[s.pole]}</p>`,
    ]),
    2 + n,
  );
journal(
  "campanas",
  "Campañas",
  [
    [
      "Temporada de escalada",
      "<p>Empezad con unos 30 bidones y añadid unos 10 antes de cada partida posterior. Quien se incorpore tarde recibe lo mismo que ya hayan recibido los demás (p. 154).</p>",
    ],
    [
      "Temporada de campeonato",
      `<p>Puntos por posición en cada partida (p. 155).</p>${table(
        ["Posición", "Puntos"],
        [
          ["1.º", 5],
          ["2.º", 3],
          ["3.º", 1],
          ["4.º y siguientes", 0],
        ],
      )}`,
    ],
    [
      "Temporada televisada",
      `<p>Número fijo de eventos televisados con todas las escaramuzas que queráis entre medias. Escuderías de 30 bidones (de 20 a 50) y 8 vehículos como máximo (pp. 156-164).</p><h3>Desventaja</h3>${table(
        ["Diferencia de puntos", "Votos"],
        [
          ["0-10", "—"],
          ["11-15", 1],
          ["16-20", 2],
          ["21-25", 3],
          ["26-30", 4],
          ["31 o más", 5],
        ],
      )}<h3>Botín</h3>${table(
        ["Suceso", "Recompensa"],
        [
          ["1.º / 2.º / 3.º / 4.º en evento televisado", "+10 / +5 / +2 / +1 PdC"],
          ["Meta volante cruzada en Carrera mortal", "+1 PdC"],
          ["Siniestrar un ligero / medio / pesado / camión de guerra", "+1 / +2 / +3 / +5 PdC"],
          ["Participar en una escaramuza", "1d6 bidones"],
          ["Primera escudería pintada; primer modelo conversionado", "+5 PdC cada uno"],
        ],
      )}<p>Solo la mitad de los jugadores (hacia arriba) sube al podio. Quien no suba puede contactar en secreto con la Resistencia: 3 puntos.</p>`,
    ],
    [
      "Sabotaje",
      dl([
        ["Alijo de la resistencia", "El vehículo activo recibe granadas con 5 marcadores."],
        ["Arregla tus frenos", "Justo antes de comprobar un vuelco, se produce sin tirada."],
        ["Explosivos escondidos", "4d6 con Onda expansiva a alcance medio de cualquier punto."],
        ["No intenten ajustar su pantalla", "Un efecto normal de votos."],
      ]) +
        "<p>Un marcador por cada 3 puntos de resistencia. Tras gastar el primero no se ganan ni gastan votos en la partida (p. 160).</p>",
    ],
    ["Lesiones", dl(C.INJURIES.map((j) => [`${j.name} (${j.dents} abolladuras)`, j.desc]))],
  ],
  8,
);
/* Tablas */
const rolltable = (key, name, formula, rows, desc, sort) => {
  const tid = id(`tablas/${key}`);
  put(
    "tablas",
    "tables",
    key,
    {
      name,
      img: icon("card-random"),
      description: desc,
      formula,
      replacement: true,
      displayRoll: true,
      results: rows.map(([a, b, t], n) => {
        const _id = id(`tablas/${key}/${n}`);
        return {
          _id,
          _key: `!tables.results!${tid}.${_id}`,
          type: "text",
          name: "",
          description: t,
          img: icon("card-random"),
          weight: b - a + 1,
          range: [a, b],
          drawn: false,
          flags: {},
          _stats: stats,
        };
      }),
    },
    sort,
  );
};
Object.entries(RANDOM).forEach(([n, r], i) =>
  rolltable(
    `esc-${i}`,
    `Escenarios: ${n}`,
    "1d6",
    r.map(([a, b, s]) => [a, b, SCENARIOS.find((x) => x.id === s).name]),
    "p. 122",
    i,
  ),
);
rolltable(
  "derrape",
  "Dados de derrape",
  "1d6",
  [
    [1, 1, "Peligro"],
    [2, 2, "Trompo"],
    [3, 3, "Patinazo"],
    [4, 6, "Cambio"],
  ],
  "p. 12",
  3,
);
rolltable(
  "regalos",
  "Regalos de Carroñeros",
  "1d6",
  C.GIFTS.map((g, i) => [i + 1, i + 1, `${g} con Munición 1.`]),
  "p. 140",
  4,
);
rolltable(
  "siniestrados",
  "Vehículos siniestrados",
  "1d6",
  C.WRECK_TABLE.map(([a, b, n, d]) => [a, Math.min(b, 20), `<strong>${n}.</strong> ${d}`]),
  "1d6 + abolladuras (p. 162). El botón «Daño y lesiones» de la escudería aplica el resultado.",
  5,
);
rolltable(
  "premios",
  "Premios especiales",
  "1d6 + 2",
  C.PRIZES.map(([n, d]) => [n, n, d]),
  "1d6 + marcha actual + ronda (p. 134).",
  6,
);
Object.entries(C.PERK_CLASSES).forEach(([k, [n]], i) =>
  rolltable(
    `v-${k}`,
    `Ventaja al azar: ${n}`,
    "1d6",
    C.PERKS.filter((p) => p.cls === k).map((p, j) => [j + 1, j + 1, p.name]),
    "",
    10 + i,
  ),
);
/* Macros */
[
  ["Mover vehículo", "move", "steering-wheel"],
  ["Atacar", "attack", "targeting"],
  ["Fin de activación", "end", "checkered-flag"],
  ["Alcances y arcos", "ranges", "archery-target"],
  ["Dirección de carrera", "race", "tv"],
  ["Deshacer movimiento", "undo", "return-arrow"],
].forEach(([n, f, i], s) =>
  put("macros", "macros", f, { name: n, type: "script", scope: "global", img: icon(i), command: `game.gaslands.${f}();` }, s),
);
put(
  "macros",
  "macros",
  "derrape",
  { name: "Tres dados de derrape", type: "chat", scope: "global", img: icon("rolling-dices"), command: "/r 3dk" },
  9,
);

fs.rmSync(`${root}/packs`, { recursive: true, force: true });
fs.mkdirSync(`${root}/packs`, { recursive: true });
for (const [pack, docs] of Object.entries(P)) {
  const dir = path.join(tmp, pack);
  fs.mkdirSync(dir);
  docs.forEach((d) => fs.writeFileSync(path.join(dir, `${d._id}.json`), JSON.stringify(d)));
  await compilePack(dir, `${root}/packs/${pack}`, { log: false });
  console.log(pack, docs.length);
}
fs.rmSync(tmp, { recursive: true, force: true });
