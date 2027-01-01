/* Tela: Pedidos e retiradas (painel-pedidos.html) */
import { minhaFicha } from "./equipe.js";
import { mudar } from "./pedido-mudar.js";
import { paraIso, deIso, textoHorario, horarioDoDia, horarioDaSemana, aplicarAgenda, DATAS } from "./retirada.js";
import { formPrazo, prazoAberto, fecharPrazo, iniciarReserva, campoReserva, cliqueReserva } from "./reserva.js";
import { podeAnimar } from "./movimento.js";
import { STATUS_ROTULOS, FLUXO, prazoDe } from "./pedidos.js";
import { esc } from "./format.js";

const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const nome = (iso, o) => deIso(iso).toLocaleDateString("pt-BR", o);
const somar = (iso, n) => { const d = deIso(iso); d.setDate(d.getDate() + n); return paraIso(d); };
const limpa = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const icone = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const CERTO = "M5 13l4 4 10-10";
const hoje = paraIso(new Date()), amanha = somar(hoje, 1);
const titulo = d => d === hoje ? "Hoje" : d === amanha ? "Amanhã" : nome(d, { weekday: "long", day: "2-digit", month: "2-digit" });
const curta = d => nome(d, { weekday: "short", day: "2-digit", month: "2-digit" });

const tela = document.querySelector("#tela");
const folha = document.querySelector("#folha");
const toast = document.querySelector("#aviso");

let pronto = false;
let eu, fb, fechados = [], ativos = [], doPeriodo = [], recentes = [], limite = 50, filtro = "todos", busca = "", certeza = "";
const rastreios = {};
let aba = new URLSearchParams(location.search).get("aba"), visto;
let vista = null;              // o que a folha mostra: { tipo: "ver" | "receber" | "cal" | "fechar", codigo, erro }
let mes = 0, sel = hoje, mesVisto = 0, ajuste = false;   // ajuste: opções de horário abertas no calendário

const pode = p => eu.papel !== "funcionaria" || eu.permissoes?.includes(p);
const gerente = () => eu.papel !== "funcionaria";
const todos = () => [...new Map([...recentes, ...doPeriodo, ...ativos].map(p => [p.codigo, p])).values()];
const retiradas = () => todos().filter(p => p.tipo === "retirada" && ["reservado", "retirado"].includes(p.status));
const achar = codigo => todos().find(p => p.codigo === codigo);
const horarioEspecial = d => !!DATAS[d];
const fechado = d => !horarioDoDia(d) || fechados.includes(d);
const resta = p => p.total - (p.sinal || 0);
const itens = p => p.itens.map(i => `${esc(i.quantidade)}× ${esc(i.nome)}, ${i.cor ? `${esc(i.cor)}, ` : ""}nº&nbsp;${esc(i.tamanho)}`).join("<br>");
const FIM = ["entregue", "retirado", "cancelado", "expirado"], VENDIDO = ["entregue", "retirado"];
const PASSO = { solicitado: ["Confirmar reserva", "pedidos.ver"], aguardando: ["Marcar como pago", "pedidos.pagar"], pago: ["Marcar como enviado", "pedidos.enviar"], enviado: ["Marcar como entregue", "pedidos.entregar"], reservado: ["Cliente retirou", "pedidos.retirar"] };
const dados = () => pode("pedidos.dados-cliente");
const quando = p => p.atualizadoEm || p.criadoEm;
const ordem = (a, b) => (a.dataRetirada || a.criadoEm).localeCompare(b.dataRetirada || b.criadoEm);
const vencido = p => p.status === "reservado" ? p.dataRetirada < hoje : p.status === "aguardando" && new Date(prazoDe(p)) < new Date();
const GRUPO = {
  novos: p => p.status === "solicitado",
  pagamento: p => p.status === "aguardando" && !vencido(p),
  entregas: p => ["pago", "enviado"].includes(p.status),
  retiradas: p => p.status === "reservado" && !vencido(p),
  atr: vencido
};
const ABAS = [["novos", "Novos"], ["pagamento", "Pagamento"], ["entregas", "Entregas"], ["retiradas", "Retiradas"], ["atr", "Atrasados"]];
if (!GRUPO[aba]) aba = "novos";
const retiradoHoje = p => p.status === "retirado" && (p.dataRetirada === hoje || (p.atualizadoEm && paraIso(new Date(p.atualizadoEm)) === hoje));

