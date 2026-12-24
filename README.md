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

`/r 3dk` tira tres dados de derrape en el chat (con caras propias en Dice So Nice).

## Qué automatiza

- **Movimiento**: las 9 plantillas y la de patinazo con la forma y medidas del apéndice del manual (pp. 189-191), marchas permitidas, triviales y peligrosas, reparto de cambios, forzar la máquina, patinazos, trompos, marcha atrás, movimiento interrumpido y obstáculos destructibles.
- **Ataque**: arco, alcance y cobertura medidos sobre la escena, munición, críticos, evasión y reglas especiales de las armas.
- **Colisiones**: orientación, reacciones, dados de embestida, peso, arietes, martinete, TIP y rebufo.
- **Pérdida de control, siniestros, explosiones, terreno, descargas, torretas y metas volantes.**
- **Carrera**: rondas, fases, pole, turnos, votos y límites de ronda de cada escenario.
- **Camión de guerra y remolques**: arrastre, empuje marcha atrás y efecto tijera.
- **Campaña**: botín, abolladuras, lesiones, desventaja y sabotaje.

## Qué resuelve la mesa

El sistema muestra la regla, pero lo decide o aplica la mesa en: Esfumarse, Contraataque, Devolver el fuego, Momento de activar criaturas y Camionsaurio, premios del «directo», recogida de banderas, contenedores y zombis, papeles de Entrega exprés, condiciones de victoria por puntos, salida del borde de la mesa y las mejoras de Autopistas salvajes que se pierden durante la partida.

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

Iconos de [game-icons.net](https://game-icons.net), CC BY 3.0: autores en [`icons/CREDITOS.md`](icons/CREDITOS.md). Tipografías Black Ops One y Barlow Condensed (OFL) y Permanent Marker (Apache 2.0): licencias en `fonts/`. Las fichas de vehículos y escenografía son dibujos propios.
