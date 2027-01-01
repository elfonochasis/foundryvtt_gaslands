import "./i18n-simulado.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as C from "../module/data/catalog.mjs";
import { SCENARIOS } from "../module/data/scenarios.mjs";
import { html } from "../tools/build_wiki.mjs";

test("la wiki tiene todo el catálogo y ningún enlace roto", () => {
  const h = html(),
    ids = [...h.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]),
    set = new Set(ids);
  assert.equal(ids.length, set.size, `anclas repetidas: ${ids.filter((x, i) => ids.indexOf(x) !== i)}`);
  for (const x of [...C.VEHICLES, ...C.WEAPONS, ...C.UPGRADES, ...C.PERKS, ...C.SPONSORS, ...C.INJURIES])
    assert.ok(set.has(x.slug), x.slug);
  for (const s of SCENARIOS) assert.ok(set.has(s.id), s.id);
  for (const [, a] of h.matchAll(/href="#([^"]+)"/g)) assert.ok(set.has(a), `#${a}`);
  for (const [, f] of h.matchAll(/(?:src|href)="((?:\.\.\/|img\/)[^"]+)"/g))
    assert.ok(existsSync(new URL(`../wiki/${f}`, import.meta.url)), f);
  assert.ok(!/undefined|\{\{|NaN/.test(h));
});
