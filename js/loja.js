/* Tela: Loja (loja.html)
   Filtros: faixa de atalhos (Masculino, Feminino, Lançamentos, Ofertas) + folha com todos os filtros.
   Os filtros ficam no endereço da página (?cat=Feminino&tam=38...), então dá para compartilhar e voltar. */
import { $, $$ } from "./dom.js";
import { esc } from "./format.js";
import { listarModelos, contarModelos, opcoesDeFiltro } from "./api.js";
import { ativarRotas } from "./rotas.js";
import { montarRodape } from "./rodape.js";
import { card, cardsCarregando, ativarFavoritos } from "./card.js";
import { podeAnimar, reduzido, dividirPalavras, acompanharCursor, pulsar } from "./movimento.js";
import { semEntrada } from "./movimento.js";
import { pegadaSvg } from "./simbolos.js";

const animar = podeAnimar();
if (!animar) document.documentElement.classList.remove("anim");   // sem GSAP ou com "reduzir movimento": tudo visível

/* ================= REGRAS DOS FILTROS ================= */
const CATEGORIAS = ["Masculino", "Feminino"];
/* faixas de preço da folha (mude aqui se quiser outros valores; "min" é exclusivo e "max" inclusivo) */
const FAIXAS = [
  { id: "ate600",   rotulo: "Até R$ 600",       max: 600 },
  { id: "600a800",  rotulo: "R$ 600 a R$ 800",  min: 600, max: 800 },
  { id: "acima800", rotulo: "Acima de R$ 800",  min: 800 }
];
const ORDENS = ["menor", "maior", "novos"];
const FILTROS_DA_FOLHA = ["cat", "novo", "oferta", "tam", "marca", "preco"];

function lerUrl(busca = location.search) {
  const p = new URLSearchParams(busca);
  const cat = p.get("cat"), tam = p.get("tam") || "", preco = p.get("preco"), ordem = p.get("ordem");
  return {
    q: (p.get("q") || "").slice(0, 60),
    cat: CATEGORIAS.includes(cat) ? cat : "",
    novo: p.get("novo") === "1",
    oferta: p.get("oferta") === "1",
    tam: /^\d{2}$/.test(tam) ? tam : "",
    marca: (p.get("marca") || "").slice(0, 40),
    preco: FAIXAS.some(f => f.id === preco) ? preco : "",
    ordem: ORDENS.includes(ordem) ? ordem : ""
  };
}

function escreverUrl() {
  const p = new URLSearchParams();
  if (filtros.q.trim()) p.set("q", filtros.q.trim());
  if (filtros.cat) p.set("cat", filtros.cat);
  if (filtros.novo) p.set("novo", "1");
  if (filtros.oferta) p.set("oferta", "1");
  if (filtros.tam) p.set("tam", filtros.tam);
  if (filtros.marca) p.set("marca", filtros.marca);
  if (filtros.preco) p.set("preco", filtros.preco);
  if (filtros.ordem) p.set("ordem", filtros.ordem);
  const qs = p.toString();
  history.replaceState(null, "", location.pathname + (qs ? `?${qs}` : ""));
}

/* traduz os filtros da tela para o que o api.js entende */
function paraApi(f) {
  const faixa = FAIXAS.find(x => x.id === f.preco);
  return {
    busca: f.q, categoria: f.cat, lancamento: f.novo, oferta: f.oferta,
    tamanho: f.tam, marca: f.marca, ordem: f.ordem,
    precoMin: faixa?.min, precoMax: faixa?.max
  };
}

const contarAtivos = f => FILTROS_DA_FOLHA.reduce((n, k) => n + (f[k] ? 1 : 0), 0);

/* ================= ESTADO E PEÇAS DA TELA ================= */
let filtros = lerUrl();

const navBadge = montarAcoesDoComputador();   // computador: lupa e ícone de filtros no cabeçalho (a segunda linha não desce)
montarRodape();
interceptarLinksDaLoja();     // antes das rotas: links para esta própria tela não recarregam a página
ativarRotas();
ativarFavoritos();

