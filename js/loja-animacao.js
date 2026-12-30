/* Tela: Loja do painel. Animações leves. Sem o GSAP, ou com "reduzir movimento", a tela fica parada e funciona igual. */
const g = window.gsap;

if (g && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const feitos = new Set();   // cada bloco entra uma vez só, mesmo quando o banco redesenha
  const entrar = (itens, extra = {}) => itens.length && g.from(itens, { y: 16, autoAlpha: 0, duration: .45, ease: "power3.out", stagger: .06, clearProps: "transform,opacity,visibility", ...extra });
  const bolinhas = (onde, delay) => {
    const b = onde.querySelectorAll(".it i");
    if (b.length) g.from(b, { scale: .4, duration: .45, delay, ease: "back.out(2)", stagger: .08, clearProps: "transform" });
  };

  entrar(document.querySelectorAll(".lj > h1, .lj > h2"));
  for (const [id, delay] of [["resumo", 0], ["clientes", .18], ["painel", .24]]) {
    const caixa = document.getElementById(id);
    const olhar = () => {
      const itens = caixa.querySelectorAll(".cx, h2");
      if (!itens.length || feitos.has(id)) return;
      feitos.add(id);
      entrar([...itens], { delay });
      bolinhas(caixa, delay + .15);
    };
    new MutationObserver(olhar).observe(caixa, { childList: true });
    olhar();
  }

  /* janelas: as linhas entram em sequência quando o conteúdo aparece */
  const linhas = d => entrar([...d.querySelectorAll(".linha, .pessoa, .evento, .din > div")].slice(0, 10), { y: 10, duration: .3, stagger: .035, delay: .08 });
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeName !== "DIALOG") return;
    new MutationObserver(() => linhas(n)).observe(n, { childList: true });
    linhas(n);
  }))).observe(document.body, { childList: true });

  /* ao trocar o período, a contagem de pares acompanha o número */
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-p]")) return;
    g.fromTo(".vendas small", { y: 8, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .3, overwrite: true });
  });
}
