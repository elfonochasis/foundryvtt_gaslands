/** Comportamiento común de hojas y paneles. */
/** Atributos data-* (salvo la ayuda) que identifican un control entre un pintado y el siguiente. */
const key = (e) =>
  [...e.attributes]
    .filter((a) => a.name.startsWith("data-") && a.name !== "data-tooltip")
    .map((a) => `[${a.name}="${CSS.escape(a.value)}"]`)
    .join("");
const PRESSABLE = ".gtabs, .gchips, .gears, .hull, .haz, .ammo, .counts, .swatches, .sponsors, .arms, .skid";

export const Panel = (Base) =>
  class extends Base {
    /** Foundry solo recupera el foco de lo que tiene id o name: aquí también el de los botones. */
    _preSyncPartState(id, next, prior, state) {
      super._preSyncPartState(id, next, prior, state);
      const f = prior.contains(document.activeElement) ? document.activeElement : null;
      if (!f || f.id || f.name || state.focus) return;
      const row = f.parentElement.closest("[data-item-id], [data-id], [data-slug]");
      state.gasFocus = `${row && prior.contains(row) ? `${key(row)} ` : ""}${f.localName}${key(f)}`;
    }
    _syncPartState(id, next, prior, state) {
      super._syncPartState(id, next, prior, state);
      if (!state.gasFocus) return;
      const to = next.querySelector(state.gasFocus) ?? next; // si el control ya no existe, el foco se queda en el panel
      if (to === next) next.tabIndex = -1;
      to.focus({ preventScroll: true });
    }
    _onRender(context, options) {
      super._onRender?.(context, options);
      for (const box of this.element.querySelectorAll(PRESSABLE))
        for (const b of box.querySelectorAll("button"))
          b.setAttribute("aria-pressed", String(b.classList.contains("on") || !!b.closest(".on, .sel")));
    }
  };

/** Acción que no debe repetirse mientras sigue en curso (doble clic en «¡Fuego!», gastar votos…). */
export const once = (fn) => {
  let busy = false;
  return async function (event, target) {
    if (busy) return;
    busy = true;
    target?.setAttribute("aria-busy", "true");
    try {
      return await fn.call(this, event, target);
    } finally {
      busy = false;
      target?.removeAttribute("aria-busy");
    }
  };
};
