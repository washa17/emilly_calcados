/* Tela: Passos (passos.html)
   Mostra o saldo de pontos, a trilha de 5 pegadas (uma por par), o extrato e os cupons.
   Dados de pontos.js e cupons.js (hoje neste aparelho, depois no Firestore).
   Modo demonstração: passos.html?demo=1 soma 20 pontos para ver a trilha encher e o cupom nascer. */
import { regraEm, premio } from "./cupons.js";
import { $, $$ } from "./dom.js";
import { brl, esc } from "./format.js";
import { ativarRotas, urlDeEntrada } from "./rotas.js";
import { avisar } from "./toast.js";
import { montarRodape } from "./rodape.js";
import { pegadaSvg } from "./simbolos.js";
import { aoMudar } from "./estado.js";
import { usuarioAtual } from "./autenticacao.js";
import { resumoPontos, extrato, adicionarPontosDemo } from "./pontos.js";
import { listarCupons, agruparCupons, validarCupom } from "./cupons.js";
import { CUPOM_VALIDADE_DIAS } from "./config.js";
import { podeAnimar, dividirPalavras, pulsar, magnetizar } from "./movimento.js";
import { semEntrada } from "./movimento.js";

montarRodape();
ativarRotas();

const animar = podeAnimar();   // GSAP só quando a pessoa não pediu para reduzir movimento
let emAnimacao = false;        // enquanto a demonstração anima, o desenho automático espera
let primeiraVez = true;

const data = iso => new Date(iso).toLocaleDateString("pt-BR");
const descricaoCupom = c => c.tipo === "percentual" ? `${c.valor}% de desconto` : `${brl(c.valor)} de desconto`;

/* ================= COMO FUNCIONA (os números vêm do config.js) ================= */
function montarComo() {
$("#como-lista").innerHTML = [
  `Cada par que você compra vale <b>${regraEm().porPar} pontos</b>.`,
  `A cada <b>${regraEm().meta} pontos</b> nasce um cupom de <b>${premio()}</b>. Os pontos que sobram ficam no seu saldo. O cupom vale uma vez e dura ${regraEm().dias} dias.`,
  `Os pontos entram quando o pedido é <b>pago</b> (entrega) ou <b>retirado</b> (na loja). Pedido só reservado, cancelado ou vencido não rende pontos.`
].map(t => `<li><span>${t}</span></li>`).join("");
}

/* ================= SALDO E TRILHA ================= */
function montarTrilha(r) {
  const alvo = $("#trilha");
  alvo.style.gridTemplateColumns = `repeat(${Math.min(r.pegadas, 10)},minmax(0,1fr))`;
  $("#cupons-disp-vazio").textContent = `Você ainda não tem cupons. Eles nascem a cada ${r.meta} pontos.`;
  if (alvo.children.length === r.pegadas) return;
  alvo.innerHTML = Array.from({ length: r.pegadas }, (_, i) =>
    `<span class="passo${i === r.pegadas - 1 ? " passo--cupom" : ""}">${pegadaSvg("")}<small>${i === r.pegadas - 1 ? "Cupom" : (i + 1) * r.pontosPorPar}</small></span>`).join("");
}

function pintarTrilha(r, cheias = r.cheias) {
  $$(".passo").forEach((p, i) => {
    p.classList.toggle("passo--cheia", i < cheias);
    p.classList.toggle("passo--proxima", r.logado && i === cheias);
  });
  $("#trilha").setAttribute("aria-label", r.logado ? `${cheias} de ${r.pegadas} pegadas cheias` : "Nenhuma pegada ainda");
}

function pintarSaldo(r, valor = r.saldo) {
  $("#saldo-pts").textContent = Math.round(valor);
  $("#saldo-meta").textContent = `de ${r.meta} pontos`;
  $("#saldo").classList.toggle("saldo--visitante", !r.logado);
  $("#frase").textContent = !r.logado ? "Entre para começar a ganhar pontos."
    : r.faltamPares === 1 ? `Falta 1 par para o seu cupom de ${premio()}.` : `Faltam ${r.faltamPares} pares para o seu cupom de ${premio()}.`;
  $("#convite").hidden = r.logado;
  $("#convite").href = urlDeEntrada("passos.html");
}