const anima = (alvo, de) => { if (podeAnimar() && tela.ownerDocument.querySelector(alvo)) gsap.from(alvo, { ...de, clearProps: "all" }); };

let relogio;
function avisar(texto) {
  toast.textContent = texto;
  clearTimeout(relogio);
  relogio = setTimeout(() => toast.textContent = "", 3500);
}

/* ---------- tela ---------- */
function montar() {
  tela.innerHTML = `<div class="topo-p"><h1>Pedidos</h1>
      <span class="vaga" aria-hidden="true"></span>
      <div class="busca-c" role="search">
        <button type="button" data-a="lupa" aria-label="Pesquisar pedido" aria-expanded="false">${icone("M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM20 20l-4-4")}</button>
        <input id="q" type="search" placeholder="Nome ou código" aria-label="Buscar nome ou código">
        <button type="button" data-a="fechar-busca" data-fecha aria-label="Fechar pesquisa">${icone("M6 6l12 12M18 6L6 18")}</button>
      </div>
      <button type="button" class="ic" data-hist aria-label="Histórico">${icone("M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2")}</button>
      <button type="button" class="ic ic--cal" data-cal aria-label="Calendário do mês">${icone("M4 6h16v15H4zM4 10h16M8 3v4M16 3v4")}</button></div>
    <p class="hojed">${nome(hoje, { weekday: "long", day: "numeric", month: "long" })}</p>
    <div class="abas" id="abas">${ABAS.map(([k, t]) => `<button data-aba="${k}">${t} <b></b></button>`).join("")}</div>
    <div id="lista" aria-live="polite"></div>`;
}

/* a busca nasce da lupa e cobre o título, igual à tela de cupons */
function abrirBusca(abrir) {
  const caixa = tela.querySelector(".busca-c"), campo = caixa.querySelector("input"), lupa = caixa.querySelector('[data-a="lupa"]');
  caixa.classList.toggle("aberta", abrir);
  tela.classList.toggle("buscando", abrir);
  lupa.setAttribute("aria-expanded", abrir);
  if (abrir) campo.focus();
  else { campo.value = ""; desenharTela(); lupa.focus(); }
}

function item(p) {
  const fim = FIM.includes(p.status);
  return `<button class="item" data-ver="${esc(p.codigo)}"><span class="ini ${VENDIDO.includes(p.status) ? "v" : vencido(p) ? "r" : ""}" aria-hidden="true">${esc(p.cliente.nome.trim()[0] || "?")}</span>
    <span class="quem"><b>${esc(p.cliente.nome)}</b><small><span class="tag">${p.tipo === "entrega" ? "Entrega" : "Retirada"}</span> ${esc(p.codigo)}<br>${STATUS_ROTULOS[p.status]}${p.status === "reservado" ? ` · até ${curta(p.dataRetirada)}` : ""}</small></span>
    <strong>${brl(fim ? p.total : resta(p))}</strong></button>`;
}

const data = d => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const prazo = p => p.status === "reservado" ? `Retirar até ${curta(p.dataRetirada)}` : p.status === "aguardando" ? `Pagar até ${data(prazoDe(p))}` : `Pedido em ${data(p.criadoEm)}`;

/* cartão da lista: resumo do pedido e o botão do próximo passo */
function cartao(p) {
  const passo = !vencido(p) && PASSO[p.status];
  return `<article class="cartao"><button class="item" data-ver="${esc(p.codigo)}"><span class="ini ${vencido(p) ? "r" : ""}" aria-hidden="true">${esc(p.cliente.nome.trim()[0] || "?")}</span>
    <span class="quem"><b>${esc(p.cliente.nome)}</b><small><span class="tag">${p.tipo === "entrega" ? "Entrega" : "Retirada"}</span> ${esc(p.codigo)}<br>${itens(p)}<br>${prazo(p)}</small></span>
    <strong>${brl(resta(p))}</strong></button>
    ${passo && pode(passo[1]) ? `<button class="btn" data-passo="${esc(p.codigo)}">${certeza === "c" + p.codigo ? "Toque de novo" : passo[0]}</button>` : ""}</article>`;
}

