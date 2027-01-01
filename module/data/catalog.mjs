import { registraDatos, D } from "../i18n.mjs";
/**
 * Catálogo de juego. Valores tomados de «Gaslands: Repostado» (HT Publishers); cada ficha remite a su página.
 * Los textos son resúmenes propios para consulta rápida en mesa: el manual sigue siendo la referencia.
 */
const W = (slug, name, range, dice, traits, slots, cost, page, img, desc = "", extra = {}) => ({ slug, name, range, dice, traits, slots, cost, page, img, desc, ammo: 0, noDamage: false, kind: "vehiculo", ...extra });

export const RANGES = { corto: "Corto", medio: "Medio", largo: "Largo", doble: "Doble", descarga: "Descarga", pequena: "Ráfaga pequeña", grande: "Ráfaga larga" };
export const FACINGS = { frontal: "Frontal", trasero: "Trasero", lateral: "Lateral", izquierda: "Izquierda", derecha: "Derecha", torreta: "Torreta (360º)", tripulacion: "Tripulación (360º)" };
export const WEIGHTS = { 1: "Ligero", 2: "Medio", 3: "Pesado" };
export const TRAITS = {
  fuego: ["Fuego", "Si causa al menos 1 punto de daño, el objetivo queda En llamas: pierde 1 PC al empezar cada activación y sus embestidas ganan Fuego. Se apaga al quedarse sin marcadores de peligro. (p. 81)"],
  indirecto: ["Indirecto", "Ignora terreno y cobertura al disparar. (p. 81)"],
  municion: ["Munición", "Gasta un marcador de munición antes de cada uso; sin marcadores no se puede usar. (p. 81)"],
  onda: ["Onda expansiva", "Cada impacto sin cancelar da 1 marcador de peligro al objetivo. (p. 81)"],
  personal: ["Personal", "La dispara la tripulación: arco de 360º, sin declarar encaramiento. (p. 81)"],
  salpicadura: ["Salpicadura", "Ataca por separado a todos los vehículos que solape la plantilla, aliados incluidos. (p. 82)"],
  salva: ["Salva", "En un mismo paso se pueden hacer tantos ataques como munición quede; en conjunto gastan 1 punto de Tripulación. (p. 82)"],
  electrico: ["Eléctrico", "Solo para escuderías con Locos del voltaje (Mishkin). (p. 97)"],
  descarga: ["Arma de descarga", "Nunca frontal. Solo una por paso de ataque. Deja su plantilla sobre la mesa; se resuelve contra quien la toque en la siguiente ventana de colisión. (p. 77)"]
};

/* ───────── VEHÍCULOS (pp. 66 y 68) ───────── */
const V = (slug, name, weight, hull, handling, gear, crew, slots, cost, traits, w, l, basic, page) => ({ slug, name, weight, hull, handling, gear, crew, slots, cost, traits, size: { w, l }, basic, page });
export const VEHICLES = [
  V("buggy", "Buggy", 1, 6, 4, 6, 2, 2, 6, ["jaula-de-seguridad"], 30, 60, true, 66),
  V("camioneta", "Camioneta", 2, 12, 2, 4, 3, 3, 15, [], 30, 60, true, 66),
  V("coche", "Coche", 2, 10, 3, 5, 2, 2, 12, [], 30, 60, true, 66),
  V("alto-rendimiento", D("gaslands.Datos._.CocheDeAltoRendimiento", "Coche de alto rendimiento"), 2, 8, 4, 6, 1, 2, 15, ["esfumarse"], 30, 60, true, 66),
  V("autobus", D("gaslands.Datos._.Autobus", "Autobús"), 3, 16, 2, 3, 8, 3, 30, [], 40, 100, true, 66),
  V("camion", D("gaslands.Datos._.Camion", "Camión"), 3, 14, 2, 3, 4, 5, 25, [], 40, 80, true, 66),
  V("moto", "Moto", 1, 4, 5, 6, 1, 1, 5, ["pisar-a-fondo", "pivotar"], 20, 30, false, 71),
  V("sidecar", D("gaslands.Datos._.MotoConSidecar", "Moto con sidecar"), 1, 4, 5, 6, 2, 2, 8, ["pisar-a-fondo", "pivotar"], 30, 30, false, 71),
  V("vaina", D("gaslands.Datos._.VainaDeAceleracion", "Vaina de aceleración"), 1, 4, 4, 6, 1, 2, 5, ["motor-de-turbina"], 30, 60, false, 71),
  V("ambulancia", "Ambulancia", 2, 12, 2, 5, 3, 3, 20, ["depresivos", "estimulantes"], 30, 60, false, 69),
  V("helados", D("gaslands.Datos._.CamionDeLosHelados", "Camión de los helados"), 2, 10, 2, 4, 2, 2, 8, ["musiquilla-irritante"], 30, 60, false, 70),
  V("girocoptero", D("gaslands.Datos._.Girocoptero", "Girocóptero"), 2, 4, 4, 6, 1, 0, 10, ["as-del-aire", "bombas-fuera", "volar"], 30, 60, false, 70),
  V("camion-de-guerra", D("gaslands.Datos._.CamionDeGuerra", "Camión de guerra"), 3, 26, 2, 4, 5, 5, 40, ["articulado", "ponderoso", "martinete"], 50, 80, false, 116),
  V("helicoptero", D("gaslands.Datos._.Helicoptero", "Helicóptero"), 3, 8, 3, 4, 3, 4, 30, ["as-del-aire", "bombas-fuera", "volar", "restringido"], 40, 80, false, 70),
  V("monster-truck", D("gaslands.Datos._.MonsterTruck", "Monster truck"), 3, 10, 3, 4, 2, 2, 25, ["pasar-por-encima", "todoterreno"], 40, 80, false, 70),
  V("tanque", "Tanque", 3, 20, 4, 3, 3, 4, 40, ["pasar-por-encima", "pivotar", "todoterreno", "torreta", "restringido"], 40, 80, false, 71)
];

export const VEHICLE_TRAITS = {
  "jaula-de-seguridad": ["Jaula de seguridad", "Puede ignorar los 2 impactos de un vuelco.", 66],
  "esfumarse": ["Esfumarse", "Si le embisten por detrás y elige evadir, hace una activación gratuita cuando el vehículo activo termine la suya. No cuenta como su activación de la fase.", 66],
  "pisar-a-fondo": ["Pisar a fondo", "Usa Recta Larga en cualquier marcha y nunca es trivial ni peligrosa para él.", 71],
  "pivotar": ["Pivotar", "Al empezar su activación en 1ª puede encararse hacia donde quiera, sin causar colisiones ni quedar en contacto con obstrucciones.", 71],
  "motor-de-turbina": ["Motor de turbina", "Lleva un impulsor de nitrometano con munición infinita: debe usarlo en cada activación y explota siempre al quedar siniestrado.", 71],
  "depresivos": ["Depresivos", "Si embiste durante su activación, el objetivo no gana peligro por la colisión, descarta 2 marcadores y pierde 1 de Tripulación hasta el final de la fase.", 69],
  "estimulantes": ["Estimulantes", "Si todos evaden en una colisión, ambos suben una marcha y ganan 1 marcador de peligro (también si ya van al máximo).", 69],
  "musiquilla-irritante": ["Musiquilla irritante", "Quien lo embiste no gana marcadores de peligro por la colisión.", 70],
  "as-del-aire": ["As del aire", "Al empezar su activación puede pivotar una vez hasta 90º a cambio de 2 marcadores de peligro.", 70],
  "bombas-fuera": ["Bombas fuera", "Sus armas de descarga ocupan 0 casillas y puede usar tantas como quiera en el mismo paso de ataque.", 70],
  "volar": ["Volar", "Ignora obstáculos (salvo los altos), armas de descarga y terreno al moverse. Los demás lo ignoran, aunque pueden dispararle. No sufre colisiones.", 70],
  "pasar-por-encima": ["Pasar por encima", "Al chocar con una obstrucción de peso inferior puede ignorarla hasta el final del paso de movimiento. No sirve contra otro vehículo con esta regla.", 70],
  "todoterreno": ["Todoterreno", "Ignora las penalizaciones de terreno accidentado y traicionero.", 70],
  "torreta": ["Torreta", "Una de sus armas cuenta como montada en torreta sin pagar la mejora.", 71],
  "restringido": ["Restringido", "Con patrocinadores, solo pueden comprarlo quienes tengan permiso.", 68],
  "articulado": ["Articulado", "Cabina y remolque. Gana 1 marcador de peligro si elige una plantilla que no sea recta. En lugar de volcar sufre el efecto tijera.", 117],
  "ponderoso": ["Ponderoso", "Puede anclar la cisterna, no coloca la plantilla de patinazo (aunque gana el peligro) y no se pivota al perder el control.", 120],
  "martinete": ["Martinete", "Contra un vehículo más ligero puede declarar un martinete: es una embestida que después recoloca a la víctima a alcance corto.", 121]
};