/* ================= PONTOS (extrato) ================= */
const iconeDe = m => m.tipo === "estorno" ? "<b>−</b>" : m.tipo === "troca" ? "<b>%</b>" : m.tipo === "desfeito" ? "<b>+</b>" : pegadaSvg("");

function convite(titulo, texto) {
  return `<h3>${titulo}</h3><p>${texto}</p><a class="btn" href="${urlDeEntrada("passos.html")}"><span class="btn__corte"><span class="btn__txt" data-txt="Entrar">Entrar</span></span></a>`;
}

function desenharExtrato(r, lista) {
  const vazio = $("#extrato-vazio");
  $("#extrato").innerHTML = lista.map(m => `<li class="ex${m.pontos < 0 ? " ex--menos" : ""}">
    <span class="ex__ic" aria-hidden="true">${iconeDe(m)}</span>
    <span class="ex__txt"><b>${esc(m.descricao || "Pontos")}</b><small>${data(m.em)}${m.cupom ? `, cupom ${esc(m.cupom)}` : ""}</small></span>
    <span class="ex__pts">${m.pontos > 0 ? "+" : "−"}${Math.abs(m.pontos)}</span></li>`).join("");
  vazio.hidden = lista.length > 0;
  if (!lista.length) {
    vazio.innerHTML = !r.logado ? convite("Entre para ganhar pontos", "Com uma conta, cada par comprado vira pontos e, depois, cupons.")
      : `<h3>Nenhum ponto ainda</h3><p>Os pontos aparecem aqui quando um pedido for pago (entrega) ou retirado (na loja).</p><a class="btn btn--contorno" href="loja.html"><span class="btn__corte"><span class="btn__txt" data-txt="Ver a loja">Ver a loja</span></span></a>`;
  }
}

/* ================= CUPONS ================= */
function cupomHtml(c) {
  const grande = c.tipo === "percentual" ? `${c.valor}%` : brl(c.valor).replace(/,00$/, "");
  const validade = c.situacao === "expirado" ? `Venceu em ${data(c.validade)}` : c.situacao === "usado" ? "Cupom já usado" : `Vale até ${data(c.validade)}`;
  const origem = c.origem === "pontos" ? "Você ganhou com os seus pontos" : c.oculto ? "Liberado pelo seu código" : "Cupom da loja";
  return `<li><details class="tk tk--${c.situacao}${c.oculto ? " tk--oculto" : ""}" data-codigo="${esc(c.codigo)}">
    <summary><span class="tk__v">${grande}</span><span class="tk__i"><b>${esc(c.codigo)}</b><span>${validade}</span></span><span class="tk__mais" aria-hidden="true">⋯</span></summary>
    <div class="tk__p">
      <p>${origem}${c.minimo ? ` · compras a partir de ${brl(c.minimo)}` : ""}${c.usoMax === 1 ? " · uso único" : ""}${c.demonstracao ? " · demonstração" : ""}</p>
      ${c.situacao === "disponivel" ? `<button type="button" data-copiar="${esc(c.codigo)}">Copiar código</button>` : ""}
    </div></details></li>`;
}

function desenharCupons(r, lista) {
  /* quem não entrou na conta vê um convite no lugar dos cupons */
  let aviso = $("#cupons-visitante");
  if (!aviso) { $("#cupons-conteudo").insertAdjacentHTML("beforebegin", '<div class="p-vazio" id="cupons-visitante" hidden></div>'); aviso = $("#cupons-visitante"); }
  aviso.hidden = r.logado;
  aviso.innerHTML = r.logado ? "" : convite("Entre para ver seus cupons", "Os cupons ficam guardados na sua conta e você usa na hora de pagar.");
  $("#cupons-conteudo").hidden = !r.logado;

  const g = agruparCupons(lista);
  const abertos = new Set([...document.querySelectorAll(".tk[open]")].map(t => t.dataset.codigo));   // continuam abertos ao atualizar
  $("#cupons-disp").innerHTML = g.disponiveis.map(cupomHtml).join("");
  $("#cupons-disp-vazio").hidden = g.disponiveis.length > 0;
  $("#cupons-usados").innerHTML = g.usados.map(cupomHtml).join("");
  $("#cupons-expirados").innerHTML = g.expirados.map(cupomHtml).join("");
  document.querySelectorAll(".tk").forEach(t => { t.open = abertos.has(t.dataset.codigo); });
  $("#n-usados").textContent = g.usados.length;
  $("#n-expirados").textContent = g.expirados.length;
  $("#grupo-usados").hidden = !g.usados.length;
  $("#grupo-expirados").hidden = !g.expirados.length;
  const n = $("#n-cupons");
  n.textContent = g.disponiveis.length;
  n.hidden = !g.disponiveis.length;
}

