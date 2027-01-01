import { registraDatos } from "../i18n.mjs";
/**
 * Circuitos de ejemplo del manual (p. 125), en mm sobre un tablero de 954 mm: es lo que mide el dibujo cuando el hueco
 * de sus metas volantes es una Recta Larga. Carreteras: puntos del eje, trazado propio entre las metas
 * del dibujo. Líneas [x, y, rumbo], barreras [x, y, giro] y escombros [x, y, giro, ancho, fondo].
 */
export const CIRCUITS = {
  ocho: {
    name: "Figura de ocho (p. 125)",
    roads: [
      [
        [-183, -196],
        [103, 91],
        [232, 219],
        [468, 455],
        [704, 695],
        [761, 749],
        [855, 770],
        [935, 684],
        [940, 507],
        [931, 278],
        [840, 189],
        [732, 187],
        [675, 231],
        [450, 456],
        [216, 695],
        [54, 861],
        [-190, 1100],
      ],
    ],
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
    roads: [
      [
        [-183, -196],
        [-49, -36],
        [203, 219],
        [278, 444],
        [516, 657],
        [585, 727],
        [738, 751],
        [932, 584],
        [910, 381],
        [785, 300],
        [637, 330],
        [470, 340],
        [350, 325],
        [262, 268],
      ],
    ],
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

registraDatos({ CIRCUITS });