/* ───────── ARMAS (pp. 67, 72-79) ───────── */
export const WEAPONS = [
  W("ametralladora", "Ametralladora", "doble", 2, [], 1, 2, 67, "machine-gun"),
  W("ametralladora-pesada", D("gaslands.Datos._.AmetralladoraPesada", "Ametralladora pesada"), "doble", 3, [], 1, 3, 67, "machine-gun-magazine"),
  W("arma-corta", D("gaslands.Datos._.ArmaCorta", "Arma corta"), "medio", 1, ["personal"], 0, 0, 67, "pistol-gun", D("gaslands.Datos._.TodoVehiculoLlevaUnNumeroIlimitado", "Todo vehículo lleva un número ilimitado de armas cortas (p. 31)."), { kind: "personal" }),
  W("minigun", "Minigun", "doble", 4, [], 1, 5, 67, "minigun"),
  W("ajg", "AJG", "doble", 10, ["municion"], 3, 1, 73, "cannon-shot", D("gaslands.Datos._.TrasDispararMovimientoForzadoDeRecta", "Tras disparar: movimiento forzado de Recta Media hacia atrás, pasa a 1ª y gana 3 marcadores de peligro. Solo montaje frontal."), { ammo: 1, facings: ["frontal"] }),
  W("arpon", D("gaslands.Datos._.Arpon", "Arpón"), "doble", 5, [], 1, 2, 73, "harpoon-chain", D("gaslands.Datos._.NoCausaDanoElPrimerImpacto", "No causa daño. El primer impacto encara al objetivo hacia el atacante o en dirección opuesta (el giro menor) y abre ventana de colisión. Los siguientes lo arrastran una Recta Corta hacia el atacante. Si el objetivo pesa más, quien gira y se mueve es el atacante."), { noDamage: true }),
  W("bateria-de-amplificadores", D("gaslands.Datos._.BateriaDeAmplificadores", "Batería de amplificadores"), "medio", 0, [], 3, 4, 73, "speaker", D("gaslands.Datos._.SinObjetivoCausa1ImpactoEvadible", "Sin objetivo: causa 1 impacto evadible a todo vehículo a alcance medio en 360º. No daña; cada impacto sin cancelar pone o quita 1 marcador de peligro."), { noDamage: true, area: true, facings: ["torreta"] }),
  W("bazuca", "Bazuca", "doble", 3, ["municion", "onda"], 2, 4, 72, "missile-launcher", "", { ammo: 3 }),
  W("bloqueador-magnetico", D("gaslands.Datos._.BloqueadorMagnetico", "Bloqueador magnético"), "doble", 0, ["electrico"], 0, 2, 73, "magnet", D("gaslands.Datos._.ElObjetivoNoPuedeGastarMunicion", "El objetivo no puede gastar munición en su siguiente activación."), { noDamage: true, restricted: "mishkin" }),
  W("bola-de-demolicion", D("gaslands.UI.BolaDeDemolicion", "Bola de demolición"), "corto", 0, [], 3, 2, 73, "wrecking-ball", D("gaslands.Datos._.SinObjetivoColisionLateralConTodos", "Sin objetivo: colisión lateral con todos los vehículos a alcance corto en 360º. Ellos siempre evaden; el atacante suma 2 dados y no gana peligro. No se combina con otras mejoras."), { noDamage: true, area: true, facings: ["torreta"] }),
  W("brazo-articulado", D("gaslands.Datos._.BrazoArticuladoConPinza", "Brazo articulado con pinza"), "corto", 3, [], 1, 6, 73, "robot-grab", D("gaslands.Datos._.ConAlgunImpactoSinCancelarSobre", "Con algún impacto sin cancelar sobre un objetivo de su peso o menor, el atacante lo recoloca a alcance medio de donde estaba y lo encara como quiera. Abre ventana de colisión.")),
  W("canon-125", D("gaslands.UI.CanonDe125Mm", "Cañón de 125 mm"), "doble", 8, ["municion", "onda"], 3, 6, 74, "tank-top", D("gaslands.Datos._.SiNoVaEnUnTanque", "Si no va en un tanque, el vehículo gana 2 marcadores de peligro al dispararlo."), { ammo: 3 }),
  W("canon-gravitatorio", D("gaslands.Datos._.CanonGravitatorio", "Cañón gravitatorio"), "doble", 3, ["electrico", "municion"], 1, 2, 74, "gravitation", D("gaslands.Datos._.NoDanaConAlgunImpactoSin", "No daña. Con algún impacto sin cancelar, el objetivo cuenta como una categoría de peso más o menos (a elección del atacante) hasta el final de su siguiente activación."), { ammo: 1, noDamage: true, restricted: "mishkin" }),
  W("cohetes", "Cohetes", "doble", 6, ["municion"], 2, 5, 72, "missile-swarm", "", { ammo: 3 }),
  W("lanzachatarra", "Lanzachatarra", "doble", 0, ["municion"], 4, 4, 74, "catapult", D("gaslands.Datos._.CatapultaMarcaUnPuntoAAlcance", "Catapulta: marca un punto a alcance doble y tira un dado de derrape. Cambio: la chatarra cae ahí; patinazo o trompo: la coloca el jugador de la izquierda a alcance corto del punto; peligro: la coloca en contacto con el atacante. Volquete: también vale como descarga trasera. Al chocar con chatarra puede recuperar 1 munición."), { ammo: 3, noDamage: true, area: true }),
  W("lanzallamas", "Lanzallamas", "grande", 6, ["indirecto", "fuego", "municion", "salpicadura"], 2, 4, 72, "flamethrower", "", { ammo: 3 }),
  W("laser-militar", D("gaslands.Datos._.LaserMilitar", "Láser militar"), "doble", 3, ["salpicadura"], 1, 5, 72, "laser-turret"),
  W("martilleador", "Martilleador", "medio", 0, ["electrico", "indirecto", "municion"], 2, 4, 74, "sonic-boom", D("gaslands.Datos._.TodosLosDemasVehiculosAAlcance", "Todos los demás vehículos a alcance medio en 360º tiran para ver si vuelcan, tratando su marcha como 2 puntos superior (máximo 6ª)."), { ammo: 1, noDamage: true, area: true, restricted: "mishkin", facings: ["torreta"] }),
  W("mortero", "Mortero", "doble", 4, ["indirecto", "municion"], 1, 4, 72, "mortar", "", { ammo: 3 }),
  W("multiplicador-cinetico", D("gaslands.Datos._.MultiplicadorCinetico", "Multiplicador cinético"), "doble", 6, ["electrico", "municion"], 2, 6, 75, "speedometer", D("gaslands.Datos._.NoDanaCadaImpactoSinCancelar", "No daña: cada impacto sin cancelar sube 1 marcha al objetivo, sin peligro y sin pasar de su máxima."), { ammo: 1, noDamage: true, restricted: "mishkin" }),
  W("proyector-de-arcos", D("gaslands.UI.ProyectorDeArcos", "Proyector de arcos"), "doble", 6, ["electrico", "municion"], 2, 6, 75, "chain-lightning", D("gaslands.Datos._.TrasDanarAUnObjetivoDebe", "Tras dañar a un objetivo debe atacar a otro a alcance corto de él en 360º (incluido el atacante). Cada vehículo solo una vez por paso. La cadena sigue hasta no causar daño o quedarse sin objetivos."), { ammo: 1, restricted: "mishkin" }),
  W("rayo-de-la-muerte", D("gaslands.Datos._.RayoDeLaMuerte", "Rayo de la muerte"), "doble", 3, ["electrico", "municion"], 1, 3, 75, "death-zone", D("gaslands.Datos._.Con5OMasImpactosSin", "Con 5 o más impactos sin cancelar, en vez de dañar retira al objetivo del juego (cuenta como siniestro)."), { ammo: 1, restricted: "mishkin" }),
  W("molotov", D("gaslands.Datos._.CoctelesMolotov", "Cócteles Molotov"), "medio", 1, ["indirecto", "fuego", "municion", "personal", "salva"], 0, 1, 76, "molotov", "", { ammo: 5, kind: "personal" }),
  W("escopeta", "Escopeta", "largo", 0, ["personal"], 0, 4, 76, "sawed-off-shotgun", D("gaslands.Datos._.N3d6AAlcanceCorto2d6A", "3d6 a alcance corto, 2d6 a medio y 1d6 a largo."), { kind: "personal" }),
  W("granadas", "Granadas", "medio", 1, ["indirecto", "municion", "personal", "salva"], 0, 1, 76, "grenade", "", { ammo: 5, kind: "personal" }),
  W("granadas-de-gas", D("gaslands.Datos._.GranadasDeGas", "Granadas de gas"), "medio", 1, ["indirecto", "municion", "personal", "salva"], 0, 1, 76, "smoke-bomb", D("gaslands.Datos._.NoDananCadaImpactoSinCancelar", "No dañan: cada impacto sin cancelar resta 1 de Tripulación (mínimo 0) hasta el final de la fase de marcha."), { ammo: 5, kind: "personal", noDamage: true }),
  W("magnum", "Magnum", "doble", 1, ["onda", "personal"], 0, 3, 76, "revolver", "", { kind: "personal" }),
  W("red-de-acero", D("gaslands.Datos._.RedDeAcero", "Red de acero"), "corto", 3, ["onda", "personal"], 0, 2, 76, "fishing-net", D("gaslands.Datos._.NoDanaCadaImpactoSinCancelar2", "No daña: cada impacto sin cancelar da 1 marcador de peligro por Onda expansiva."), { kind: "personal", noDamage: true }),
  W("subfusil", "Subfusil", "medio", 3, ["personal"], 0, 5, 76, "thompson-m1", "", { kind: "personal" }),
  W("trabuco", "Trabuco", "pequena", 2, ["personal", "salpicadura"], 0, 2, 76, "blunderbuss", "", { kind: "personal" }),
  W("abrojos", D("gaslands.Datos._.DispensadorDeAbrojos", "Dispensador de abrojos"), "descarga", 2, ["descarga", "municion"], 1, 1, 79, "caltrops", D("gaslands.Datos._.SuperficieTraicioneraElPrimerVehiculoAfe", "Superficie traicionera. El primer vehículo afectado sufre un ataque de 2d6 y se retira la plantilla."), { ammo: 3, blast: "pequena", kind: "descarga" }),
  W("aceite", D("gaslands.Datos._.DispensadorDeAceite", "Dispensador de aceite"), "descarga", 0, ["descarga", "municion"], 0, 2, 79, "barrel-leak", D("gaslands.Datos._.SuperficieTraicionera", "Superficie traicionera."), { ammo: 3, blast: "grande", kind: "descarga", noDamage: true }),
  W("humo", D("gaslands.Datos._.DispensadorDeHumo", "Dispensador de humo"), "descarga", 0, ["descarga", "municion"], 0, 1, 79, "fog", D("gaslands.Datos._.CuentaComoObstruccionParaLaCobertura", "Cuenta como obstrucción para la cobertura. Quien esté en contacto queda distraído y quien la atraviese gana 1 marcador de peligro al final de su paso de movimiento."), { ammo: 3, blast: "grande", kind: "descarga", noDamage: true }),
  W("minas", D("gaslands.Datos._.DispensadorDeMinas", "Dispensador de minas"), "descarga", 4, ["descarga", "municion", "onda"], 1, 1, 79, "land-mine", D("gaslands.Datos._.ElPrimerVehiculoAfectadoSufre4d6", "El primer vehículo afectado sufre 4d6 con Onda expansiva y se retira la plantilla."), { ammo: 3, blast: "pequena", kind: "descarga" }),
  W("napalm", D("gaslands.Datos._.DispensadorDeNapalm", "Dispensador de napalm"), "descarga", 4, ["descarga", "fuego", "municion"], 1, 1, 79, "small-fire", D("gaslands.Datos._.ElPrimerVehiculoAfectadoSufre4d62", "El primer vehículo afectado sufre 4d6 con Fuego y se retira la plantilla."), { ammo: 3, blast: "pequena", kind: "descarga" }),
  W("pegamento", D("gaslands.Datos._.DispensadorDePegamento", "Dispensador de pegamento"), "descarga", 0, ["descarga", "municion"], 1, 1, 79, "gooey-impact", D("gaslands.Datos._.SuperficieTraicioneraLosAfectadosBajan2", "Superficie traicionera. Los afectados bajan 2 marchas al final de su paso de movimiento y quedan inmunes a más pegamento hasta el final de su siguiente activación."), { ammo: 1, blast: "grande", kind: "descarga", noDamage: true }),
  W("sonda-cr", D("gaslands.Datos._.SondaExplosivaPorCr", "Sonda explosiva por CR"), "descarga", 4, ["descarga", "municion"], 0, 3, 79, "tracked-robot", D("gaslands.Datos._.ColocaUnCocheDeRadiocontrolA", "Coloca un coche de radiocontrol a alcance corto (abre ventana de colisión): ligero, 3ª, Tripulación 1, Maniobra 0 y 1 PC. Sufre 1 de daño antes de resolver cualquier colisión o pérdida de control. Al quedar siniestrado explota con 4d6."), { ammo: 3, kind: "descarga", deploy: "sonda" }),
  W("torreta-centinela", D("gaslands.Datos._.TorretaCentinela", "Torreta centinela"), "descarga", 2, ["descarga", "municion"], 0, 3, 80, "walking-turret", D("gaslands.Datos._.ColocaAAlcanceCortoUnObstaculo", "Coloca a alcance corto un obstáculo destructible ligero con 2 PC que ataca con 2d6 a los vehículos de otras escuderías que acaben su movimiento a alcance medio."), { ammo: 3, kind: "descarga", deploy: "centinela" })
];

