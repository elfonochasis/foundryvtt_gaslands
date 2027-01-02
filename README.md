[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/B0B83H7BQ)

# Gaslands: Repostado para Foundry VTT

> **No oficial.** Sistema hecho por un aficionado, sin relación con la editorial. *Gaslands: Repostado* y sus textos pertenecen a sus autores y editoriales; para jugar necesitas los manuales originales. El sistema lo recuerda al iniciar un mundo.

[![Última versión](https://img.shields.io/github/v/release/elfonochasis/foundryvtt_gaslands?label=versi%C3%B3n)](https://github.com/elfonochasis/foundryvtt_gaslands/releases/latest)
![Foundry v13–v14](https://img.shields.io/badge/Foundry-v13%20%E2%80%93%20v14-orange)
[![Descargas](https://img.shields.io/github/downloads/elfonochasis/foundryvtt_gaslands/total?label=descargas)](https://github.com/elfonochasis/foundryvtt_gaslands/releases)

Sistema **no oficial** para jugar a *Gaslands: Repostado* (HT Publishers) en Foundry VTT 14, compatible con la 13. Hace falta el manual: aquí solo hay valores de juego y resúmenes breves con su página.

## Wiki

**[Abrir la wiki](https://elfonochasis.github.io/foundryvtt_gaslands/wiki/)**. Explica cómo se usa el sistema y enseña todo lo que lleva dentro: vehículos, armas, mejoras, ventajas, patrocinadores, plantillas, escenarios y obstáculos, con su página del manual. El **modo revisión** marca cada entrada como correcta o dudosa y prepara un informe.

## Capturas

<p align="center"><img src="docs/capturas/vehiculo.webp" alt="Salpicadero del vehículo con carrocería, marcha y peligro" width="440"> <img src="docs/capturas/tanque.webp" alt="Hoja de un tanque" width="440"> <img src="docs/capturas/escuderia.webp" alt="Hoja de escudería: garaje, votos, patrocinio y campaña" width="440"> <img src="docs/capturas/patrocinador-y-arma.webp" alt="Fichas de patrocinador y de arma" width="440"></p>

## Instalar

En Foundry: **Sistemas de juego → Instalar sistema → URL del manifiesto**

```
https://github.com/elfonochasis/foundryvtt_gaslands/releases/latest/download/system.json
```

## Primera partida

1. Abre la **dirección de carrera** (`Mayús + G`). La pestaña *Preparar* lleva los pasos en orden.
2. **La pista**: *Nueva pista* crea la escena a escala (1 casilla = 1 cm) sobre uno de los mapas incluidos (yermo, autopista abandonada o arena de hormigón), con tu propio mapa o con uno de los dos circuitos de ejemplo del manual (p. 125) ya montado. Las líneas de salida, metas volantes y meta se añaden, mueven, reordenan y quitan desde la lista; también puedes arrastrarlas con la herramienta de dibujo. *Cambiar el mapa* pone otra imagen en la escena abierta. *Ajustar la escala* pone cualquier mapa a la medida de las plantillas (1 casilla = 1 cm).
   - **Diseñar circuito** (también en los controles de ficha) abre la herramienta de trazado:
     - **Carretera:** pinta a pulso o punto a punto, en asfalto, autopista o tierra, y cambia el ancho con la rueda. Al volver al primer punto se cierra el circuito. *Retocar el trazado* mueve, añade o quita puntos; metas y quitamiedos se van con ella.
     - **Salida y metas:** se centran y se cruzan solas en la carretera. La rueda les da la vuelta.
     - **Arcenes:** quitamiedos y barreras se pegan al borde del asfalto, de un punto a otro o en el exterior de todas las curvas. Nunca tapan un cruce ni una meta. Si arrastras uno a la calzada, vuelve al arcén; con `Alt` se queda donde lo pongas.
     - **Obstáculos:** los que cita el manual (p. 87). No se pueden montar unos sobre otros.
     - **Borrar** y **Deshacer** hasta 30 pasos.
     - La carretera es decorado, salvo que marques «El asfalto cuenta como Pavimento» (p. 86).
3. **Quién corre**: crea una **Escudería** por jugador, elige quién la lleva (jugador, director o máquina) y marca los vehículos que compiten. Cada jugador puede apuntar los suyos desde este panel o desde su hoja. Los vehículos se compran en la hoja de escudería y se equipan en su pestaña *Taller*.
4. **Parrilla de salida**: *Colocar en la pista* los ordena por turnos desde la pole, en filas tan anchas como el número de jugadores (p. 126). Después, **¡Arrancar motores!**

| Atajo | Acción |
|---|---|
| `Mayús + M` | Paso de movimiento del vehículo seleccionado |
| `Mayús + A` | Paso de ataque |
| `Mayús + F` | Fin de activación (comprueba pérdidas de control) |
| `Mayús + R` | Alcances y arcos |
| `Mayús + Z` | Deshacer el movimiento |
| `Mayús + G` | Dirección de carrera |

El botón «Tirar dados de derrape» de los controles de fichas (o `/r 3dk` en el chat) usa las caras del manual: peligro, trompo, patinazo y cambio. Con Dice So Nice los dados de derrape son negros, los de ataque rojos y los de evasión crema. Los símbolos los ve toda la mesa, tenga cada cual los dados que tenga. El resultado aparece cuando los dados se paran; si prefieres verlo al momento, activa «mostrar los mensajes de inmediato» en Dice So Nice.

## Qué automatiza

- **Turnos**: una barra fija dice a quién le toca, en qué fase, cuántos vehículos le quedan a cada escudería y qué falta por resolver, con el botón que toca pulsar. No se puede activar fuera de turno, con otro vehículo a medias, sin la marcha de la fase o por segunda vez; tampoco atacar antes de moverse ni pasar con vehículos por activar (pp. 19-20). El turno espera a que se cierren choques, siniestros y pérdidas de control. El director puede saltarse el orden, siempre tras confirmarlo.
- **Rivales automáticos**: «Añadir rival automático» compra una escudería con equipo del manual y la despliega; cualquier escudería puede pasar a la máquina o volver a una persona en plena carrera. Dificultad fácil, normal o difícil: cambia lo bien que decide, no los dados ni las reglas. El manual no trae reglas de juego en solitario, así que el criterio de conducción es del sistema. Necesitan al director conectado y con la escena abierta.
- **Movimiento**: las 9 plantillas y la de patinazo con la forma y medidas del apéndice del manual (pp. 189-191), marchas permitidas, triviales y peligrosas, reparto de cambios, forzar la máquina, patinazos, trompos, marcha atrás, movimiento interrumpido y obstáculos destructibles.
  - El panel guía en cuatro pasos (plantilla, colocar, dados, ataque). Sobre la pista se ven la plantilla, la silueta del vehículo en su posición final y contra qué choca. Con el panel activo: `←` `→` para el lado, cifras para los dados e `Intro` para seguir. También se puede pulsar la silueta blanca para cambiar de lado.
  - El vehículo recorre la plantilla en todas las pantallas (no con «reducir movimiento» activado en el sistema).
  - Con «Si la tocas, la usas» desactivada (p. 38), cada plantilla se ve sobre la pista antes de elegirla.
- **Ataque**: arco, alcance y cobertura medidos sobre la escena, munición, críticos, evasión y reglas especiales de las armas.
- **Colisiones**: orientación, reacciones, dados de embestida, peso, arietes, martinete, TIP y rebufo.
- **Pérdida de control, siniestros, explosiones, terreno, descargas, torretas y metas volantes.**
- **Carrera**: rondas, fases, pole, turnos, votos y límites de ronda de cada escenario.
- **Camión de guerra y remolques**: arrastre, empuje marcha atrás y efecto tijera.
- **Escenografía viva**: recogida de zombis, contenedores (con su regalo), reciclaje y banderas al pasar por encima; la carga cae al quedar siniestrado.
- **Borde de la mesa**: avisa si la plantilla sale del área de juego y propone descalificar (p. 86).
- **Esfumarse, Contraataque y Devolver el fuego**: un botón en el chat cuando toca usarlos.
- **Campaña**: botín, abolladuras, lesiones, desventaja y sabotaje.

## Escenarios

En la pestaña **Pista** de la dirección de carrera, «Preparar el escenario» coloca sobre la escena lo que pide el manual (puntos de reaparición, banderas, torretas, contenedores, zombis, criaturas, nubes tóxicas, barricadas y pantanos), comprobando las distancias. Durante la partida el sistema lleva solo:

| Escenario | Qué hace |
|---|---|
| Carrera mortal | Metas en orden, igualación por votos, entrega de la pole y reaparición sobre la última meta |
| Capturar la bandera, Incursión desértica | Recoger, soltar y contar banderas; victoria por alcance al punto propio |
| Banderas movedizas | Puntos por banderas ajenas y aviso para reponer la propia en cada fase |
| El directo | Premios especiales reclamados solos, cuota de pantalla y votos como puntos |
| Salvamento, Carroñeros, Zombis | Despojos, ganchos, cajas de botín, recuento, límite de rondas y botín de temporada |
| Entrega exprés | Resguardos secretos e intercambio, salidas numeradas, mesa nueva y entrada por fases |
| Revolución | Pieza secreta por jugador, emisor señalado en la escena y cambio por resistencia |
| Caza mayor | Furia, rugido, sangre ácida, trofeos y criaturas llevadas al punto |
| Choque de Monster Trucks | Aplastado, banderas en los puntos cardinales y reaparición gratis por ronda |
| Comandante de tanque | Munición infinita, repetición a quemarropa, votos especiales y trofeos |
| Camionsaurio | Activación por 3 votos, cobardía, testimonio de valor y puntos por vehículos comidos |
| Autopistas salvajes | Bandos y pole alterna, escape del camión, mejoras especiales y su pérdida, tormenta, emboscada y mesas encadenadas |

Al cumplirse una condición de victoria se publica el resultado. El director puede corregir PV, votos, pole y turno desde el mismo panel.

## Qué resuelve la mesa

Colocar la escenografía decorativa, decidir si «El escenario lo permite» al salir por un borde no previsto, el botín general de la p. 161, y en Autopistas salvajes qué mejoras especiales siguen disponibles entre partidas.

## Erratas y lecturas del manual

| Tema | El manual dice | Aquí |
|---|---|---|
| Coste del helicóptero | 30 (p. 68) y 40 (p. 183) | 30 |
| Coste del monster truck | 25 (p. 68) y 30 (p. 183) | 25 |
| Rayo de la muerte | La tabla no lo marca como restringido; su descripción sí (p. 75) | Solo Mishkin |
| Siniestros de vehículos pesados | «se añade uno del total» (p. 162), pero la tabla empieza en 0 | Se resta 1 |
| Alcance de las explosiones | No se indica en la p. 44; alcance medio en la p. 87 | Alcance medio |
| Autobús, tanque y otras fichas del apéndice | Algunas no coinciden con las tablas | Valen las tablas |
| Nuevo emisor en Revolución en directo (p. 141) | Lo revela quien tiene la pole y, a la vez, quien puntúa | Lo revela quien tiene la pole |
| Autopistas salvajes 3: vehículos que salen antes que el camión | No se indica su número | Borde de la mesa normal (p. 86) |
| Escala de los circuitos de ejemplo (p. 125) | El dibujo no la indica | El hueco de cada meta volante es una Recta Larga (p. 124): el tablero mide 95 × 95 cm y los coches dibujados salen de 3 × 6 cm. Va centrado en la mesa de 120 × 120 cm |
| Barreras de los circuitos de ejemplo (p. 125) | El dibujo las deja sueltas y no traza la carretera | La carretera es un trazado propio que une las metas en el orden del dibujo, y cada barrera va al arcén libre más cercano a su sitio |
| Peso y cualidades de cajas, bombonas y cajas de munición (p. 87) | Solo dice que las dos últimas pueden explotar | Peso medio, como los bidones, y destructibles |
| Tamaño de barreras, escombros y postes | No se indica | El del dibujo de la p. 125: barreras de 9,5 cm de largo, escombros de 9,5 a 13 cm y postes de 3 cm |
| Peso de los escombros (p. 56) | No se cita | Pesado, como las rocas |
| Sin tripulación en 1ª y 2ª (p. 82) | Ninguna plantilla es peligrosa en esas marchas | Elige el jugador de la izquierda y no se tiran dados (p. 38) |

Todos los valores se pueden cambiar en la hoja de cada vehículo u objeto.

## Traducir

Todo el texto del sistema está en `lang/es.json`. Para traducirlo, copia ese archivo como `lang/xx.json` (con el código del idioma), traduce los textos sin tocar las claves ni lo que va entre llaves, como `{nombre}`, y añádelo a `languages` en `system.json`. Los pasos y detalles están en la [wiki](https://github.com/elfonochasis/foundryvtt_gaslands/wiki/Traducir). Las traducciones son bienvenidas como *pull request*.

## Soporte y otros sistemas

Dentro de Foundry, en **Configurar ajustes → Gaslands: Repostado (no oficial) → Soporte y otros sistemas** o con los botones de la sección **Soporte y comunidad** de la pestaña de ajustes, tienes:

- **Informar de un error:** abre una [incidencia en GitHub](https://github.com/elfonochasis/foundryvtt_gaslands/issues) o un correo a [elfonochasis@gmail.com](mailto:elfonochasis@gmail.com) con el diagnóstico ya rellenado (versiones, módulos activos y últimos errores de la consola). También puedes copiarlo para pegarlo donde quieras.
- **Más sistemas y módulos:** el catálogo del [recopilatorio](https://github.com/elfonochasis/recopilatorio_foundryvtt), con lo que ya usas marcado, aviso cuando hay una versión nueva y el manifiesto de cada uno listo para copiar.
- **Apoyar el proyecto** en [Ko-fi](https://ko-fi.com/elfonochasis): todo esto se hace en ratos libres y es gratis.

## Desarrollo

```
npm ci
npm test
npm run build:packs
npm run build:wiki
```

Los compendios y la wiki se generan desde `module/data/`; los textos de la guía están en `tools/wiki/guia.mjs` y las erratas salen de este README. `node tools/build_wiki.mjs --salida <carpeta>` hace una copia de la wiki que se puede publicar en cualquier sitio. Cada commit en `main` ejecuta las pruebas y publica una release instalable (`.github/workflows/release.yml`).

Las capturas de `docs/capturas` se generan sin Foundry, con las plantillas reales y los datos de los compendios: `npm install --no-save handlebars jsdom playwright` y `node tools/capturas/capturar.mjs` (Chrome o Chromium; ruta en `CHROME` si no se encuentra). Qué se captura está en `tools/capturas/capturas.config.mjs`.

## Créditos

*Gaslands* es un juego de Mike Hutchinson (Planet Smasher Games), publicado por Osprey Games y en español por HT Publishers. Este proyecto no está afiliado a ellos ni cuenta con su respaldo.

Iconos de [game-icons.net](https://game-icons.net), CC BY 3.0: autores en [`icons/CREDITOS.md`](icons/CREDITOS.md). Tipografías Big Shoulders y Saira Condensed (OFL): licencias en `fonts/`. Texturas, cielo y modelos escaneados (bidones, garrafas, neumáticos, cajas, rocas y fruta) de [Poly Haven](https://polyhaven.com) (CC0). Guía visual en [`DESIGN.md`](DESIGN.md). Vehículos, escenografía, mapas y dados son creaciones propias: modelos 3D y mapas generados con `tools/render/`, dados con `tools/build_dice.py`.
