/** Textos escritos a mano de la wiki: la guía y la revisión. Lo demás sale de module/data. */
const fig = (img, w, h, alt, pie, cls = "") =>
  `<figure class="${cls}"><img src="img/${img}.webp" width="${w}" height="${h}" alt="${alt}" loading="lazy"><figcaption>${pie}</figcaption></figure>`;
const k = (t) => `<kbd>${t}</kbd>`;
const MANIFIESTO = "https://github.com/elfonochasis/foundryvtt_gaslands/releases/latest/download/system.json";

/** [ancla, título del menú, título pintado, retrato, entradilla, cuerpo] */
export const GUIA = [
  [
    "primera-carrera",
    "Primera carrera",
    "Arranca",
    "coche",
    "De la instalación a la bandera a cuadros. Todo sale de una ventana: la dirección de carrera.",
    `<h2 id="instalar">Instala el sistema</h2>
<p>En Foundry, abre <b>Sistemas de juego → Instalar sistema</b>, pega esta dirección en <b>URL del manifiesto</b> y crea un mundo con el sistema. Funciona en Foundry 13 y 14.</p>
<div class="copia"><code id="manifiesto">${MANIFIESTO}</code><button type="button" data-copia="manifiesto">Copiar dirección</button></div>
<p>Ten el manual a mano: el sistema trae los valores de juego y resúmenes cortos con su página, no las reglas completas.</p>
<h2 id="montar">Monta la carrera</h2>
<div class="par"><div><p>Pulsa ${k("Mayús + G")} para abrir la <b>dirección de carrera</b>. La pestaña <b>Preparar</b> lleva los pasos en orden.</p>
<ol class="pasos">
<li><b>Elige escenario</b> en el desplegable de arriba. Para empezar, <a href="#carrera-callejera">Carrera callejera</a>.</li>
<li><b>La pista.</b> <b>Nueva pista</b> crea la escena ya a escala. Para no trazar nada, elige uno de los dos circuitos de ejemplo del manual.</li>
<li><b>Quién corre.</b> <b>Nueva escudería</b> para cada persona y <b>Añadir rival automático</b> si queréis correr contra la máquina. Marca los vehículos que compiten.</li>
<li><b>Parrilla de salida.</b> <b>Sortear la pole</b> y <b>Colocar en la pista</b>: los vehículos se ordenan solos tras la línea.</li>
<li><b>¡Arrancar motores!</b> Desde aquí, la barra de arriba dice a quién le toca y qué botón pulsar.</li>
</ol></div>
${fig("preparar", 500, 780, "Pestaña Preparar de la dirección de carrera, con la salida, dos metas volantes y la meta", "Preparar, con un recorrido de salida, dos metas volantes y meta.", "alta")}</div>
<h2 id="primer-turno">Tu primer turno, en cuatro pulsaciones</h2>
<ol class="pasos"><li>Pulsa <b>Activar</b> en la barra de turno.</li><li>Elige una plantilla y hacia dónde.</li><li>Lanza los dados de derrape y pulsa <b>Mover</b>.</li><li><b>Atacar</b> si tienes a alguien a tiro, y <b>Fin de activación</b>.</li></ol>
<p>El detalle de cada paso está en <a href="#tu-turno">Tu turno</a>.</p>`,
  ],
  [
    "circuito",
    "Pista y circuito",
    "Traza tu pista",
    "camion",
    "Usa un mapa listo, el tuyo, o traza una carretera a mano y ponle metas, arcenes y obstáculos.",
    `<h2 id="mapas">Tres formas de tener pista</h2>
<ul><li><b>Mapa incluido:</b> yermo, autopista abandonada o arena de hormigón.</li><li><b>Circuito de ejemplo:</b> la figura de ocho o la forma de lágrima de la p. 125, ya montadas.</li><li><b>Tu mapa:</b> cárgalo al crear la pista o con <b>Cambiar el mapa</b>. Después pulsa <b>Ajustar la escala</b>.</li></ul>
<div class="par">${fig("ocho", 760, 760, "Circuito en ocho con salida, metas volantes y meta", "Figura de ocho (p. 125).")}${fig("lagrima", 760, 760, "Circuito en lágrima con quitamiedos en las curvas", "Forma de lágrima (p. 125).")}</div>
<h3 id="escala">La escala</h3>
<p>Una casilla es 1 cm de mesa y la mesa normal mide 120 × 120 cm. Las plantillas, los vehículos y los alcances usan esa medida, así que un coche ocupa 3 × 6 casillas. Si tu mapa no cuadra, <b>Ajustar la escala</b> lo corrige.</p>
<h2 id="disenar-circuito">Diseñar circuito</h2>
<p>Ábrelo desde el paso <b>La pista</b> o desde los controles de ficha.</p>
<div class="par taller">${fig("disenador", 955, 960, "Ventana Diseñar circuito mientras se retocan los puntos de una carretera", "Retocar el trazado: arrastra los puntos claros y la carretera se rehace.")}
<dl class="ficha una"><dt>Carretera</dt><dd>Elige asfalto, autopista o tierra y pulsa <b>Pintar carretera</b>. Arrastra para pintar a pulso o haz clic punto a punto. La rueda cambia el ancho. Si vuelves al primer punto, el circuito se cierra. Doble clic termina y ${k("Esc")} cancela.</dd>
<dt>Retocar el trazado</dt><dd>Arrastra un punto para moverlo, haz clic en la calzada para añadir otro y clic derecho para quitarlo. Metas y quitamiedos se van con la carretera.</dd>
<dt>Salida y metas</dt><dd>Se centran y se cruzan solas. La rueda les da la vuelta, porque cada meta tiene un sentido de paso.</dd>
<dt>Arcenes</dt><dd>Quitamiedos y barreras se pegan al borde. <b>De un punto a otro</b> pone una hilera; <b>Proteger las curvas</b> cubre el exterior de todas. Nunca tapan un cruce ni una meta. Con ${k("Alt")} se quedan donde los sueltes.</dd>
<dt>Obstáculos</dt><dd>Los que cita el manual (p. 87). No se pueden poner unos sobre otros. Mira sus medidas en <a href="#obstaculos">Obstáculos</a>.</dd>
<dt>Deshacer</dt><dd>Hasta 30 pasos.</dd></dl></div>
<p class="ojo">La carretera es decorado. Solo cambia las reglas si marcas <b>El asfalto cuenta como Pavimento</b> (p. 86).</p>`,
  ],
  [
    "tu-escuderia",
    "Escudería y taller",
    "Tu escudería",
    "camioneta",
    "Elige patrocinador, compra vehículos y ármalos. El sistema suma los bidones y avisa de lo que no cumple el manual.",
    `<h2 id="hoja-escuderia">La hoja de escudería</h2>
${fig("escuderia", 1200, 694, "Dos hojas de escudería, una en Garaje y otra en Patrocinio", "Garaje a la izquierda, Patrocinio a la derecha.")}
<dl class="ficha"><dt>Garaje</dt><dd><b>Comprar vehículo</b>, <b>Apuntar a la carrera</b>, color de equipo y quién la lleva: un jugador, el director o la máquina.</dd>
<dt>Votos</dt><dd>Votos de la audiencia y puntos de victoria, con lo que cuesta cada beneficio (p. 89).</dd>
<dt>Patrocinio</dt><dd>Cambia de <a href="#patrocinadores">patrocinador</a> y lee sus reglas. Cada uno da acceso a dos clases de ventajas.</dd>
<dt>Campaña</dt><dd>Lo que pasa entre partidas. Está en <a href="#campana">Campaña</a>.</dd></dl>
<h2 id="taller">Arma cada vehículo</h2>
<ol class="pasos"><li>Abre la hoja del vehículo y ve a <b>Taller</b>.</li><li>Pulsa <b>Comprar arma</b>, <b>Comprar mejora</b> o <b>Comprar ventaja</b>.</li><li>Elige el encaramiento del arma: frontal, trasero, lateral o torreta. La torreta triplica el coste (p. 85) y la tienda ya lo suma.</li><li>Revisa los avisos: casillas de más, algo que tu patrocinador no permite o una mejora repetida.</li></ol>
${fig("tienda", 1200, 572, "Tienda de armas, ficha de una ametralladora y pestaña de votos", "La tienda solo enseña lo que puedes montar.")}
<p>Los avisos no bloquean: si vuestra mesa decide otra cosa, podéis seguir. Para ver el catálogo entero, marca <b>Mostrar también lo no permitido</b>.</p>
<h2 id="hoja-vehiculo">La hoja del vehículo</h2>
${fig("vehiculo", 1200, 697, "Dos hojas de vehículo, una en Combate y otra en Taller", "Carrocería, marcha y peligro van en las esferas. Usa − y + para corregirlos.")}
<dl class="ficha"><dt>Combate</dt><dd><b>Mover</b>, <b>Atacar</b> y <b>Fin de activación</b>, con el armamento y su munición.</dd><dt>Taller</dt><dd>Todo lo que lleva montado, con casillas y coste.</dd><dt>Reglas</dt><dd>Las del vehículo, su patrocinador y sus ventajas, para no buscarlas en mitad del turno.</dd><dt>Historial</dt><dd>Abolladuras, lesiones y daños de campaña.</dd></dl>
<h3 id="compartir">Compartir una escudería</h3>
<p><b>Exportar a archivo</b> la guarda e <b>Importar de archivo</b> la recupera en otro mundo.</p>`,
  ],
  [
    "tu-turno",
    "Tu turno",
    "Tu turno",
    "alto-rendimiento",
    "Mover, chocar, disparar y no volcar. El panel te lleva paso a paso y hace las cuentas.",
    `<h2 id="orden">A quién le toca</h2>
<p>Cada ronda tiene seis fases, una por marcha. En la fase 3 actúan los vehículos en 3ª o más (p. 19). La barra de turno indica la fase, a quién le toca y qué queda por resolver, y no deja activar dos veces ni fuera de orden. El director puede saltárselo, tras confirmarlo.</p>
<h2 id="mover">1. Mover</h2>
<div class="tira">
${fig("mover-1", 1100, 564, "Panel de movimiento con las plantillas disponibles en 3ª", "<b>Plantilla.</b> Ámbar es trivial y da un cambio gratis. Roja es peligrosa y suma 1 de peligro.")}
${fig("mover-2", 1100, 564, "Plantilla de giro sobre la pista con la silueta del coche al final", "<b>Colocar.</b> Elige lado; la silueta enseña dónde acabarás.")}
${fig("mover-3", 1100, 564, "Resultado de los dados con un patinazo que lleva al choque", "<b>Dados.</b> Un patinazo te lleva contra el rival. Cancélalo con un cambio o acepta el golpe.")}
${fig("mover-4", 1100, 564, "Aviso de choque al ir en línea recta", "<b>Aviso.</b> Si la ruta choca, lo ves antes de mover.")}
</div>
<p>Tira tantos dados de derrape como quieras, hasta tu Maniobra. Cada cara hace una cosa:</p>
<ul class="caras"><li><img src="../assets/dados/cambio.webp" alt="" width="56" height="56"><span><b>Cambio</b> sube o baja marcha a cambio de 1 de peligro, quita 1 de peligro o cancela otro dado.</span></li>
<li><img src="../assets/dados/peligro.webp" alt="" width="56" height="56"><span><b>Peligro</b> suma 1 marcador.</span></li>
<li><img src="../assets/dados/patinazo.webp" alt="" width="56" height="56"><span><b>Patinazo</b> suma 1 marcador y alarga el movimiento hacia un lado.</span></li>
<li><img src="../assets/dados/trompo.webp" alt="" width="56" height="56"><span><b>Trompo</b> suma 1 marcador y te gira hasta 90º al acabar.</span></li></ul>
<p>Con el panel abierto puedes usar ${k("←")} ${k("→")} para el lado, las cifras para los dados e ${k("Intro")} para seguir. ${k("Mayús + Z")} deshace el movimiento.</p>
<h2 id="chocar">2. Chocar</h2>
<p>Al tocar a otro vehículo o un obstáculo, el chat abre la colisión: orientación, reacción de cada parte (evadir o embestir) y dados según marchas, peso y mejoras (pp. 52-57). Cuando se cierra, el movimiento sigue por donde iba.</p>
<h2 id="disparar">3. Atacar</h2>
<div class="par"><div><p>El panel de ataque marca los objetivos que están en arco y a alcance, medidos sobre la escena. Selecciona las armas y pulsa <b>¡Fuego!</b></p>
<ul><li>Cada arma gasta 1 de Tripulación y dispara una vez por paso.</li><li>Impactas con 4 o más; con 5 o más si hay cobertura. Un 6 cuenta doble (p. 42).</li><li>El objetivo evade con tantos dados como su marcha, y cada 6 cancela un impacto (p. 33).</li><li>La casilla <b>Cobertura</b> se marca sola. Corrígela si la mesa ve otra cosa.</li></ul>
<p><b>Ver la línea de tiro</b> dibuja la medida sobre la pista. ${k("Mayús + R")} enseña todos tus arcos y alcances.</p></div>
${fig("ataque", 565, 650, "Panel de ataque con ametralladora, minas y arma corta", "Avisa también cuando algo te impide disparar.", "alta")}</div>
<h2 id="perder-el-control">4. Fin de activación</h2>
<p>Con 6 marcadores de peligro o más se pierde el control (p. 34). El chat lleva la secuencia:</p>
<ol class="pasos"><li><b>Tirada de vuelco:</b> si sacas menos que tu marcha, vuelcas, sufres 2 impactos y avanzas una Recta Media.</li><li>Bajas a 1ª y te quedas sin marcadores.</li><li>El jugador de tu izquierda te encara hacia donde quiera.</li></ol>
<h3 id="siniestro">Si te quedas sin carrocería</h3>
<div class="par"><p>El vehículo derrapa una Recta Corta, vuelve a 1ª y tira 1d6 más su munición: con 6 o más explota (p. 43). La explosión tira 2, 4 o 6 dados según el peso (p. 44). Lo que quede es una pila de chatarra, y tú ganas 1 voto.</p>${fig("siniestro", 716, 440, "Hoja de un vehículo siniestrado", "El salpicadero no deja dudas.", "alta")}</div>`,
  ],
  [
    "en-antena",
    "Dirigir la carrera",
    "En antena",
    "helicoptero",
    "Turnos, votos, metas y rivales automáticos, desde la dirección de carrera.",
    `${fig("carrera", 1200, 637, "Escena en plena carrera con la dirección de carrera abierta", "Dirección de carrera durante la primera ronda.")}
<h2 id="director">Lo que controla el director</h2>
<p>La carrera avanza sola. En <b>Ajustes del director</b> puedes corregirla: <b>Dar la pole</b>, <b>Dar el turno</b>, <b>Subir en el orden</b>, <b>Terminar fase</b>, <b>Terminar carrera</b> o <b>Reiniciar desde la salida</b>. Los votos y puntos se cambian con − y +.</p>
<h2 id="votos">Votos de la audiencia</h2>
<p>Se ganan solos y se gastan con <b>Gastar votos</b>, justo cuando te toca y antes de activar (p. 89). Si no usáis esta regla, desactívala en los ajustes.</p>
{{votos}}
<h2 id="maquina">Rivales automáticos</h2>
<p><b>Añadir rival automático</b> compra y despliega una escudería con equipo del manual. También puedes pasar cualquier escudería a la máquina, o devolverla a una persona, en plena carrera.</p>
<ul><li>La dificultad (fácil, normal o difícil) cambia lo bien que decide. Los dados y las reglas son los mismos.</li><li>El director tiene que estar conectado y con la escena abierta.</li><li>El manual no trae reglas para jugar en solitario: el criterio con el que conduce es del sistema.</li></ul>
<h2 id="preparar-escenario">Escenarios</h2>
<p>En la pestaña <b>Pista</b>, <b>Preparar el escenario</b> coloca banderas, torretas, contenedores, zombis o lo que pida la partida, con sus distancias. La pestaña <b>Escenario</b> recuerda el objetivo. Están todos en <a href="#escenarios">Escenarios</a>.</p>
<h2 id="mesa">Lo que decide la mesa</h2>
<ul><li>La escenografía decorativa.</li><li>Si el escenario permite salir por un borde no previsto.</li><li>El botín general de la p. 161.</li><li>En Autopistas salvajes, qué mejoras especiales siguen disponibles entre partidas.</li></ul>`,
  ],
  [
    "campana",
    "Campaña",
    "Temporada",
    "camion-de-guerra",
    "Botín, abolladuras y lesiones entre partida y partida (pp. 154-164).",
    `<h2 id="antes">Antes de la partida</h2>
<p>En la pestaña <b>Campaña</b> de la escudería, <b>Votos de desventaja</b> compara los puntos de campeonato y da los votos que tocan a quien va por detrás (p. 159). Con 3 puntos de resistencia puedes <b>Comprar sabotaje</b>, y gastarlo te deja sin votos en esa partida (p. 160).</p>
<h2 id="despues">Después de la partida, en orden</h2>
<ol class="pasos"><li><b>Botín.</b> Reparte bidones y puntos de campeonato (p. 161).</li><li><b>Contactar con la Resistencia</b>, si la escudería colabora con ella.</li><li><b>Daño y lesiones.</b> Tira en la tabla por cada vehículo siniestrado. Las abolladuras se quedan en su pestaña <b>Historial</b> y se pueden cambiar por lesiones.</li><li><b>Taller.</b> Gasta el botín o desguaza. Al vender recuperas la mitad del coste; por las ventajas, nada (p. 164).</li></ol>
<div class="par"><div><h3 id="tabla-siniestros">Vehículos siniestrados (p. 162)</h3>{{siniestros}}</div><div><h3 id="lesiones">Lesiones (p. 163)</h3>{{lesiones}}</div></div>`,
  ],
  [
    "atajos",
    "Atajos y ajustes",
    "A mano",
    "moto",
    "Teclas, opciones del mundo y opciones de cada jugador.",
    `<h2 id="teclas">Atajos de teclado</h2>
<dl class="ficha teclas"><dt>${k("Mayús + G")}</dt><dd>Dirección de carrera</dd><dt>${k("Mayús + M")}</dt><dd>Mover el vehículo seleccionado</dd><dt>${k("Mayús + A")}</dt><dd>Atacar</dd><dt>${k("Mayús + F")}</dt><dd>Fin de activación</dd><dt>${k("Mayús + R")}</dt><dd>Alcances y arcos</dd><dt>${k("Mayús + Z")}</dt><dd>Deshacer el movimiento</dd></dl>
<p>Se cambian en <b>Configurar controles</b> de Foundry.</p>
<h2 id="dados">Dados</h2>
<p><b>Tirar dados de derrape</b>, en los controles de ficha, o <code>/r 3dk</code> en el chat, usa las caras del manual. Con Dice So Nice los de derrape son negros, los de ataque rojos y los de evasión crema.</p>
<h2 id="ajustes-mundo">Ajustes del mundo</h2>
<p>Los cambia el director y valen para todos.</p>
<dl class="ficha"><dt>Votos de la audiencia</dt><dd>Regla opcional de la p. 88. Activada.</dd><dt>«Si la tocas, la usas»</dt><dd>La plantilla elegida no se cambia (p. 38). Activada. Si la quitas, cada plantilla se ve en la pista antes de elegirla.</dd><dt>Evasión automática</dt><dd>Tira la evasión al momento, salvo que haya que decidir algo. Activada.</dd><dt>Siniestros automáticos</dt><dd>Encadena derrape, reinicio y explosión si no hay choques entre medias. Activada.</dd><dt>Pasar turno automáticamente</dt><dd>Salta a quien no tiene vehículos por activar, aunque le queden votos. Desactivada.</dd><dt>Presentar el escenario</dt><dd>Publica el objetivo en el chat al empezar. Activada.</dd><dt>Revolución en directo</dt><dd>Permite cambiar puntos por resistencia (p. 141). Desactivada.</dd></dl>
<h2 id="ajustes-jugador">Ajustes de cada jugador</h2>
<dl class="ficha"><dt>Indicadores sobre las fichas</dt><dd>Marcha, carrocería y peligro encima de cada vehículo.</dd><dt>Barra de turno</dt><dd>A quién le toca y tus botones.</dd><dt>Silueta girada</dt><dd>El borde y la zona que se pulsa giran con el vehículo. Quítala si choca con otro módulo de fichas.</dd><dt>Abrir la dirección de carrera al entrar</dt><dd>Al cargar el mundo.</dd></dl>`,
  ],
  [
    "averias",
    "Si algo falla",
    "Averías",
    "chatarra",
    "Lo que suele pasar y cómo salir del apuro.",
    `<h2 id="no-puedo-activar">No puedo activar mi vehículo</h2><p>Mira la barra de turno. Suele ser una de estas: no es tu turno, su marcha es menor que la fase, ya actuó o queda un choque sin cerrar en el chat.</p>
<h2 id="no-puedo-atacar">No puedo atacar</h2><p>El panel dice el motivo. En Carrera mortal nadie dispara hasta cruzar la primera meta volante (p. 128). Tampoco si estás tocando un obstáculo o humo (p. 42), o si aún no te has movido.</p>
<h2 id="escala-mal">Las plantillas no cuadran con el mapa</h2><p>Pulsa <b>Ajustar la escala</b> en el paso La pista.</p>
<h2 id="maquina-parada">El rival automático no se mueve</h2><p>Necesita al director conectado y viendo la escena de la carrera.</p>
<h2 id="movimiento-mal">He movido mal</h2><p>${k("Mayús + Z")} deshace el movimiento. El director también puede elegir otra plantilla.</p>
<h2 id="carrera-atascada">La carrera se ha quedado atascada</h2><p>Cierra lo que quede pendiente en el chat. Si sigue igual, usa <b>Ajustes del director → Dar el turno</b> o <b>Terminar fase</b>.</p>
<h2 id="cambiar-valor">Quiero cambiar un valor</h2><p>Todo se edita en la hoja del vehículo o del objeto. El sistema usa lo que escribas.</p>
<h2 id="avisar">He encontrado un error</h2><p>En los ajustes de Foundry, <b>Soporte y comunidad → Informar de un error</b> prepara el aviso con tus versiones y los últimos fallos. También puedes abrir una <a href="https://github.com/elfonochasis/foundryvtt_gaslands/issues">incidencia en GitHub</a>. Si el fallo es de reglas, márcalo en <a href="#revision">Revisión</a>.</p>`,
  ],
];