/* ───────── MEJORAS (pp. 83-85), remolques (p. 94), patrocinador ───────── */
const U = (slug, name, slots, cost, page, img, desc, extra = {}) => ({ slug, name, slots, cost, page, img, desc, ammo: 0, max: 1, category: "mejora", facing: false, ...extra });
export const UPGRADES = [
  U("ariete", "Ariete", 1, 4, 83, "spiked-wall", D("gaslands.Datos._.EnColisionesPorSuEncaramientoSuma", "En colisiones por su encaramiento suma 2 dados a la embestida y no gana marcadores de peligro. Uno por encaramiento."), { facing: true, max: 4 }),
  U("ariete-explosivo", D("gaslands.Datos._.ArieteExplosivo", "Ariete explosivo"), 0, 3, 83, "mine-explosion", D("gaslands.Datos._.LaPrimeraColisionDeLaPartida", "La primera colisión de la partida por su encaramiento obliga a embestir con 6 dados más; cada 1 o 2 natural quita 1 PC al propio vehículo. No apto para vehículos ligeros."), { facing: true, ammo: 1, minWeight: 2 }),
  U("blindaje", "Blindaje", 1, 4, 84, "armor-upgrade", D("gaslands.Datos._.N2DeCarroceriaPuedeComprarseVarias", "+2 de Carrocería. Puede comprarse varias veces."), { max: 0, mods: { hull: 2 } }),
  U("nitro", D("gaslands.Datos._.ImpulsorDeNitrometano", "Impulsor de nitrometano"), 0, 6, 84, "rocket-thruster", D("gaslands.Datos._.UnaVezPorActivacionAntesDe", "Una vez por activación, antes de mover: Recta Larga forzada hacia delante y peligro hasta 5. Después mueve con normalidad (sin marcha atrás) y al final del paso vuelve a subir el peligro hasta 5."), { ammo: 1 }),
  U("jaula-de-seguridad", D("gaslands.Datos._.JaulaDeSeguridad", "Jaula de seguridad"), 1, 4, 84, "cage", D("gaslands.Datos._.PuedeIgnorarLos2ImpactosDe", "Puede ignorar los 2 impactos de un vuelco.")),
  U("motor-nuclear", D("gaslands.Datos._.MotorNuclearExperimental", "Motor nuclear experimental"), 0, 5, 84, "nuclear", D("gaslands.Datos._.N2ALaMarchaMaximaHasta", "+2 a la marcha máxima (hasta 6ª) y Recta Larga en cualquier marcha, nunca trivial ni peligrosa. Si vuelca queda siniestrado y explota como vehículo pesado. No apto para ligeros."), { mods: { gear: 2 }, restricted: "mishkin", electric: true, minWeight: 2 }),
  U("orugas", "Orugas", 1, 4, 84, "tank-tread", D("gaslands.Datos._.N1Maniobra1MarchaMaximaIgnora", "+1 Maniobra, -1 marcha máxima. Ignora terreno accidentado y traicionero. No apto para tanques, girocópteros ni helicópteros."), { mods: { handling: 1, gear: -1 }, forbid: ["tanque", "girocoptero", "helicoptero"] }),
  U("teleportador", D("gaslands.Datos._.TeleportadorExperimental", "Teleportador experimental"), 0, 7, 85, "teleport", D("gaslands.Datos._.AlEmpezarLaActivacionGana3", "Al empezar la activación: gana 3 marcadores de peligro y tira un dado de derrape. Si no sale peligro, se desplaza a alcance medio sin cambiar de encaramiento; si sale, el jugador de la izquierda lo coloca a alcance largo."), { restricted: "mishkin", electric: true }),
  U("tripulante-adicional", D("gaslands.Datos._.TripulanteAdicional", "Tripulante adicional"), 0, 4, 85, "character", D("gaslands.Datos._.N1TripulacionComoMuchoTantasVeces", "+1 Tripulación. Como mucho, tantas veces como la Tripulación inicial."), { max: 0, mods: { crew: 1 } }),
  U("tubo-lanzamierdas", D("gaslands.Datos._.TuboLanzamierdas", "Tubo lanzamierdas"), 1, 2, 85, "transparent-tubes", D("gaslands.Datos._.ColocaLasPlantillasDeSusArmas", "Coloca las plantillas de sus armas de descarga en cualquier punto a alcance medio en 360º.")),
  U("vehiculo-carcelario", D("gaslands.Datos._.VehiculoCarcelario", "Vehículo carcelario"), 0, -4, 91, "imprisoned", D("gaslands.Datos._.N4BidonesAlCosteDelVehiculo", "-4 bidones al coste del vehículo (mínimo 5) y -2 de Carrocería. Solo peso medio."), { mods: { hull: -2 }, sponsor: "alcaidesa", onlyWeight: 2 }),
  U("sirena-mejorada", D("gaslands.Datos._.SirenaMejorada", "Sirena mejorada"), 0, 2, 99, "siren", D("gaslands.Datos._.LaReglaSirenaAfectaACualquier", "La regla Sirena afecta a cualquier vehículo enemigo, no solo al bandido."), { sponsor: "patrulla" }),
  U("microplacas", D("gaslands.Datos._.BlindajeDeMicroPlacas", "Blindaje de micro placas"), 0, 6, 103, "layered-armor", D("gaslands.Datos._.N2DeCarroceria", "+2 de Carrocería."), { max: 0, mods: { hull: 2 }, sponsor: "verney" }),
  U("remolque-ligero", D("gaslands.Datos._.RemolqueLigero", "Remolque ligero"), 0, 4, 94, "caravan", D("gaslands.Datos._.DaArticuladoMartineteYPonderoso", "Da Articulado, Martinete y Ponderoso."), { category: "remolque", sponsor: "rusty" }),
  U("remolque-mediano", D("gaslands.Datos._.RemolqueMediano", "Remolque mediano"), -1, 8, 94, "caravan", D("gaslands.Datos._.DaArticuladoMartineteYPonderosoY", "Da Articulado, Martinete y Ponderoso, y 1 casilla más. Solo vehículos medios o pesados."), { category: "remolque", sponsor: "rusty", minWeight: 2 }),
  U("remolque-pesado", D("gaslands.Datos._.RemolquePesado", "Remolque pesado"), -3, 12, 94, "caravan", D("gaslands.Datos._.DaArticuladoMartineteYPonderosoY2", "Da Articulado, Martinete y Ponderoso, y 3 casillas más. Solo vehículos pesados."), { category: "remolque", sponsor: "rusty", minWeight: 3 }),
  U("bomba-sifon", D("gaslands.Datos._.CargaBombaSifon", "Carga: bomba sifón"), 0, 0, 94, "well", D("gaslands.Datos._.AlEmpezarSuPasoDeAtaque", "Al empezar su paso de ataque puede tomar 1 marcador de peligro de cada vehículo a alcance corto."), { category: "carga", sponsor: "rusty" }),
  U("licor-melocoton", D("gaslands.Datos._.CargaLicorDeMelocoton", "Carga: licor de melocotón"), 0, 0, 94, "peach", D("gaslands.Datos._.SusCoctelesMolotovTienenMunicionInfinita", "Sus cócteles Molotov tienen munición infinita."), { category: "carga", sponsor: "rusty" }),
  U("licor-maiz", D("gaslands.Datos._.CargaLicorDeMaizDeToda", "Carga: licor de maíz de toda la vida"), 0, 0, 94, "corn", D("gaslands.Datos._.CuandoUnVehiculoAAlcanceMedio", "Cuando un vehículo a alcance medio del remolque gana peligro, gana 1 marcador más."), { category: "carga", sponsor: "rusty" }),
  U("martillo-matadero", D("gaslands.Datos._.CargaMartilloDeMatadero", "Carga: martillo de matadero"), 0, 0, 94, "thor-hammer", D("gaslands.Datos._.EnSuPasoDePerdidaDe", "En su paso de pérdida de control su marcha actual es la que prefiera (hasta la máxima), también para las colisiones de ese paso."), { category: "carga", sponsor: "rusty" }),
  U("reactor-malta", D("gaslands.Datos._.CargaReactorAceleradorDeMaltaAgria", "Carga: reactor-acelerador de malta agria"), 0, 0, 94, "barrel", D("gaslands.Datos._.SiAcabaSuMovimientoCon5", "Si acaba su movimiento con 5 o más marcadores de peligro, hace una Recta Larga forzada hacia delante."), { category: "carga", sponsor: "rusty" }),
  U("deflector-delantero", D("gaslands.UI.DeflectorDelantero", "Deflector delantero"), 0, 0, 167, "bulldozer", D("gaslands.Datos._.UnaVezPorRondaTrataUna", "Una vez por ronda trata una pieza de escenografía como destructible. Se pierde en una colisión frontal con un pandillero."), { category: "autopistas" }),
  U("mecanico", D("gaslands.Datos._.Mecanico", "Mecánico"), 0, 0, 167, "mechanic-garage", D("gaslands.Datos._.UnaVezPorFaseSiEvade", "Una vez por fase, si evade algún impacto recupera 1 PC. Se pierde al ganar peligro por Onda expansiva."), { category: "autopistas" }),
  U("luchadores-colgantes", D("gaslands.Datos._.LuchadoresColgantes", "Luchadores colgantes"), 0, 0, 167, "rally-the-troops", D("gaslands.Datos._.N4TripulacionSePierdeConDos", "+4 Tripulación. Se pierde con dos o más colisiones en una activación."), { category: "autopistas", mods: { crew: 4 } }),
  U("reserva-combustible", D("gaslands.Datos._.ReservaExternaDeCombustible", "Reserva externa de combustible"), 0, 0, 167, "jerrycan", D("gaslands.Datos._.UnaVezPorFaseDescartaO", "Una vez por fase descarta o repite un dado de derrape. Se pierde si le embisten por detrás sin que lance dados de ataque."), { category: "autopistas" }),
  U("salvaje", "Salvaje", 0, 0, 167, "daemon-skull", D("gaslands.Datos._.UnaVezPorTurnoSacrifica1", "Una vez por turno sacrifica 1 PC para descartar todo su peligro. Se pierde si recibe dos ataques a distancia sin cobertura en una fase."), { category: "autopistas" })
];

