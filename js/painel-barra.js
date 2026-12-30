/* Cabeçalho, barra e pequenas animações das telas do painel. */
import { montarBarraInferior } from "./tabbar.js";
import { podeAnimar, carimbar } from "./movimento.js";
import { iniciarContadores } from "./painel-contadores.js";

/* ícones próprios do painel, no mesmo traço da barra do site */
const i = d => d.split("|").map(p => `<path pathLength="1" d="${p}"/>`).join("");
const ABAS = [
  ["inicio", "Início", "painel-inicio.html", i("M4 11l8-7 6 5.3|M6 10v10h6|M14.5 20l.6-2.6 4.6-4.6 2 2-4.6 4.6z")],
  ["buscar", "Catálogo", "painel-catalogo.html", i("M3 17v-6l4-1 2.5 3 3-1.5c2 3 5 3.5 7 4.2 1 .4 1.5 1.3 1.5 2.3H4.5A1.5 1.5 0 0 1 3 17z|M3 15.5h11|M11 9.5l2-1|M13 12l2-1")],
  ["passos", "Cupons", "painel-cupons.html", i("M3 7h18v3.2a2 2 0 0 0 0 3.6V17H3v-3.2a2 2 0 0 0 0-3.6z|M9.5 14.5l5-5|M9.6 9.8h.1|M14.3 14.2h.1")],
  ["carrinho", "Pedidos", "painel-pedidos.html", i("M4 8l8-4 8 4v8.5L12 21l-8-4.5z|M4 8l8 4 8-4|M12 12v9|M8 6l8 4v3")],
  ["perfil", "Loja", "painel.html", i("M5 4h14l2 5c0 1.6-1.3 2.5-3 2.5S15 10.6 15 9c0 1.6-1.3 2.5-3 2.5S9 10.6 9 9c0 1.6-1.3 2.5-3 2.5S3 10.6 3 9z|M5 12v8h14v-8|M10 20v-4.5h4V20")]
];
const ativo = document.body.dataset.aba || new URLSearchParams(location.search).get("t");

/* mesmo cabeçalho do site, com a faixa do modo loja embutida */
const topo = document.createElement("header");
topo.className = "nav nav--solido nav--painel";
topo.innerHTML = `<div class="nav__linha">
  <a class="nav__logo" href="painel.html"><span class="nav__mono" aria-hidden="true"></span><span>Emilly Calçados</span></a>
  <nav class="nav__menu" aria-label="Painel">${ABAS.map(([c, n, h]) => `<a href="${h}"${c === ativo ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>
  <div class="nav__acoes"><a class="nav__ver" href="index.html">Ver como cliente</a></div></div>
  <div class="faixa"><b>Modo loja</b></div>`;
document.querySelector(".faixa")?.remove();
document.body.prepend(topo);
new ResizeObserver(() => {
  document.body.style.paddingTop = `${topo.offsetHeight + 20}px`;
  document.documentElement.style.setProperty("--topo", `${topo.offsetHeight + 16}px`);
}).observe(topo);

montarBarraInferior({ ativo, abas: ABAS });
iniciarContadores().catch(e => console.warn("Contadores do painel:", e));   // bolinhas de aviso
const titulo = document.querySelector("#breve");
if (titulo) titulo.textContent = ABAS.find(a => a[0] === ativo)?.[1] || "Painel";

/* movimento só em resposta a um toque, para mostrar o que mudou */
document.addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b || !podeAnimar()) return;
  if (b.dataset.p) gsap.fromTo(b.parentElement.querySelector("input"), { scale: 1.35 }, { scale: 1, duration: .4, ease: "back.out(3)" });
  else if (b.matches(".folha .btn:not(.btn--contorno)") && b.form?.checkValidity()) carimbar(b);
  else if (b.dataset.a) gsap.fromTo(".folha summary", { x: -8 }, { x: 0, duration: .35, stagger: .05 });
}, true);