/** Lo que el sistema hace solo: [id, regla, página, qué hace, cómo comprobarlo] */
export const AUTOMATICO = [
  ["fases", "Fases y orden de activación", "19-20", "Solo activa vehículos con marcha igual o mayor que la fase, una vez por fase y por turnos desde la pole.", "En fase 2, intenta activar un vehículo en 1ª."],
  ["legalidad", "Plantillas permitidas por marcha", "18", "Muestra solo las legales, en ámbar las triviales y en rojo las peligrosas.", "Sube a 5ª y compara el panel con la tabla de la p. 18."],
  ["tocar-usar", "Si la tocas, la usas", "38", "La plantilla elegida queda fija; el director puede volver atrás.", "Elige una plantilla con un jugador e intenta cambiarla."],
  ["cambios", "Cambios de marcha", "21-23", "Cada cambio sube o baja 1 marcha (+1 de peligro), quita 1 de peligro o cancela un dado.", "Reparte dos cambios y mira la previsión de marcha y peligro."],
  ["patinazo", "Patinazo y trompo", "24", "El patinazo añade su plantilla al final; el trompo pide un giro de hasta 90º.", "Tira 4 dados y pulsa Mover con un patinazo sin cancelar."],
  ["interrumpido", "Movimiento interrumpido", "45-50", "Se detiene en el contacto, resuelve la colisión y sigue si el camino queda libre.", "Cruza una pila de cajas (destructibles)."],
  ["orientacion", "Orientación de la colisión", "52-53", "Frontal, lateral o trasera según los bordes que se tocan, con regla de esquinas.", "Choca por detrás y lee la tarjeta."],
  ["embestida", "Dados de embestida", "55-56", "Frontal suma las marchas, lateral usa la tuya y trasera la diferencia. Si pesas más, +2 por grado; si pesas menos, −1.", "Coche en 3ª contra camión en 2ª, de frente: 4 dados el coche y 7 el camión."],
  ["peligro-choque", "Peligro por colisión", "54", "Da los marcadores a cada parte según la orientación y sus mejoras.", "Embiste de frente con y sin ariete."],
  ["ataque", "Impactos y críticos", "33, 42", "4+ impacta, 5+ con cobertura; el 6 natural vale doble.", "Dispara a un rival detrás de una roca."],
  ["evasion", "Evasión", "33", "Tantos dados como la marcha del objetivo; cada 6 cancela un impacto.", "Dispara a un vehículo en 1ª y a otro en 5ª."],
  ["arcos", "Arco, alcance y cobertura", "30-31, 42, 87", "Prueba la plantilla de disparo desde el borde del arma. Los obstáculos altos cortan la visión.", "Pulsa Ver la línea de tiro con un muro en medio."],
  ["municion", "Munición y tripulación", "81", "Descuenta 1 marcador por uso y 1 de Tripulación por arma.", "Dispara cohetes y mira los pilotos de la hoja."],
  ["fuego", "Fuego", "81", "En llamas pierde 1 PC al activarse. Se apaga sin marcadores de peligro.", "Ataca con un lanzallamas y activa al objetivo."],
  ["onda", "Onda expansiva", "81", "Cada impacto sin cancelar da 1 marcador de peligro.", "Dispara un bazuca."],
  ["descargas", "Armas de descarga", "77-79", "Colocan su plantilla y se resuelven con quien la toque.", "Suelta aceite y pásalo por encima."],
  ["control", "Pérdida de control", "34", "Se comprueba a todos al final de cada activación, empezando por el activo.", "Pon 6 de peligro a mano y pulsa Fin de activación."],
  ["siniestros", "Siniestro y explosión", "43-44", "Recta Corta, reinicio y 1d6 más munición; con 6+ explota a alcance medio.", "Baja la carrocería a 0 con munición a bordo."],
  ["terreno", "Terreno", "86", "Las superficies dan peligro o efectos al tocarlas.", "Dibuja una superficie traicionera y crúzala."],
  ["rampas", "Rampas", "87", "Resuelve salto o voltereta.", "Usa Salto en rampa en la hoja."],
  ["borde", "Borde de la mesa", "86", "Avisa si la plantilla se sale y propone descalificar.", "Apunta una recta fuera del mapa."],
  ["metas", "Metas en orden y sentido", "127", "Cuenta cada meta solo si es la siguiente y en su dirección.", "Cruza una meta al revés."],
  ["parrilla", "Parrilla de salida", "126", "Coloca por turnos desde la pole, en filas tan anchas como jugadores.", "Coloca tres escuderías."],
  ["audiencia", "Votos y reaparición", "88-90", "Suma votos por siniestro y cobra cada beneficio. Reaparecer exige no tener vehículos en juego.", "Pierde el último vehículo con 3 votos."],
  ["construccion", "Coste y casillas", "65, 83-85", "Torreta al triple, descuentos de patrocinador y avisos de montaje.", "Monta dos arietes en el mismo lado."],
  ["remolques", "Remolques", "94, 118-119", "Arrastre, marcha atrás empujando y efecto tijera.", "Gira con un camión de guerra a más marcha de la prudente."],
  ["temporada", "Campaña", "159-164", "Desventaja, botín, tabla de siniestros, abolladuras, lesiones y venta.", "Termina una carrera y pulsa los cuatro pasos."],
];