/* ───────── VENTAJAS (pp. 104-115) ───────── */
const P = (cls, page, list) => list.map(([slug, name, cost, desc, extra]) => ({ slug, name, cost, desc, cls, page, ...(extra ?? {}) }));
export const PERK_CLASSES = { agresivo: ["Agresivo", "fist"], aterrador: ["Aterrador", "burning-skull"], intrepido: ["Intrépido", "wingfoot"], macizo: ["Macizo", "anvil"], militar: ["Militar", "rank-3"], persecucion: ["Persecución", "police-badge"], preciso: ["Preciso", "convergence-target"], rudo: ["Rudo", "brass-knuckles"], tecnologia: ["Tecnología", "circuitry"], temerario: ["Temerario", "beer-bottle"], tuneo: ["Tuneo", "spray"], velocidad: ["Velocidad", "fast-forward-button"] };
export const PERKS = [
  ...P("agresivo", 104, [
    ["canon-doble", D("gaslands.Datos._.CanonDoble", "Cañón doble"), 2, D("gaslands.Datos._.N1ParaImpactarConHastaTres", "+1 para impactar con hasta tres armas Personales por paso de ataque.")],
    ["lunatico-aterrador", D("gaslands.Datos._.LunaticoAterrador", "Lunático aterrador"), 5, D("gaslands.Datos._.LosVehiculosDeOtrosJugadoresQue", "Los vehículos de otros jugadores que acaben su movimiento a alcance corto ganan 1 marcador de peligro.")],
    ["martillo-de-guerra", D("gaslands.Datos._.MartilloDeGuerra", "Martillo de guerra"), 4, D("gaslands.Datos._.AlEmbestir1DadoPorCada", "Al embestir, +1 dado por cada marcador de peligro propio.")],
    ["peloton-de-abordaje", D("gaslands.Datos._.PelotonDeAbordaje", "Pelotón de abordaje"), 2, D("gaslands.Datos._.IgnoraLaReglaDistraido", "Ignora la regla Distraído.")],
    ["tractor-asesino", D("gaslands.Datos._.TractorAsesino", "Tractor asesino"), 5, D("gaslands.Datos._.PuedeHacerAtaquesDeMartineteComo", "Puede hacer ataques de martinete como un camión de guerra."), { page: 105 }],
    ["trituradora", "Trituradora", 5, D("gaslands.Datos._.AlEmbestirPuedeDeclararQueEl", "Al embestir puede declarar que el daño cause marcadores de peligro en vez de quitar PC."), { page: 105 }]]),
  ...P("aterrador", 105, [
    ["angel-de-la-muerte", D("gaslands.UI.AngelDeLaMuerte", "Ángel de la muerte"), 4, D("gaslands.Datos._.AntesDeAtacarPuedeSufrirHasta", "Antes de atacar puede sufrir hasta 3 de daño para sumar otros tantos dados a una sola arma.")],
    ["autopista-al-infierno", D("gaslands.Datos._.AutopistaAlInfierno", "Autopista al infierno"), 2, D("gaslands.Datos._.TrasMoverEnRectaPuedeSufrir", "Tras mover en recta puede sufrir 2 de daño con Fuego. Si pierde algún PC, la plantilla usada queda como descarga de napalm hasta su siguiente activación.")],
    ["llamas-purificadoras", D("gaslands.UI.LlamasPurificadoras", "Llamas purificadoras"), 1, D("gaslands.Datos._.AlEmpezarSuActivacionPuedeSufrir", "Al empezar su activación puede sufrir hasta 3 de daño irreducible (con Fuego) y reparar esa cantidad a un vehículo aliado.")],
    ["manifestacion-violenta", D("gaslands.UI.ManifestacionViolenta", "Manifestación violenta"), 3, D("gaslands.Datos._.AlReaparecerAtacaATodosA", "Al reaparecer ataca a todos a alcance medio con dados según su peso, con Fuego y Onda expansiva.")],
    ["simpatia-por-el-diablo", D("gaslands.UI.SimpatiaPorElDiablo", "Simpatía por el diablo"), 1, D("gaslands.Datos._.AlEvadirPuedeSumarLaMarcha", "Al evadir puede sumar la marcha de un aliado a alcance medio; ambos sufren todo el daño que no se cancele.")],
    ["visiones-euforicas", D("gaslands.UI.VisionesEuforicas", "Visiones eufóricas"), 1, D("gaslands.Datos._.AlEmpezarSuActivacionPuedeGanar", "Al empezar su activación puede ganar hasta 3 marcadores de peligro para quitar otros tantos a otro aliado.")]]),
  ...P("intrepido", 106, [
    ["freno-de-mano", D("gaslands.Datos._.ArtistaDelFrenoDeMano", "Artista del freno de mano"), 3, D("gaslands.Datos._.AlResolverUnTrompoPuedeEncararse", "Al resolver un trompo puede encararse en cualquier dirección.")],
    ["conductor-especialista", D("gaslands.UI.ConductorEspecialista", "Conductor especialista"), 7, D("gaslands.Datos._.PuedeIgnorarLasObstruccionesQueQuiera", "Puede ignorar las obstrucciones que quiera durante su movimiento; si lo hace gana 3 marcadores de peligro. Solo ligeros o medios con Maniobra 3 o más."), { maxWeight: 2, minHandling: 3 }],
    ["derrape-poderoso", D("gaslands.UI.DerrapePoderoso", "Derrape poderoso"), 5, D("gaslands.Datos._.AlPatinarPuedeUsarCualquierPlantilla", "Al patinar puede usar cualquier plantilla de movimiento, salvo Recta Larga, como plantilla de patinazo.")],
    ["encantador-del-cromo", D("gaslands.Datos._.EncantadorDelCromo", "Encantador del cromo"), 2, D("gaslands.Datos._.PuedeForzarLaMaquinaTodasLas", "Puede forzar la máquina todas las veces que quiera, con 1 marcador de peligro cada vez.")],
    ["escurridizo", "Escurridizo", 5, D("gaslands.Datos._.AntesDeEvadirPuedeGanarMarcadores", "Antes de evadir puede ganar marcadores de peligro: +1 a todos los dados de evasión por cada uno. El 1 natural siempre falla.")],
    ["resbaladizo", "Resbaladizo", 3, D("gaslands.Datos._.N2AlTotalDeLosDados", "-2 al total de los dados de las embestidas contra este vehículo.")]]),
  ...P("macizo", 107, [
    ["aplastador", "Aplastador", 7, D("gaslands.Datos._.GanaPasarPorEncima", "Gana Pasar por encima.")],
    ["barrena", "Barrena", 2, D("gaslands.Datos._.AlVolcarPuedeColocarLaPlantilla", "Al volcar puede colocar la plantilla desde cualquier lateral o desde detrás.")],
    ["contraataque", "Contraataque", 5, D("gaslands.Datos._.UnaVezPorPasoTrasPerder", "Una vez por paso, tras perder PC, ataca con 1d6 a todos los vehículos a alcance medio al final del paso.")],
    ["maton", D("gaslands.Datos._.Maton", "Matón"), 4, D("gaslands.Datos._.SiChocaConUnEnemigoY", "Si choca con un enemigo y no evade, ese enemigo gana 1 marcador de peligro.")],
    ["no-hay-dolor", D("gaslands.Datos._.NoHayDolor", "No hay dolor"), 8, D("gaslands.Datos._.SiElAtaqueDeUnEnemigo", "Si el ataque de un enemigo le deja 2 impactos o menos sin cancelar, los cancela todos.")],
    ["peso-muerto", D("gaslands.Datos._.PesoMuerto", "Peso muerto"), 2, D("gaslands.Datos._.EnSuPasoDeAtaquePuede", "En su paso de ataque puede ganar 2 marcadores de peligro para contar como una categoría de peso superior hasta su siguiente activación.")]]),
  ...P("militar", 108, [
    ["carga-completa", D("gaslands.Datos._.CargaCompleta", "Carga completa"), 2, D("gaslands.Datos._.N1DadoConUnArmaQue", "+1 dado con un arma que tenga 3 o más marcadores de munición antes de gastar.")],
    ["cargador-rapido", D("gaslands.Datos._.CargadorRapido", "Cargador rápido"), 2, D("gaslands.Datos._.UnaVezAlEmpezarSuPaso", "Una vez, al empezar su paso de ataque, reduce 1 su Tripulación en ese paso para sumar +1 a los dados de un arma.")],
    ["devolver-el-fuego", D("gaslands.UI.DevolverElFuego", "Devolver el fuego"), 5, D("gaslands.Datos._.UnaVezPorFaseSiLe", "Una vez por fase, si le disparan, puede ganar 2 marcadores de peligro y atacar de inmediato.")],
    ["fuego-rapido", D("gaslands.UI.FuegoRapido", "Fuego rápido"), 2, D("gaslands.Datos._.UnaVezPorRondaTrasAtacar", "Una vez por ronda, tras atacar con un arma, resuelve otro paso de ataque solo con ella.")],
    ["punteria", D("gaslands.Datos._.Punteria", "Puntería"), 2, D("gaslands.Datos._.N1ALosDadosDeAtaque", "+1 a los dados de ataque contra objetivos entre alcance largo y doble.")],
    ["tiro-a-la-cabeza", D("gaslands.Datos._.TiroALaCabeza", "Tiro a la cabeza"), 4, D("gaslands.Datos._.SusCriticosCausan3ImpactosEn", "Sus críticos causan 3 impactos en vez de 2.")]]),
  ...P("persecucion", 109, [
    ["aventajar", "Aventajar", 2, D("gaslands.Datos._.AlEmpezarSuPasoDeAtaque2", "Al empezar su paso de ataque, los vehículos a alcance corto en marcha inferior ganan 1 marcador de peligro.")],
    ["contacto-visual", D("gaslands.Datos._.ContactoVisualPerturbador", "Contacto visual perturbador"), 5, D("gaslands.Datos._.LosRivalesAAlcanceCortoNo", "Los rivales a alcance corto no pueden gastar cambios en quitarse peligro.")],
    ["pisar-los-talones", D("gaslands.Datos._.PisarLosTalones", "Pisar los talones"), 2, D("gaslands.Datos._.UnRivalQueAcabeUnTrompo", "Un rival que acabe un trompo o patinazo a alcance corto gana 1 marcador de peligro.")],
    ["provocar", "Provocar", 2, D("gaslands.Datos._.AlEmpezarSuPasoDeAtaque3", "Al empezar su paso de ataque tira un dado de derrape: si no es cambio, puede asignarlo a un vehículo a alcance corto para su siguiente movimiento.")],
    ["regodearse", "Regodearse", 2, D("gaslands.Datos._.SiOtroVehiculoPierdeElControl", "Si otro vehículo pierde el control a alcance corto, descarta todo su peligro.")],
    ["tip", "TIP", 4, D("gaslands.Datos._.EnSuActivacionEnUnaColision", "En su activación, en una colisión no frontal con un enemigo, reacciona con una TIP: elige una plantilla peligrosa para la marcha del rival y este hace ese movimiento forzado tras la colisión.")]]),
  ...P("preciso", 110, [
    ["autocontrol", "Autocontrol", 2, D("gaslands.Datos._.AlReducirMarchaNoGanaPeligro", "Al reducir marcha no gana peligro y además descarta 1 marcador.")],
    ["conduccion-relajada", D("gaslands.Datos._.ConduccionRelajada", "Conducción relajada"), 5, D("gaslands.Datos._.UnaVezPorRondaDescartaUn", "Una vez por ronda descarta un resultado de derrape antes de resolver la tirada.")],
    ["experto", "Experto", 3, "+1 Maniobra.", { mods: { handling: 1 } }],
    ["hielo-en-las-venas", D("gaslands.Datos._.HieloEnLasVenas", "Hielo en las venas"), 2, D("gaslands.Datos._.NoGanaMasDe2Marcadores", "No gana más de 2 marcadores de peligro por colisiones en la misma activación.")],
    ["momento-de-gloria", D("gaslands.Datos._.MomentoDeGloria", "Momento de gloria"), 2, D("gaslands.Datos._.UnaVezPorPartidaCambiaLos", "Una vez por partida cambia los dados de derrape que quiera al resultado que elija.")],
    ["trucos-de-conduccion", D("gaslands.Datos._.TrucosDeConduccion", "Trucos de conducción"), 3, D("gaslands.Datos._.EligePlantillaComoSiSuMarcha", "Elige plantilla como si su marcha fuera una más o una menos.")]]),
  ...P("rudo", 111, [
    ["cubreme", D("gaslands.UI.Cubreme", "¡Cúbreme!"), 2, D("gaslands.Datos._.UnaVezPorActivacionPasa1", "Una vez por activación pasa 1 marcador de peligro a un aliado a alcance doble.")],
    ["frenetico", D("gaslands.UI.Frenetico", "Frenético"), 3, D("gaslands.Datos._.SiAcabaSuMovimientoCon4", "Si acaba su movimiento con 4 o más marcadores de peligro, puede pasar uno a otro vehículo a alcance medio.")],
    ["guerrero-de-la-carretera", D("gaslands.UI.GuerreroDeLaCarretera", "Guerrero de la carretera"), 2, D("gaslands.Datos._.UnaVezPorActivacionAlFinal", "Una vez por activación, al final de su paso de ataque, descarta 1 marcador de peligro si impactó a un enemigo.")],
    ["manipular-audiencia", D("gaslands.UI.ManipularALaAudiencia", "Manipular a la audiencia"), 1, D("gaslands.Datos._.Gana1VotoCuandoElVehiculo", "Gana 1 voto cuando el vehículo pierde el control.")],
    ["polvorin", D("gaslands.Datos._.Polvorin", "Polvorín"), 1, D("gaslands.Datos._.PuedeSumar1ALaTirada", "Puede sumar +1 a la tirada de explosión. Al explotar cuenta como una categoría de peso superior.")],
    ["tiempo-bala", D("gaslands.Datos._.TiempoBala", "Tiempo bala"), 3, D("gaslands.Datos._.SiResuelveUnPatinazoUnaDe", "Si resuelve un patinazo, una de sus armas cuenta como montada en torreta hasta el final de la activación.")]]),
  ...P("tecnologia", 112, [
    ["cohetes-propulsores", D("gaslands.UI.CohetesPropulsores", "Cohetes propulsores"), 1, D("gaslands.Datos._.AlVolcarPuedeUsarRectaLarga", "Al volcar puede usar Recta Larga, Viraje o Suave en vez de Recta Media.")],
    ["eureka", D("gaslands.Datos._.Eureka", "¡Eureka!"), 4, D("gaslands.Datos._.UnaVezPorPartidaAtacaCon", "Una vez por partida ataca con un arma aún no usada con el encaramiento que quiera.")],
    ["giroscopo", D("gaslands.Datos._.Giroscopo", "Giróscopo"), 1, D("gaslands.Datos._.AlEmpezarLaPartidaGanaUna", "Al empezar la partida gana una ventaja Intrépido al azar hasta que termine."), { random: "intrepido" }],
    ["mecanico-a-bordo", D("gaslands.Datos._.MecanicoABordo", "Mecánico a bordo"), 3, D("gaslands.Datos._.UnaVezPorActivacionAlEmpezar", "Una vez por activación, al empezar su paso de ataque, reduce 1 su Tripulación para recuperar 1 PC.")],
    ["navegacion-satelite", D("gaslands.Datos._.NavegacionPorSatelite", "Navegación por satélite"), 2, D("gaslands.Datos._.PuedeReservarCambiosCualquierVehiculoDe", "Puede reservar cambios; cualquier vehículo de la escudería los usa más adelante.")],
    ["sensacional", D("gaslands.Datos._.Sensacional", "¡Sensacional!"), 1, D("gaslands.Datos._.AlEmpezarLaPartidaGanaUna2", "Al empezar la partida gana una ventaja Velocidad al azar hasta que termine."), { random: "velocidad" }]]),
  ...P("temerario", 113, [
    ["ahora-no-vengas", D("gaslands.Datos._.AhoraNoVengasABuscarme", "Ahora no vengas a buscarme"), 4, D("gaslands.Datos._.AlEmpezarSuActivacionPuedeGanar2", "Al empezar su activación puede ganar 4 marcadores de peligro; después no gana ni pierde peligro hasta su siguiente activación.")],
    ["cervezerker", "Cervezerker", 5, D("gaslands.Datos._.ReduceEn1ElDanoQue", "Reduce en 1 el daño que recibe fuera de su activación (mínimo 1).")],
    ["conduccion-furiosa", D("gaslands.UI.ConduccionFuriosa", "Conducción furiosa"), 1, D("gaslands.Datos._.Gana1MarcadorDePeligroAl", "Gana 1 marcador de peligro al empezar cada activación.")],
    ["de-perdidos-al-rio", D("gaslands.Datos._.DePerdidosAlRio", "De perdidos al río"), 2, D("gaslands.Datos._.SiLlegaA6OMas", "Si llega a 6 o más marcadores de peligro en su activación, dobla sus dados de embestida hasta que acabe.")],
    ["exaltado", "Exaltado", 2, D("gaslands.Datos._.N2DadosEnLasEmbestidasDe", "+2 dados en las embestidas de colisiones por pérdida de control.")],
    ["mas-grande-que-tu", D("gaslands.Datos._.MasGrandeQueTu", "Más grande que tú"), 4, D("gaslands.Datos._.EnSusColisionesDoblaLasBonificaciones", "En sus colisiones dobla las bonificaciones y penalizaciones por peso.")]]),
  ...P("tuneo", 114, [
    ["guardabarros", "Guardabarros", 2, D("gaslands.Datos._.N2DadosTantoASusEmbestidas", "-2 dados tanto a sus embestidas como a las que recibe.")],
    ["impetu", D("gaslands.Datos._.Impetu", "Ímpetu"), 3, D("gaslands.Datos._.PuedeApartarUnPatinazoOTrompo", "Puede apartar un patinazo o trompo (ya no se podrá cancelar) para repetir otro dado de derrape. Varias veces.")],
    ["ronroneo", "Ronroneo", 6, D("gaslands.Datos._.PorActivacionGanaComoMucho1", "Por activación gana como mucho 1 marcador por trompos, 1 por patinazos y 1 por resultados de peligro.")],
    ["traccion-trasera", D("gaslands.UI.TraccionTrasera", "Tracción trasera"), 2, D("gaslands.Datos._.EnLosTromposPuedePivotarSobre", "En los trompos puede pivotar sobre el centro de su borde frontal.")],
    ["volante-sensible", D("gaslands.Datos._.VolanteSensible", "Volante sensible"), 3, D("gaslands.Datos._.IgnoraLosIconosDePeligroDe", "Ignora los iconos de peligro de las plantillas.")],
    ["zigzagueo", "Zigzagueo", 6, D("gaslands.Datos._.ConManiobra3OMasAl", "Con Maniobra 3 o más, al final de su movimiento puede ganar 3 marcadores de peligro: los demás lo ignoran al moverse hasta su siguiente activación."), { minHandling: 3 }]]),
  ...P("velocidad", 114, [
    ["cambio-descendente", D("gaslands.Datos._.CambioDescendente", "Cambio descendente"), 3, D("gaslands.Datos._.SiBajoMarchasEnSuPaso", "Si bajó marchas en su paso de movimiento, al final puede hacer una Recta Corta forzada hacia delante.")],
    ["alma-que-lleva-el-diablo", D("gaslands.Datos._.ComoAlmaQueLlevaElDiablo", "Como alma que lleva el diablo"), 5, D("gaslands.Datos._.RectaLargaEnCualquierMarchaNunca", "Recta Larga en cualquier marcha, nunca trivial ni peligrosa.")],
    ["rebufo", "Rebufo", 2, D("gaslands.Datos._.EnUnaColisionTraseraDuranteSu", "En una colisión trasera durante su activación puede declarar rebufo: el otro no reacciona, él cambia una marcha y gana 1 marcador, y nadie más gana peligro."), { page: 115 }],
    ["sobrepeso", "Sobrepeso", 2, D("gaslands.Datos._.PuedeLanzarUnDadoDeDerrape", "Puede lanzar un dado de derrape adicional; si lo hace y no sube al menos una marcha, gana 1 marcador de peligro."), { page: 115 }],
    ["tiempo-extra", D("gaslands.UI.TiempoExtra", "¡Tiempo extra!"), 3, D("gaslands.Datos._.AlCruzarUnaMetaVolantePuede", "Al cruzar una meta volante puede quitarse todo el peligro que quiera al final de su movimiento."), { page: 115 }],
    ["tomar-impulso", D("gaslands.Datos._.TomarImpulso", "Tomar impulso"), 1, D("gaslands.Datos._.AlEmpezarLaPartidaTira1d6", "Al empezar la partida tira 1d6: arranca en esa marcha (repite si supera su máxima)."), { page: 115 }]])
];