function lista() {
  if (!pronto) return `<div class="sk" role="status" aria-label="Abrindo os pedidos">${'<i class="esqueleto" style="height:88px;border-radius:20px"></i>'.repeat(3)}</div>`;
  const l = todos(), q = limpa(tela.querySelector("#q").value.trim());
  if (q) return l.filter(p => limpa(`${p.cliente.nome} ${p.codigo}`).includes(q)).sort(ordem).map(item).join("") || '<p class="vazio">Nada encontrado. Tente só o primeiro nome.</p>';
  const grupo = l.filter(GRUPO[aba]).sort(ordem);
  const parte = (t, lista) => lista.length ? `<h2 class="dia">${t}</h2>${lista.map(cartao).join("")}` : "";
  let h = aba === "retiradas"
    ? [...new Set(grupo.map(p => p.dataRetirada))].map(d => parte(`${titulo(d)}${fechado(d) ? " · loja fechada" : ""}`, grupo.filter(p => p.dataRetirada === d))).join("")
    : aba === "entregas"
      ? parte("Para enviar", grupo.filter(p => p.status === "pago")) + parte("A caminho", grupo.filter(p => p.status === "enviado"))
      : grupo.map(cartao).join("");
  if (!h) h = `<div class="vazio-i" role="img" aria-label="Nada por aqui">${icone("M3 13l3-8h12l3 8v6H3zM3 13h5l1.5 2.5h5L16 13h5")}</div>`;
  if (aba === "atr" && grupo.length) h = "<p>Prazo vencido. Cancele para liberar o par.</p>" + h;
  if (aba === "retiradas") {
    const ok = l.filter(retiradoHoje), aberto = tela.querySelector("#lista details")?.open;
    if (ok.length) h += `<details${aberto ? " open" : ""}><summary>Retirados hoje (${ok.length})</summary>${ok.map(item).join("")}</details>`;
  }
  return h;
}

function desenharTela() {
  const l = todos();
  tela.querySelectorAll("[data-aba]").forEach(b => {
    const n = l.filter(GRUPO[b.dataset.aba]).length;
    b.querySelector("b").textContent = n || "";
    b.classList.toggle("atr", b.dataset.aba === "atr" && n > 0);
    b.setAttribute("aria-pressed", aba === b.dataset.aba);
  });
  tela.querySelector("#lista").innerHTML = lista();
  if (visto !== aba) {
    visto = aba;
    tela.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    anima("#lista .cartao, #lista h2", { y: 16, opacity: 0, duration: .4, stagger: .06, ease: "power3.out" });
  }
}

