/**
 * Circuitos de ejemplo del manual (p. 125), en mm sobre un tablero de 954 mm: es lo que mide el dibujo cuando el hueco
 * de sus metas volantes es una Recta Larga. Líneas [x, y, rumbo], barreras [x, y, giro] y escombros [x, y, giro, ancho, fondo].
 */
export const CIRCUITS = {
  ocho: {
    name: "Figura de ocho (p. 125)",
    lines: [
      [232, 219, 45],
      [704, 695, 45],
      [675, 231, 135],
      [216, 695, 135],
    ],
    walls: [
      [654, 75, -25.5],
      [759, 45, -5],
      [859, 76, 39],
      [776, 534, 85.5],
      [108, 548, 70.5],
      [382, 781, -2.5],
      [642, 855, 50],
      [728, 914, 9],
      [828, 891, -31.5],
    ],
    rocks: [
      [601, 407, 31.5, 95, 60],
      [526, 650, -2, 130, 80],
      [329, 486, 70.5, 120, 70],
    ],
  },
  lagrima: {
    name: "Forma de lágrima (p. 125)",
    loop: -1, // vuelve a la salida por el otro lado
    lines: [
      [203, 219, 45],
      [516, 657, 45],
      [637, 330, 173],
    ],
    walls: [
      [355, 159, 16],
      [134, 376, 80.5],
      [148, 485, 87.5],
      [644, 142, -25.5],
      [749, 111, -5],
      [849, 143, 39],
      [474, 817, 50],
      [558, 877, 9],
      [661, 864, -23],
    ],
    rocks: [
      [441, 206, -89.5, 95, 70],
      [494, 426, 70, 130, 80],
      [686, 519, -2, 130, 80],
      [893, 240, -90, 120, 70],
    ],
  },
};
/** El tablero del dibujo va centrado en la mesa de 120 cm: queda sitio para la parrilla. */
export const OFF = (1200 - 954) / 2;
