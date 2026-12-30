/* Esqueleto enquanto a página carrega: mede os textos, fotos, botões e caixas que já estão nela e desenha
   um bloco no mesmo lugar e tamanho. Quando tudo chega, ele some e o conteúdo surge aos poucos. */
(() => {
  const raiz = document.documentElement;
  if (raiz.classList.contains("tr-entra")) return;            // o produto aberto pelo card já tem animação própria
  raiz.classList.add("esperando");
  const MINIMO = 500;   // ms que o esqueleto fica na tela, para dar tempo de ver
  let inicio = 0;
  let camada, carregou = false;
  addEventListener("load", () => { carregou = true; });

  const desenhar = main => {
    const ossos = [];
    const por = (r, raio, classe = "") => {
      if (r.width < 4 || r.height < 4 || r.right <= 0 || r.left >= innerWidth || r.top > innerHeight * 1.5) return;
      ossos.push(`<i class="${classe}" style="left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${Math.min(r.width, innerWidth - r.left)}px;height:${r.height}px;border-radius:${raio}"></i>`);
    };
    for (const el of main.querySelectorAll("*")) {
      if (el.closest("svg") && el.tagName !== "svg") continue;
      const e = getComputedStyle(el);
      if (e.display === "none") continue;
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
    camada.innerHTML = ossos.join("");
  };

  const surgir = main => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const todos = [...main.querySelectorAll("h1,h2,h3,p,img,.btn,button,input,select,li,.card,.c-stat,.c-abas")]
      .filter(el => { const r = el.getBoundingClientRect(); return r.height && r.bottom > 0 && r.top < innerHeight; });
    // só o elemento de fora (o que está dentro dele vai junto), de cima para baixo
    const itens = todos.filter(el => !todos.some(pai => pai !== el && pai.contains(el)))
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    // "translate" soma com o "transform" que as animações da página usam, sem brigar com elas
    itens.forEach((el, i) => el.animate([{ opacity: 0, translate: "0 18px" }, { translate: "0 0" }],
      { duration: 420, delay: Math.min(i, 14) * 90, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" }));
  };

  const passo = () => {
    const main = document.querySelector("main");
    if (!main) return setTimeout(passo, 30);
    const tempo = performance.now() - inicio;
    const falta = [...main.querySelectorAll(".esqueleto,.esqueletos,.card--carregando,[aria-busy=true]")].some(el => el.getClientRects().length);
    if ((carregou && !falta && tempo > MINIMO) || tempo > 5000) {
      raiz.classList.remove("esperando");
      surgir(main);
      camada?.classList.add("sai");
      setTimeout(() => camada?.remove(), 220);
      return;
    }
    if (!camada) { camada = document.createElement("div"); camada.id = "esq"; camada.setAttribute("aria-hidden", "true"); document.body.append(camada); }
    desenhar(main);
    setTimeout(passo, 120);
  };
  const comecar = () => { inicio = performance.now(); requestAnimationFrame(passo); };
  // página preparada com antecedência: só começa quando for mesmo exibida
  if (document.prerendering) document.addEventListener("prerenderingchange", comecar, { once: true });
  else comecar();
})();