/* ---------- folhas ---------- */
function folhaPedido(p) {
  if (p.status === "reservado" && prazoAberto(p.codigo))
    return `<h2>Prazo e sinal</h2><p>${esc(p.cliente.nome)}, hoje até ${curta(p.dataRetirada)}</p>${formPrazo(p)}`;
  const entrega = p.tipo === "entrega", fim = FIM.includes(p.status), e = p.endereco || {}, passo = PASSO[p.status];
  const tel = String(p.cliente.telefone || "").replace(/\D/g, "");
  const data = d => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  const zap = dados() && tel ? `<a class="btn btn--contorno" target="_blank" rel="noopener" href="https://wa.me/${tel.length <= 11 ? "55" : ""}${tel}?text=${encodeURIComponent(`Olá! Sobre o seu pedido ${p.codigo} na Emilly Calçados.`)}">Chamar no WhatsApp</a>` : "";
  const botao = (a, t, c = "") => `<button class="btn ${c}" data-a="${a}">${certeza === a ? "Toque de novo" : t}</button>`;
  const fluxo = FLUXO[p.tipo], atual = fluxo.indexOf(p.status);
  return `<h2>${esc(p.cliente.nome)}</h2>
    <p>${esc(p.codigo)} · pedido em ${data(p.criadoEm)}${fim ? ` · encerrado em ${data(quando(p))}` : ""}</p>
    ${dados() ? `<p>${esc(p.cliente.telefone || p.cliente.email)}</p>` : ""}
    <p>${entrega ? `Entrega${dados() ? `: ${esc([e.rua || e.logradouro, e.numero, e.bairro, e.cidade].filter(Boolean).join(", "))}` : ""}` : `Retirar até ${curta(p.dataRetirada)}${p.dataAnterior ? ` · antes <s>${curta(p.dataAnterior)}</s>` : ""}`}</p>
    <p><b>${p.itens.map(i => `${esc(i.quantidade)}× ${esc(i.nome)}, ${i.cor ? `${esc(i.cor)}, ` : ""}nº&nbsp;${esc(i.tamanho)} · ${brl(i.preco)}`).join("<br>")}</b></p>
    ${p.cupom ? `<p>Cupom ${esc(p.cupom.codigo)}: −${brl(p.desconto)} (confira)</p>` : ""}
    <div class="valor">${STATUS_ROTULOS[p.status]}<b>${brl(fim ? p.total : resta(p))}</b>${!fim && !entrega ? `Total ${brl(p.total)} · sinal ${p.sinal ? brl(p.sinal) : "nenhum"}` : ""}</div>
    ${fim ? "" : `<ol class="pedido__fluxo">${fluxo.map((st, i) => `<li class="${i < atual ? "feito" : i === atual ? "atual" : ""}"><i></i><span>${STATUS_ROTULOS[st]}</span></li>`).join("")}</ol>`}
    ${vencido(p) ? "<p><b>Prazo vencido.</b> Cancele para liberar o par.</p>" : ""}
    ${p.rastreio ? `<p>Rastreio: ${esc(p.rastreio)}</p>` : ""}${p.canceladoPor ? `<p>Cancelado pela ${p.canceladoPor === "cliente" ? "cliente" : "loja"}.</p>` : ""}
    ${vista.erro ? `<p class="erro" role="alert">${esc(vista.erro)}</p>` : ""}
    ${passo && pode(passo[1]) ? `${p.status === "pago" ? `<input data-r value="${esc(rastreios[p.codigo] || "")}" placeholder="Código de rastreio (se tiver)" aria-label="Código de rastreio">` : ""}${p.status === "reservado" ? `<button class="btn" data-ret>${passo[0]}</button>` : botao("avancar", passo[0])}` : ""}
    ${p.status === "reservado" ? formPrazo(p) : ""}${zap}
    ${["solicitado", "aguardando", "reservado", "pago"].includes(p.status) && pode("pedidos.cancelar") ? botao("cancelar", p.status === "solicitado" ? "Recusar" : "Cancelar pedido", "btn--contorno") : ""}`;
}

function achados() {
  const l = todos().filter(p => FIM.includes(p.status) && (filtro === "todos" || VENDIDO.includes(p.status) === (filtro === "vendidos"))
    && limpa(`${p.codigo} ${p.cliente.nome}`).includes(limpa(busca.trim()))).sort((a, b) => quando(b).localeCompare(quando(a)));
  const mesDe = p => new Date(quando(p)).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return [...new Set(l.map(mesDe))].map(m => {
    const doMes = l.filter(p => mesDe(p) === m), ok = doMes.filter(p => VENDIDO.includes(p.status));
    return `<h2 class="dia">${m}</h2><p>${ok.length} concluído(s), ${brl(ok.reduce((t, p) => t + p.total, 0))}</p>${doMes.map(item).join("")}`;
  }).join("") || "<p>Nenhum pedido no histórico com esse filtro.</p>";
}

const folhaHistorico = () => `<h2 tabindex="-1" autofocus>Histórico</h2><input type="search" data-busca value="${esc(busca)}" placeholder="Buscar código ou nome" aria-label="Buscar no histórico">
  <div class="atalhos">${[["todos", "Todos"], ["vendidos", "Concluídos"], ["cancelados", "Cancelados"]].map(([c, n]) => `<button data-f="${c}" aria-pressed="${filtro === c}">${n}</button>`).join("")}</div>
  <div id="achados">${achados()}</div>${recentes.length >= limite ? '<button class="btn btn--contorno" data-mais>Ver pedidos mais antigos</button>' : ""}`;

