# Diseño de Gaslands: Repostado

- **Objeto y frase guía:** el terminal de boxes de Gaslands TV, una pantalla de fósforo ámbar donde cada vehículo se ve en planta, con sus armas donde van montadas.
- **Receta principal:** terminal. **Recurso prestado:** la forma propia para cada dato, sacada de las plantillas y tarjetas del manual (pp. 28-30 y 186-191).

## Paleta

| Variable | Hex | Función |
|---|---|---|
| `--fondo` | `#0b0703` | Pantalla |
| `--celda` | `#171007` | Campos y zonas hundidas |
| `--linea` | `#61400f` | Rejilla y bordes en reposo |
| `--tenue` | `#bd8638` | Texto secundario, borde de botón |
| `--medio` | `#eeb04e` | Texto |
| `--viva` | `#ffc247` | Lo activo, los títulos y la cifra que importa. En vídeo inverso lleva texto negro |
| `--alarma` | `#ff5a42` | Solo peligro: último marcador, pérdida de control, siniestro, reglas incumplidas, plantilla peligrosa y daño |
| `--team` | variable | Color de la escudería. Solo como franja o cuadrado: es un dato, no decoración |

El ámbar viene del rótulo «Repostado» y el rojo, de «¡Ventana de colisión!».

## Tipografía

Iosevka, una sola fuente (OFL, en `fonts/`). La jerarquía sale del tamaño, del peso (500, 700 y 900), de las mayúsculas y del vídeo inverso. Cuerpo de 14 px, secundario de 13 px y mínimo de 12,5 px. Cifras de turno de 25 a 34 px.

## Bordes, luz y materiales

- Esquinas rectas y filete de 1 px compartido entre celdas pegadas. Nada de tarjetas sueltas ni sombras interiores.
- Títulos de sección con filete discontinuo, como el de las tarjetas de vehículo.
- Resplandor solo en el rótulo con el nombre. Barrido de líneas casi invisible y sin parpadeo.
- Lo desactivado lleva rayado diagonal, para no depender solo del color.

## Forma de cada tipo de dato

| Dato | Forma |
|---|---|
| Nombre | Barra en vídeo inverso a todo el ancho, con el peso a la derecha |
| Armas y arcos | Vehículo en planta con plantillas de disparo apoyadas en cada borde. Encendida si hay algo montado |
| Marcha y fase | Escalera que se ensancha de 1 a 6, la de las plantillas de movimiento |
| Peligro | Triángulos. El último, en rojo, es el que hace perder el control |
| Carrocería | Casillas, en dos filas a partir de 15. Perdidas, tachadas |
| Munición | Cartuchos |
| Plantillas | Trivial rellena, normal a línea, peligrosa en rojo. En la pista usan los mismos tonos |
| Dados de ataque | Impacto relleno, crítico relleno con doble marco, fallo apagado |

## Piezas de arte

- `assets/ui/rodada.webp`: rodada del rótulo de Gaslands TV, como máscara.
- `assets/ui/yermo.webp`: mapa por defecto. No forma parte de la interfaz.
- Fotos y fichas de vehículos pasan por `--mono` y las siluetas blancas por `--tinte`. Los archivos siguen a color y en la pista se ven así.
- Todo lo demás es CSS o SVG.

## Iconos

game-icons.net (CC BY 3.0, autores en `icons/CREDITOS.md`), siempre un solo set.

## Prohibido

- Otra fuente, un tercer color de interfaz o esquinas redondeadas (salvo el aro de la torreta).
- Rojo para acciones normales: «Atacar» y «¡Fuego!» son ámbar.
- Texturas de papel u hormigón, brochazos y letra gastada: eran la dirección anterior.
- Animaciones de parpadeo y ruido de pantalla.

## Decisiones descartadas

- **Expediente en hormigón** (versiones 1.x hasta la 1.6): era la maqueta del manual llevada a la ventana, y resultaba clara y plana junto al mapa.
- **Carcasa de monitor alrededor de la ficha:** quita sitio útil y no aguanta el cambio de tamaño.
- **Fósforo verde:** más tópico y sin relación con el manual.
