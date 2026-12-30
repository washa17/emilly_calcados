/* Tela: Carrinho (carrinho.html)
   Lista os modelos guardados neste aparelho, deixa escolher o número, mudar a quantidade, marcar o que vai levar
   e mostra o total só do que está marcado. O botão "Comprar" leva ao pagamento (ou à tela de entrar, se não houver conta).
   Os dados vêm de carrinho.js; os modelos, de api.js. */
import { $, $$ } from "./dom.js";
import { brl, esc } from "./format.js";
import { obterModelos } from "./api.js";
import { ativarRotas, PRONTAS, urlDeEntrada } from "./rotas.js";
import { avisar } from "./toast.js";
import { montarRodape } from "./rodape.js";
import { slot } from "./foto.js";
import { pegadaSvg } from "./simbolos.js";
import { aoMudar } from "./estado.js";
import { montarCupomCarrinho } from "./cupom-carrinho.js";
import { usuarioAtual } from "./autenticacao.js";
import { listarItens, chaveItem, removerItem, mudarQuantidade, definirTamanho, definirCor, alternarSelecao, selecionarTodos, definirItens, situacaoItem, calcularResumo, limparCompraAgora, corDoItem, exigeCor } from "./carrinho.js";
import { podeAnimar, dividirPalavras, pulsar, magnetizar } from "./movimento.js";
import { semEntrada } from "./movimento.js";

montarRodape();
ativarRotas();

const animar = podeAnimar();   // GSAP só quando a pessoa não pediu para reduzir movimento
const el = {
  corpo: $("#corpo"), itens: $("#itens"), vazio: $("#vazio"), barra: $("#barra"), todos: $("#todos"), contagem: $("#contagem"),
  resumo: $("#resumo"), fixa: $("#compra-fixa"), comprar: $("#comprar"), comprarFixo: $("#comprar-fixo")
};

let itens = [];                 // linhas do carrinho
const modelos = new Map();      // id → modelo (vindo do api.js)
const buscados = new Set();     // ids já pedidos (um modelo que saiu da vitrine não é pedido de novo a cada mudança)
let abertaChave = null;         // item cujo popup de cor e número está aberto
let assinatura = null;          // o que foi desenhado por último (evita desenhar duas vezes a mesma coisa)
let ultimo = null;              // último toque da pessoa, para devolver o foco e animar o lugar certo
let desenhando = 0;
let busca = Promise.resolve();  // fila de pedidos de modelos ao api.js
let primeira = true;
let totalMostrado = 0;

/* ================= ENTRADA ================= */
if (animar && !semEntrada()) {
  const palavras = dividirPalavras($(".cart__topo h1"));
  gsap.set(palavras, { yPercent: 115 });
  gsap.to(palavras, { yPercent: 0, duration: 1.1, ease: "expo.out", stagger: .07 });
}
$("#trilha").innerHTML = Array.from({ length: 5 }, () => pegadaSvg("")).join("");
magnetizar([el.comprar]);
const cupom = montarCupomCarrinho($(".resumo__linhas"), () => calcularResumo(itens, modelos).subtotal, () => pintarResumo());

/* ================= DADOS ================= */
function pedirModelos(ids) {
  ids.forEach(id => buscados.add(id));
  busca = busca
    .then(() => obterModelos(ids))
    .then(lista => lista.forEach(m => modelos.set(m.id, m)))
    .catch(() => { /* sem conexão: mostra o que der */ });
}

