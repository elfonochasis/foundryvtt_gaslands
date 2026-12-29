// Qué capturas hace tools/capturas/capturar.mjs para el README.
// Los compendios se generan desde código (tools/build_packs.mjs): se leen con fuentesDeScript.
export default {
  carpeta: "docs/capturas",
  formato: "webp",
  async capturas({ crear, pintar, fuentesDeScript }) {
    const P = fuentesDeScript("tools/build_packs.mjs");
    const de = (pack, f) => P[pack].find(f) ?? (() => { throw new Error(`${pack}: no hay coincidencia`); })();
    const coche = de("vehiculos", d => d.type === "vehicle" && /ametralladora/i.test(d.name));
    const tanque = de("vehiculos", d => d.type === "vehicle" && d.name === "Tanque");
    const vehiculo = await crear("Actor", coche);
    const escuderia = await crear("Actor", { name: "Los Chatarreros del Yermo", type: "team", system: {} });
    const patrocinador = await crear("Item", de("patrocinadores", d => d.type === "sponsor"));
    const arma = await crear("Item", de("armamento", d => d.type === "weapon"));
    return [
      { nombre: "vehiculo", html: await pintar(vehiculo) },
      { nombre: "tanque", html: await pintar(await crear("Actor", tanque)) },
      { nombre: "escuderia", html: await pintar(escuderia) },
      { nombre: "patrocinador-y-arma", html: (await pintar(patrocinador)) + (await pintar(arma)) }
    ];
  }
};