const campos = (h, k) => `<div class="campo-h">${["abre", "fecha"].map((c, i) => `<label>${i ? "Fecha" : "Abre"}<input type="time" data-h="${k}" data-c="${c}" value="${h[c]}"></label>`).join("")}</div>`;
const reservasEm = d => retiradas().filter(p => p.dataRetirada === d && p.status === "reservado").length;

function folhaSemana() {
  return `<h2>Horário da semana</h2>${vista.erro ? `<p class="erro" role="alert">${esc(vista.erro)}</p>` : ""}${[1, 2, 3, 4, 5, 6, 7].map(k => {
    const h = horarioDaSemana(k);
    return `<div class="caixa"><b>${["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"][k - 1]}${h ? "" : " · fechada"}</b>${h ? campos(h, k) : ""}<button class="btn btn--contorno" data-s="${k}">${certeza === "s" + k ? "Toque de novo para fechar" : h ? "Fechar" : "Abrir"}</button></div>`;
  }).join("")}<button class="btn" data-volta>Voltar ao calendário</button>`;
}

function folhaReceber(p) {
  return `<h2>Receber ${brl(resta(p))}</h2><p>${esc(p.cliente.nome)}<br>${itens(p)}</p>
    ${vista.erro ? `<p class="erro" role="alert">${esc(vista.erro)}</p>` : ""}
    <button class="btn" data-sim>Recebi, ela levou o par</button>
    <button class="btn btn--contorno" data-volta>Voltar</button>`;
}

function folhaCalendario() {
  const h = deIso(hoje), m = new Date(h.getFullYear(), h.getMonth() + mes, 1), tot = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const l = retiradas();
  let g = [..."DSTQQSS"].map(x => `<small aria-hidden="true">${x}</small>`).join("") + "<span></span>".repeat(m.getDay());
  for (let i = 1; i <= tot; i++) {
    const d = paraIso(new Date(m.getFullYear(), m.getMonth(), i)), doDia = l.filter(p => p.dataRetirada === d);
    const especial = horarioEspecial(d);
    const falta = doDia.some(p => p.status === "reservado"), ok = doDia.some(p => p.status === "retirado");
    g += `<button data-d="${d}" aria-pressed="${d === sel}" class="${fechado(d) ? "fec" : ""} ${d < hoje ? "pas" : ""} ${d === hoje ? "hj" : ""} ${especial ? "dif" : ""}" aria-label="${titulo(d)}, ${doDia.length} retiradas${fechado(d) ? ", fechado" : ""}">${i}<span class="pts">${falta ? `<u class="${d < hoje ? "r" : ""}"></u>` : ""}${ok ? '<u class="v"></u>' : ""}</span></button>`;
  }
  const doDia = l.filter(p => p.dataRetirada === sel), pendentes = doDia.some(p => p.status === "reservado");
  return `<div class="mes"><button data-mes="-1" aria-label="Mês anterior">‹</button><h2>${m.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</h2><button data-mes="1" aria-label="Próximo mês">›</button></div>
    <div class="grade">${g}</div>
    <div class="leg"><span><u></u>A retirar</span><span><u class="r"></u>Atrasada</span><span><u class="v"></u>Retirada</span><span><s>12</s> Fechado</span></div>
    <div><h2 class="dia">${titulo(sel)}</h2>${doDia.map(item).join("") || "<p>Nenhuma retirada.</p>"}</div>
    ${fechados.includes(sel) && pendentes ? "<p><b>Atenção:</b> avise quem já reservou para este dia.</p>" : ""}
    <p><b>${fechado(sel) ? "Loja fechada" : `Loja aberta ${textoHorario(horarioDoDia(sel))}`}</b></p>
    ${gerente() ? `<button class="btn btn--contorno" data-ajuste aria-expanded="${ajuste}">${ajuste ? "Recolher ajustes" : "Ajustar horário ou fechar o dia"}</button>${ajuste ? ajustes() : ""}` : ""}`;
}