async function carregar() {
  const vez = ++desenhando;
  if (JSON.stringify(listarItens()) === assinatura) return;

  const faltam = [...new Set(listarItens().map(i => i.id))].filter(id => !modelos.has(id) && !buscados.has(id));
  if (faltam.length) pedirModelos(faltam);
  await busca;                       // espera os modelos chegarem antes de desenhar
  if (vez !== desenhando) return;    // chegou uma mudança mais nova enquanto esperava
  let lista = listarItens();

  /* o estoque diminuiu: ajusta a quantidade para o que existe (e avisa) */
  const ajustes = lista.filter(i => { const s = situacaoItem(i, modelos.get(i.id)); return s.existe && !s.semNumero && s.maximo > 0 && i.quantidade > s.maximo; });
  if (ajustes.length) {
    for (const i of ajustes) await mudarQuantidade(chaveItem(i), situacaoItem(i, modelos.get(i.id)).maximo);
    avisar("Ajustamos a quantidade ao que temos em estoque.");
    return;                          // a mudança chama carregar() de novo, que desenha
  }

  itens = lista;
  assinatura = JSON.stringify(lista);
  desenhar();
}
const agendar = () => queueMicrotask(carregar);

/* ================= DESENHO ================= */
/* o botão que abre o card de cor e número: mostra o que já foi escolhido, ou o que falta escolher */
function resumoOpcoes(item, m, cor) {
  const precisaCor = exigeCor(m);
  const faltas = [];
  if (precisaCor && !cor) faltas.push("a cor");
  if (item.tamanho == null) faltas.push("o número");
  if (faltas.length) return { texto: `Escolha ${faltas.join(" e ")}`, falta: true };
  return { texto: [precisaCor ? cor.nome : null, `Nº ${item.tamanho}`].filter(Boolean).join(" · "), falta: false };
}

/* A parte do item que não muda quando a pessoa marca ou muda a quantidade. Se este texto muda, a linha é refeita;
   senão ela só é atualizada no lugar (assim a caixinha e o contador animam). */
function itemHtml(item) {
  const m = modelos.get(item.id), s = situacaoItem(item, m), chave = chaveItem(item);
  const nome = esc(m?.nome || "Modelo indisponível");
  const destino = `produto.html?id=${encodeURIComponent(item.id)}`;

  const cor = corDoItem(item, m);
  let aviso = "", erro = false;
  if (!m) { aviso = "Esse modelo saiu da vitrine. Você pode tirá-lo do carrinho."; erro = true; }
  else if (s.semEstoque && s.semNumero) { aviso = cor ? "Essa cor está esgotada no momento. Escolha outra cor ou tire do carrinho." : "Esgotado no momento."; erro = true; }
  else if (s.semEstoque) { aviso = `Sem estoque no nº ${item.tamanho}${cor ? ` na cor ${cor.nome}` : ""}. Escolha outro número${exigeCor(m) ? " ou outra cor" : ""}, ou tire do carrinho.`; erro = true; }
  else if (s.estoque === 1) aviso = "Última unidade nesse número.";
  else if (s.estoque != null && s.estoque <= 2) aviso = `Últimas ${s.estoque} unidades nesse número.`;

  const op = m ? resumoOpcoes(item, m, cor) : null;
  const comBolinha = !!(m && cor && exigeCor(m));

  return `<li class="item" data-chave="${esc(chave)}">
  <label class="marca"><input type="checkbox" data-acao="sel"><span class="marca__caixa" aria-hidden="true">${pegadaSvg("")}</span><span>Levar ${nome}</span></label>
  <a class="item__img" href="${destino}" aria-label="${nome}" tabindex="-1">${m ? slot(cor?.miniatura || m.miniatura, m.nome) : '<div class="slot"><span>Sem foto</span></div>'}</a>
  <div class="item__corpo">
    <div class="item__topo">
      <h3><a href="${destino}">${nome}</a></h3>
      <button class="item__x" type="button" data-acao="remover" aria-label="Tirar ${nome} do carrinho"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    ${m ? `<p class="item__meta">${esc(m.marca)} / ${esc(m.categoria)}</p>
    <div class="item__linha">
      <div class="item__valor">
        <p class="item__preco"><b>${brl(m.preco)}</b>${m.precoAntigo ? `<s>${brl(m.precoAntigo)}</s>` : ""}</p>
        <span class="item__sub"></span>
      </div>
      <div class="item__qtd" role="group" aria-label="Quantidade de ${nome}">
        <button type="button" data-acao="menos" aria-label="Diminuir quantidade">−</button>
        <output aria-live="polite"></output>
        <button type="button" data-acao="mais" aria-label="Aumentar quantidade">+</button>
      </div>
    </div>
    <button class="item__num${op.falta ? " item__num--falta" : ""}" type="button" data-acao="numero" aria-haspopup="dialog"${comBolinha ? ` style="--cor:${esc(cor.hex)}"` : ""}><span class="item__num-txt">${comBolinha ? '<span class="item__num-cor" aria-hidden="true"></span>' : ""}${esc(op.texto)}</span></button>` : ""}
    <p class="item__aviso${erro ? " item__aviso--erro" : ""}" role="status">${aviso}</p>
  </div>
</li>`;
}

