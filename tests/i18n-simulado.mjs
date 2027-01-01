// Traducciones reales de lang/es.json para las pruebas, como las carga Foundry.
import fs from "node:fs";

const ES = JSON.parse(fs.readFileSync(new URL("../lang/es.json", import.meta.url), "utf8"));
const busca = k => k.split(".").reduce((a, x) => a?.[x], ES);
export const i18n = {
  lang: "es", translations: ES,
  has: k => typeof busca(k) === "string",
  localize: k => (typeof busca(k) === "string" ? busca(k) : k),
  format: (k, d = {}) => i18n.localize(k).replace(/\{(\w+)\}/g, (m, n) => (n in d ? d[n] : m))
};
export const localize = (k, o) => (o?.hash && Object.keys(o.hash).length ? i18n.format(k, o.hash) : i18n.localize(k));

// Las pruebas que importan módulos sin el simulador también traducen.
globalThis.game ??= {};
globalThis.game.i18n ??= i18n;