/* ───────── PATROCINADORES (pp. 91-103) ───────── */
export const SPONSORS = [
  { slug: "alcaidesa", name: "La alcaidesa", img: "imprisoned", page: 91, color: "#c65a11", perks: ["agresivo", "rudo"], rules: [
    ["fuegos-artificiales", "Fuegos artificiales", "Cuando explota uno de tus vehículos ganas 1 voto (medio) o 2 (pesado), además del voto por el siniestro. Luego se descarta su munición."],
    ["vehiculos-carcelarios", "Vehículos carcelarios", "Puede comprar la mejora Vehículo carcelario."]] },
  { slug: "beverly", name: "Beverly, la diablesa de la autopista", img: "ghost", page: 92, color: "#5e6f8a", perks: ["aterrador", "macizo"], rules: [
    ["guardia-cementerio", "Turno de guardia en el cementerio", "Tras el despliegue, todos sus vehículos menos uno ganan Motorista fantasma."],
    ["motorista-fantasma", "Motorista fantasma", "Ignora y es ignorado por los demás vehículos; ni colisiones ni ataques a distancia, dados o recibidos. No cuenta para las condiciones de victoria."],
    ["ancla-de-almas", "Ancla de almas", "Si solo quedan motoristas fantasma en juego, se retiran todos."],
    ["cosecha-de-almas", "Cosecha de almas", "Su plantilla gana 1 marcador de alma al tocar a un enemigo. Al tocar a un aliado no fantasma los cambia por 1 voto cada uno o por 2 PC reparados cada uno."],
    ["encrucijada", "En la encrucijada", "Reaparecer cuesta 1 voto; el vehículo vuelve como Motorista fantasma."],
    ["inexorable", "Inexorable", "Sus vehículos siempre pueden reaparecer, aunque otra regla lo impida."]] },
  { slug: "rusty", name: "Los contrabandistas de Rusty", img: "jug", page: 93, color: "#8a5a2b", perks: ["macizo", "temerario"], rules: [
    ["chusma-camionera", "Chusma camionera", "Puede comprar remolques. Debe llevar un vehículo medio o pesado con remolque, o un camión de guerra."],
    ["coraje-liquido", "Coraje líquido", "Sus vehículos aguantan 8 marcadores de peligro antes de perder el control."],
    ["fiesta-a-tope", "Fiesta a tope", "Al final del paso de ataque, si el vehículo tiene más peligro que la suma de los enemigos a alcance medio, 1 voto por cada enemigo con peligro en ese alcance."],
    ["sobrepasar-limite", "Sobrepasar el límite", "No puede elegir plantillas rectas. Viraje siempre es legal y trivial."],
    ["transportista", "Transportista", "Un remolque de carga gratis por cada camión de guerra o vehículo con remolque."],
    ["voy-tan-recto", "Voy tan recto como puedo", "Articulado no le da peligro al elegir una plantilla no recta."]] },
  { slug: "idris", name: "Idris", img: "speedometer", page: 95, color: "#d0342c", perks: ["preciso", "velocidad"], rules: [
    ["adicto-n2o", "Adicto al N₂O", "Los impulsores de nitrometano le cuestan la mitad."],
    ["besa-mi-asfalto", "Besa mi asfalto", "No puede comprar girocópteros."],
    ["demonio-velocidad", "Demonio de la velocidad", "El nitro sube el peligro hasta 3 en vez de hasta 5."],
    ["iglesia-velocidad", "La Iglesia de la Velocidad", "Elegir Recta Larga en 1ª, 2ª o 3ª (también con nitro) da 1 voto."]] },
  { slug: "maxxine", name: "Maxxine", img: "swan", page: 96, color: "#b0417c", perks: ["persecucion", "tuneo"], rules: [
    ["demencial", "Demencial", "1 voto cuando un vehículo resuelve un trompo o patinazo y acaba a alcance medio de un aliado sin colisionar."],
    ["giro-maxximo", "Giro Máxximo", "Con 2 patinazos resueltos puede usar Recta Media como plantilla de patinazo; con 3 o más, Recta Larga."],
    ["hipnotico", "Hipnótico", "Resuelve cada trompo por separado: puede girar más de 90º."]] },
  { slug: "mishkin", name: "Mishkin", img: "tesla-coil", page: 97, color: "#2e8fa3", perks: ["militar", "tecnologia"], rules: [
    ["dinamo", "Dinamo", "Tras activarse en fase de 4ª, 5ª o 6ª, el vehículo recupera 1 munición en un arma o mejora eléctrica."],
    ["locos-del-voltaje", "Locos del voltaje", "Puede comprar armas y mejoras eléctricas."],
    ["todos-los-juguetes", "Todos los juguetes", "1 voto la primera vez que ataca con cada arma específica del patrocinador en la partida."]] },
  { slug: "miyazaki", name: "Miyazaki", img: "samurai-helmet", page: 98, color: "#cc2f4b", perks: ["intrepido", "preciso"], rules: [
    ["elegancia", "Elegancia", "No puede comprar vehículos con Maniobra 2 o menos."],
    ["fanfarronear", "Fanfarronear", "Al acabar su activación habiendo resuelto un trompo, un patinazo y un cambio de marcha sin perder el control, gana un marcador de fanfarronada. Si todos sus vehículos en juego tienen uno, se cambian por 1 voto cada uno. Se pierden al perder el control y al acabar la fase."],
    ["virtuoso", "Virtuoso", "La primera vez que fuerza la máquina en cada activación no gana peligro."]] },
  { slug: "orden-infernal", name: "La Orden Infernal", img: "burning-skull", page: 99, color: "#e2571e", perks: ["aterrador", "velocidad"], rules: [
    ["camina-por-el-fuego", "Camina conmigo por el fuego", "Reduce hasta 3 puntos (mínimo 1) el daño con Fuego."],
    ["hombre-en-llamas", "Hombre en llamas", "Sus vehículos en llamas suman +1 a los dados de evasión."],
    ["iglesia-de-la-llama", "La Iglesia de la Llama", "Al final de la fase, 1 voto por vehículo propio en llamas si hay más enemigos en llamas que aliados (o si lo están todos los enemigos)."]] },
  { slug: "patrulla", name: "La Patrulla de la Autopista", img: "police-badge", page: 99, color: "#2c5aa0", perks: ["persecucion", "velocidad"], rules: [
    ["busca-y-captura", "En busca y captura", "Tras el despliegue señala un vehículo enemigo como bandido. Si queda fuera, señala otro."],
    ["justicia-acerada", "Justicia acerada", "2 votos cuando el bandido pierde el control y 4 cuando queda siniestrado."],
    ["pisar-talones-patrulla", "Pisar los talones", "Al final del movimiento, si el bandido está a la vista, en tu arco frontal y más lejos que alcance doble, resuelves un segundo paso de movimiento."],
    ["sirena", "Sirena", "Si acabas tu paso de ataque en el arco trasero del bandido, este elige: bajar una marcha o ganar 2 marcadores de peligro."]] },
  { slug: "rutherford", name: "Rutherford", img: "western-hat", page: 100, color: "#c9a227", perks: ["militar", "rudo"], rules: [
    ["bien-abastecido", "Bien abastecido", "Lo que lleve Munición 3 se compra con Munición 4."],
    ["poderio", "Del poderío me fío", "No puede comprar vehículos ligeros."],
    ["equipamiento-militar", "Equipamiento militar", "Puede comprar un tanque y un helicóptero."],
    ["masacre-televisada", "Masacre televisada", "1 voto si un vehículo consigue 6 o más impactos en un paso de ataque, antes de evadir."]] },
  { slug: "scarlett", name: "Scarlett", img: "pirate-skull", page: 101, color: "#a3142b", perks: ["agresivo", "tuneo"], rules: [
    ["al-abordaje", "¡Al abordaje!", "Al final del paso de ataque puede perder Tripulación (mínimo 0): cada punto destruye 1 PC de un vehículo en contacto."],
    ["camarotes", "Camarotes de sobra", "El tripulante adicional le cuesta la mitad."],
    ["izad-las-velas", "¡Izad las velas!", "Tras tirar derrape puede perder 1 de Tripulación de forma permanente para sumar un cambio."],
    ["unete-a-nosotros", "¡Únete a nosotros o te pasamos por la quilla!", "Si un vehículo en contacto con uno tuyo queda siniestrado: +1 Tripulación temporal o 2 votos."]] },
  { slug: "slime", name: "Slime", img: "slime", page: 102, color: "#7ab51d", perks: ["temerario", "tuneo"], rules: [
    ["pinball", "Pinball", "Tras embestir en una colisión lateral-lateral durante su movimiento puede resolver un segundo paso de movimiento."],
    ["pinchos", "Pinchos a puñados", "El ariete le ocupa 0 casillas."],
    ["vivir-al-limite", "Vivir al límite", "1 voto si llega al paso de pérdida de control de su activación con más peligro que PC."]] },
  { slug: "verney", name: "Verney", img: "mechanic-garage", page: 103, color: "#6c7f3f", perks: ["macizo", "tecnologia"], rules: [
    ["microplacas-regla", "Blindaje de micro placas", "Puede comprar esa mejora."],
    ["esto-si-es-espectaculo", "¡Esto sí que es espectáculo!", "1 voto cuando se retira del juego una plantilla de descarga suya."],
    ["lapida", "Lápida", "+1 a las evasiones contra ataques por detrás. En su paso de ataque puede ganar 2 marcadores de peligro para que todas sus colisiones cuenten como frontales hasta su siguiente activación."],
    ["maletero", "Maletero lleno de trastos", "Puede usar todas las armas de descarga que quiera en una activación."]] }
];