/* a parte que muda no lugar: caixinha, quantidade, botões e subtotal da linha */
function sincronizarLinha(li, item) {
  const m = modelos.get(item.id), s = situacaoItem(item, m);
  const caixa = $('[data-acao="sel"]', li);
  caixa.checked = item.selecionado && s.podeSelecionar;
  caixa.disabled = !s.podeSelecionar;
  li.classList.toggle("item--off", !s.podeSelecionar);
  if (!m) return;
  const saida = $("output", li);
  if (saida.textContent !== String(item.quantidade)) {
    const mudou = saida.textContent !== "";
    saida.textContent = item.quantidade;
    if (mudou) pulsar(saida, "contador--pulso");
  }
  $('[data-acao="menos"]', li).disabled = item.quantidade <= 1;
  $('[data-acao="mais"]', li).disabled = s.semEstoque || item.quantidade >= s.maximo;
  $(".item__sub", li).textContent = item.quantidade > 1 ? `${item.quantidade} pares: ${brl(m.preco * item.quantidade)}` : "";
}

function criarLinha(item, html) {
  const molde = document.createElement("template");
  molde.innerHTML = html;
  const li = molde.content.firstElementChild;
  li.dataset.html = html;
  return li;
}

function desenhar() {
  const guardado = document.activeElement && el.itens.contains(document.activeElement) && document.activeElement.closest(".item")
    ? { chave: document.activeElement.closest(".item").dataset.chave, acao: document.activeElement.dataset.acao } : null;
  const vazio = !itens.length;

  el.corpo.removeAttribute("aria-busy");
  el.vazio.hidden = !vazio;
  el.barra.hidden = vazio;
  el.resumo.hidden = vazio;
  el.fixa.hidden = vazio;
  document.body.classList.toggle("compra-on", !vazio);

  /* tira o esqueleto e as linhas que saíram; reaproveita as que continuam iguais */
  const atuais = new Map([...el.itens.children].filter(n => n.dataset.chave).map(n => [n.dataset.chave, n]));
  [...el.itens.children].filter(n => !n.dataset.chave).forEach(n => n.remove());
  const novas = [];
  itens.forEach(item => {
    const chave = chaveItem(item);
    const html = itemHtml(item).trim();
    let li = atuais.get(chave);
    if (!li || li.dataset.html !== html) li = criarLinha(item, html);
    sincronizarLinha(li, item);
    novas.push(li);
  });
  atuais.forEach((li, chave) => { if (!novas.includes(li)) li.remove(); });
  novas.forEach((li, i) => { if (el.itens.children[i] !== li) el.itens.insertBefore(li, el.itens.children[i] || null); });

  pintarSelecao();
  pintarResumo();
  if (popup.open) pintarOpcoes();
  devolverFoco(guardado, vazio);

  if (primeira && !vazio) {
    primeira = false;
    if (animar && !semEntrada()) {
      gsap.from(".item", { autoAlpha: 0, y: 28, duration: .8, ease: "expo.out", stagger: .07, clearProps: "opacity,visibility,transform" });
      gsap.from(el.resumo, { autoAlpha: 0, y: 24, duration: .9, ease: "expo.out", delay: .2, clearProps: "opacity,visibility,transform" });
    }
  }
}