/* parte que se abre no calendário: horário do dia, fechar ou abrir, domingos e semana */
function ajustes() {
  const domingo = deIso(sel).getDay() === 0, esteDia = domingo ? "este domingo" : "este dia";
  return `${sel >= hoje ? `<div class="caixa"><b>${titulo(sel)}</b>${vista.erro ? `<p class="erro" role="alert">${esc(vista.erro)}</p>` : ""}
      ${fechado(sel) ? "" : campos(horarioDoDia(sel), "d")}<button class="btn btn--contorno" data-fechar>${fechado(sel) ? `Abrir ${esteDia}` : `Fechar ${esteDia}`}</button></div>` : ""}
    ${domingo && !horarioDaSemana(7) ? '<button class="btn btn--contorno" data-s="7">Abrir todos os domingos</button>' : ""}
    <button class="btn" data-sem>Horário da semana</button>`;
}

function folhaFechar() {
  const reabrir = fechado(sel), n = reservasEm(sel);
  return `<h2>${reabrir ? "Abrir" : "Fechar"} ${titulo(sel)}?</h2>
    ${!reabrir && n ? `<p>${n > 1 ? `${n} reservas precisam ser avisadas.` : "1 reserva precisa ser avisada."}</p>` : ""}
    ${vista.erro ? `<p class="erro" role="alert">${esc(vista.erro)}</p>` : ""}
    <button class="btn" data-muda>${reabrir ? "Abrir o dia" : "Fechar o dia"}</button>
    <button class="btn btn--contorno" data-volta>Voltar</button>`;
}

function desenharFolha() {
  if (!vista) return;
  /* quem está digitando não pode perder o teclado quando o banco atualiza */
  if (folha.contains(document.activeElement) && document.activeElement.matches("input")) return;
  let corpo;
  if (vista.tipo === "cal") corpo = folhaCalendario();
    else if (vista.tipo === "semana") corpo = folhaSemana();
  else if (vista.tipo === "hist") corpo = folhaHistorico();
  else if (vista.tipo === "fechar") corpo = folhaFechar();
  else {
    const p = achar(vista.codigo);
    if (!p) return fechar();
    corpo = vista.tipo === "receber" && p.status === "reservado" ? folhaReceber(p) : folhaPedido(p);
  }
  const y = folha.scrollTop;
  folha.innerHTML = `<div class="folha">${corpo}<button class="fechar" data-x>Fechar</button></div>`;
  folha.scrollTop = y;
}

function abrir(nova) {
  vista = nova;
  certeza = "";
  document.activeElement?.blur();
  desenharFolha();
  if (vista && !folha.open) folha.showModal();
}

function fechar() {
  vista = null;
  fecharPrazo();
  if (folha.open) folha.close();
}

const desenhar = () => { desenharTela(); desenharFolha(); };

function festa() {
  const f = document.createElement("div");
  f.className = "festa";
  f.setAttribute("role", "status");
  f.innerHTML = icone(CERTO) + "Retirado e pago";
  document.body.append(f);
  if (podeAnimar()) {
    gsap.from(f, { scale: .7, opacity: 0, duration: .3, ease: "back.out(2)" });
    gsap.fromTo(f.querySelector("path"), { strokeDasharray: 24, strokeDashoffset: 24 }, { strokeDashoffset: 0, duration: .35, delay: .2 });
  }
  setTimeout(() => f.remove(), 1300);
}

async function salvarAgenda(mudanca, oque) {
  const { db, F } = fb, lote = F.writeBatch(db);
  lote.set(F.doc(db, "loja", "calendario"), mudanca, { merge: true });
  lote.set(F.doc(F.collection(db, "auditoria")), { quem: eu.email, area: "pedidos", oque, quando: F.serverTimestamp() });
  await lote.commit();
}

function mudarDia() {
  const { F } = fb, abrir = fechado(sel);
  const mudanca = { dias: abrir ? F.arrayRemove(sel) : F.arrayUnion(sel) };
  if (abrir && !horarioDoDia(sel)) mudanca.datas = { [sel]: { abre: "09:00", fecha: "13:00" } };
  return salvarAgenda(mudanca, `${abrir ? "abriu" : "fechou"} o dia ${sel}`);
}

/* ---------- toques ---------- */
const falhou = e => { console.error(e); return e.code ? "Não consegui. Confira a internet e as regras do Firestore." : e.message; };
let ouvirPeriodo = () => {}, ouvirRecentes = () => {};

