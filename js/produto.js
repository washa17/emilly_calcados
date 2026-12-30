/* Tela: Produto (produto.html?id=...) */
import { $, $$ } from "./dom.js";
import { esc, brl, desconto } from "./format.js";
import { obterModelo, listarModelos } from "./api.js";
import { ativarRotas, PRONTAS } from "./rotas.js";
import { avisar } from "./toast.js";
import { aoMudar } from "./estado.js";
import { CARRINHO_MAX_QTD } from "./config.js";
import { montarRodape } from "./rodape.js";
import { card, ativarCarrinho } from "./card.js";
import { montarGaleria } from "./galeria.js";
import { listarItens, adicionarItem, definirItens, chaveItem, guardarCompraAgora } from "./carrinho.js";
import { pegadaSvg } from "./simbolos.js";
import { podeAnimar, dividirPalavras, pulsar, magnetizar, carimbar } from "./movimento.js";
import { semEntrada } from "./movimento.js";
import { concluirEntrada, liberarEntrada } from "./transicao.js";

montarRodape();
ativarRotas();
ativarCarrinho();

const id = new URLSearchParams(location.search).get("id");
const modelo = id ? await obterModelo(id).catch(() => null) : null;
modelo ? renderizar(modelo) : naoEncontrado();

/* ---------- Modelo não encontrado ---------- */
function naoEncontrado() {
  liberarEntrada();
  document.title = "Modelo não encontrado — Emilly Calçados";
  $("#produto").removeAttribute("aria-busy");
  $("#produto").innerHTML = `<div class="info" style="grid-column:1/-1;justify-items:start">
    <h1>Modelo não encontrado</h1>
    <p class="produto__desc">Esse modelo pode ter saído da vitrine ou o link está incompleto. Veja o que temos de novo por aqui.</p>
    <a class="btn" href="loja.html"><span class="btn__corte"><span class="btn__txt" data-txt="Ver a loja">Ver a loja</span></span></a></div>`;
}

