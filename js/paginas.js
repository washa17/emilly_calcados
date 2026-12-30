/* Esqueleto enquanto a página carrega: mede os textos, fotos, botões e caixas que já estão nela e desenha
   um bloco no mesmo lugar e tamanho. Quando tudo chega, ele some e o conteúdo surge aos poucos. */
(() => {
  const raiz = document.documentElement;
  if (raiz.classList.contains("tr-entra")) return;            // o produto aberto pelo card já tem animação própria
  raiz.classList.add("esperando");
  const MINIMO = 500;   // ms que o esqueleto fica na tela, para dar tempo de ver
  let inicio = 0;
  let camada, carregou = false, mudou = 0;
  /* o último desenho real de cada tela fica guardado: na próxima visita o esqueleto sai igual a ele */
  const chave = `emilly-esq:${location.pathname}${location.hash}:${innerWidth}`;
  let guardado = null;
  try { guardado = JSON.parse(localStorage.getItem(chave)); } catch {}
  const olho = new MutationObserver(() => { mudou = performance.now(); });
  addEventListener("load", () => { carregou = true; });

  const medir = main => {
    const ossos = [];
    const por = (r, raio, classe = "") => {
      if (r.width < 4 || r.height < 4 || r.right <= 0 || r.left >= innerWidth || r.top > innerHeight * 1.5) return;
      ossos.push(`<i class="${classe}" style="left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${Math.min(r.width, innerWidth - r.left)}px;height:${r.height}px;border-radius:${raio}"></i>`);
    };
    for (const el of main.querySelectorAll("*")) {
      if (el.closest("svg") && el.tagName !== "svg") continue;
      const e = getComputedStyle(el);
      if (e.display === "none" || e.visibility === "hidden") continue;
      if (el.matches(".sk i")) { por(el.getBoundingClientRect(), e.borderRadius); continue; }   // painel antes dos dados
      if (el.tagName !== "IMG" && el.closest("[aria-hidden=true]")) continue;   // enfeites não viram bloco
      const temFundo = e.backgroundColor !== "rgba(0, 0, 0, 0)" || parseFloat(e.borderTopWidth) > 0;
      if (el.matches("img,video,svg,input,select,textarea") || (el.matches("button,.btn") && temFundo)) {
        por(el.getBoundingClientRect(), e.borderRadius === "0px" ? "8px" : e.borderRadius);
        continue;
      }
      if (temFundo && el.offsetHeight < innerHeight * .6) por(el.getBoundingClientRect(), e.borderRadius, "caixa");
      if (el.closest("button,.btn")) continue;
      for (const no of el.childNodes) {                       // um bloco por linha de texto
        if (no.nodeType !== 3 || !no.textContent.trim()) continue;
        const faixa = document.createRange(); faixa.selectNodeContents(no);
        for (const r of faixa.getClientRects()) por(new DOMRect(r.x, r.y + r.height * .19, r.width, r.height * .62), "6px");
      }
    }
    return ossos.join("");
  };

  /* os componentes caem suavemente no lugar, de cima para baixo */
  const surgir = main => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const itens = [];
    const juntar = pai => [...pai.children].forEach(el => {
      const r = el.getBoundingClientRect(), p = getComputedStyle(el).position;
      if (!r.height || r.bottom <= 0 || r.top >= innerHeight || p === "fixed") return;
      if (r.height > innerHeight * .3 && el.children.length && !el.matches("svg,.card")) juntar(el);
      else itens.push(el);
    });
    juntar(main);
    itens.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      // "translate" soma com o "transform" das outras animações, sem brigar
      .forEach((el, i) => el.animate([{ opacity: 0, translate: "0 -26px" }, { translate: "0 0" }],
        { duration: 560, delay: Math.min(i, 12) * 70, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
  };

  /* depois que a tela assenta, guarda o desenho dela para a próxima visita */
  const guardar = main => setTimeout(() => {
    if (scrollY > 4) return;
    const ossos = medir(main);
    try { if (ossos) localStorage.setItem(chave, JSON.stringify(ossos)); } catch {}
  }, 2500);

  const passo = () => {
    const main = document.querySelector("main");
    if (!main) return setTimeout(passo, 30);
    const tempo = performance.now() - inicio;
    const falta = [...main.querySelectorAll(".esqueleto,.esqueletos,.card--carregando,.sk,.espera,main>[aria-busy=true],div[aria-busy=true]")].some(el => el.getClientRects().length);
    const parado = performance.now() - mudou > 350;   // a tela terminou de se montar
    if ((carregou && !falta && parado && tempo > MINIMO) || tempo > 5000) {
      olho.disconnect();
      raiz.classList.remove("esperando");
      surgir(main);
      guardar(main);
      camada?.classList.add("sai");
      setTimeout(() => camada?.remove(), 220);
      return;
    }
    if (!camada) { camada = document.createElement("div"); camada.id = "esq"; camada.setAttribute("aria-hidden", "true"); document.body.append(camada); olho.observe(main, { childList: true, subtree: true }); }
    const ossos = guardado || medir(main);
    if (ossos && camada.innerHTML === "" || !guardado && ossos) camada.innerHTML = ossos;
    setTimeout(passo, 120);
  };
  const comecar = () => { inicio = performance.now(); requestAnimationFrame(passo); };
  // página preparada com antecedência: só começa quando for mesmo exibida
  if (document.prerendering) document.addEventListener("prerenderingchange", comecar, { once: true });
  else comecar();
})();