tela.addEventListener("input", ev => { if (ev.target.id === "q") desenharTela(); });
tela.addEventListener("keydown", ev => { if (ev.target.id === "q" && ev.key === "Escape") abrirBusca(false); });
tela.addEventListener("click", ev => {
  const b = ev.target.closest("button");
  if (!b) return;
  if (b.dataset.a === "lupa") abrirBusca(true);
  else if (b.dataset.a === "fechar-busca") abrirBusca(false);
  else if (b.dataset.aba) { aba = b.dataset.aba; tela.querySelector("#q").value = ""; desenharTela(); }
  else if (b.dataset.passo) proximo(b);
  else if (b.dataset.ver) abrir({ tipo: "ver", codigo: b.dataset.ver });
  else if ("hist" in b.dataset) { busca = ""; filtro = "todos"; abrir({ tipo: "hist" }); }
  else if ("cal" in b.dataset) { mes = mesVisto = 0; sel = hoje; ajuste = false; abrir({ tipo: "cal" }); }
});

/* próximo passo direto do cartão: enviar e retirar abrem a folha; o resto pede um segundo toque */
async function proximo(b) {
  const codigo = b.dataset.passo, de = achar(codigo).status;
  if (de === "pago") return abrir({ tipo: "ver", codigo });
  if (de === "reservado") return abrir({ tipo: "receber", codigo });
  if (certeza !== "c" + codigo) { certeza = "c" + codigo; return desenharTela(); }
  certeza = "";
  b.disabled = true;
  try { await mudar(fb, eu, codigo, "avancar", de); avisar("Pedido atualizado."); }
  catch (e) { avisar(falhou(e)); }
  desenharTela();
}