/* copiar o código com um toque */
document.addEventListener("click", async e => {
  const botao = e.target.closest("[data-copiar]");
  if (!botao) return;
  const codigo = botao.dataset.copiar;
  try { await navigator.clipboard.writeText(codigo); avisar(`Código ${codigo} copiado`); }
  catch { avisar(`Seu código: ${codigo}`); }
});

/* tenho um código: só confere (o cupom é usado na hora de pagar) */
$("#codigo-form").addEventListener("submit", async e => {
  e.preventDefault();
  const msg = $("#codigo-msg");
  const r = await validarCupom($("#codigo").value, { subtotal: Infinity });
  if (!r.ok) {
    msg.textContent = r.motivo;
    msg.className = "codigo__msg codigo__msg--erro";
    pulsar($("#codigo-form"), "tremer");
    return;
  }
  const c = r.cupom;
  await atualizar();
  msg.className = "codigo__msg";
  msg.textContent = `Cupom ${c.codigo}: ${descricaoCupom(c)}, vale até ${data(c.validade)}.${c.minimo ? ` Compras a partir de ${brl(c.minimo)}.` : ""} Você usa na hora de pagar.`;
  const cartao = $(`#cupons-disp [data-codigo="${c.codigo}"]`);
  if (cartao) {
    cartao.classList.remove("tk--destaque"); void cartao.offsetWidth; cartao.classList.add("tk--destaque");
    cartao.scrollIntoView({ behavior: animar ? "smooth" : "auto", block: "center" });
  }
});
$("#codigo").addEventListener("input", () => { $("#codigo-msg").textContent = ""; });

/* ================= ABAS ================= */
const abas = [$("#aba-pontos"), $("#aba-cupons")];
const paineis = [$("#pn-pontos"), $("#pn-cupons")];

function ativarAba(i, { foco = false, animarTroca = true } = {}) {
  abas.forEach((a, j) => { a.setAttribute("aria-selected", j === i); a.tabIndex = j === i ? 0 : -1; paineis[j].hidden = j !== i; });
  $("#abas").style.setProperty("--i", i);
  if (foco) abas[i].focus();
  if (animar && animarTroca) gsap.from([...paineis[i].querySelectorAll(".ex,.tk,.p-vazio,.codigo,.p-titulo")], { autoAlpha: 0, y: 16, duration: .6, ease: "expo.out", stagger: .05, clearProps: "opacity,visibility,transform" });
}
abas.forEach((a, i) => {
  a.addEventListener("click", () => ativarAba(i));
  a.addEventListener("keydown", e => {   // setas, Home e End, como em qualquer grupo de abas
    const alvo = { ArrowRight: (i + 1) % 2, ArrowLeft: (i + 1) % 2, Home: 0, End: 1 }[e.key];
    if (alvo === undefined) return;
    e.preventDefault();
    ativarAba(alvo, { foco: true });
  });
});

/* ================= DESENHAR TUDO ================= */
async function atualizar() {
  const [r, mov, cupons] = await Promise.all([resumoPontos(), extrato(), listarCupons()]);
  montarComo();
  montarTrilha(r);
  pintarTrilha(r);
  pintarSaldo(r);
  desenharExtrato(r, mov);
  desenharCupons(r, cupons);
  return r;
}

