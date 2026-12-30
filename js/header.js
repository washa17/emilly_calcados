/* Cabeçalho + menu. Escrito uma vez, usado em todas as telas. */
import { $, $$ } from "./dom.js";
import { contarItens } from "./carrinho.js";
import { contarCuponsDisponiveis } from "./cupons.js";
import { aoMudar } from "./estado.js";
import { usuarioAtual } from "./autenticacao.js";
import { pulsar } from "./movimento.js";
import { pinSvg } from "./loja-cartao.js";

const MENU = [
  ["inicio",  "Início",      "index.html"],
  ["masc",    "Masculino",   "loja.html?cat=Masculino"],
  ["fem",     "Feminino",    "loja.html?cat=Feminino"],
  ["novos",   "Lançamentos", "loja.html?novo=1"],
  ["ofertas", "Ofertas",     "loja.html?oferta=1"],
  ["sobre",   "Sobre",       "index.html#sobre"]
];

/* extra (opcional): um elemento que mora numa segunda linha do cabeçalho e aparece
   quando a classe .nav--filtros-aberta é ligada (a loja usa para os filtros rápidos). */
export function montarCabecalho({ ativo, extra } = {}) {
  const logado = Boolean(usuarioAtual());
  const header = document.createElement("header");
  header.className = "nav";
  header.innerHTML = `<div class="nav__linha">
    <a class="nav__logo" href="index.html" aria-label="Emilly Calçados, página inicial"><span class="nav__mono" aria-hidden="true"></span><span>Emilly Calçados</span></a>
    <nav class="nav__menu" id="menu" aria-label="Principal">
      ${MENU.map(([chave, texto, href]) => `<a href="${href}"${chave === ativo ? ' aria-current="page"' : ""}>${texto}</a>`).join("")}
    </nav>
    <div class="nav__acoes">
      <a class="nav__botao" href="loja.html?busca=1">Buscar</a>
      <a class="nav__botao" href="passos.html">Passos <b class="contador" data-contador="cupons">0</b></a>
      <a class="nav__botao" href="carrinho.html">Carrinho <b class="contador" data-contador="carrinho">0</b></a>
      <a class="nav__botao nav__botao--destaque" href="${logado ? "conta.html" : "entrar.html"}"${ativo === "conta" ? ' aria-current="page"' : ""}>${logado ? "Conta" : "Entrar"}</a>
      <button class="nav__burger" id="burger" type="button" aria-expanded="false" aria-controls="mais" aria-label="Abrir mais opções">Mais</button>
    </div></div>
    <nav class="nav__mais" id="mais" aria-label="Mais">
      <a href="index.html#sobre">Sobre</a>
      <a href="contato.html">Fale conosco</a>
      <a href="${logado ? "conta.html" : "entrar.html"}">${logado ? "Minha conta" : "Entrar ou criar conta"}</a>
      <a href="#loja" data-abrir-loja>${pinSvg()}Localização</a>
    </nav>`;
  if (extra) {
    const caixa = document.createElement("div"), interno = document.createElement("div");
    caixa.className = "nav__expande"; interno.className = "nav__expande-in";
    interno.append(extra); caixa.append(interno); header.append(caixa);
    header.classList.add("nav--filtros");
  }
  document.body.prepend(header);

  /* quem é da equipe ganha a volta para o painel. A resposta fica guardada: o banco só é consultado
     na primeira vez (o painel continua conferindo a permissão, e as regras do Firebase protegem os dados) */
  let conferido = "";
  const botaoLoja = () => {
    const email = usuarioAtual()?.email?.toLowerCase();
    const atual = $(".nav__loja", header);
    if (!email) { atual?.remove(); conferido = ""; return; }
    const mostrar = () => { if (!$(".nav__loja", header)) $(".nav__acoes", header).insertAdjacentHTML("afterbegin", '<a class="nav__loja" href="painel.html">Modo loja</a>'); };
    if (localStorage.getItem("emilly-equipe") === email) return mostrar();
    if (conferido === email || sessionStorage.getItem("emilly-cliente") === email) return;
    conferido = email;
    import("./equipe.js").then(m => m.minhaFicha()).then(f => {
      if (f.estado === "ok") mostrar();
      else if (f.estado === "sem") sessionStorage.setItem("emilly-cliente", email);
    }).catch(e => { conferido = ""; console.warn(e); });   // falhou (sem internet): tenta de novo na próxima mudança
  };
  botaoLoja();
  aoMudar(botaoLoja);   // o login pode chegar depois de o cabeçalho já estar na tela

  const mais = $("#mais", header), burger = $("#burger", header);
  const definir = aberto => {
    mais.classList.toggle("aberto", aberto);
    burger.setAttribute("aria-expanded", aberto);
    burger.setAttribute("aria-label", aberto ? "Fechar" : "Abrir mais opções");
    burger.textContent = aberto ? "Fechar" : "Mais";
    document.documentElement.style.overflow = aberto ? "hidden" : "";
    document.dispatchEvent(new CustomEvent("menu:estado", { detail: aberto }));
  };
  burger.addEventListener("click", () => definir(!mais.classList.contains("aberto")));
  mais.addEventListener("click", e => { if (e.target.closest("a")) definir(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && mais.classList.contains("aberto")) { definir(false); burger.focus(); } });
  matchMedia("(min-width:861px)").addEventListener("change", e => { if (e.matches) definir(false); });

  addEventListener("scroll", () => header.classList.toggle("nav--solido", scrollY > 40), { passive: true });

  let anterior = null;
  const atualizar = () => {
    const valores = { cupons: contarCuponsDisponiveis(), carrinho: contarItens() };
    $$("[data-contador]", header).forEach(b => {
      const n = valores[b.dataset.contador];
      b.textContent = n; b.hidden = !n;
      if (anterior && anterior[b.dataset.contador] !== n && n) pulsar(b, "contador--pulso");
    });
    anterior = valores;
  };
  atualizar();
  aoMudar(atualizar);
  return header;
}