function devolverFoco(guardado, vazio) {
  if (ultimo?.acao === "remover") { (vazio ? $(".cart__vazio .btn") : el.todos).focus({ preventScroll: true }); ultimo = null; return; }
  if (!guardado) return;
  const chave = ultimo?.focoChave || guardado.chave;
  const linha = [...el.itens.children].find(n => n.dataset.chave === chave);
  const alvo = linha && ($(`[data-acao="${guardado.acao}"]:not(:disabled)`, linha) || $('[data-acao="numero"]', linha));
  alvo?.focus({ preventScroll: true });
}

/* "Selecionar todos" e a contagem */
function pintarSelecao() {
  const podem = itens.filter(i => situacaoItem(i, modelos.get(i.id)).podeSelecionar);
  const marcados = podem.filter(i => i.selecionado).length;
  el.todos.disabled = !podem.length;
  el.todos.checked = podem.length > 0 && marcados === podem.length;
  el.todos.indeterminate = marcados > 0 && marcados < podem.length;
  const r = calcularResumo(itens, modelos);
  el.contagem.textContent = r.pares ? `${r.pares} ${r.pares === 1 ? "par marcado" : "pares marcados"}` : "Nenhum par marcado";
}

/* resumo e botões "Comprar" */
function pintarResumo() {
  const r = calcularResumo(itens, modelos);
  $("#r-pares").textContent = `${r.pares} ${r.pares === 1 ? "par" : "pares"}`;
  $("#r-subtotal").textContent = brl(r.subtotal);
  const desc = cupom?.desconto() || 0;
  $("#r-cupom-nome").hidden = $("#r-cupom").hidden = !desc;
  if (desc) { $("#r-cupom-nome").textContent = `Cupom ${cupom.codigo()}`; $("#r-cupom").textContent = `−${brl(desc)}`; }
  cupom?.pintar?.();
  animarTotal(Math.round((r.subtotal - desc) * 100) / 100);

  const pontos = $("#r-pontos");
  pontos.hidden = !r.pontos;
  pontos.innerHTML = r.pontos ? `${pegadaSvg("")}<span>Esta compra vale <b>+${r.pontos} pontos</b></span>` : "";

  $("#r-dica").textContent = !r.pares ? "Marque os modelos que você quer levar."
    : r.semCor ? `Escolha a cor ${r.semCor === 1 ? "do par marcado" : `dos ${r.semCor} itens marcados`} para continuar.`
    : r.semNumero ? `Escolha o número ${r.semNumero === 1 ? "do par marcado" : `dos ${r.semNumero} itens marcados`} para continuar.` : "";

  const rotulo = `Comprar (${r.pares})`;
  [el.comprar, el.comprarFixo].forEach(b => {
    b.setAttribute("aria-disabled", !r.podeComprar);
    const t = $(".btn__txt", b); t.textContent = rotulo; t.dataset.txt = rotulo;
  });
}

/* o total "corre" até o valor novo */
function animarTotal(para) {
  const alvos = [$("#r-total"), $("#fixa-total")];
  if (!animar || totalMostrado === para) { alvos.forEach(a => { a.textContent = brl(para); }); totalMostrado = para; return; }
  const v = { n: totalMostrado };
  gsap.killTweensOf(v);
  gsap.to(v, { n: para, duration: .55, ease: "power3.out", onUpdate: () => alvos.forEach(a => { a.textContent = brl(v.n); }), onComplete: () => alvos.forEach(a => { a.textContent = brl(para); }) });
  totalMostrado = para;
}

/* ================= TOQUES ================= */
el.itens.addEventListener("change", async e => {
  const caixa = e.target.closest('[data-acao="sel"]');
  if (!caixa) return;
  ultimo = null;
  await alternarSelecao(caixa.closest(".item").dataset.chave, caixa.checked);
});

