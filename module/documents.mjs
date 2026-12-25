import { ID, CATALOG as C, SPONSOR, VEHICLE, WEAPON, UPGRADE, PERK, itemData, token, portrait } from "./config.mjs";
import { vehicleCost, vehicleIssues, teamIssues, controlLimit, effWeight } from "./rules.mjs";

export class GasActor extends Actor {
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    const u = {};
    if (this.type === "team") {
      if (!data.img) u.img = `systems/${ID}/icons/checkered-flag.svg`;
      u.prototypeToken = { actorLink: true };
    } else {
      const s = this.system.size,
        own = data.prototypeToken?.texture?.src,
        src =
          own && !own.includes("mystery-man")
            ? own
            : this.type === "vehicle" && VEHICLE(this.system.category)
              ? token(this.system.category)
              : this.img;
      if (this.type === "vehicle" && !data.img && VEHICLE(this.system.category)) u.img = portrait(this.system.category);
      u.prototypeToken = {
        width: s.w / 10,
        height: s.l / 10,
        actorLink: this.type === "vehicle",
        displayName: CONST.TOKEN_DISPLAY_MODES.HOVER,
        displayBars: CONST.TOKEN_DISPLAY_MODES.NONE,
        bar1: { attribute: "hull" },
        disposition: CONST.TOKEN_DISPOSITIONS.NEUTRAL,
        lockRotation: false,
        texture: { src },
        sight: { enabled: false },
      };
      if (this.type === "vehicle" && !this.items.some((i) => i.system.slug === "arma-corta"))
        u.items = [...this._source.items, itemData("weapon", WEAPON("arma-corta"))];
    }
    this.updateSource(u);
  }
  async _preUpdate(changes, options, user) {
    if ((await super._preUpdate(changes, options, user)) === false) return false;
    const g = foundry.utils.getProperty(changes, "system.gear.value");
    if (g !== undefined) foundry.utils.setProperty(changes, "system.gear.value", Math.max(1, Math.min(this.system.gear?.max ?? 6, g)));
    const h = foundry.utils.getProperty(changes, "system.hull.value");
    if (h !== undefined && this.system.hull) foundry.utils.setProperty(changes, "system.hull.value", Math.max(0, h));
  }
  get team() {
    return this.type === "vehicle" || this.type === "prop" ? (game.actors.get(this.system.teamId) ?? null) : null;
  }
  get sponsor() {
    return SPONSOR(this.type === "team" ? this.system.sponsor : this.team?.system.sponsor);
  }
  /** Vehículos de la escudería (actores enlazados). */
  get vehicles() {
    return this.type === "team" ? game.actors.filter((a) => a.type === "vehicle" && a.system.teamId === this.id) : [];
  }
  sponsorHas(slug) {
    return !!this.sponsor?.rules.some(([s]) => s === slug);
  }
  /** ¿Tiene el vehículo esta regla? Mira rasgos, ventajas, mejoras, lesiones y patrocinador. */
  has(slug) {
    if (this.type !== "vehicle") return false;
    if (slug === "motorista-fantasma") return this.system.ghost;
    if (this.system.traits.includes(slug)) return true;
    if (this.items.some((i) => i.type !== "weapon" && i.system.slug === slug && !(i.system.category === "autopistas" && i.system.used)))
      return true;
    if (slug === "pasar-por-encima" && this.has("aplastador")) return true;
    if (["articulado", "ponderoso", "martinete"].includes(slug) && this.hasTrailer) return true;
    if (slug === "martinete" && this.has("tractor-asesino")) return true;
    return this.sponsorHas(slug);
  }
  get rules() {
    return (s) => this.has(s);
  }
  /** Imagen cenital para listas y fichas nuevas. */
  get topImg() {
    return this.prototypeToken?.texture?.src ?? this.img;
  }
  get hasTrailer() {
    return this.system.traits?.includes("articulado") || this.items.some((i) => i.system.category === "remolque");
  }
  get weight() {
    return effWeight(this.system);
  }
  get flying() {
    return this.has("volar");
  }
  /** Camión de guerra con mejoras especiales: aguanta a 0 PC (p. 168). */
  get tough() {
    return (
      this.type === "vehicle" &&
      this.items.some((i) => i.system.category === "autopistas" && !i.system.used) &&
      String(game.settings.get(ID, "race").scenario).startsWith("autopistas")
    );
  }
  /** ¿Sigue en condiciones de actuar? */
  get running() {
    return this.alive && (this.system.hull.value > 0 || this.tough);
  }
  get alive() {
    return this.type === "vehicle" && this.system.status === "activo";
  }
  get controlLimit() {
    return controlLimit(this.rules);
  }
  /** Ficha en el formato que usan las reglas puras. */
  get build() {
    const s = this.system,
      items = this.items
        .filter((i) => ["weapon", "upgrade", "perk"].includes(i.type))
        .map((i) => {
          const d = { weapon: WEAPON, upgrade: UPGRADE, perk: PERK }[i.type](i.system.slug) ?? {};
          return {
            ...d,
            type: i.type,
            name: i.name,
            slug: i.system.slug,
            cost: i.system.cost,
            slots: i.system.slots ?? 0,
            facing: i.system.facing,
            kind: i.system.kind,
            gift: i.system.gift,
            traits: i.system.traits,
            restricted: i.system.restricted,
            category: i.system.category,
            fixed360: !!d.facings?.includes("torreta"),
            facingUp: !!d.facing,
            electric: d.electric,
            id: i.id,
          };
        });
    const traits = (x) => s.traits.includes(x),
      v = {
        items,
        cost: s.cost,
        has: traits,
        sponsorRules: (x) => this.sponsorHas(x),
        sponsor: this.sponsor?.slug ?? "",
        perkClasses: this.sponsor?.perks ?? [],
      };
    const c = vehicleCost(v);
    const issues = vehicleIssues({
      ...v,
      has: (x) => traits(x) || (this.hasTrailer && x === "articulado"),
      slotsUsed: c.slots,
      slotsMax: s.slots + c.extraSlots,
      weight: s.weight,
      category: s.category,
      categoryName: VEHICLE(s.category)?.name ?? this.name,
      baseHandling: s.base.handling,
      handling: s.handling,
      baseCrew: s.base.crew,
    });
    return { ...c, slotsMax: s.slots + c.extraSlots, issues };
  }
  get teamBuild() {
    const vs = this.vehicles,
      cost = vs.reduce((n, v) => n + v.build.total, 0);
    return {
      cost,
      issues: teamIssues(
        this.system.sponsor,
        vs.map((v) => ({
          category: v.system.category,
          weight: v.system.weight,
          trailer: v.items.some((i) => i.system.category === "remolque"),
        })),
        cost,
        this.system.limit,
      ),
    };
  }
  /** ¿Quién es la persona que controla este actor? Preferimos la escudería. */
  isMine(user = game.user) {
    return user.isGM || this.testUserPermission(user, "OWNER") || !!this.team?.testUserPermission(user, "OWNER") || this.beastOf(user);
  }
  /** Criaturas y Camionsaurio: manda quien los ha activado. */
  beastOf(user) {
    const b = game.settings.get(ID, "race").beast;
    return b?.id === this.id && !!game.actors.get(b.team)?.testUserPermission(user, "OWNER");
  }
}
export class GasItem extends Item {
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    if (this.parent?.sponsorHas?.("bien-abastecido") && this.system.ammo?.max === 3)
      this.updateSource({ "system.ammo": { value: 4, max: 4 } }); // p. 100
  }
  get infinite() {
    const a = this.actor;
    if (!a) return false;
    return (
      a.system.traits?.includes("municion-infinita") ||
      (this.system.slug === "canon-125" && a.system.category === "tanque" && game.settings.get(ID, "race").scenario === "comandante") ||
      (this.system.slug === "molotov" && a.has("licor-melocoton"))
    );
  }
  get canFire() {
    return !this.system.traits?.includes("municion") || this.infinite || this.system.ammo.value > 0;
  }
}
