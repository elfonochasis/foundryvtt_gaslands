# Gaslands: Repostado para Foundry VTT

Sistema **no oficial** para jugar a *Gaslands: Repostado* (HT Publishers) en Foundry VTT 14, compatible con la 13. Hace falta el manual: aquí solo hay valores de juego y resúmenes breves con su página.

## Instalar

En Foundry: **Sistemas de juego → Instalar sistema → URL del manifiesto**

```
https://github.com/elfonochasis/foundryvtt_gaslands/releases/latest/download/system.json
```

## Primera partida

1. Abre la **dirección de carrera** (`Mayús + G`) → pestaña *Pista* → *Crear una pista nueva*. La escena queda a escala real: 1 casilla = 1 cm.
2. Crea un actor **Escudería** por jugador y dale permiso de propietario. Elige patrocinador y compra vehículos desde la propia hoja.
3. En cada vehículo, pestaña *Taller*: armas, mejoras y ventajas. Coste, casillas y restricciones se comprueban solos.
4. *Desplegar en pista* en la hoja de escudería, elige escenario y pulsa **¡Arrancar motores!**

| Atajo | Acción |
|---|---|
| `Mayús + M` | Paso de movimiento del vehículo seleccionado |
| `Mayús + A` | Paso de ataque |
| `Mayús + F` | Fin de activación (comprueba pérdidas de control) |
| `Mayús + R` | Alcances y arcos |
| `Mayús + Z` | Deshacer el movimiento |
| `Mayús + G` | Dirección de carrera |

El botón «Tirar dados de derrape» de los controles de fichas (o `/r 3dk` en el chat) usa las caras del manual: peligro, trompo, patinazo y cambio. Con Dice So Nice los dados de derrape son negros, los de ataque rojos y los de evasión azules.

## Qué automatiza

- **Movimiento**: las 9 plantillas y la de patinazo con la forma y medidas del apéndice del manual (pp. 189-191), marchas permitidas, triviales y peligrosas, reparto de cambios, forzar la máquina, patinazos, trompos, marcha atrás, movimiento interrumpido y obstáculos destructibles.
- **Ataque**: arco, alcance y cobertura medidos sobre la escena, munición, críticos, evasión y reglas especiales de las armas.
- **Colisiones**: orientación, reacciones, dados de embestida, peso, arietes, martinete, TIP y rebufo.
- **Pérdida de control, siniestros, explosiones, terreno, descargas, torretas y metas volantes.**
- **Carrera**: rondas, fases, pole, turnos, votos y límites de ronda de cada escenario.
- **Camión de guerra y remolques**: arrastre, empuje marcha atrás y efecto tijera.
- **Escenografía viva**: recogida de zombis, contenedores (con su regalo), reciclaje y banderas al pasar por encima; la carga cae al quedar siniestrado.
- **Borde de la mesa**: avisa si la plantilla sale del área de juego y propone descalificar (p. 86).
- **Esfumarse, Contraataque y Devolver el fuego**: un botón en el chat cuando toca usarlos.
- **Campaña**: botín, abolladuras, lesiones, desventaja y sabotaje.

## Qué resuelve la mesa

El sistema muestra la regla, pero lo decide o aplica la mesa en: momento de activar criaturas y Camionsaurio, premios del «directo», entrega de banderas y carga, papeles de Entrega exprés, condiciones de victoria por puntos y las mejoras de Autopistas salvajes que se pierden durante la partida.

## Erratas y lecturas del manual

| Tema | El manual dice | Aquí |
|---|---|---|
| Coste del helicóptero | 30 (p. 68) y 40 (p. 183) | 30 |
| Coste del monster truck | 25 (p. 68) y 30 (p. 183) | 25 |
| Rayo de la muerte | La tabla no lo marca como restringido; su descripción sí (p. 75) | Solo Mishkin |
| Siniestros de vehículos pesados | «se añade uno del total» (p. 162), pero la tabla empieza en 0 | Se resta 1 |
| Alcance de las explosiones | No se indica en la p. 44; alcance medio en la p. 87 | Alcance medio |
| Autobús, tanque y otras fichas del apéndice | Algunas no coinciden con las tablas | Valen las tablas |
| Sin tripulación en 1ª y 2ª (p. 82) | Ninguna plantilla es peligrosa en esas marchas | Elige el jugador de la izquierda y no se tiran dados (p. 38) |

Todos los valores se pueden cambiar en la hoja de cada vehículo u objeto.

## Desarrollo

```
npm ci
npm test
npm run build:packs
```

Los compendios se generan desde `module/data/`. Cada commit en `main` ejecuta las pruebas y publica una release instalable (`.github/workflows/release.yml`).

## Créditos

*Gaslands* es un juego de Mike Hutchinson (Planet Smasher Games), publicado por Osprey Games y en español por HT Publishers. Este proyecto no está afiliado a ellos ni cuenta con su respaldo.

Iconos de [game-icons.net](https://game-icons.net), CC BY 3.0: autores en [`icons/CREDITOS.md`](icons/CREDITOS.md). Tipografías Bebas Neue, Black Ops One, Barlow Condensed y EB Garamond (OFL): licencias en `fonts/`. Vehículos, escenografía, dados y texturas son creaciones propias: modelos 3D generados con `tools/render/`, dados con `tools/build_dice.py`.
