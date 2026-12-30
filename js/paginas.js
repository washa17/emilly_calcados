/* Esqueleto enquanto a página carrega: mede os textos, fotos, botões e caixas que já estão nela e desenha
   um bloco no mesmo lugar e tamanho. Quando tudo chega, ele some e o conteúdo surge aos poucos. */
(() => {
  const raiz = document.documentElement;
  if (raiz.classList.contains("tr-entra")) return;            // o produto aberto pelo card já tem animação própria
  raiz.classList.add("esperando");
  const ESPERA = 120;   // carregou antes disso: nem mostra esqueleto
  let inicio = 0;
  let camada, mudou = 0;
  /* o último desenho real de cada tela fica guardado: na próxima visita o esqueleto sai igual a ele */
  const chave = `emilly-esq2:${location.pathname}${location.hash}:${innerWidth}`;
  let guardado = null;
  try { guardado = JSON.parse(localStorage.getItem(chave)); } catch {}
  const olho = new MutationObserver(() => { mudou = performance.now(); });

  const medir = main => {
    const ossos = [];
    const por = (r, raio, classe = "") => {
      if (r.width < 4 || r.height < 4 || r.right <= 0 || r.left >= innerWidth || r.top > innerHeight * 1.5) return;
      ossos.push({ x: r.left + scrollX, y: r.top + scrollY, l: Math.min(r.width, innerWidth - r.left), a: r.height, raio, classe });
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
    /* uma camada só: caixa que tem blocos dentro sai, e bloco em cima de outro também */
    const cruza = (p, q) => Math.max(0, Math.min(p.x + p.l, q.x + q.l) - Math.max(p.x, q.x)) * Math.max(0, Math.min(p.y + p.a, q.y + q.a) - Math.max(p.y, q.y))
      > .5 * Math.min(p.l * p.a, q.l * q.a);
    const finais = [];
    ossos.filter(o => o.classe !== "caixa").forEach(o => { if (!finais.some(f => cruza(f, o))) finais.push(o); });
    ossos.filter(o => o.classe === "caixa").sort((p, q) => p.l * p.a - q.l * q.a)
      .forEach(o => { if (!finais.some(f => cruza(f, o))) finais.push(o); });
    return finais.map(o => `<i class="${o.classe}" style="left:${o.x}px;top:${o.y}px;width:${o.l}px;height:${o.a}px;border-radius:${o.raio}"></i>`).join("");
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
        { duration: 420, delay: Math.min(i, 8) * 45, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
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
    olho.observe(main, { childList: true, subtree: true });
    /* só estas telas usam o desenho por cima; as outras têm o próprio esqueleto, um só */
    if (!/\/(painel|painel-catalogo|loja)(\.html)?$/.test(location.pathname)) {
      if (document.readyState === "loading") return setTimeout(passo, 30);
      olho.disconnect();
      raiz.classList.remove("esperando");
      return surgir(main);
    }
    const tempo = performance.now() - inicio;
    const falta = [...main.querySelectorAll(".esqueleto,.esqueletos,.card--carregando,.sk,.espera,main>[aria-busy=true],div[aria-busy=true]")].some(el => el.getClientRects().length);
    const parado = performance.now() - mudou > 120;   // a tela terminou de se montar
    const lido = document.readyState !== "loading";   // não espera as fotos
    if ((lido && !falta && parado) || tempo > 8000) {
      olho.disconnect();
      raiz.classList.remove("esperando");
      surgir(main);
      guardar(main);
      camada?.classList.add("sai");
      setTimeout(() => camada?.remove(), 220);
      return;
    }
    if (!camada && lido && tempo > ESPERA) {
      /* desenha uma vez só: o esqueleto não muda de forma enquanto carrega */
      const ossos = guardado || medir(main);
      if (ossos) {
        camada = document.createElement("div"); camada.id = "esq"; camada.setAttribute("aria-hidden", "true");
        camada.innerHTML = ossos; document.body.append(camada);
      }
    }
    setTimeout(passo, 60);
  };
  const comecar = () => { inicio = performance.now(); requestAnimationFrame(passo); };
  // página preparada com antecedência: só começa quando for mesmo exibida
  if (document.prerendering) document.addEventListener("prerenderingchange", comecar, { once: true });
  else comecar();
})();