el.todos.addEventListener("change", async () => {
  const permitidas = itens.filter(i => situacaoItem(i, modelos.get(i.id)).podeSelecionar).map(chaveItem);
  await selecionarTodos(el.todos.checked, permitidas);
});

el.itens.addEventListener("click", async e => {
  const botao = e.target.closest("button[data-acao]");
  if (!botao) return;
  const li = botao.closest(".item"), chave = li.dataset.chave;
  const item = itens.find(i => chaveItem(i) === chave);
  if (!item) return;
  const acao = botao.dataset.acao;
  ultimo = { chave, acao };

  if (acao === "remover") return remover(li, item);
  if (acao === "numero") return abrirOpcoes(chave);
  if (acao === "menos") return mudarQuantidade(chave, item.quantidade - 1);
  if (acao === "mais") return mudarQuantidade(chave, item.quantidade + 1);
});

/* ================= POPUP DE COR E NÚMERO ================= */
const popup = $("#opcoes"), corpoOp = $("#opcoes-corpo"), ctl = $("#opcoes-ctl"), fotosEl = $("#opcoes-fotos");
let fotoIdx = 0, fotoCor;          // foto mostrada no popup e de qual cor ela é
const itemAberto = () => (abertaChave && itens.find(i => chaveItem(i) === abertaChave)) || null;

/* o que aparece dentro do popup: bolinhas de cor (só nos modelos com mais de uma cor) e a régua de números */
function conteudoOpcoes(item) {
  const m = modelos.get(item.id), s = situacaoItem(item, m), cor = corDoItem(item, m);
  const nome = esc(m.nome);
  const cores = exigeCor(m) ? `<div class="item__cores" role="group" aria-label="Cores de ${nome}">
      <div class="item__rotulo"><span>Cor</span><span class="item__cor-nome${s.semCor ? " item__cor-nome--falta" : ""}">${cor ? esc(cor.nome) : "Escolha a cor"}</span></div>
      <div class="item__cores-lista">${m.cores.map(c =>
        `<button class="bolinha" type="button" data-acao="cor" data-cor="${esc(c.id)}" aria-pressed="${c.id === item.cor}" aria-label="${esc(c.nome)}${c.esgotado ? ", esgotada" : ""}" style="--cor:${esc(c.hex)}"${c.esgotado ? " data-esgotada" : ""}></button>`).join("")}</div>
    </div>` : "";
  const chips = (cor || m).numeracoes.map(n =>
    `<button class="chip" type="button" data-acao="tam" data-tam="${n.tamanho}" aria-pressed="${n.tamanho === item.tamanho}"${n.disponivel ? "" : " disabled"} aria-label="Número ${n.tamanho}${n.disponivel ? "" : ", esgotado"}">${n.tamanho}</button>`).join("");
  return `${cores}<div class="item__tam" role="group" aria-label="Numerações de ${nome}"><div class="item__rotulo"><span>Número</span></div><div class="item__chips">${chips}</div></div>`;
}

/* fotos do popup: a da cor escolhida (a primeira é a miniatura, que já está carregada no card) + as outras como miniaturas */
function listaFotos(item) {
  const m = modelos.get(item.id), cor = corDoItem(item, m);
  const resto = ((cor || m).fotos || []).slice(1);
  return [cor?.miniatura || m.miniatura, ...resto].filter(Boolean);
}

/* troca a foto grande: a nova entra por cima da antiga com um fade (sem animação, troca direto) */
function trocarFoto(src, alt) {
  const moldura = $(".opcoes__foto .slot", fotosEl);
  const atual = $("img", moldura);
  if (!moldura || (atual && atual.getAttribute("src") === src)) return;
  const nova = new Image();
  nova.alt = alt; nova.decoding = "async"; nova.draggable = false;
  nova.src = src;
  if (!atual || !animar) { atual?.remove(); moldura.append(nova); return; }
  nova.style.opacity = "0";
  moldura.append(nova);
  const entrar = () => { void nova.offsetWidth; nova.style.opacity = "1"; setTimeout(() => atual.remove(), 480); };
  nova.decode ? nova.decode().then(entrar, entrar) : nova.addEventListener("load", entrar, { once: true });
}