/* ───────── CAMPAÑA (pp. 154-164) ───────── */
export const INJURIES = [
  ["impulso-suicida", D("gaslands.Datos._.ImpulsoSuicida", "Impulso suicida"), 1, D("gaslands.Datos._.NoPuedeBajarDeMarchaCon", "No puede bajar de marcha con un cambio.")],
  ["mala-telegenia", D("gaslands.Datos._.MalaTelegenia", "Mala telegenia"), 1, D("gaslands.Datos._.ReaparecerLeCuesta1VotoMas", "Reaparecer le cuesta 1 voto más.")],
  ["cobarde", "Cobarde", 2, D("gaslands.Datos._.SiempreDeclaraEvasionEnLasColisiones", "Siempre declara evasión en las colisiones.")],
  ["trastornado", "Trastornado", 2, D("gaslands.Datos._.NoPuedeUsarCambiosParaCancelar", "No puede usar cambios para cancelar trompos ni patinazos.")],
  ["temblores", "Temblores", 3, D("gaslands.Datos._.PierdeElControlCon5Marcadores", "Pierde el control con 5 marcadores de peligro.")],
  ["vieja-herida", D("gaslands.Datos._.ViejaHeridaDeGuerra", "Vieja herida de guerra"), 3, D("gaslands.Datos._.AlEmpezarCadaPartidaTira1d6", "Al empezar cada partida tira 1d6: con un 1 no participa.")],
  ["espasmos", "Espasmos", 4, D("gaslands.Datos._.NoPuedeForzarLaMaquinaUna", "No puede forzar la máquina. Una vez por partida un oponente tira y resuelve sus dados de derrape.")],
  ["sigue-de-una-pieza", D("gaslands.Datos._.SigueDeUnaPiezaGraciasAl", "Sigue de una pieza gracias al óxido"), 5, D("gaslands.Datos._.TiraDosVecesEnLaTabla", "Tira dos veces en la tabla de vehículos siniestrados y aplica ambas.")],
  ["lesion-rudo", "Rudo", 6, D("gaslands.Datos._.RecibeGratisUnaVentajaDeLa", "Recibe gratis una ventaja de la clase Rudo.")],
  ["leyenda-viva", D("gaslands.Datos._.LeyendaViva", "Leyenda viva"), 11, D("gaslands.Datos._.SuTotalEnLaTablaDe", "Su total en la tabla de siniestrados siempre es 1 y puede quitarse cualquier lesión.")]
].map(([slug, name, dents, desc]) => ({ slug, name, dents, desc, page: 163 }));

