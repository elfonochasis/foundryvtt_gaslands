/**
 * Dados propios del juego: caras con símbolos, tirados con «/r 3dk», con su icono en el chat y en 3D con Dice So Nice.
 * Dice So Nice es opcional: sin él, todo lo demás funciona igual. Vale para la 7 (Foundry 14) y la 5.3 (Foundry 13).
 *
 *   // Fuera de cualquier hook, en el archivo de entrada. La cara n es el elemento n-1.
 *   registrarDados({ id: ID, titulo: "Mi juego", dados: [{
 *     letra: "k", nombre: "mi-sistema.UI.Dado.Derrape", ruta: `systems/${ID}/assets/dados/derrape`,
 *     caras: ["peligro", "trompo", "patinazo", "cambio", "cambio", "cambio"],
 *     color: { fondo: "#17191b", tinta: "#ffffff" }
 *   }] });
 *   contarSimbolos(tirada)   // { peligro: 1, cambio: 2 }
 *
 * Una cara vacía es null, y una con dos símbolos, una lista: ["exito", "ventaja"] usa exito-ventaja.webp y cuenta los dos.
 * En un sistema ya publicado: «clase» conserva el nombre de la clase que tenía el dado, para que las tiradas guardadas no
 * pierdan sus símbolos, y «textos» aprovecha otra ruta de lang/es.json en lugar de «<id>.Dado».
 * Por cada símbolo hacen falta el texto «<id>.Dado.<símbolo>» en lang/es.json y, en «ruta», <símbolo>.webp de 256 × 256
 * (la cara en 3D) y <símbolo>-chat.webp (ajustado, para el chat). Con «relieve: true», también <símbolo>-relieve.webp.
 * Las tres las prepara scripts/caras_dado.py, de la skill fichas-tematicas.
 */
const RESERVADAS = new Set(["c", "d", "f"]); // moneda, dado normal y Fudge: son del núcleo
const FORMAS = new Set([2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24, 30]); // las que sabe dibujar Dice So Nice
const clases = new Map();

export function registrarDados({ id, titulo, dados }) {
  for (const d of dados) {
    if (!/^[a-z]$/.test(d.letra) || RESERVADAS.has(d.letra)) throw new Error(`${id}: «${d.letra}» no vale como letra de dado`);
    if (!d.forma && !FORMAS.has(d.caras.length)) console.warn(`${id}: un dado de ${d.caras.length} caras no tiene forma 3D; dale «forma» (la de un dado con más caras)`);
  }
  Hooks.once("init", () => {
    for (const d of dados) {
      if (CONFIG.Dice.terms[d.letra]) console.warn(`${id}: otro paquete ya usa el dado d${d.letra}`);
      const Clase = crearClase(id, d);
      clases.set(d.letra, Clase);
      CONFIG.Dice.terms[d.letra] = Clase;
    }
  });
  Hooks.once("diceSoNiceReady", dice3d => vestir(dice3d, { id, titulo, dados }));
}

const texto = clave => game.i18n.localize(clave);
const simbolos = cara => (cara == null ? [] : [cara].flat());
const archivo = cara => simbolos(cara).join("-");

function crearClase(id, d) {
  const Clase = class extends foundry.dice.terms.Die {
    static DENOMINATION = d.letra;
    static CARAS = d.caras;

    // Sin argumentos también tiene que saber cuántas caras tiene: así lo reconoce Dice So Nice.
    constructor(datos = {}) { super({ ...datos, faces: d.caras.length }); }

    /** SafeString: en la 14 el HTML como texto normal está obsoleto y se pierde en la 15. */
    getResultLabel(r) {
      const cara = d.caras[r.result - 1];
      if (!archivo(cara)) return "–";
      const nombre = simbolos(cara).map(s => texto(`${d.textos ?? `${id}.Dado`}.${s}`)).join(" + ").replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
      // El color del dado va detrás: un símbolo blanco no se vería sobre un chat claro.
      const fondo = d.color ? ` style="background:${d.color.fondo};border-radius:15%"` : "";
      return new Handlebars.SafeString(`<img class="cara-dado" src="${d.ruta}/${archivo(cara)}-chat.webp" width="24" height="24"${fondo} alt="${nombre}" data-tooltip="${nombre}">`);
    }

    /** Con la clase «dk», para darle estilo. El núcleo pinta de verde el valor más alto y de rojo el 1: en un dado de símbolos eso miente. */
    getResultCSS(r) { return [...super.getResultCSS(r).filter(c => c !== "min" && c !== "max"), `d${d.letra}`]; }
  };
  // Las tiradas guardadas se recuperan por el nombre de la clase: si dos dados lo comparten, al recargar uno pasa por otro.
  Object.defineProperty(Clase, "name", { value: d.clase ?? `Dado_${id.replace(/\W/g, "_")}_${d.letra}` });
  return Clase;
}

function vestir(dice3d, { id, titulo, dados }) {
  // Objeto simple y no la clase DiceSystem: importarla de «../dice-so-nice/» impediría arrancar a quien no tenga el módulo.
  dice3d.addSystem({ id, name: titulo, group: titulo }, "default");
  for (const d of dados) {
    const imagen = (cara, sufijo = "") => (archivo(cara) ? `${d.ruta}/${archivo(cara)}${sufijo}.webp` : ""), type = `d${d.letra}`, colorset = d.color ? `${id}-${d.letra}` : undefined;
    // Con color propio el símbolo se lee siempre, tenga el jugador los dados que tenga.
    if (d.color) dice3d.addColorset({
      name: colorset, description: texto(d.nombre), category: titulo,
      background: d.color.fondo, foreground: d.color.tinta, edge: d.color.borde ?? d.color.fondo,
      outline: "none", texture: d.color.textura ?? "none", material: d.color.material ?? "plastic", font: d.color.fuente ?? "Signika"
    }, "default");
    dice3d.addDicePreset({
      type, system: id, colorset,
      labels: d.caras.map(c => imagen(c)),
      ...(d.relieve ? { bumpMaps: d.caras.map(c => imagen(c, "-relieve")) } : {})
    }, d.forma ?? `d${d.caras.length}`);
  }
}

/** Cuántos símbolos de cada clase han quedado. No cuenta los dados descartados ni los repetidos. */
export function contarSimbolos(tirada) {
  const cuenta = {};
  for (const dado of tirada.dice) {
    const Clase = clases.get(dado.constructor.DENOMINATION);
    if (Clase) for (const r of dado.results) if (r.active) for (const s of simbolos(Clase.CARAS[r.result - 1])) cuenta[s] = (cuenta[s] ?? 0) + 1;
  }
  return cuenta;
}