function pintarFotos(item) {
  const m = modelos.get(item.id), cor = corDoItem(item, m);
  const lista = listaFotos(item), chaveFoto = cor ? cor.id : "";
  if (!$(".opcoes__foto", fotosEl)) fotosEl.innerHTML = `<div class="opcoes__foto"><div class="slot"><span>Carregando foto…</span></div></div><div class="opcoes__minis"></div>`;
  const minis = $(".opcoes__minis", fotosEl);
  if (chaveFoto !== fotoCor) {                      // trocou a cor: volta para a primeira foto e refaz as miniaturas
    fotoCor = chaveFoto; fotoIdx = 0;
    minis.innerHTML = lista.length > 1 ? lista.map((f, i) =>
      `<button class="opcoes__mini" type="button" data-acao="foto" data-i="${i}" aria-label="Ver foto ${i + 1} de ${lista.length}"><img src="${esc(f)}" alt="" draggable="false"></button>`).join("") : "";
  }
  fotoIdx = Math.min(fotoIdx, lista.length - 1);
  $$("[data-acao=\"foto\"]", minis).forEach((b, i) => b.setAttribute("aria-current", String(i === fotoIdx)));
  trocarFoto(lista[fotoIdx], `${m.nome}${cor ? `, ${cor.nome}` : ""}`);
}

/* desenha de novo o conteúdo (a cada escolha), mantendo o foco no botão que a pessoa tocou */
function pintarOpcoes() {
  const item = itemAberto();
  if (!item || !modelos.get(item.id)) return fecharOpcoes();
  const a = document.activeElement;
  const volta = a && corpoOp.contains(a)
    ? (a.dataset.acao === "cor" ? '[data-acao="cor"][aria-pressed="true"]' : a.dataset.acao === "tam" ? `[data-acao="tam"][data-tam="${a.dataset.tam}"]` : null) : null;
  $("#opcoes-modelo").textContent = modelos.get(item.id).nome;
  ctl.innerHTML = conteudoOpcoes(item);
  pintarFotos(item);
  if (volta) $(volta, corpoOp)?.focus({ preventScroll: true });
}

function abrirOpcoes(chave) {
  abertaChave = chave;
  fotosEl.innerHTML = ""; fotoCor = undefined; fotoIdx = 0;   // começa limpo: a foto do item anterior não pisca
  pintarOpcoes();
  if (!abertaChave) return;
  modelos.get(itemAberto().id).cores?.forEach(c => { if (c.miniatura) new Image().src = c.miniatura; });   // adianta as fotos das outras cores para a troca ser na hora
  document.documentElement.style.overflow = "hidden";
  popup.showModal();
  void popup.offsetWidth;                // garante o ponto de partida da animação
  popup.classList.add("visivel");
}

let fechando = false;
function fecharOpcoes() {
  if (!popup.open || fechando) return;
  fechando = true;
  const chave = abertaChave;
  popup.classList.remove("visivel");
  setTimeout(() => {
    popup.close();
    document.documentElement.style.overflow = "";
    fechando = false;
    abertaChave = null;
    const li = [...el.itens.children].find(n => n.dataset.chave === chave);
    $('[data-acao="numero"]', li || document)?.focus({ preventScroll: true });   // o foco volta para o botão que abriu
  }, animar ? 400 : 0);   // o tempo da saída (igual ao do CSS)
}

