/** El dado propio del juego: caras en el orden del manual, imágenes, textos y nombre con el que se guarda. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const raiz = new URL("../", import.meta.url), lee = f => fs.readFileSync(new URL(f, raiz), "utf8"), hooks = {};
class Die { constructor(d) { this.faces = d.faces; this.results = []; } getResultCSS(r) { return ["die", r.result === 1 && "min", r.result === this.faces && "max"]; } }
test("El dado propio", async () => {
  const antes = { Hooks: globalThis.Hooks, foundry: globalThis.foundry, CONFIG: globalThis.CONFIG, game: globalThis.game, Handlebars: globalThis.Handlebars };
  const es = JSON.parse(lee("lang/es.json")), localize = k => k.split(".").reduce((o, x) => o?.[x], es) ?? k;
  Object.assign(globalThis, { Hooks: { once: (h, f) => (hooks[h] = f) }, foundry: { dice: { terms: { Die } } }, CONFIG: { Dice: { terms: {} } }, game: { i18n: { localize } }, Handlebars: { SafeString: class { constructor(s) { this.s = s; } toString() { return this.s; } } } });
  try {
    const { registrarDados, contarSimbolos } = await import("../module/dados.mjs");
    const llamada = lee("module/gaslands.mjs").match(/^registrarDados\(([\s\S]*?)\);$/m)[1];
    const ID = "gaslands", RUTA = "", CARAS = [], DADO = "";
    registrarDados(new Function("ID", "RUTA", "CARAS", "DADO", `return (${llamada})`)(ID, RUTA, CARAS, DADO));
    hooks.init();
    const Clase = CONFIG.Dice.terms.k, dado = new Clase();
    assert.deepEqual(Clase.CARAS, ["peligro", "trompo", "patinazo", "cambio", "cambio", "cambio"]);
    assert.equal(Clase.name, "SkidDie"); // si cambia, las tiradas guardadas pierden sus símbolos
    assert.equal(dado.faces, 6);
    Clase.CARAS.forEach((c, i) => {
      for (const s of ["", "-chat", "-relieve"]) assert.ok(fs.existsSync(new URL(`assets/dados/${c}${s}.webp`, raiz)), c + s);
      const html = String(dado.getResultLabel({ result: i + 1 }));
      assert.match(html, new RegExp(`/${c}-chat\\.webp`)); assert.doesNotMatch(html, /alt="[^"]*\./); // texto traducido, no la clave
    });
    dado.results = [1, 2, 2, 6].map((result, i) => ({ result, active: i !== 2 }));
    assert.deepEqual(contarSimbolos({ dice: [dado] }), { peligro: 1, trompo: 1, cambio: 1 });
  } finally { Object.assign(globalThis, antes); }
});