folha.addEventListener("input", ev => {
  if (ev.target.matches("[data-busca]")) { busca = ev.target.value; folha.querySelector("#achados").innerHTML = achados(); }
  else if (ev.target.matches("[data-r]")) rastreios[vista.codigo] = ev.target.value;
  else campoReserva(ev);
});
folha.addEventListener("change", async ev => {
  const { h: k, c } = ev.target.dataset;
  if (!k) return;
  const dia = k === "d", h = { ...(dia ? horarioDoDia(sel) : horarioDaSemana(k)), [c]: ev.target.value };
  ev.target.blur();
  if (!h.abre || !h.fecha || h.abre >= h.fecha) { vista.erro = "O horário de abrir precisa ser antes do de fechar."; return desenharFolha(); }
  vista.erro = "";
  try { await salvarAgenda(dia ? { datas: { [sel]: h } } : { semana: { [k]: h } }, `mudou o horário ${dia ? `do dia ${sel}` : "da semana"}`); avisar("Horário salvo."); }
  catch (e) { vista.erro = falhou(e); }
  desenharFolha();
});
folha.addEventListener("close", () => { vista = null; fecharPrazo(); });
folha.addEventListener("click", async ev => {
  if (ev.target === folha) return fechar();                 // toque fora da folha
  const b = ev.target.closest("button");
  if (!b) return;
  document.activeElement?.matches("input") && document.activeElement.blur();
  if (await cliqueReserva(ev, todos())) return;
  const d = b.dataset;
  if ("x" in d) fechar();
  else if (d.ver) abrir({ tipo: "ver", codigo: d.ver });
  else if ("ret" in d) abrir({ tipo: "receber", codigo: vista.codigo });
  else if (d.f) {
    filtro = d.f;
    /* troca só a lista, para a transição do botão aparecer */
    folha.querySelectorAll("[data-f]").forEach(x => x.setAttribute("aria-pressed", x.dataset.f === filtro));
    folha.querySelector("#achados").innerHTML = achados();
    anima("#achados", { y: 12, opacity: 0, duration: .3, ease: "power3.out" });
  }
  else if ("mais" in d) { b.disabled = true; b.classList.add("esqueleto"); limite += 50; ouvirRecentes(); }
  else if ("ajuste" in d) { ajuste = !ajuste; desenharFolha(); if (ajuste) folha.querySelector("[data-sem]").scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  else if ("sem" in d) abrir({ tipo: "semana" });
  else if (d.s) {
    const h = horarioDaSemana(d.s);
    if (h && certeza !== "s" + d.s) { certeza = "s" + d.s; return desenharFolha(); }
    certeza = "";
    try { await salvarAgenda({ semana: { [d.s]: h ? null : { abre: "09:00", fecha: "18:00" } } }, `${h ? "fechou" : "abriu"} um dia da semana (${d.s})`); }
    catch (e) { vista.erro = falhou(e); }
    desenharFolha();
  }
  else if (d.a) {
    const codigo = vista.codigo, de = achar(codigo).status;
    if ((d.a === "cancelar" || de === "aguardando") && certeza !== d.a) { certeza = d.a; return desenharFolha(); }
    b.disabled = true;
    try { await mudar(fb, eu, codigo, d.a, de, rastreios[codigo] || ""); fechar(); avisar("Pedido atualizado."); }
    catch (e) { const erro = falhou(e); if (vista) { certeza = ""; vista.erro = erro; desenharFolha(); } else avisar(erro); }
  }
  else if ("volta" in d) abrir(vista.tipo !== "receber" ? { tipo: "cal" } : { tipo: "ver", codigo: vista.codigo });
  else if (d.d) { sel = d.d; desenharFolha(); }
  else if (d.mes) {
    mes += Number(d.mes);
    const h = deIso(hoje), primeiro = paraIso(new Date(h.getFullYear(), h.getMonth() + mes, 1));
    sel = mes ? primeiro : hoje;
    ouvirPeriodo(primeiro);
    desenharFolha();
    anima("#folha .grade", { x: mes < mesVisto ? -32 : 32, opacity: 0, duration: .35, ease: "power3.out" });
    mesVisto = mes;
  }
  else if ("fechar" in d) abrir({ tipo: "fechar" });
  else if ("sim" in d) {
    const codigo = vista.codigo;
    b.disabled = true;
    try { await mudar(fb, eu, codigo, "avancar", "reservado"); fechar(); festa(); }
    catch (e) { const erro = falhou(e); if (vista) { vista.erro = erro; desenharFolha(); } else avisar(erro); }
  }
  else if ("muda" in d) {
    b.disabled = true;
    try { await mudarDia(); abrir({ tipo: "cal" }); }
    catch (e) { const erro = falhou(e); if (vista) { vista.erro = erro; desenharFolha(); } else avisar(erro); }
  }
});

(async () => {
  eu = await minhaFicha();
  if (eu.estado !== "ok") return location.replace("painel.html");
  if (!pode("pedidos.ver")) return tela.innerHTML = '<h1>Sem permissão</h1><a class="btn" href="painel.html">Voltar</a>';
  fb = await import("./firebase.js");
  const { db, F } = fb, pedidos = F.collection(db, "pedidos");
  const falha = e => { console.error(e); fechar(); tela.innerHTML = "<h1>Ops</h1><p>Não consegui abrir os pedidos. Confira as regras do Firestore.</p>"; };
  const ler = r => r.docs.map(d => d.data());
  montar();
  iniciarReserva({ fb, eu, redesenhar: desenhar, avisar: t => { fechar(); avisar(t); } });
  F.onSnapshot(F.query(pedidos, F.where("status", "in", ["solicitado", "aguardando", "reservado", "pago", "enviado"])), { includeMetadataChanges: true }, r => { if (r.metadata.fromCache && r.empty) return; ativos = ler(r); pronto = true; desenhar(); }, falha);
  let pararRecentes;
  ouvirRecentes = () => {
    pararRecentes?.();
    pararRecentes = F.onSnapshot(F.query(pedidos, F.orderBy("criadoEm", "desc"), F.limit(limite)), r => { recentes = ler(r); desenhar(); }, falha);
  };
  ouvirRecentes();
  /* começa no 1º dia do mês; voltar meses no calendário amplia a busca */
  let desde, parar;
  ouvirPeriodo = inicio => {
    if (desde && inicio >= desde) return;
    desde = inicio; parar?.();
    parar = F.onSnapshot(F.query(pedidos, F.where("dataRetirada", ">=", desde)), r => { doPeriodo = ler(r); desenhar(); }, falha);
  };
  ouvirPeriodo(hoje.slice(0, 8) + "01");
  F.onSnapshot(F.doc(db, "loja", "calendario"), d => { aplicarAgenda(d.data()); fechados = d.data()?.dias || []; desenhar(); }, falha);
})();