corpoOp.addEventListener("click", async e => {
  const botao = e.target.closest("button[data-acao]");
  const item = itemAberto();
  if (!botao || !item) return;
  if (botao.dataset.acao === "foto") { fotoIdx = Number(botao.dataset.i); pintarFotos(item); return; }
  const chave = chaveItem(item);
  if (botao.dataset.acao === "cor") {
    if (botao.dataset.cor === item.cor) return;
    abertaChave = chaveItem({ ...item, cor: botao.dataset.cor });   // a linha ganha outra chave com a cor nova: o popup acompanha
    return definirCor(chave, botao.dataset.cor);
  }
  if (botao.dataset.acao === "tam") {
    const faltaCor = exigeCor(modelos.get(item.id)) && !item.cor;
    abertaChave = chaveItem({ ...item, tamanho: Number(botao.dataset.tam) });
    await definirTamanho(chave, botao.dataset.tam);
    if (!faltaCor) fecharOpcoes();   // com a cor ainda faltando, o popup continua aberto
  }
});
$("#opcoes-fechar").addEventListener("click", fecharOpcoes);
$("#opcoes-ok").addEventListener("click", fecharOpcoes);
popup.addEventListener("cancel", e => { e.preventDefault(); fecharOpcoes(); });        // tecla Esc
popup.addEventListener("click", e => { if (e.target === popup) fecharOpcoes(); });      // toque fora do painel

/* tirar do carrinho, com "Desfazer" */
function remover(li, item) {
  const antes = listarItens();
  const nome = modelos.get(item.id)?.nome || "Modelo";
  const concluir = async () => {
    await removerItem(chaveItem(item));
    avisar(`${nome} saiu do carrinho`, { acao: { texto: "Desfazer", fn: () => definirItens(antes) } });
  };
  if (!animar) return concluir();
  gsap.to(li, { height: 0, paddingTop: 0, paddingBottom: 0, borderWidth: 0, autoAlpha: 0, x: -24, duration: .4, ease: "power3.inOut", onComplete: concluir });
}

/* ================= COMPRAR ================= */
function comprar() {
  const r = calcularResumo(itens, modelos);
  if (!r.pares) { avisar("Marque ao menos um modelo para comprar."); return; }
  if (r.semCor || r.semNumero) {   // leva o olhar até o primeiro item marcado sem cor ou sem número
    const soCor = r.semCor > 0 && r.semNumero === 0;
    const soNumero = r.semNumero > 0 && r.semCor === 0;
    avisar(soCor ? (r.semCor === 1 ? "Falta escolher a cor de um par." : "Faltam cores em alguns pares.")
      : soNumero ? (r.semNumero === 1 ? "Falta escolher o número de um par." : "Faltam números em alguns pares.")
      : "Faltam cores ou números em alguns pares.");
    const falta = i => { const s = situacaoItem(i, modelos.get(i.id)); return i.selecionado && s.podeSelecionar && (s.semCor || i.tamanho == null); };
    const alvo = itens.find(falta);
    const li = alvo && [...el.itens.children].find(n => n.dataset.chave === chaveItem(alvo));
    if (li) {
      li.scrollIntoView({ behavior: animar ? "smooth" : "auto", block: "center" });
      pulsar($('[data-acao="numero"]', li), "tremer");
    }
    return;
  }
  if (!usuarioAtual()) { location.href = urlDeEntrada("carrinho.html"); return; }   // entra e volta para o carrinho
  limparCompraAgora();   // a compra sai do carrinho, não do "Comprar agora" antigo
  if (!PRONTAS.has("pagamento.html")) { avisar("A tela de pagamento ainda vai ser construída."); return; }
  location.href = "pagamento.html";
}
el.comprar.addEventListener("click", comprar);
el.comprarFixo.addEventListener("click", comprar);

/* ================= VIDA ================= */
aoMudar(agendar);                                                              // mudou aqui, em outra aba ou pelo "Desfazer"
addEventListener("pageshow", e => { if (e.persisted) { assinatura = null; carregar(); } });   // voltou pelo botão do navegador
carregar();
