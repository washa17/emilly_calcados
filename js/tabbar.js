/* Barra de navegação inferior (aparece só no celular). */
import { $, $$ } from "./dom.js";
import { contarItens } from "./carrinho.js";
import { contarCuponsDisponiveis } from "./cupons.js";
import { aoMudar } from "./estado.js";
import { usuarioAtual } from "./autenticacao.js";
import { pulsar } from "./movimento.js";

const ICONES = {
  inicio:   `<g transform="translate(2.5 0)"><path pathLength="1" d="M9 3.4c2.6-.5 4.6 1 4.6 3.6 0 2.3-.8 4-.9 5.4H8.3C7.9 11 7 9.5 7 7.3c0-2 .9-3.5 2-3.9z"/><path pathLength="1" d="M8.4 15.2h4.2c.4 0 .7.3.7.7v.8c0 1.7-1.2 3-2.8 3s-2.8-1.3-2.8-3v-.8c0-.4.3-.7.7-.7z"/></g>`,
  buscar:   `<circle pathLength="1" cx="10.5" cy="10.5" r="6"/><path pathLength="1" d="M8 8.7a3.4 3.4 0 0 1 2.2-1.1"/><path pathLength="1" d="M15 15l4.8 4.8"/>`,
  /* dois pés dando um passo (um mais alto, o outro espelhado). O traço é engrossado para compensar a redução. */
  passos:   `<g transform="translate(5.5 11) scale(.6) translate(-6.5 -2.8)"><path pathLength="1" stroke-width="2.5" d="M9 3.4c2.6-.5 4.6 1 4.6 3.6 0 2.3-.8 4-.9 5.4H8.3C7.9 11 7 9.5 7 7.3c0-2 .9-3.5 2-3.9z"/><path pathLength="1" stroke-width="2.5" d="M8.4 15.2h4.2c.4 0 .7.3.7.7v.8c0 1.7-1.2 3-2.8 3s-2.8-1.3-2.8-3v-.8c0-.4.3-.7.7-.7z"/></g><g transform="translate(18.5 2.5) scale(-.6 .6) translate(-6.5 -2.8)"><path pathLength="1" stroke-width="2.5" d="M9 3.4c2.6-.5 4.6 1 4.6 3.6 0 2.3-.8 4-.9 5.4H8.3C7.9 11 7 9.5 7 7.3c0-2 .9-3.5 2-3.9z"/><path pathLength="1" stroke-width="2.5" d="M8.4 15.2h4.2c.4 0 .7.3.7.7v.8c0 1.7-1.2 3-2.8 3s-2.8-1.3-2.8-3v-.8c0-.4.3-.7.7-.7z"/></g>`,
  carrinho: `<path pathLength="1" d="M3.5 4.5h2.3l2.2 10.3"/><path class="tabbar__corpo" pathLength="1" d="M6.1 7.2h13.4l-1.9 7.6H8z"/><circle pathLength="1" cx="9.8" cy="18.9" r="1.3"/><circle pathLength="1" cx="16.4" cy="18.9" r="1.3"/>`,
  perfil:   `<path pathLength="1" d="M6.5 5.5h11a1.5 1.5 0 0 1 1.5 1.5v11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5V7a1.5 1.5 0 0 1 1.5-1.5z"/><path pathLength="1" d="M10.2 5.5V3.6h3.6v1.9"/><circle pathLength="1" cx="12" cy="11.2" r="2.2"/><path pathLength="1" d="M8.4 17.2c.5-1.9 1.9-2.9 3.6-2.9s3.1 1 3.6 2.9"/>`
};

const ABAS = [
  ["inicio",   "Início",   "index.html"],
  ["buscar",   "Buscar",   "loja.html?busca=1"],
  ["passos",   "Passos",   "passos.html"],
  ["carrinho", "Carrinho", "carrinho.html"],
  ["perfil",   "Perfil",   "entrar.html"]
];

