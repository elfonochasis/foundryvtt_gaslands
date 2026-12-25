/** Quién decide: una persona o la máquina. Sin dependencias, para que lo consulten los diálogos y las herramientas del lienzo. */
const teamOf = (x) => (x?.type === "team" ? x : x?.team);
/** Dificultad con la que juega una escudería, o "" si la lleva una persona. Admite escudería, vehículo o ficha. */
export const auto = (who) => teamOf(who?.documentName === "Token" ? who.actor : who)?.system.ai || "";
/** Lo que hace la máquina; lo rellena ai.mjs para no enredar las dependencias. pivot(doc, límite, quién) → grados */
export const brain = {};
