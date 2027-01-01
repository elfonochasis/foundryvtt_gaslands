import { t as tr, registraDatos } from "./i18n.mjs";
/** Reglas puras de los escenarios: premios especiales, final de partida, bordes y botín. Sin dependencias de Foundry. */
const top = (T, f) => {
  const m = Math.max(0, ...T.map(f));
  return m ? T.filter((t) => f(t) === m).map((t) => t.id) : [];
};
/**
 * ¿Ha terminado el escenario? Devuelve null o { win: [ids], why }.
 * when: "ahora" | "fase" | "fin" (tras la última ronda). teams: [{ id, vp, cargo, best, alive, near, far, first }]
 */
export function verdict(id, { teams: T, when = "ahora", boxes = 0, zombies = 99, beasts = 0 }) {
  const alive = T.filter((t) => t.alive),
    multi = T.length > 1,
    reach = (n, why) => {
      const L = T.filter((t) => t.vp >= n);
      return L.length ? { win: top(L, (t) => t.vp), why } : null;
    },
    most = (f, why) => ({ win: top(T, f), why });
  const last =
      when !== "ahora" && multi && alive.length === 1
        ? { win: alive.map((t) => t.id), why: tr("gaslands.UI.EsLaUnicaEscuderiaConVehiculos") }
        : null,
    end = when === "fin";
  switch (id) {
    case "carrera-callejera":
    case "carrera-mortal":
      return last;
    case "arena-mortal": // sin reapariciones (p. 130): si caen todos a la vez, no puede ganar nadie
      return when !== "ahora" && !alive.length ? { win: [], why: tr("gaslands.UI.NoQuedaNingunVehiculoEnJuego") } : last;
    case "capturar-bandera": {
      const L = T.filter((t) => t.best >= 2);
      return L.length ? { win: L.map((t) => t.id), why: tr("gaslands.UI.UnoDeSusVehiculosLlevaDos") } : null;
    }
    case "banderas-movedizas":
      return reach(3, tr("gaslands.UI.LlegaA3PuntosDeVictoria"));
    case "directo":
      return reach(15, tr("gaslands.UI.LlegaA15PuntosDeVictoria"));
    case "salvamento":
      return end || (when === "fase" && T.reduce((n, t) => n + t.alive, 0) <= 1)
        ? most((t) => t.cargo, tr("gaslands.UI.ReuneMasPuntosDeReciclaje"))
        : null;
    case "entrega":
      return when === "vacia" && T.some((t) => t.vp >= 2)
        ? { win: T.filter((t) => t.first).map((t) => t.id), why: tr("gaslands.UI.FueLaPrimeraEnSumar2") }
        : null;
    case "carroneros":
      return end || (boxes && T.some((t) => t.cargo > boxes / 2)) ? most((t) => t.cargo, tr("gaslands.UI.TieneMasContenedores")) : null;
    case "revolucion":
      return reach(3, tr("gaslands.UI.LlegaA3PuntosDeVictoria")) ?? (end ? most((t) => t.vp, tr("gaslands.UI.TieneMasPuntosDeVictoria")) : null);
    case "zombis":
      return end || zombies < 10 || T.some((t) => t.cargo >= 20) || last ? most((t) => t.cargo, tr("gaslands.UI.HaCapturadoMasZombis")) : null;
    case "caza-mayor": {
      if (!beasts) return most((t) => t.vp, tr("gaslands.UI.NoQuedanCriaturasYTieneMas"));
      const L = T.filter((t) => t.near >= Math.min(2, beasts));
      return L.length ? { win: L.map((t) => t.id), why: tr("gaslands.UI.HaLlevadoALasCriaturasHasta") } : null;
    }
    case "incursion": {
      const L = T.filter((t) => t.near >= 2);
      return L.length
        ? { win: L.map((t) => t.id), why: tr("gaslands.UI.TieneDosBanderasAAlcanceCorto") }
        : end
          ? most((t) => t.far, tr("gaslands.UI.TieneMasBanderasAAlcanceMedio"))
          : null;
    }
    case "choque-monster":
      return (
        (when !== "ahora" ? reach(5, tr("gaslands.UI.LlegaA5PuntosDeVictoria")) : null) ??
        (end ? most((t) => t.vp, tr("gaslands.UI.TieneMasPuntosDeVictoria")) : null)
      );
    case "comandante":
      return reach(3, tr("gaslands.UI.ReuneTresTrofeos"));
    case "camionsaurio":
      return (
        reach(T.length === 2 ? 3 : 5, tr("gaslands.UI.LlegaAPPuntosDeVictoria", { p: T.length === 2 ? 3 : 5 })) ??
        (end ? most((t) => t.vp, tr("gaslands.UI.TieneMasPuntosDeVictoria")) : null)
      );
  }
  return null;
}
/** ¿Se cumple el premio n (p. 134)? events: sucesos recién ocurridos; el resto, estado del vehículo activo. */
export function prizeMet(n, { active = false, gear = 0, maxGear = 6, pole = false, events = [] }) {
  if (!active) return false;
  const ev = (k) => events.includes(k);
  if (n === 3) return true;
  if (n === 4) return gear >= 3;
  if (n === 6) return pole;
  if (n >= 15) return gear === maxGear;
  return ev(
    { 5: "centro", 7: "sin-peligro", 8: "peligrosa", 9: "lateral", 10: "pc", 11: "ocho", 12: "vuelco", 13: "siniestro", 14: "explosion" }[
      n
    ],
  );
}
export const SIDES = { norte: "Arriba", sur: "Abajo", oeste: "Izquierda", este: "Derecha" },
  OPPOSITE = { norte: "sur", sur: "norte", este: "oeste", oeste: "este" };
