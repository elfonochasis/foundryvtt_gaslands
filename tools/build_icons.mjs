/** Copia los iconos necesarios de https://github.com/game-icons/icons (CC BY 3.0) sin fondo. Uso: node tools/build_icons.mjs <carpeta-del-repo> */
import fs from "node:fs";
import path from "node:path";
import * as C from "../module/data/catalog.mjs";
const src = process.argv[2];
if (!src) throw new Error("Indica la carpeta del repositorio de iconos");
const UI =
  `gear-stick gear-stick-pattern hazard-sign rolling-dices speedometer steering-wheel tire-tracks spikes skull-crossed-bones bright-explosion burning-skull checkered-flag flag-objective trophy
 jerrycan bullets thumb-up tv truck character targeting shield crossed-pistols clockwise-rotation anticlockwise-rotation return-arrow arrow-up perspective-dice-six wrench notebook brick-pile barricade barrier rock barrel cactus
 helicopter ambulance ice-cream-cone battle-tank dirt-bike motorbike full-motorcycle-helmet car-wheel race-car city-car jeep pick-up-truck-front truck old-wagon desert-camp bus bus-stop dune-buggy tow-truck police-car speed-boat
 dread-skull fire small-fire smoke-bomb fog gooey-impact dinosaur-rex dragon-head stopwatch scales weight-lifting-up card-random treasure-map scroll-unfurled fuel-tank crown-of-thorns bandaged damaged-house cracked-disc broken-shield
 magnifying-glass bug-net zombie shambling-zombie swap-bag microphone megaphone archery-target warhammer`
    .split(/\s+/)
    .filter(Boolean);
const need = new Set(UI);
for (const a of [C.WEAPONS, C.UPGRADES, C.SPONSORS]) a.forEach((x) => need.add(x.img));
Object.values(C.PERK_CLASSES).forEach((x) => need.add(x[1]));
Object.values(C.VOTE_ACTIONS).forEach((x) => need.add(x[3]));
const byName = {};
for (const a of fs.readdirSync(src, { withFileTypes: true }))
  if (a.isDirectory() && !a.name.startsWith("."))
    for (const f of fs.readdirSync(path.join(src, a.name), { recursive: true }))
      if (String(f).endsWith(".svg")) byName[path.basename(String(f), ".svg")] ??= [a.name, path.join(src, a.name, String(f))];
const credits = {};
for (const n of [...need].sort()) {
  if (!byName[n]) {
    console.warn("sin icono:", n);
    continue;
  }
  const [author, file] = byName[n];
  (credits[author] ??= []).push(n);
  const svg = fs
    .readFileSync(file, "utf8")
    .replace(/<path d="M0 0h512v512H0z"[^>]*\/?>(<\/path>)?/, "")
    .replace(/fill="#[0-9a-f]{3,6}"/gi, 'fill="#efe3c8"')
    .replace("<svg ", '<svg width="512" height="512" ');
  fs.writeFileSync(`icons/${n}.svg`, svg);
}
fs.writeFileSync(
  "icons/CREDITOS.md",
  `# Iconos\n\nIconos de https://game-icons.net, licencia CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Modificados: sin fondo y recoloreados.\n\n${Object.entries(
    credits,
  )
    .map(([a, l]) => `- Icons made by **${a}**: ${l.join(", ")}`)
    .join("\n")}\n`,
);
console.log(Object.values(credits).flat().length, "iconos");
