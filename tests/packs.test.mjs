import "./i18n-simulado.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as C from "../module/data/catalog.mjs";
import { SCENARIOS, RANDOM } from "../module/data/scenarios.mjs";
import { PROPS, SURFACES } from "../module/config.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  has = (f) => fs.existsSync(path.join(root, f)),
  sys = JSON.parse(fs.readFileSync(path.join(root, "system.json")));
test("todos los iconos existen", () => {
  const n = [...C.WEAPONS, ...C.UPGRADES, ...C.SPONSORS]
    .map((x) => x.img)
    .concat(
      Object.values(C.PERK_CLASSES).map((x) => x[1]),
      Object.values(C.VOTE_ACTIONS).map((x) => x[3]),
      Object.values(SURFACES)
        .map((x) => x.icon)
        .filter(Boolean),
    );
  assert.deepEqual(
    n.filter((x) => !has(`icons/${x}.svg`)),
    [],
  );
});
test("iconos citados en el código y las plantillas", () => {
  const miss = new Set();
  for (const d of ["module", "templates"])
    for (const f of fs.readdirSync(path.join(root, d), { recursive: true })) {
      if (!/\.(mjs|hbs)$/.test(f)) continue;
      const s = fs.readFileSync(path.join(root, d, f), "utf8");
      for (const m of s.matchAll(/(?:icons\/|\bic: "|\bicon\(")([a-z0-9-]+)(?:\.svg|"|\))/g))
        if (!has(`icons/${m[1]}.svg`)) miss.add(`${f}: ${m[1]}`);
    }
  assert.deepEqual([...miss], []);
});
test("fichas de vehículos y escenografía", () => {
  assert.deepEqual(
    [
      ...C.VEHICLES.map((v) => v.slug),
      ...Object.values(PROPS).map((p) => p[1]),
      "remolque",
      "chatarra",
      "criatura",
      "camionsaurio",
      "sonda",
    ].filter((x) => !has(`assets/tokens/${x}.webp`)),
    [],
  );
});
test("retratos y caras de los dados", () => {
  assert.deepEqual(
    [...C.VEHICLES.map((v) => v.slug), "remolque", "chatarra", "criatura", "camionsaurio", "sonda"].filter(
      (x) => !has(`assets/retratos/${x}.webp`),
    ),
    [],
  );
  assert.deepEqual(
    ["peligro", "trompo", "patinazo", "cambio"].filter((x) => !has(`assets/dados/${x}.webp`) || !has(`assets/dados/${x}-chat.webp`) || !has(`assets/dados/${x}-relieve.webp`) || !has(`icons/dado-${x}.svg`)),
    [],
  );
});
test("escenarios", () => {
  const ids = SCENARIOS.map((s) => s.id);
  assert.equal(new Set(ids).size, 20);
  for (const t of Object.values(RANDOM)) {
    assert.deepEqual(
      t.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)),
      [1, 2, 3, 4, 5, 6],
    );
    t.forEach((r) => assert.ok(ids.includes(r[2])));
  }
});
test("manifiesto", () => {
  for (const f of [...sys.esmodules, ...sys.styles, ...sys.languages.map((l) => l.path)]) assert.ok(has(f), f);
  assert.deepEqual(sys.packs.map((p) => p.name).sort(), [...sys.packFolders[0].packs].sort());
  assert.equal(sys.compatibility.minimum, "13");
  assert.equal(sys.compatibility.verified, "14");
});
test("las plantillas de hojas tienen un único elemento raíz", () => {
  for (const f of fs.readdirSync(path.join(root, "templates"))) {
    const s = fs.readFileSync(path.join(root, "templates", f), "utf8").trim();
    let d = 0,
      roots = 0;
    for (const m of s.matchAll(/<(\/?)([a-z][a-z0-9-]*)((?:"[^"]*"|[^>"])*?)(\/?)>/g)) {
      if (["input", "img", "br", "path"].includes(m[2]) || m[4]) continue;
      if (m[1]) d--;
      else {
        if (!d) roots++;
        d++;
      }
    }
    assert.equal(roots, 1, f);
    assert.equal(d, 0, `${f} mal cerrada`);
  }
});