/* ---------- Página do produto ---------- */
function renderizar(m) {
  const pct = desconto(m.preco, m.precoAntigo);
  const nome = esc(m.nome);
  const cores = m.cores.length > 1 ? m.cores : [];   // com uma cor só (ou nenhuma), não há o que escolher
  const estado = { cor: null, tamanho: null, quantidade: 1 };

  /* a cor que abre primeiro: a do link (?cor=...), senão a primeira que tem estoque */
  const daUrl = cores.find(c => c.id === new URLSearchParams(location.search).get("cor"));
  if (cores.length) estado.cor = (daUrl || cores.find(c => !c.esgotado) || cores[0]).id;

  const corAtual = () => cores.find(c => c.id === estado.cor) || null;
  const fonte = () => corAtual() || m;                       // de onde vêm fotos, numerações e "esgotado"
  const naLoja = n => fonte().numeracoes.find(x => x.tamanho === n);
  const esgotadoAgora = () => fonte().esgotado;

  document.title = `${m.nome} — Emilly Calçados`;
  document.querySelector('meta[name="description"]').content = `${m.nome} (${m.marca}) na Emilly Calçados. ${m.descricao || ""}`.trim();
  dadosEstruturados(m);

  montarGaleria($("#galeria"), fonte().fotos, m.nome);

  $("#info").innerHTML = `
    <nav class="migalhas" aria-label="Você está em"><a href="loja.html">Loja</a><a href="loja.html?cat=${encodeURIComponent(m.categoria)}">${esc(m.categoria)}</a><span aria-current="page">${nome}</span></nav>
    <h1>${nome}</h1>
    <div class="meta"><span>${esc(m.marca)}</span><span>${esc(m.categoria)}</span></div>
    <div class="produto__preco-linha">
      <span class="produto__preco">${brl(m.preco)}</span>
      ${m.precoAntigo ? `<s class="card__antigo">${brl(m.precoAntigo)}</s><span class="card__selo card__selo--oferta">-${pct}%</span>` : ""}
    </div>
    <p class="produto__pix">Pagamento por Pix, combinado pelo WhatsApp.</p>
    ${m.descricao ? `<p class="produto__desc">${esc(m.descricao)}</p>` : ""}

    ${cores.length ? `<fieldset class="cores" id="cores">
      <legend><span>Cor</span><span class="cores__escolha" id="cor-sel"></span></legend>
      <div class="cores__lista" id="lista-cores">${cores.map(c =>
        `<div><input type="radio" name="cor" id="c-${esc(c.id)}" value="${esc(c.id)}"${c.id === estado.cor ? " checked" : ""}${c.esgotado ? " data-esgotada" : ""}><label for="c-${esc(c.id)}" style="--cor:${esc(c.hex)}" title="${esc(c.nome)}"><span class="cores__bolinha" aria-hidden="true"></span><span class="sr-only">${esc(c.nome)}${c.esgotado ? ", esgotada" : ""}</span></label></div>`).join("")}</div>
    </fieldset>` : ""}

    <fieldset class="tamanhos" id="tamanhos">
      <legend><span>Numeração</span><span class="tamanhos__escolha" id="tam-sel"></span></legend>
      <div class="tamanhos__grade" id="grade"></div>
    </fieldset>
    <p class="estoque" id="estoque" aria-live="polite"></p>

    <div class="acoes">
      <div class="qtd" role="group" aria-label="Quantidade">
        <button type="button" id="menos" aria-label="Diminuir quantidade" disabled>−</button>
        <output id="qtd-valor" aria-live="polite">1</output>
        <button type="button" id="mais" aria-label="Aumentar quantidade" disabled>+</button>
      </div>
      <button class="btn btn--espera" id="comprar" type="button"><span class="btn__corte"><span class="btn__txt" data-txt="x">x</span></span></button>
      <button class="btn-salvar" type="button" id="carrinho" aria-pressed="false">${pegadaSvg("")}<span>Adicionar ao carrinho</span></button>
    </div>
    <p class="total" id="total" aria-live="polite"></p>

    <div>
      <details class="como"><summary>Como comprar</summary><div class="como__corpo"><ol>
        <li>Escolha ${cores.length ? "a cor e " : ""}a numeração. Toque em “Comprar agora” para levar só esse par, ou em “Adicionar ao carrinho” para juntar vários.</li>
        <li>Escolha receber em casa, com Pix pelo WhatsApp, ou reservar e retirar na loja.</li>
        <li>A conversa do WhatsApp abre com o seu pedido já escrito.</li>
        <li>Com o pagamento confirmado, o par é enviado. Na retirada, é só passar na loja no dia escolhido.</li></ol></div></details>
      <details class="como"><summary>Detalhes do modelo</summary><div class="como__corpo"><dl>
        <dt>Marca</dt><dd>${esc(m.marca)}</dd>
        <dt>Categoria</dt><dd>${esc(m.categoria)}</dd>
        ${cores.length ? `<dt>Cores</dt><dd>${cores.map(c => esc(c.nome)).join(", ")}</dd>` : ""}
        <dt>Numerações</dt><dd>${m.numeracoes.filter(n => n.disponivel).map(n => n.tamanho).join(", ") || "Nenhuma disponível agora"}</dd></dl></div></details>
    </div>`;

  /* barra de compra fixa (celular): aparece quando o botão principal sai da tela */
  document.body.insertAdjacentHTML("beforeend", `<div class="cta-fixo" id="cta-fixo">
    <div class="cta-fixo__texto"><small>${nome}</small><b>${brl(m.preco)}</b></div>
    <button class="btn" id="comprar-fixo" type="button"><span class="btn__corte"><span class="btn__txt" data-txt="x">x</span></span></button></div>`);

  $("#produto").removeAttribute("aria-busy");
  $("#galeria").classList.remove("galeria--carregando");

  /* ---------- interação ---------- */
  const comprar = $("#comprar"), fixo = $("#comprar-fixo"), estoque = $("#estoque"), grade = $("#grade");
  const rotuloCTA = () => esgotadoAgora() ? "Esgotado" : estado.tamanho ? "Comprar agora" : "Escolha a numeração";
  const botaoCarrinho = $("#carrinho");
  const linhaNoCarrinho = () => estado.tamanho && listarItens().find(i => i.id === m.id && i.tamanho === estado.tamanho && i.cor === estado.cor);
  const maximoDaLinha = n => Math.min(n.quantidade, CARRINHO_MAX_QTD);
  const definirRotulo = (botao, texto) => { const t = $(".btn__txt", botao); t.textContent = texto; t.dataset.txt = texto; };

  /* a grade de números é desenhada de novo a cada cor, com o estoque daquela cor */
  const desenharGrade = () => {
    grade.innerHTML = fonte().numeracoes.map(n =>
      `<div><input type="radio" name="tamanho" id="t${n.tamanho}" value="${n.tamanho}"${n.disponivel ? "" : " disabled"}${n.tamanho === estado.tamanho ? " checked" : ""}><label for="t${n.tamanho}">${n.tamanho}${n.disponivel ? "" : '<span class="sr-only"> esgotado</span>'}</label></div>`).join("");
  };
  const textoTamanho = () => {
    $("#tamanhos").classList.remove("tamanhos--erro");
    $("#tam-sel").textContent = esgotadoAgora() ? "Esgotado" : estado.tamanho ? `Nº ${estado.tamanho}` : "Escolha uma";
  };
  const avisoEstoque = () => {
    const n = estado.tamanho && naLoja(estado.tamanho);
    const aviso = n ? n.quantidade <= 2 : esgotadoAgora() && cores.length > 0;
    estoque.className = "estoque" + (aviso ? " estoque--aviso" : "");
    estoque.textContent = n ? (n.quantidade === 1 ? "Última unidade nessa numeração." : n.quantidade <= 2 ? `Últimas ${n.quantidade} unidades nessa numeração.` : "")
      : esgotadoAgora() && cores.length ? "Essa cor está esgotada no momento. Veja as outras cores." : "";
  };

  const atualizar = () => {
    const esg = esgotadoAgora();
    definirRotulo(comprar, rotuloCTA());
    definirRotulo(fixo, esg ? "Esgotado" : estado.tamanho ? "Comprar" : "Numeração");
    comprar.classList.toggle("btn--espera", !estado.tamanho);
    comprar.disabled = fixo.disabled = botaoCarrinho.disabled = esg;
    const n = estado.tamanho && naLoja(estado.tamanho);
    $("#menos").disabled = !n || estado.quantidade <= 1;
    $("#mais").disabled = !n || estado.quantidade >= maximoDaLinha(n);
    $("#qtd-valor").textContent = estado.quantidade;
    const no = !!linhaNoCarrinho();
    botaoCarrinho.setAttribute("aria-pressed", no);
    $("span", botaoCarrinho).textContent = no ? "No carrinho" : "Adicionar ao carrinho";
    $("#total").textContent = estado.tamanho && estado.quantidade > 1 ? `${estado.quantidade} pares · Total ${brl(m.preco * estado.quantidade)}` : "";
  };

  desenharGrade();
  textoTamanho();
  avisoEstoque();
  if (cores.length) $("#cor-sel").textContent = corAtual().nome + (corAtual().esgotado ? " · esgotada" : "");
  atualizar();

  /* escolher o número (um só ouvinte na grade, porque ela é desenhada de novo a cada cor) */
  grade.addEventListener("change", e => {
    const r = e.target.closest('input[name="tamanho"]');
    if (!r) return;
    estado.tamanho = Number(r.value);
    estado.quantidade = 1;
    textoTamanho();
    avisoEstoque();
    atualizar();
    if (podeAnimar()) gsap.fromTo(r.nextElementSibling, { scale: .86 }, { scale: 1, duration: .7, ease: "elastic.out(1,.45)" });
  });

  /* escolher a cor: troca as fotos e os números que existem naquela cor */
  const trocarFotos = c => {
    const raiz = $("#galeria");
    montarGaleria(raiz, c.fotos, `${m.nome}, ${c.nome}`);
    if (podeAnimar()) gsap.fromTo($(".galeria__faixa", raiz), { autoAlpha: 0 }, { autoAlpha: 1, duration: .6, ease: "expo.out", clearProps: "opacity,visibility" });
  };
  $("#lista-cores")?.addEventListener("change", e => {
    const r = e.target.closest('input[name="cor"]');
    if (!r || r.value === estado.cor) return;
    estado.cor = r.value;
    const c = corAtual();
    const n = estado.tamanho && naLoja(estado.tamanho);
    if (!n || !n.disponivel) { estado.tamanho = null; estado.quantidade = 1; }          // esse número não existe nessa cor
    else estado.quantidade = Math.min(estado.quantidade, maximoDaLinha(n));
    $("#cor-sel").textContent = c.nome + (c.esgotado ? " · esgotada" : "");
    desenharGrade();
    textoTamanho();
    avisoEstoque();
    atualizar();
    trocarFotos(c);
    if (podeAnimar()) {
      gsap.fromTo(r.nextElementSibling, { scale: .86 }, { scale: 1, duration: .7, ease: "elastic.out(1,.45)" });
      gsap.from("#grade > div", { autoAlpha: 0, scale: .85, duration: .45, stagger: .02, ease: "back.out(1.7)", clearProps: "opacity,visibility,transform" });
    }
    try { const u = new URL(location.href); u.searchParams.set("cor", c.id); history.replaceState(history.state, "", u); } catch { /* sem problema: o link só não guarda a cor */ }
  });

  $("#menos").addEventListener("click", () => { estado.quantidade = Math.max(1, estado.quantidade - 1); atualizar(); });
  $("#mais").addEventListener("click", () => { const n = naLoja(estado.tamanho); estado.quantidade = Math.min(maximoDaLinha(n), estado.quantidade + 1); atualizar(); });

  /* falta escolher o número: leva o olhar até a numeração */
  const pedirNumeracao = () => {
    $("#tamanhos").classList.add("tamanhos--erro");
    $("#tam-sel").textContent = "Escolha uma numeração";
    pulsar(grade, "tremer");
    $("#tamanhos").scrollIntoView({ behavior: "smooth", block: "center" });
    $('input[name="tamanho"]:not(:disabled)')?.focus({ preventScroll: true });
  };

  /* "Comprar agora": leva só esse par direto para o pagamento (o carrinho não muda) */
  const aoComprar = () => {
    if (esgotadoAgora()) return;
    if (!estado.tamanho) return pedirNumeracao();
    guardarCompraAgora({ id: m.id, cor: estado.cor, tamanho: estado.tamanho, quantidade: estado.quantidade });
    if (!PRONTAS.has("pagamento.html")) { avisar("A tela de pagamento ainda vai ser construída."); return; }
    location.href = "pagamento.html?origem=agora";
  };

  /* "Adicionar ao carrinho": já com a cor e o número escolhidos. Não deixa passar do estoque da numeração. */
  const aoAdicionar = async () => {
    if (esgotadoAgora()) return;
    if (!estado.tamanho) return pedirNumeracao();
    const n = naLoja(estado.tamanho);
    const jaTem = linhaNoCarrinho()?.quantidade || 0;
    const cabem = maximoDaLinha(n) - jaTem;
    if (cabem <= 0) { avisar("Você já tem no carrinho todos os pares dessa numeração."); return; }
    const quantidade = Math.min(estado.quantidade, cabem);
    const antes = listarItens();
    await adicionarItem({ id: m.id, cor: estado.cor, tamanho: estado.tamanho, quantidade });
    carimbar(botaoCarrinho);
    const pares = quantidade === 1 ? "1 par" : `${quantidade} pares`;
    const qual = `${corAtual() ? `${corAtual().nome}, ` : ""}nº ${estado.tamanho}`;
    avisar(quantidade < estado.quantidade ? `Só coube mais ${pares} no carrinho (limite do estoque)` : `${pares} ${qual} no carrinho`,
      { acao: { texto: "Desfazer", fn: () => definirItens(antes) } });
  };

  comprar.addEventListener("click", aoComprar);
  fixo.addEventListener("click", aoComprar);
  botaoCarrinho.addEventListener("click", aoAdicionar);
  aoMudar(atualizar);   // o carrinho mudou em outra tela ou aba: o botão acompanha

  new IntersectionObserver(([e]) => {
    document.body.classList.toggle("cta-fixo-on", !e.isIntersecting && e.boundingClientRect.top < 0);
  }).observe(comprar);

  magnetizar([comprar]);
  const veioDoCard = concluirEntrada($(".galeria__palco"));   // foto do card desliza até a galeria
  entrada(veioDoCard ? .3 : 0);
  carregarRelacionados(m);
}

