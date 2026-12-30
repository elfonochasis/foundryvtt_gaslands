# Diseño de Gaslands: Repostado

- **Objeto y frase guía:** el salpicadero del coche visto desde el asiento, con el yermo al otro lado de la luna. Chapa pintada del color de la escudería, cromo, cuero cosido y esferas.
- **Receta principal:** pieza protagonista. **Recurso prestado:** la forma propia para cada dato.
- **Referencias de tono:** la carretera del cine posapocalíptico y los cuadros de mandos de los juegos de combate sobre ruedas. Solo se toma la idea; el arte es propio.

## Paleta

| Variable | Hex | Función |
|---|---|---|
| `--cuero` | `#1d140f` | Fondo, con la textura de cuero |
| `--negro` | `#0c0806` | Campos y huecos |
| `--medio` / `--blanco` | `#efe3c8` / `#fff6e0` | Texto y títulos, crema de esfera antigua |
| `--tenue` | `#c4ab84` | Texto secundario |
| `--viva` | `#ffb347` | Luz de cuadro: lo encendido, lo elegido y la cifra que importa |
| `--rojo` / `--roja` | `#cf351a` / `#ff8261` | Disparar y peligro. El segundo es para texto sobre oscuro |
| `--team` | variable | Pintura de la escudería. En placas se oscurece al 62 % para que el crema siempre se lea |

## Tipografía

- **Big Shoulders Stencil** (`--pintado`): solo nombres pintados en grande (parasol, escudería, «Siniestro», Gaslands TV). Parte las L, así que no sirve para textos.
- **Big Shoulders Display** (`--rotulo`): títulos y botones, en mayúsculas.
- **Saira Condensed** (`--letra`): datos y lectura. Cuerpo de 16 px, secundario de 15 px y mínimo de 13 px fuera de las esferas.

## Luz y materiales

- Una luz cálida arriba a la izquierda, la misma del render. Los cantos claros van arriba; las sombras, abajo.
- Resplandor solo en lo encendido: tecla activa, pilotos, testigos y luz de fase.
- Separadores: costura en títulos de sección y surco fino entre filas. Nada de cajas por fila.

## Forma de cada tipo de dato

| Dato | Forma |
|---|---|
| Carrocería, marcha y peligro | Esferas. El número se pulsa, los pomos suman y restan, y la aguja barre desde el valor anterior |
| Nombre del vehículo | Parasol de la luna |
| Categoría, escudería y piloto | Pegatinas en el cristal |
| Retrato | Espejo retrovisor |
| En plena activación, en llamas | Testigos del cuadro |
| Otra cifra que cambia | Ventanilla de cuentakilómetros |
| Hacia dónde dispara | Coche en planta con su lado encendido |
| Munición y casillas marcadas | Pilotos |
| Fase de marcha | Luces de cambio |
| Dirección de carrera | Autorradio |
| Plantillas | Cartón crema; ámbar si es trivial, roja si es peligrosa. En la pista usan los mismos tonos |
| Botones | Cromo para avanzar, rojo para disparar, goma para lo demás |

## Piezas de arte (`assets/ui`)

| Archivo | Qué es |
|---|---|
| `salpicadero.webp` | 1440 × 800. Render propio, `tools/render/salpicadero.py`. Esferas y espejo vacíos |
| `pintura.webp` | Máscara de la chapa, para teñirla con `--team` |
| `radio.webp` | 1040 × 200, corte horizontal de 225 px por lado |
| `tornillo.webp` | Esquinas de las placas |
| `yermo.webp` y `assets/mapas/` | 4096 × 4096 para 120 × 120 cm, `tools/render/mapas.py`. Todo lo pintado es plano: lo que tiene volumen es siempre una ficha |
| `assets/pista/` | Firmes, remates, raya y piano. `drawRoads()` los curva sobre el trazado; la pintura se corta dentro de los cruces |
| `chapa.webp`, `cuero.webp` | Texturas `green_metal_rust` y `brown_leather` de Poly Haven (CC0), retocadas |

## Fichas y retratos

- `tools/render/` (Blender): `kit.py` materiales y piezas, `cars.py` vehículos, `props.py` escenografía, `polyhaven.py` descarga lo escaneado.
- Vista cenital a 16 px/mm con el morro hacia abajo. `fit()` ajusta el modelo para que llene su base: lo que se ve es lo que mide.
- Pintura viva con desconchones, óxido escaneado y juntas de panel; polvo en los bajos. Sol cálido y duro, color sin filtro (Khronos PBR Neutral).
- Tuneo macarra en todos: defensas con pinchos, neumáticos de tacos, aletas remachadas, focos y carga encima.

El cuadro se coloca en píxeles de diseño sobre 720 × 400 con `--e`; escala hasta 800 px de ancho y la ventana no baja de 620.

## Wiki

Misma paleta y letras, otra escena: una carretera vista desde arriba (`asfalto.webp`). El índice va pintado en el asfalto y el coche aparca junto a tu página. Cada cabecera es un trozo de yermo con un retrato y el título en la estarcida. Los títulos evitan la L; si hace falta, esa letra va en `--rotulo`.

## Iconos

game-icons.net (CC BY 3.0, autores en `icons/CREDITOS.md`), un solo set, en crema o ámbar.

## Prohibido

- Meter valores o textos en las imágenes.
- Rojo en acciones normales y resplandor en lo que no está encendido.
- Usar `--team` a plena intensidad bajo un texto.

## Decisiones descartadas

- **Terminal de fósforo ámbar** (1.7) y **hormigón del manual** (hasta la 1.6).
- **Cartel de cine** y **señales de carretera**: propuestas de diciembre de 2026; se eligió el salpicadero.