/** Dudas que merece la pena que decida una persona: [id, tema, manual, aquí] */
export const LECTURAS = [
  ["trucos", "Trucos de conducción (p. 110)", "Permite usar plantillas de una marcha más o menos", "Solo abre las que no serían legales. No abarata una que ya lo es"],
  ["cargador", "Cargador rápido", "«Una sola vez»", "Una vez por partida"],
  ["ocho-vehiculos", "Máximo de 8 vehículos (p. 159)", "Límite de temporada", "Aviso, sin bloquear la compra"],
  ["lesion-rudo", "Lesión que da una ventaja Rudo", "La ventaja es gratis", "Se añade a mano en el Taller y se marca como regalo"],
];
export const CORREGIDO = [
  "Ariete explosivo: ahora se avisa si montas dos en lados distintos. Es uno por vehículo (p. 83).",
  "Microplacas: se quita un límite de una por vehículo que el manual no pone.",
  "19 referencias de página de armas, mejoras, ventajas y torretas apuntaban a otra página.",
  "En Foundry 14, los rótulos de salida y metas se pintaban en la esquina de la pista.",
  "Arrancar motores activa la pista, para que los jugadores la vean.",
  "Preparar un escenario ya solo cuenta las escuderías apuntadas a la carrera.",
  "Las ventanas se apartan mientras se coloca algo en la mesa.",
  "Si varias personas cambiaban la carrera en el mismo instante, se podía perder algún cambio.",
  "La ventana de movimiento se cierra si otro acaba con ese vehículo.",
];
