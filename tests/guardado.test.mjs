// Prueba de module/guardado.mjs, sin Foundry: solo los campos del esquema que usa.
import test from "node:test";
import assert from "node:assert/strict";
class Campo { constructor(o = {}) { Object.assign(this, { required: true, nullable: false, blank: true }, o); } }
class NumberField extends Campo {} class StringField extends Campo {} class BooleanField extends Campo {}
class SchemaField extends Campo { constructor(f) { super(); this.fields = f; } } class ArrayField extends Campo { constructor(e) { super(); this.element = e; } }
const get = (o, r) => r.split(".").reduce((a, k) => a?.[k], o), clon = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
globalThis.foundry ??= {}; foundry.data ??= { fields: { NumberField, StringField, BooleanField, SchemaField, ArrayField } };
foundry.utils ??= { deepClone: clon, getProperty: get, mergeObject: (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object" ? foundry.utils.mergeObject(a[k], v) : v; return a; } };
const { ajusta, aListas, delFormulario, listaViva } = await import(new URL("../module/guardado.mjs", import.meta.url).href).catch(() => import("./guardado.mjs"));
const esquema = new SchemaField({ pv: new SchemaField({ valor: new NumberField({ integer: true, min: 0 }), max: new NumberField({ integer: true, min: 1, max: 20 }) }), clase: new StringField({ choices: ["a", "b"] }), nota: new StringField(), lista: new ArrayField(new SchemaField({ nombre: new StringField(), valor: new NumberField({ min: 0, max: 100 }), oculto: new StringField() })), marcas: new ArrayField(new StringField({ choices: () => ["x", "y"] })) });
const doc = () => ({ name: "Ana", _source: { system: { pv: { valor: 3, max: 5 }, clase: "a", nota: "", lista: [{ nombre: "uno", valor: 10, oculto: "se queda" }, { nombre: "dos", valor: 20, oculto: "también" }], marcas: ["x"] } }, system: { schema: esquema } });
const hoja = d => ({ document: d });

test("un valor que no vale se ajusta o se queda lo guardado, sin tumbar el resto", () => {
  const d = delFormulario(hoja(doc()), { name: "  ", system: { pv: { valor: -4, max: 99 }, clase: "zzz", nota: "se guarda" } });
  assert.deepEqual(d, { system: { pv: { valor: 0, max: 20 }, clase: "a", nota: "se guarda" } });
  assert.deepEqual(delFormulario(hoja(doc()), { system: { pv: { valor: null, max: "abc" } } }), { system: { pv: { valor: 3, max: 5 } } });
  assert.deepEqual(delFormulario(hoja(doc()), { system: { pv: { valor: 2.6 } } }), { system: { pv: { valor: 3 } } });
});
test("el mismo campo dos veces: vale el que cambió", () => {
  assert.deepEqual(delFormulario(hoja(doc()), { system: { pv: { max: [5, 7] }, nota: ["", "hola"] } }), { system: { pv: { max: 7 }, nota: "hola" } });
  assert.deepEqual(delFormulario(hoja(doc()), { system: { pv: { max: [5, 5] } } }), { system: { pv: { max: 5 } } });
});
test("las listas vuelven a ser listas y conservan lo que el formulario no trae", () => {
  const d = delFormulario(hoja(doc()), { system: { lista: { 1: { nombre: "DOS", valor: 500 } }, marcas: ["y", "nada"] } });
  assert.deepEqual(d.system.lista, [{ nombre: "uno", valor: 10, oculto: "se queda" }, { nombre: "DOS", valor: 100, oculto: "también" }]); assert.deepEqual(d.system.marcas, ["y"]);
});
test("la lista viva sale de lo escrito en la hoja", () => {
  const d = doc(), h = { document: d, isEditable: true, form: {}, _processFormData: () => delFormulario(h, { system: { lista: { 0: { nombre: "recién escrito" } } } }) };
  foundry.applications = { ux: { FormDataExtended: class {} } };
  assert.equal(listaViva(h, "system.lista")[0].nombre, "recién escrito"); assert.equal(listaViva(h, "system.lista")[1].oculto, "también");
  h.isEditable = false; assert.equal(listaViva(h, "system.lista")[0].nombre, "uno");
});
test("los cambios en fila leen lo que dejó el anterior", async () => {
  const { enFila } = await import(new URL("../module/guardado.mjs", import.meta.url).href).catch(() => import("./guardado.mjs"));
  const d = { uuid: "Actor.x", l: [] }, guarda = v => new Promise(r => setTimeout(() => { d.l = v; r(); }, 5));
  await Promise.all([1, 2, 3].map(n => enFila(d, () => guarda([...d.l, n])))); assert.deepEqual(d.l, [1, 2, 3]);
});
test("un campo con validación propia que rechaza el valor se queda como estaba, y lo demás se guarda", () => {
  class Dados extends StringField { validate(v) { return /^\d+D(\+\d)?$/.test(v) ? undefined : new Error("no es un código de dados"); } }
  const e = new SchemaField({ fuerza: new Dados(), nota: new StringField() }), input = { type: "text", name: "system.fuerza", value: "2D x" };
  const h = { document: { _source: { system: { fuerza: "2D", nota: "" } }, system: { schema: e } }, form: { querySelectorAll: () => [input] } };
  assert.deepEqual(delFormulario(h, { system: { fuerza: "2D x", nota: "se guarda" } }), { system: { fuerza: "2D", nota: "se guarda" } });
  assert.equal(input.value, "2D"); assert.deepEqual(delFormulario(h, { system: { fuerza: "3D+1" } }), { system: { fuerza: "3D+1" } });
});