/* ---------- Entrada animada ---------- */
function entrada(atraso = 0) {
  if (!podeAnimar() || semEntrada()) return;
  const palavras = dividirPalavras($(".info h1"));
  gsap.set(palavras, { yPercent: 115 });
  gsap.timeline({ defaults: { ease: "expo.out" }, delay: atraso })
    .from(".galeria__miniaturas .miniatura", { autoAlpha: 0, x: -24, duration: .8, stagger: .08 }, .2)
    .to(palavras, { yPercent: 0, duration: 1.1, stagger: .07 }, .1)
    .from([".migalhas", ".meta", ".produto__preco-linha", ".produto__pix", ".produto__desc", ".cores", ".tamanhos", ".acoes", ".como"].filter(q => document.querySelector(q)), { autoAlpha: 0, y: 24, duration: .9, stagger: .06 }, .25)
    .from(".tamanhos__grade > div", { autoAlpha: 0, scale: .8, duration: .6, stagger: .035, ease: "back.out(1.7)" }, .5);
}

/* ---------- Relacionados ---------- */
async function carregarRelacionados(m) {
  let lista = [];
  try { lista = (await listarModelos({ categoria: m.categoria })).filter(x => x.id !== m.id).slice(0, 3); } catch { return; }
  if (!lista.length) return;
  $("#relacionados").innerHTML = lista.map(card).join("");
  $("#relacionados-secao").hidden = false;
  if (!podeAnimar() || !window.ScrollTrigger) return;
  const cards = $$("#relacionados .card");
  gsap.set(cards, { autoAlpha: 0, y: 60 });
  ScrollTrigger.batch(cards, { start: "top 92%", once: true,
    onEnter: els => gsap.to(els, { autoAlpha: 1, y: 0, duration: 1, ease: "expo.out", stagger: .12 }) });
}

/* ---------- Dados para buscadores (preço, disponibilidade) ---------- */
function dadosEstruturados(m) {
  const imagens = m.fotos.filter(f => /^https?:/.test(f));
  const dados = {
    "@context": "https://schema.org", "@type": "Product", name: m.nome, description: m.descricao || undefined,
    brand: { "@type": "Brand", name: m.marca }, image: imagens.length ? imagens : undefined,
    offers: { "@type": "Offer", priceCurrency: "BRL", price: m.preco.toFixed(2), url: location.href,
      availability: m.esgotado ? "https://schema.org/OutOfStock" : "https://schema.org/InStock" }
  };
  const s = document.createElement("script");
  s.type = "application/ld+json";
  s.textContent = JSON.stringify(dados);
  document.head.append(s);
}