/** Navegación, buscador y modo revisión de la wiki. Sin JavaScript se lee entera, de arriba abajo. */
{
  const $ = (id) => document.getElementById(id),
    views = [...document.querySelectorAll(".v")],
    links = [...document.querySelectorAll("#indice li a")],
    entries = [...document.querySelectorAll(".e")],
    KEY = "gaslands-wiki";

  /* ───── Páginas: el ancla de la dirección manda ───── */
  const park = () => {
    const a = links.find((l) => l.ariaCurrent);
    $("copiloto").hidden = !a;
    if (a) $("copiloto").style.transform = `translateY(${a.offsetTop + a.offsetHeight / 2 - 42}px)`;
  };
  const show = (first) => {
    const t = $(location.hash.slice(1)),
      view = t?.closest(".v") ?? $("inicio");
    if (location.hash === "#contenido") return;
    for (const v of views) v.hidden = v !== view;
    for (const l of links) l.ariaCurrent = l.hash === `#${view.id}` ? "page" : null;
    const h1 = view.querySelector("h1");
    document.title = `${view.id === "inicio" ? "" : `${links.find((l) => l.ariaCurrent)?.textContent} · `}Wiki de Gaslands para Foundry`;
    $("indice").classList.remove("abierto");
    $("menu").ariaExpanded = "false";
    park();
    for (let d = t?.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
    if (t && t !== view) t.scrollIntoView();
    else if (!first) {
      scrollTo(0, 0);
      h1.focus({ preventScroll: true });
    }
  };
  addEventListener("hashchange", () => show());
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (a && a.hash === location.hash) show(); // repetir el enlace vuelve a llevar a su sitio
  });
  $("menu").onclick = () => {
    $("menu").ariaExpanded = String($("indice").classList.toggle("abierto"));
    park();
  };
  addEventListener("resize", park);
  document.fonts?.ready.then(park);

  /* ───── Buscador ───── */
  const plain = (s) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const INDEX = [
    ...entries.map((e) => ({ id: e.id, name: e.dataset.n, cat: e.dataset.cat, text: plain(e.textContent) })),
    ...[...document.querySelectorAll(".cuerpo > h2[id], .cuerpo > h3[id], .clase h2[id]")].map((h) => {
      let text = h.textContent;
      for (let n = h.nextElementSibling; n && !/^H[23]$/.test(n.tagName) && !n.matches(".lista"); n = n.nextElementSibling)
        text += ` ${n.textContent}`;
      return {
        id: h.id,
        name: h.textContent,
        cat: links.find((l) => l.hash === `#${h.closest(".v").id}`)?.textContent ?? "",
        text: plain(text),
      };
    }),
  ];
  const box = $("busca"),
    res = $("resultados");
  const find = () => {
    const words = plain(box.value).split(/\s+/).filter(Boolean),
      rank = (x) => (plain(x.name).startsWith(words[0]) ? 0 : plain(x.name).includes(words[0]) ? 1 : 2);
    res.hidden = !words.length;
    res.replaceChildren();
    if (!words.length) return;
    const hits = INDEX.filter((x) => words.every((w) => x.text.includes(w) || plain(x.name).includes(w))).sort((a, b) => rank(a) - rank(b));
    for (const x of hits.slice(0, 14)) {
      const a = document.createElement("a"),
        c = document.createElement("span");
      a.href = `#${x.id}`;
      a.textContent = x.name;
      c.textContent = x.cat;
      a.append(c);
      res.append(a);
    }
    if (!hits.length) res.innerHTML = "<p>No hay nada con esas palabras. Prueba con una sola.</p>";
  };
  box.oninput = box.onfocus = find;
  box.onkeydown = (e) => {
    if (e.key === "Enter") res.querySelector("a")?.click();
  };
  document.addEventListener("keydown", (e) => {
    const L = [...res.querySelectorAll("a")],
      i = L.indexOf(document.activeElement);
    if (e.key === "Escape") {
      if (res.contains(document.activeElement)) box.focus();
      res.hidden = true;
    } else if (!res.hidden && (e.key === "ArrowDown" || e.key === "ArrowUp") && (i >= 0 || document.activeElement === box)) {
      e.preventDefault();
      (L[i + (e.key === "ArrowDown" ? 1 : -1)] ?? box).focus();
    } else if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault();
      box.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".buscar") || e.target.closest("#resultados a")) res.hidden = true;
  });

  /* ───── Revisión: { modo, m: { id: { s: "ok" | "duda", n: nota } } } ───── */
  let store = { modo: false, m: {} };
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s?.m) store = s;
  } catch {
    /* sin almacenamiento: las marcas duran lo que la página abierta */
  }
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch {
      /* igual que arriba */
    }
    board();
  };
  const mark = (id, o) => {
    const x = { ...store.m[id], ...o };
    if (x.s || x.n) store.m[id] = x;
    else delete store.m[id];
    save();
  };
  const paint = (e) => {
    const x = store.m[e.id] ?? {};
    for (const b of e.querySelectorAll(".rv button")) b.ariaPressed = String(b.dataset.s === x.s);
    e.querySelector(".rv input").value = x.n ?? "";
  };
  for (const e of entries) {
    const d = document.createElement("div");
    d.className = "rv";
    d.innerHTML =
      '<button type="button" data-s="ok">Correcto</button><button type="button" data-s="duda">Duda</button><input type="text" placeholder="Nota: qué dice el manual">';
    d.lastChild.ariaLabel = `Nota sobre ${e.dataset.n}`;
    d.onclick = (ev) => {
      const s = ev.target.dataset.s;
      if (!s) return;
      mark(e.id, { s: store.m[e.id]?.s === s ? "" : s });
      paint(e);
    };
    d.lastChild.oninput = (ev) => {
      const n = ev.target.value;
      mark(e.id, n.trim() && !store.m[e.id]?.s ? { n, s: "duda" } : { n });
      for (const b of d.querySelectorAll("button")) b.ariaPressed = String(b.dataset.s === store.m[e.id]?.s);
    };
    e.append(d);
    paint(e);
  }
  const doubts = () => entries.filter((e) => store.m[e.id]?.s === "duda");
  const board = () => {
    const cats = Object.entries(Object.groupBy(entries, (e) => e.dataset.cat));
    $("tablero").replaceChildren(
      ...cats.map(([c, L]) => {
        const a = document.createElement("a"),
          done = L.filter((e) => store.m[e.id]?.s).length,
          bad = L.filter((e) => store.m[e.id]?.s === "duda").length;
        a.href = `#${(L.find((e) => !store.m[e.id]?.s) ?? L[0]).id}`; // a la primera sin revisar
        a.innerHTML = `<b>${done}</b> de ${L.length} · ${c}${bad ? ` · ${bad} ${bad > 1 ? "dudas" : "duda"}` : ""}<meter max="${L.length}" value="${done}" aria-label="${c}"></meter>`;
        return a;
      }),
    );
    const body = report(doubts().slice(0, 40)); // shortcut: GitHub corta direcciones largas; con más de 40 dudas, copiar el informe
    $("abrir-incidencia").href =
      `https://github.com/elfonochasis/foundryvtt_gaslands/issues/new?title=${encodeURIComponent("Revisión de la wiki")}&body=${encodeURIComponent(body.slice(0, 5000))}`;
  };
  const report = (L) =>
    [
      `Revisión de Gaslands ${document.body.dataset.version}: ${entries.filter((e) => store.m[e.id]?.s).length} de ${entries.length} entradas revisadas. Dudas: ${doubts().length}.`,
      ...L.map(
        (e) =>
          `- ${e.dataset.cat} · ${e.dataset.n}${e.querySelector(".pag") ? ` (${e.querySelector(".pag").textContent})` : ""}: ${store.m[e.id].n || "sin nota"}`,
      ),
    ].join("\n");
  const mode = (on) => {
    store.modo = on;
    $("modo-revision").checked = on;
    document.body.classList.toggle("revisa", on);
  };
  $("modo-revision").onchange = (e) => {
    mode(e.target.checked);
    save();
  };
  const copy = async (b, text) => {
    const was = b.textContent;
    let ok = true;
    await navigator.clipboard.writeText(text).catch(() => (ok = false));
    if (ok) {
      b.textContent = "Copiado";
      setTimeout(() => (b.textContent = was), 1600);
    }
    return ok;
  };
  $("copiar-informe").onclick = async (e) => {
    $("informe").value = report(doubts());
    $("informe").hidden = false;
    if (!(await copy(e.target, $("informe").value))) $("informe").select();
  };
  // dos pulsaciones para borrar: la primera avisa
  $("borrar-revision").onclick = (e) => {
    if (!e.target.dataset.seguro) {
      e.target.dataset.seguro = "1";
      e.target.textContent = `Borrar ${Object.keys(store.m).length} marcas para siempre`;
      return setTimeout(() => {
        delete e.target.dataset.seguro;
        e.target.textContent = "Borrar mis marcas";
      }, 4000);
    }
    store.m = {};
    entries.forEach(paint);
    $("informe").hidden = true;
    save();
  };
  for (const b of document.querySelectorAll("[data-copia]"))
    b.onclick = async () => {
      const t = $(b.dataset.copia);
      if (!(await copy(b, t.textContent))) getSelection().selectAllChildren(t);
    };
  mode(!!store.modo);
  board();
  $("copiloto").style.transition = "none";
  show(true);
  requestAnimationFrame(() => requestAnimationFrame(() => ($("copiloto").style.transition = "")));
}
