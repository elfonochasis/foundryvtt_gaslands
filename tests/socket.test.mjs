import "./i18n-simulado.mjs";
import test from "node:test";
import assert from "node:assert/strict";

test("si varias personas cambian la carrera a la vez, no se pierde ningún cambio", async () => {
  let race = {};
  const gm = { id: "gm", isGM: true };
  globalThis.foundry ??= { utils: {} };
  globalThis.game = {
    user: gm,
    users: { activeGM: gm },
    settings: { get: () => race, set: async (i, k, v) => (await new Promise((ok) => setTimeout(ok, 5)), (race = v)) },
  };
  const { asGM } = await import("../module/socket.mjs");
  await Promise.all([asGM("race", { data: { a: 1 } }), asGM("race", { data: { b: 2 } }), asGM("race", { data: { c: 3 } })]);
  assert.deepEqual(race, { a: 1, b: 2, c: 3 });
});