export const WRECK_TABLE = [
  [0, 1, "¡Vuelve a la pista!", "Pierde 1 abolladura.", { dents: -1 }],
  [2, 3, "Escapó indemne", "No pasa nada.", {}],
  [4, 4, "Arco de rueda doblada", "Gana 1 abolladura.", { dents: 1 }],
  [5, 5, "Reventón", "Pierde un arma o mejora al azar. Gana 1 abolladura.", { dents: 1, lose: "gear" }],
  [6, 6, "Piñón destrozado", "Pierde una ventaja al azar. Gana 1 abolladura.", { dents: 1, lose: "perk" }],
  [7, 7, "Tapizado arruinado", "-1 Tripulación permanente (mínimo 1). Gana 2 abolladuras.", { dents: 2, crew: -1 }],
  [8, 8, "Chasis endeble", "Gana 1 marcador de peligro adicional en cada colisión. Gana 2 abolladuras.", { dents: 2, flag: "chasisEndeble" }],
  [9, 9, "Favorito de los telespectadores", "Si queda siniestrado, su controlador descarta 3 votos. Gana 5 puntos de campeonato y 3 abolladuras.", { dents: 3, flag: "favorito", championship: 5 }],
  [10, 99, "Vehículo destruido, piloto muerto", "Se retira de la escudería con todo su equipo.", { destroyed: true }]
];
export const PRIZES = [
  [3, "Controlar el vehículo activo."], [4, "Vehículo activo en 3ª o superior."], [5, "La plantilla o posición final del vehículo activo llega a alcance corto del centro de la mesa."],
  [6, "Controlar el vehículo activo y tener la pole."], [7, "El vehículo activo descarta su último marcador de peligro sin perder el control."], [8, "El vehículo activo selecciona una maniobra peligrosa."],
  [9, "El vehículo activo declara una embestida lateral."], [10, "Un vehículo a alcance doble del activo pierde 1 o más PC."], [11, "Un vehículo a alcance doble del activo acumula 8 o más marcadores de peligro."],
  [12, "Un vehículo a alcance doble del activo vuelca."], [13, "Un vehículo a alcance doble del activo queda siniestrado."], [14, "Un vehículo a alcance doble del activo explota."], [15, "El vehículo activo está en su marcha máxima. (15 o más)"]
];
export const GIFTS = ["Impulsor de nitrometano", "Dispensador de aceite", "Dispensador de napalm", "Bazuca en torreta", "Lanzallamas en torreta", "Cohetes en torreta"];
export const VOTE_ACTIONS = {
  carpe: ["Carpe diem", 2, "Entrega la pole a quien quieras o evita su próximo cambio.", "flag-objective"],
  intervencion: ["Intervención ejecutiva", 2, "Un vehículo que no controles sube hasta 5 marcadores de peligro.", "tv"],
  ovacion: ["Ovación", 1, "Un vehículo tuyo elimina 1d6 marcadores de peligro.", "thumb-up"],
  goma: ["Quemar goma", 1, "Un vehículo tuyo sube o baja una marcha y gana 1 marcador de peligro.", "car-wheel"],
  reaparicion: ["Reaparición", 3, "Sin vehículos en juego: uno siniestrado vuelve con la mitad de sus PC.", "return-arrow"],
  recarga: ["Recarga", 2, "Un arma o mejora tuya gana 1 marcador de munición.", "bullets"]
};

registraDatos({ RANGES, FACINGS, WEIGHTS, TRAITS, VEHICLES, VEHICLE_TRAITS, WEAPONS, UPGRADES, PERK_CLASSES, PERKS, SPONSORS, INJURIES, WRECK_TABLE, PRIZES, GIFTS, VOTE_ACTIONS });