const titulo = $("#titulo-loja"), grade = $("#grade"), contagem = $("#contagem");
const campo = $("#busca"), limparBusca = $("#busca-limpar"), ordem = $("#ordem");
const faixa = $("#faixa"), ativosBox = $("#faixa-ativos"), badge = $("#n-filtros");
const numFundo = $("#num-fundo");

if (animar) acompanharCursor(grade);

/* ================= TÍTULO, NÚMERO DE FUNDO, MENU ================= */
const tituloDe = f => {
  if (f.q.trim()) return "Busca";
  const unicos = [f.cat, f.novo && "Lançamentos", f.oferta && "Ofertas"].filter(Boolean);
  return unicos.length === 1 ? unicos[0] : "Coleção";
};

let tituloAtual = "";
function definirTitulo(texto) {
  if (texto === tituloAtual) return;
  tituloAtual = texto;
  titulo.textContent = texto;
  document.title = `${texto} — Emilly Calçados`;
  if (!animar || semEntrada()) return;
  const palavras = dividirPalavras(titulo);
  gsap.fromTo(palavras, { yPercent: 115 }, { yPercent: 0, duration: .9, ease: "expo.out", stagger: .05, clearProps: "transform" });
}

/* o item do menu fica marcado quando o filtro é igual ao do link (Masculino, Feminino, Lançamentos, Ofertas) */
function marcarMenu() {
  const f = filtros;
  const href = f.cat && !f.novo && !f.oferta ? `loja.html?cat=${f.cat}`
    : f.novo && !f.cat && !f.oferta ? "loja.html?novo=1"
    : f.oferta && !f.cat && !f.novo ? "loja.html?oferta=1" : "";
  $$(".nav__menu a").forEach(a => {
    if (href && a.getAttribute("href") === href) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

/* ================= FAIXA RÁPIDA ================= */
const rotuloAtivo = {
  tam: () => `Nº ${filtros.tam}`,
  marca: () => filtros.marca,
  preco: () => FAIXAS.find(x => x.id === filtros.preco)?.rotulo || ""
};
const XIS = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 7l10 10M17 7L7 17"/></svg>`;

function desenharFaixa() {
  /* atalhos */
  $$("[data-atalho]", faixa).forEach(b => {
    const [tipo, valor] = b.dataset.atalho.split(":");
    b.setAttribute("aria-pressed", tipo === "cat" ? filtros.cat === valor : Boolean(filtros[tipo]));
  });
  /* filtros da folha que não têm atalho: aparecem como etiquetas com "x" para tirar */
  const etiquetas = ["tam", "marca", "preco"].filter(k => filtros[k]).map(k =>
    `<button type="button" class="chip chip--ativo" data-remover="${k}" aria-label="Remover filtro: ${esc(rotuloAtivo[k]())}"><span>${esc(rotuloAtivo[k]())}</span>${XIS}</button>`);
  if (contarAtivos(filtros)) etiquetas.push(`<button type="button" class="faixa__limpar" data-limpar-tudo>Limpar tudo</button>`);
  ativosBox.innerHTML = etiquetas.join("");

  /* contador no botão Filtrar */
  const n = contarAtivos(filtros);
  const mudou = badge.textContent !== String(n);
  badge.textContent = n; badge.hidden = !n;
  navBadge.textContent = n; navBadge.hidden = !n;
  if (mudou && n) { pulsar(badge, "pulso"); pulsar(navBadge, "pulso"); }
}

/* No computador o cabeçalho já tem Masculino, Feminino, Lançamentos e Ofertas, então a faixa de atalhos não desce.
   Em vez dela ficam só dois ícones: a lupa (vai para o campo de busca) e os filtros (abre a folha com todos).
   No celular os dois ficam escondidos pelo CSS e a faixa continua como antes. Devolve o contador do ícone de filtros. */
function montarAcoesDoComputador() {
  const acoes = $(".nav__acoes");
  const buscar = document.createElement("button"), filtrar = document.createElement("button");
  buscar.type = filtrar.type = "button";
  buscar.className = filtrar.className = "nav__icone";
  buscar.setAttribute("aria-label", "Buscar");
  buscar.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.8 4.8"/></svg>`;
  filtrar.setAttribute("aria-label", "Todos os filtros");
  filtrar.setAttribute("aria-haspopup", "dialog");
  filtrar.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg><b class="faixa__badge" hidden>0</b>`;
  acoes.prepend(buscar, filtrar);
  buscar.addEventListener("click", () => {
    scrollTo({ top: 0, behavior: reduzido() ? "auto" : "smooth" });
    campo.focus({ preventScroll: true });
  });
  filtrar.addEventListener("click", abrirFolha);
  return $(".faixa__badge", filtrar);
}

faixa.addEventListener("click", e => {
  const atalho = e.target.closest("[data-atalho]");
  if (atalho) {
    const [tipo, valor] = atalho.dataset.atalho.split(":");
    if (tipo === "cat") filtros.cat = filtros.cat === valor ? "" : valor;
    else filtros[tipo] = !filtros[tipo];
    return atualizar({ rolar: true });
  }
  const remover = e.target.closest("[data-remover]");
  if (remover) { filtros[remover.dataset.remover] = ""; return atualizar({ rolar: true }); }
  if (e.target.closest("[data-limpar-tudo]")) { limparFiltros(); atualizar({ rolar: true }); }
});

/* ---------- a faixa desce do cabeçalho ao rolar para cima ---------- */
const MOSTRAR_NO_TOPO = true;     // true: aberta quando a página está no começo. false: só aparece ao rolar para cima
const cabecalho = $(".nav");
let faixaAberta = null, ultimoY = scrollY, subiu = 0, desceu = 0;

function abrirFaixa(sim) {
  if (sim === faixaAberta) return;
  faixaAberta = sim;
  cabecalho.classList.toggle("nav--filtros-aberta", sim);
}
/* quem navega pelo teclado não perde o foco: com o foco na faixa, ela não fecha */
const tecladoNaFaixa = () => faixa.contains(document.activeElement) && document.activeElement.matches(":focus-visible");

addEventListener("scroll", () => {
  const y = Math.max(0, scrollY), d = y - ultimoY;
  ultimoY = y;
  if (document.documentElement.style.overflow === "hidden") return;      // folha de filtros ou menu aberto
  if (y < 80) { subiu = desceu = 0; return abrirFaixa(MOSTRAR_NO_TOPO); }
  if (d < 0) { desceu = 0; subiu -= d; if (subiu > 18) abrirFaixa(true); }
  else if (d > 0) { subiu = 0; desceu += d; if (desceu > 36 && !tecladoNaFaixa()) abrirFaixa(false); }
}, { passive: true });

abrirFaixa(scrollY < 80 ? MOSTRAR_NO_TOPO : false);

function limparFiltros() { FILTROS_DA_FOLHA.forEach(k => { filtros[k] = typeof filtros[k] === "boolean" ? false : ""; }); }

/* ================= BUSCA E ORDEM ================= */
let espera;
campo.addEventListener("input", () => {
  filtros.q = campo.value;
  limparBusca.hidden = !campo.value;
  clearTimeout(espera);
  espera = setTimeout(() => atualizar(), 260);
});
$("#form-busca").addEventListener("submit", e => {
  e.preventDefault();
  clearTimeout(espera);
  filtros.q = campo.value;
  campo.blur();                          // fecha o teclado do celular
  atualizar({ rolar: true });
});
limparBusca.addEventListener("click", () => {
  campo.value = ""; filtros.q = ""; limparBusca.hidden = true;
  campo.focus();
  atualizar();
});
ordem.addEventListener("change", () => { filtros.ordem = ordem.value; atualizar(); });

/* ================= LISTA ================= */
let senha = 0;                            // descarta respostas antigas se a pessoa mexer rápido
let primeira = true;

function sincronizarTela() {
  definirTitulo(tituloDe(filtros));
  desenharFaixa();
  marcarMenu();
  escreverUrl();
  campo.value = filtros.q; limparBusca.hidden = !filtros.q;
  ordem.value = filtros.ordem;
  numFundo.textContent = filtros.tam;
  numFundo.classList.toggle("on", Boolean(filtros.tam));
}

async function atualizar({ rolar = false } = {}) {
  const minha = ++senha;
  sincronizarTela();
  grade.setAttribute("aria-busy", "true");
  if (primeira) grade.innerHTML = cardsCarregando(8);
  else grade.classList.add("grade--atualizando");

  let lista;
  try { lista = await listarModelos(paraApi(filtros)); }
  catch {
    if (minha !== senha) return;
    grade.classList.remove("grade--atualizando");
    grade.removeAttribute("aria-busy");
    contagem.textContent = "Não foi possível carregar";
    grade.innerHTML = `<div class="vazio-loja"><h2>Algo deu errado</h2><p>Não foi possível carregar os modelos agora. Confira a conexão e tente de novo.</p>
      <button class="btn" type="button" data-tentar><span class="btn__corte"><span class="btn__txt" data-txt="Tentar de novo">Tentar de novo</span></span></button></div>`;
    return;
  }
  if (minha !== senha) return;

  primeira = false;
  grade.classList.remove("grade--atualizando");
  grade.removeAttribute("aria-busy");
  grade.innerHTML = lista.length ? lista.map(m => card(m, { compacto: true })).join("") : vazio();
  contagem.textContent = textoContagem(lista.length);
  if (lista.length) entrarCards();
  if (rolar) irParaResultado();
}

function textoContagem(n) {
  const base = `${n} ${n === 1 ? "modelo" : "modelos"}`;
  return filtros.q.trim() ? `${base} para “${filtros.q.trim()}”` : base;
}

function vazio() {
  const busca = filtros.q.trim();
  const titulo = busca ? "Nada encontrado" : "Nenhum modelo com esses filtros";
  const dica = busca
    ? `Não achamos nada para “${esc(busca)}”. Confira o nome ou veja a coleção completa.`
    : "Tire algum filtro ou volte para a coleção completa.";
  return `<div class="vazio-loja">
    <div class="vazio-loja__pegadas" aria-hidden="true">${pegadaSvg("")}${pegadaSvg("")}</div>
    <h2>${titulo}</h2><p>${dica}</p>
    <button class="btn" type="button" data-ver-tudo><span class="btn__corte"><span class="btn__txt" data-txt="Ver toda a coleção">Ver toda a coleção</span></span></button>
  </div>`;
}

grade.addEventListener("click", e => {
  if (e.target.closest("[data-tentar]")) atualizar();
  if (e.target.closest("[data-ver-tudo]")) { limparFiltros(); filtros.q = ""; atualizar({ rolar: true }); }
});

/* os primeiros cards entram em sequência (a única entrada animada da lista) */
function entrarCards() {
  if (!animar || semEntrada()) return;
  const cards = $$(".card", grade).slice(0, 8);
  gsap.from(cards, { autoAlpha: 0, y: 22, duration: .6, ease: "expo.out", stagger: .05, clearProps: "transform,opacity,visibility" });
}

/* se a pessoa já desceu a página, volta ao começo da lista para ver o resultado novo */
function irParaResultado() {
  const alvo = $(".resultado").getBoundingClientRect().top + scrollY - 140;
  if (scrollY > alvo) scrollTo({ top: Math.max(0, alvo), behavior: reduzido() ? "auto" : "smooth" });
}

/* ================= LINKS PARA ESTA MESMA TELA ================= */
/* Menu, barra inferior e atalhos apontam para loja.html?...: aqui só trocamos os filtros, sem recarregar. */
function interceptarLinksDaLoja() {
  const nomeDe = caminho => caminho.split("/").pop().replace(/\.html$/, "");
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target === "_blank" || a.closest(".card")) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || nomeDe(url.pathname) !== nomeDe(location.pathname) || url.hash) return;
    e.preventDefault();
    filtros = lerUrl(url.search);
    atualizar();
    scrollTo({ top: 0, behavior: reduzido() ? "auto" : "smooth" });
  });
}

/* ================= FOLHA DE FILTROS ================= */
const folha = $("#folha"), aplicar = $("#f-aplicar"), aplicarTxt = $("#f-aplicar-txt");
let rascunho = {};                        // o que está marcado na folha (só vale depois de "Ver N modelos")
let opcoes = { marcas: [], tamanhos: [] };

const chip = (g, v, rotulo) => `<button type="button" class="chip" data-g="${g}" data-v="${esc(v)}" aria-pressed="false">${esc(rotulo)}</button>`;

const prontoOpcoes = opcoesDeFiltro().then(o => { opcoes = o; }).catch(() => {}).then(() => {
  $("#f-tam").innerHTML =
    `<button type="button" class="regua-f__item regua-f__item--todos" data-g="tam" data-v="" aria-pressed="false">Todas</button>` +
    opcoes.tamanhos.map(t => `<button type="button" class="regua-f__item" data-g="tam" data-v="${t.tamanho}" aria-pressed="false"${t.disponivel ? "" : ` disabled aria-label="${t.tamanho}, sem estoque"`}>${t.tamanho}</button>`).join("");
  if (opcoes.marcas.length) $("#f-marca").innerHTML = chip("marca", "", "Todas") + opcoes.marcas.map(m => chip("marca", m, m)).join("");
  else $("#grupo-marca").hidden = true;
});

function sincronizarFolha() {
  $$("[data-g]", folha).forEach(b => {
    const g = b.dataset.g, v = b.dataset.v;
    b.setAttribute("aria-pressed", g === "novo" || g === "oferta" ? rascunho[g] : (rascunho[g] || "") === v);
  });
}

let contando = 0;
async function contarRascunho() {
  const minha = ++contando;
  try {
    const n = await contarModelos(paraApi({ ...rascunho, q: filtros.q }));
    if (minha !== contando) return;
    const texto = n === 0 ? "Nenhum modelo" : `Ver ${n} ${n === 1 ? "modelo" : "modelos"}`;
    aplicarTxt.textContent = texto; aplicarTxt.dataset.txt = texto;
    aplicar.disabled = n === 0;
  } catch {
    if (minha !== contando) return;
    aplicarTxt.textContent = "Ver modelos"; aplicarTxt.dataset.txt = "Ver modelos"; aplicar.disabled = false;
  }
}

async function abrirFolha() {
  await prontoOpcoes;
  rascunho = { ...filtros };
  sincronizarFolha();
  contarRascunho();
  document.documentElement.style.overflow = "hidden";
  folha.showModal();
  void folha.offsetWidth;                 // garante o ponto de partida da animação
  folha.classList.add("visivel");
  /* leva a régua até o número escolhido */
  const regua = $("#f-tam"), atual = $('[data-g="tam"][aria-pressed="true"]', regua);
  regua.scrollLeft = atual && atual.dataset.v ? atual.offsetLeft - regua.clientWidth / 2 + atual.offsetWidth / 2 : 0;
}

let fechando = false;
function fecharFolha() {
  if (!folha.open || fechando) return;
  fechando = true;
  folha.classList.remove("visivel");
  setTimeout(() => {
    folha.close();
    document.documentElement.style.overflow = "";
    fechando = false;
  }, reduzido() ? 0 : 320);
}

$("#abrir-filtros").addEventListener("click", abrirFolha);
$("#folha-fechar").addEventListener("click", fecharFolha);
folha.addEventListener("cancel", e => { e.preventDefault(); fecharFolha(); });        // tecla Esc
folha.addEventListener("click", e => { if (e.target === folha) fecharFolha(); });      // toque fora da folha

folha.addEventListener("click", e => {
  const b = e.target.closest("[data-g]");
  if (!b || b.disabled) return;
  const g = b.dataset.g, v = b.dataset.v;
  if (g === "novo" || g === "oferta") rascunho[g] = !rascunho[g];
  else rascunho[g] = rascunho[g] === v ? "" : v;      // tocar de novo no marcado desmarca
  sincronizarFolha();
  contarRascunho();
});

$("#f-limpar").addEventListener("click", () => {
  FILTROS_DA_FOLHA.forEach(k => { rascunho[k] = typeof rascunho[k] === "boolean" ? false : ""; });
  sincronizarFolha();
  contarRascunho();
});

aplicar.addEventListener("click", () => {
  FILTROS_DA_FOLHA.forEach(k => { filtros[k] = rascunho[k]; });
  fecharFolha();
  atualizar({ rolar: true });
});

/* ================= COMEÇO ================= */
atualizar();