/** Bordes de la mesa (rect: {x0,y0,x1,y1}) que toca o sobrepasa un polígono. */
export const sidesTouched = (poly, R, tol = 1.5) => {
  const x = poly.map((p) => p[0]),
    y = poly.map((p) => p[1]);
  return [
    ["oeste", Math.min(...x) <= R.x0 + tol],
    ["este", Math.max(...x) >= R.x1 - tol],
    ["norte", Math.min(...y) <= R.y0 + tol],
    ["sur", Math.max(...y) >= R.y1 - tol],
  ]
    .filter((s) => s[1])
    .map((s) => s[0]);
};
/** Bordes por los que el camión de guerra escapa (pp. 168-173). side: borde de los viajeros (o de entrada). */
export const goalSides = (id, side) =>
  !side
    ? []
    : id === "autopistas-2a"
      ? [side]
      : id === "autopistas-2b"
        ? Object.keys(SIDES).filter((s) => s !== side && s !== OPPOSITE[side])
        : [OPPOSITE[side]];
/** Número con el que sale un vehículo (p. 137): 1 para el líder y su fase, 2 la siguiente… */
export const exitNumber = (tick, lead, id, truck = false) =>
  Math.min(6, id === "autopistas-3" ? (truck ? 1 : Math.max(2, tick - lead + 1)) : Math.max(1, tick - lead + 1));
/** Reaparecer en Autopistas salvajes 3 (p. 174): coste según los PV de los viajeros, o null si no se puede. */
export const banditRespawn = (vp) => (vp <= 0 ? 1 : vp === 1 ? 2 : null);
/** Botín del escenario en temporada televisada: { dice, plus, max } por unidades. */
export function lootOf(id, { cargo = 0, vp = 0, out = 0, own = false }) {
  if (id === "salvamento") return { dice: 0, plus: cargo, max: Infinity };
  if (id === "carroneros") return { dice: cargo, plus: cargo, max: 20 };
  if (id === "zombis") return { dice: 0, plus: cargo, max: 20 };
  if (id === "entrega") return { dice: out + vp + (own && vp >= 2 ? 4 : 0), plus: 0, max: Infinity };
  return null;
}
/** Pole por bandos (Autopistas salvajes): alterna viajeros y pandilleros, y rota entre estos. */
export function sidePole(order, pole, travellers, lastBandit = "") {
  if (!order.includes(travellers) || order.length < 2) return order[(order.indexOf(pole) + 1) % order.length];
  if (pole !== travellers) return travellers;
  const B = order.filter((o) => o !== travellers);
  return B[(B.indexOf(lastBandit) + 1) % B.length];
}
/** Puntos de un círculo o rejilla para el despliegue automático. */
export const ringPoints = ([x, y], r, n, a0 = -90) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((a0 + (i * 360) / n) * Math.PI) / 180;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
export function gridPoints(R, n, rnd = Math.random) {
  const W = R.x1 - R.x0,
    H = R.y1 - R.y0,
    c = Math.ceil(Math.sqrt((n * W) / H)),
    f = Math.ceil(n / c);
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / c),
      k = row === f - 1 ? n - c * (f - 1) : c;
    return [R.x0 + (W * ((i % c) + 0.5 + (rnd() - 0.5) * 0.5)) / k, R.y0 + (H * (row + 0.5 + (rnd() - 0.5) * 0.5)) / f];
  });
}

registraDatos({ SIDES });
