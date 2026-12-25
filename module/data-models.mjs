const f = foundry.data.fields;
const num = (initial = 0, o = {}) => new f.NumberField({ required: true, nullable: false, integer: true, initial, ...o });
const str = (initial = "") => new f.StringField({ required: true, blank: true, initial });
const bool = (initial = false) => new f.BooleanField({ initial });
const list = () => new f.ArrayField(new f.StringField({ required: true, blank: false }));
const mods = () => new f.SchemaField({ hull: num(), handling: num(), gear: num(), crew: num() });
const ammo = () => new f.SchemaField({ value: num(0, { min: 0 }), max: num(0, { min: 0 }) });
const size = () => new f.SchemaField({ w: num(30, { min: 5 }), l: num(60, { min: 5 }) });

export class VehicleData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      category: str("coche"),
      weight: num(2, { min: 1, max: 3 }),
      cost: num(0),
      page: num(0),
      traits: list(),
      size: size(),
      base: new f.SchemaField({ hull: num(10), handling: num(3), gear: num(5), crew: num(2), slots: num(2) }),
      hull: new f.SchemaField({ value: num(10, { min: 0 }), max: num(10, { min: 0 }) }),
      gear: new f.SchemaField({ value: num(1, { min: 1, max: 6 }), max: num(6) }),
      hazards: new f.SchemaField({ value: num(0, { min: 0 }), max: num(6) }),
      crewLoss: num(0, { min: 0 }),
      crewPhaseLoss: num(0, { min: 0 }),
      crewExtra: num(0),
      hullLost: num(0, { min: 0 }),
      teamId: str(),
      driver: str(),
      status: new f.StringField({ required: true, initial: "activo", choices: ["activo", "siniestro", "fuera"] }),
      onFire: bool(),
      ghost: bool(),
      weightMod: num(0),
      reversed: bool(),
      lapida: bool(),
      zigzag: bool(),
      stare: bool(),
      glued: bool(),
      jammed: bool(),
      swagger: bool(),
      souls: num(0, { min: 0 }),
      gates: num(0, { min: 0 }),
      cargo: num(0, { min: 0 }),
      cargoKind: str(),
      dents: num(0, { min: 0 }),
      flimsy: bool(),
      favourite: bool(),
      used: new f.ObjectField(),
      notes: new f.HTMLField(),
    };
  }
  prepareDerivedData() {
    const items = this.parent.items ?? [],
      b = this.base,
      m = { hull: 0, handling: 0, gear: 0, crew: 0 };
    for (const i of items)
      if (i.system.mods && !(i.system.category === "autopistas" && i.system.used)) for (const k in m) m[k] += i.system.mods[k] ?? 0;
    this.hull.max = Math.max(0, b.hull + m.hull - this.hullLost);
    this.gear.max = Math.max(1, Math.min(6, b.gear + m.gear));
    this.handling = Math.max(0, b.handling + m.handling);
    this.crewMax = b.crew + m.crew + this.crewExtra;
    this.crew = Math.max(0, this.crewMax - this.crewLoss - this.crewPhaseLoss);
    this.slots = b.slots;
  }
}
export class PropData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      kind: str("roca"),
      weight: num(2, { min: 1, max: 3 }),
      solid: bool(true),
      destructible: bool(),
      high: bool(),
      volatile: bool(),
      explodes: bool(),
      pickup: bool(),
      size: size(),
      page: num(0),
      evadeGear: num(0),
      hull: new f.SchemaField({ value: num(0, { min: 0 }), max: num(0, { min: 0 }) }),
      teamId: str(),
      turret: new f.SchemaField({ dice: num(0, { min: 0 }), range: str("medio"), mode: str("") }),
      fired: num(0),
      notes: new f.HTMLField(),
    };
  }
}
export class TeamData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      sponsor: str(),
      color: str("#c4261d"),
      limit: num(50, { min: 0 }),
      stash: num(0, { min: 0 }),
      votes: num(0, { min: 0 }),
      vp: num(0),
      championship: num(0),
      resistance: num(0, { min: 0 }),
      sabotage: num(0, { min: 0 }),
      bandit: str(),
      shifts: num(0, { min: 0 }),
      toys: list(),
      revealed: bool(),
      secret: str(),
      ai: str(),
      motto: str(),
      notes: new f.HTMLField(),
    };
  }
}
const common = () => ({ slug: str(), desc: str(), page: num(0), cost: num(0) });
export class WeaponData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      ...common(),
      kind: str("vehiculo"),
      range: str("doble"),
      dice: num(2, { min: 0 }),
      traits: list(),
      slots: num(1),
      noDamage: bool(),
      area: bool(),
      blast: str(),
      deploy: str(),
      restricted: bool(),
      facing: str("frontal"),
      mount: str("cabina"),
      gift: bool(),
      ammo: ammo(),
      fired: bool(),
    };
  }
}
export class UpgradeData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      ...common(),
      category: str("mejora"),
      slots: num(0),
      facing: str(),
      ammo: ammo(),
      mods: mods(),
      restricted: bool(),
      gift: bool(),
      used: bool(),
    };
  }
}
export class PerkData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return { ...common(), cls: str("agresivo"), mods: mods(), gift: bool(), used: bool() };
  }
}
export class InjuryData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return { ...common(), dents: num(1) };
  }
}
export class SponsorData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return { ...common(), color: str("#c4261d") };
  }
}