/* ================= MODO DEMONSTRAÇÃO ================= */
/* A trilha enche pegada por pegada; se nascer um cupom, ela completa, pulsa e esvazia até o resto do saldo. */
function animarGanho(antes, depois, nasceu) {
  return new Promise(resolve => {
    if (!animar) { resolve(); return; }
    const passos = $$(".passo"), card = $("#saldo"), pts = $("#saldo-pts");
    const ate = nasceu ? antes.pegadas : depois.cheias;
    const num = { v: antes.saldo }, volta = n => { pts.textContent = Math.round(n.v); };
    const tl = gsap.timeline({ onComplete: resolve });
    const cheio = (ate - antes.cheias) * .5;
    for (let i = antes.cheias; i < ate; i++) {
      const t = (i - antes.cheias) * .5;
      tl.call(() => { passos[i].classList.add("passo--cheia"); passos[i].classList.remove("passo--proxima"); }, null, t)
        .fromTo(passos[i], { scale: .4, rotate: -22 }, { scale: 1, rotate: 0, duration: .8, ease: "back.out(2.4)", clearProps: "transform" }, t);
    }
    tl.to(num, { v: nasceu ? antes.meta : depois.saldo, duration: cheio + .3, ease: "power2.out", onUpdate: () => volta(num) }, 0);
    if (nasceu) {
      tl.to(card, { scale: 1.03, duration: .22, yoyo: true, repeat: 1, ease: "power2.inOut", clearProps: "transform" }, ">+.1")
        .call(() => passos.forEach((p, i) => { if (i >= depois.cheias) p.classList.remove("passo--cheia"); }), null, ">+.35")
        .to(num, { v: depois.saldo, duration: .9, ease: "power2.inOut", onUpdate: () => volta(num) }, "<");
    }
  });
}

async function demonstracao() {
  history.replaceState(null, "", location.pathname + location.hash);   // tira ?demo=1, para não somar de novo ao recarregar
  if (!usuarioAtual()) { avisar("Entre na sua conta para ver a demonstração."); return; }
  emAnimacao = true;
  try {
    const antes = await resumoPontos();
    const r = await adicionarPontosDemo();   // { pontos, cuponsNovos, saldo }
    const depois = await resumoPontos();
    await animarGanho(antes, depois, r.cuponsNovos.length > 0);
    emAnimacao = false;
    await atualizar();
    if (r.cuponsNovos.length) {
      avisar(`Cupom de ${premio()} criado!`, { acao: { texto: "Ver", fn: () => ativarAba(1) } });
    } else {
      avisar(`Demonstração: +${r.pontos} pontos`);
    }
  } catch (falha) {
    avisar(falha.message || "Não foi possível rodar a demonstração.");
  } finally {
    emAnimacao = false;
  }
}

/* ================= COMEÇO ================= */
magnetizar([$("#convite")]);
if (animar && !semEntrada()) {
  const palavras = dividirPalavras($(".p-topo h1"));
  gsap.set(palavras, { yPercent: 115 });
  gsap.to(palavras, { yPercent: 0, duration: 1.1, ease: "expo.out", stagger: .07 });
  gsap.from([".p-sub", ".saldo", ".p-abas"], { autoAlpha: 0, y: 22, duration: .9, ease: "expo.out", stagger: .1, delay: .2, clearProps: "opacity,visibility,transform" });
}

const r0 = await atualizar();
if (location.hash === "#cupons") ativarAba(1, { animarTroca: false });
if (animar && !semEntrada() && primeiraVez && r0.cheias) {   // as pegadas já ganhas "pisam" na entrada
  primeiraVez = false;
  gsap.from($$(".passo--cheia svg"), { scale: .3, rotate: -20, autoAlpha: 0, duration: .8, ease: "back.out(2.2)", stagger: .12, delay: .6, clearProps: "transform,opacity,visibility" });
  const num = { v: 0 };
  gsap.to(num, { v: r0.saldo, duration: 1.1, delay: .4, ease: "power2.out", onUpdate: () => { $("#saldo-pts").textContent = Math.round(num.v); }, onComplete: () => { $("#saldo-pts").textContent = r0.saldo; } });
}

aoMudar(() => { if (!emAnimacao) atualizar(); });   // pedido pago, cupom usado, outra aba...
if (new URLSearchParams(location.search).get("demo") === "1") demonstracao();