/* "abas" troca destinos e nomes (painel da loja); os ícones e o desenho são os mesmos */
export function montarBarraInferior({ ativo, abas } = {}) {
  const GUARDA = abas ? "emilly:barra-painel" : "emilly:barra";
  const nav = document.createElement("nav");
  nav.className = "tabbar";
  nav.setAttribute("aria-label", "Navegação inferior");
  nav.innerHTML = `<i class="tabbar__ind" aria-hidden="true"></i>` + (abas || ABAS).map(([chave, texto, href, icone]) =>
    `<a class="tabbar__item" data-chave="${chave}" href="${!abas && chave === "perfil" && usuarioAtual() ? "conta.html" : href}" aria-label="${texto}"${chave === ativo ? ' aria-current="page"' : ""}>
      <svg viewBox="0 0 24 24" aria-hidden="true">${icone || ICONES[chave]}</svg><span>${texto}</span>
      ${!abas && (chave === "passos" || chave === "carrinho") ? `<b class="tabbar__contador" data-z="0">0</b>` : ""}
    </a>`).join("");
  document.body.append(nav);

  /* contadores */
  let anterior = null;
  const atualizar = () => {
    const n = { passos: contarCuponsDisponiveis(), carrinho: contarItens() };
    for (const chave of Object.keys(n)) {
      const item = $(`[data-chave="${chave}"]`, nav), b = $(".tabbar__contador", item);
      b.textContent = n[chave]; b.dataset.z = n[chave];
      if (anterior && anterior[chave] !== n[chave] && n[chave]) pulsar(b, "tabbar__contador--pulso");
    }
    $('[data-chave="carrinho"]', nav).classList.toggle("tem", n.carrinho > 0);
    anterior = n;
  };
  if (!abas) { atualizar(); aoMudar(atualizar); }   // o painel não tem os contadores da cliente

  /* linha amarela que desliza até a aba ativa */
  const ind = $(".tabbar__ind", nav);
  let primeira = true;
  const posicionar = () => {
    const atual = $('[aria-current="page"]', nav);
    ind.hidden = !atual;
    if (!atual || !atual.offsetWidth) return;
    const x = `${atual.offsetLeft + atual.offsetWidth / 2 - 14}px`;
    if (primeira) { ind.style.transition = "none"; ind.style.setProperty("--x", x); ind.offsetWidth; ind.style.transition = ""; primeira = false; }
    else ind.style.setProperty("--x", x);
  };
  posicionar();

  /* O ícone sobe na hora do toque e a página troca logo depois. A página nova já nasce com ele em cima,
     sem repetir a animação. */
  const ESPERA = 220;   // ms: tempo para a subida aparecer antes da troca
  const itens = $$(".tabbar__item", nav);
  const marcar = item => {
    itens.forEach(a => a === item ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    posicionar();
  };
  const daPagina = $('[aria-current="page"]', nav);
  let ida = 0;
  nav.addEventListener("click", e => {
    const item = e.target.closest(".tabbar__item");
    if (!item || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (item === $('[aria-current="page"]', nav)) { if (ida) e.preventDefault(); return; }
    e.preventDefault();
    clearTimeout(ida);
    marcar(item);
    nav.classList.remove("tabbar--chegou");
    try { sessionStorage.setItem(GUARDA, "1"); } catch { /* sem armazenamento: a página nova redesenha o ícone */ }
    ida = setTimeout(() => { location.href = item.href; }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ESPERA);
  });
  addEventListener("pageshow", e => { if (e.persisted) { ida = 0; marcar(daPagina); } });   // voltar: desfaz a marcação do toque

  const chegar = () => {
    try {
      if (sessionStorage.getItem(GUARDA)) nav.classList.add("tabbar--chegou");
      sessionStorage.removeItem(GUARDA);
    } catch { /* idem */ }
  };
  if (document.prerendering) { nav.classList.add("tabbar--chegou"); document.addEventListener("prerenderingchange", chegar, { once: true }); }
  else chegar();

  /* o navegador começa a montar a página no toque do dedo (onde não há suporte, nada muda) */
  if (HTMLScriptElement.supports?.("speculationrules")) {
    const regras = document.createElement("script");
    regras.type = "speculationrules";
    regras.textContent = JSON.stringify({ prerender: [{ where: { selector_matches: ".tabbar__item" }, eagerness: "conservative" }] });
    document.head.append(regras);
  }
  addEventListener("resize", posicionar);
  addEventListener("load", posicionar);
  document.fonts?.ready.then(posicionar);

  /* esconde ao rolar para baixo, volta ao rolar para cima */
  let ultimo = scrollY, acumulado = 0;
  addEventListener("scroll", () => {
    const y = scrollY, d = y - ultimo; ultimo = y;
    if (y < 80 || d < -6) { acumulado = 0; nav.classList.remove("tabbar--oculta"); }
    else if (d > 0) { acumulado += d; if (acumulado > 300) nav.classList.add("tabbar--oculta"); }
  }, { passive: true });
}
