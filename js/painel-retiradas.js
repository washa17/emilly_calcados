/* Tela: Retiradas (painel-retiradas.html) */
import { minhaFicha } from "./equipe.js";
import { mudar } from "./pedido-mudar.js";
import { paraIso, deIso, horarioDoDia } from "./retirada.js";
import { formPrazo, prazoAberto, fecharPrazo, iniciarReserva, campoReserva, cliqueReserva } from "./reserva.js";
import { podeAnimar } from "./movimento.js";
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

let eu, fb, fechados = [], reservados = [], doPeriodo = [];
let aba = "hoje", visto, valor = 0;
let vista = null;              // o que a folha mostra: { tipo: "ver" | "receber" | "cal" | "fechar", codigo, erro }
let mes = 0, sel = hoje, mesVisto = 0;

const pode = p => eu.papel !== "funcionaria" || eu.permissoes?.includes(p);
const gerente = () => eu.papel !== "funcionaria";
const todos = () => [...new Map([...doPeriodo, ...reservados].map(p => [p.codigo, p])).values()]
  .filter(p => p.tipo === "retirada" && ["reservado", "retirado"].includes(p.status));
const achar = codigo => todos().find(p => p.codigo === codigo);
const fechado = d => !horarioDoDia(d) || fechados.includes(d);
const resta = p => p.total - (p.sinal || 0);
const itens = p => p.itens.map(i => `${esc(i.quantidade)}× ${esc(i.nome)}, ${i.cor ? `${esc(i.cor)}, ` : ""}nº&nbsp;${esc(i.tamanho)}`).join("<br>");
const porData = (a, b) => a.dataRetirada.localeCompare(b.dataRetirada);
const GRUPO = {
  hoje: p => p.status === "reservado" && p.dataRetirada === hoje,
  prox: p => p.status === "reservado" && p.dataRetirada > hoje,
  atr: p => p.status === "reservado" && p.dataRetirada < hoje
};
/* retirados que interessam hoje: eram para hoje ou foram entregues hoje */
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
  tela.innerHTML = `<div class="cab"><div><h1>Retiradas</h1><p class="hojed">${nome(hoje, { weekday: "long", day: "numeric", month: "long" })}</p></div>
    <button data-cal aria-label="Abrir calendário do mês"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></button></div>
    <section class="resumo-dia"><small>A receber hoje</small><b id="tot">${brl(0)}</b><small id="qtd"></small></section>
    <input class="busca" id="q" type="search" placeholder="Buscar nome ou código" aria-label="Buscar nome ou código">
    <div class="abas" id="abas"><i></i>${[["hoje", "Hoje"], ["prox", "Próximas"], ["atr", "Atrasadas"]].map(([k, t]) => `<button data-aba="${k}">${t} <b></b></button>`).join("")}</div>
    <div id="lista" aria-live="polite"></div>
    <a class="btn btn--contorno" href="painel-pedidos.html">Voltar para Pedidos</a>`;
}

function item(p) {
  const ok = p.status === "retirado";
  return `<button class="item" data-ver="${esc(p.codigo)}"><span class="ini ${ok ? "v" : p.dataRetirada < hoje ? "r" : ""}" aria-hidden="true">${esc(p.cliente.nome.trim()[0] || "?")}</span>
    <span class="quem"><b>${esc(p.cliente.nome)}</b><small>${esc(p.codigo)}<br>${itens(p)}</small></span>
    <strong>${ok ? "✓ Retirado" : `${brl(resta(p))}<em>a receber</em>`}</strong></button>`;
}

function lista() {
  const l = todos(), q = limpa(tela.querySelector("#q").value.trim());
  if (q) return l.filter(p => limpa(`${p.cliente.nome} ${p.codigo}`).includes(q)).sort(porData).map(item).join("")
    || '<p class="vazio">Nada encontrado. Tente só o primeiro nome.</p>';
  const grupo = l.filter(GRUPO[aba]).sort(porData);
  let h = aba === "prox"
    ? [...new Set(grupo.map(p => p.dataRetirada))].map(d => `<h2 class="dia">${titulo(d)}${fechado(d) ? " · loja fechada" : ""}</h2>${grupo.filter(p => p.dataRetirada === d).map(item).join("")}`).join("")
    : grupo.map(item).join("");
  if (!h) h = `<p class="vazio">${aba === "atr" ? "Nenhuma atrasada." : "Nada para retirar aqui."}</p>`;
  if (aba === "atr" && grupo.length) h = "<p>Passaram da data. Cancele em Pedidos para liberar o par.</p>" + h;
  if (aba === "hoje") {
    if (fechado(hoje)) h = `<p><b>Loja fechada hoje.</b>${grupo.length ? " Avise quem reservou para este dia." : ""}</p>` + h;
    const ok = l.filter(retiradoHoje);
    const aberto = tela.querySelector("#lista details")?.open;
    if (ok.length) h += `<details${aberto ? " open" : ""}><summary>Já retirados (${ok.length})</summary>${ok.map(item).join("")}</details>`;
  }
  return h;
}

function desenharTela() {
  const l = todos();
  tela.querySelectorAll("[data-aba]").forEach(b => {
    const n = l.filter(GRUPO[b.dataset.aba]).length;
    b.querySelector("b").textContent = n;
    b.classList.toggle("atr", b.dataset.aba === "atr" && n > 0);
    b.setAttribute("aria-pressed", aba === b.dataset.aba);
  });
  tela.querySelector("#abas").style.setProperty("--g", ["hoje", "prox", "atr"].indexOf(aba));

  const doDia = l.filter(GRUPO.hoje), total = doDia.reduce((s, p) => s + resta(p), 0);
  tela.querySelector("#qtd").textContent = doDia.length ? `${doDia.length} ${doDia.length > 1 ? "clientes esperadas" : "cliente esperada"}`
    : l.some(retiradoHoje) ? "Tudo retirado por hoje" : "Nenhuma retirada marcada para hoje";
  const el = tela.querySelector("#tot");
  if (total !== valor && podeAnimar()) {
    const o = { v: valor };
    gsap.to(o, { v: total, duration: .6, ease: "power2.out", overwrite: true, onUpdate: () => el.textContent = brl(o.v) });
  } else if (total !== valor || !podeAnimar()) el.textContent = brl(total);
  valor = total;

  tela.querySelector("#lista").innerHTML = lista();
  if (visto !== aba) { visto = aba; anima("#lista .item, #lista h2", { y: 16, opacity: 0, duration: .4, stagger: .06, ease: "power3.out" }); }
}

/* ---------- folhas ---------- */
function folhaPedido(p) {
  if (p.status === "reservado" && prazoAberto(p.codigo))
    return `<h2>Prazo e sinal</h2><p>${esc(p.cliente.nome)}, hoje até ${curta(p.dataRetirada)}</p>${formPrazo(p)}`;
  const ok = p.status === "retirado", tel = String(p.cliente.telefone || "").replace(/\D/g, "");
  const contato = pode("pedidos.dados-cliente") ? p.cliente.telefone || p.cliente.email : "";
  const zap = pode("pedidos.dados-cliente") && tel
    ? `<a class="btn btn--contorno" target="_blank" rel="noopener" href="https://wa.me/${tel.length <= 11 ? "55" : ""}${tel}?text=${encodeURIComponent(`Olá! Sobre a sua reserva ${p.codigo} na Emilly Calçados.`)}">${icone("M21 12a8 8 0 0 1-12 7l-5 1 1-5a8 8 0 1 1 16-3z")}Chamar no WhatsApp</a>` : "";
  return `<h2>${esc(p.cliente.nome)}</h2>
    <p>${esc(p.codigo)} · retirar até ${curta(p.dataRetirada)}${p.dataAnterior ? ` · antes <s>${curta(p.dataAnterior)}</s>` : ""}</p>
    ${contato ? `<p>${esc(contato)}</p>` : ""}
    <p><b>${itens(p)}</b></p>
    ${ok ? "<p>✓ Retirado e pago.</p>" : `<div class="valor">Falta pagar<b>${brl(resta(p))}</b>Total ${brl(p.total)} · sinal ${p.sinal ? brl(p.sinal) : "nenhum"}</div>`}
    ${!ok && pode("pedidos.retirar") ? `<button class="btn" data-ret>${icone(CERTO)}Cliente retirou</button>` : ""}
    ${zap}${ok ? "" : formPrazo(p)}`;
}

function folhaReceber(p) {
  return `<h2>Receber ${brl(resta(p))}</h2><p>${esc(p.cliente.nome)}<br>${itens(p)}</p>
    ${vista.erro ? `<p class="erro" role="alert">${esc(vista.erro)}</p>` : ""}
    <button class="btn" data-sim>Recebi, ela levou o par</button>
    <button class="btn btn--contorno" data-volta>Voltar</button>`;
}

function folhaCalendario() {
  const h = deIso(hoje), m = new Date(h.getFullYear(), h.getMonth() + mes, 1), tot = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const l = todos();
  let g = [..."DSTQQSS"].map(x => `<small aria-hidden="true">${x}</small>`).join("") + "<span></span>".repeat(m.getDay());
  for (let i = 1; i <= tot; i++) {
    const d = paraIso(new Date(m.getFullYear(), m.getMonth(), i)), doDia = l.filter(p => p.dataRetirada === d);
    const falta = doDia.some(p => p.status === "reservado"), ok = doDia.some(p => p.status === "retirado");
    g += `<button data-d="${d}" aria-pressed="${d === sel}" class="${fechado(d) ? "fec" : ""} ${d === hoje ? "hj" : ""}" aria-label="${titulo(d)}, ${doDia.length} retiradas${fechado(d) ? ", fechado" : ""}">${i}<span class="pts">${falta ? `<u class="${d < hoje ? "r" : ""}"></u>` : ""}${ok ? '<u class="v"></u>' : ""}</span></button>`;
  }
  const doDia = l.filter(p => p.dataRetirada === sel), pendentes = doDia.some(p => p.status === "reservado");
  return `<div class="mes"><button data-mes="-1" aria-label="Mês anterior">‹</button><h2>${m.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</h2><button data-mes="1" aria-label="Próximo mês">›</button></div>
    <div class="grade">${g}</div>
    <div class="leg"><span><u></u>A retirar</span><span><u class="r"></u>Atrasada</span><span><u class="v"></u>Retirada</span><span><s>12</s> Fechado</span></div>
    <div><h2 class="dia">${titulo(sel)}</h2>${doDia.map(item).join("") || "<p>Nenhuma retirada.</p>"}</div>
    ${fechados.includes(sel) && pendentes ? "<p><b>Atenção:</b> avise quem já reservou para este dia.</p>" : ""}
    ${!horarioDoDia(sel) ? "<p>A loja não abre nesse dia da semana.</p>" : gerente() && sel >= hoje ? `<button class="btn btn--contorno" data-fechar>${fechados.includes(sel) ? "Reabrir este dia" : "Fechar este dia (feriado)"}</button>` : ""}`;
}

function folhaFechar() {
  const reabrir = fechados.includes(sel), n = todos().filter(p => p.dataRetirada === sel && p.status === "reservado").length;
  return `<h2>${reabrir ? "Reabrir" : "Fechar"} ${titulo(sel)}?</h2>
    ${!reabrir && n ? `<p>${n > 1 ? `${n} reservas precisam ser avisadas.` : "1 reserva precisa ser avisada."}</p>` : ""}
    ${vista.erro ? `<p class="erro" role="alert">${esc(vista.erro)}</p>` : ""}
    <button class="btn" data-muda>${reabrir ? "Reabrir o dia" : "Fechar o dia"}</button>
    <button class="btn btn--contorno" data-volta>Voltar</button>`;
}

function desenharFolha() {
  if (!vista) return;
  /* quem está digitando não pode perder o teclado quando o banco atualiza */
  if (folha.contains(document.activeElement) && document.activeElement.matches("input")) return;
  let corpo;
  if (vista.tipo === "cal") corpo = folhaCalendario();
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

async function mudarDia() {
  const { db, F } = fb, reabrir = fechados.includes(sel), lote = F.writeBatch(db);
  lote.set(F.doc(db, "loja", "calendario"), { dias: reabrir ? F.arrayRemove(sel) : F.arrayUnion(sel) }, { merge: true });
  lote.set(F.doc(F.collection(db, "auditoria")), { quem: eu.email, area: "pedidos", oque: `${reabrir ? "reabriu" : "fechou"} o dia ${sel}`, quando: F.serverTimestamp() });
  await lote.commit();
}

/* ---------- toques ---------- */
const falhou = e => { console.error(e); return e.code ? "Não consegui. Confira a internet e as regras do Firestore." : e.message; };
let ouvirPeriodo = () => {};

tela.addEventListener("input", ev => { if (ev.target.id === "q") desenharTela(); });
tela.addEventListener("click", ev => {
  const b = ev.target.closest("button");
  if (!b) return;
  if (b.dataset.aba) { aba = b.dataset.aba; tela.querySelector("#q").value = ""; desenharTela(); }
  else if (b.dataset.ver) abrir({ tipo: "ver", codigo: b.dataset.ver });
  else if ("cal" in b.dataset) { mes = mesVisto = 0; sel = hoje; abrir({ tipo: "cal" }); }
});

folha.addEventListener("input", campoReserva);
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
  else if ("volta" in d) abrir(vista.tipo === "fechar" ? { tipo: "cal" } : { tipo: "ver", codigo: vista.codigo });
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
  const falha = e => { console.error(e); fechar(); tela.innerHTML = "<h1>Ops</h1><p>Não consegui abrir as retiradas. Confira as regras do Firestore.</p>"; };
  const ler = r => r.docs.map(d => d.data());
  montar();
  iniciarReserva({ fb, eu, redesenhar: desenhar, avisar: t => { fechar(); avisar(t); } });
  F.onSnapshot(F.query(pedidos, F.where("status", "==", "reservado")), r => { reservados = ler(r); desenhar(); }, falha);
  /* começa no 1º dia do mês; voltar meses no calendário amplia a busca */
  let desde, parar;
  ouvirPeriodo = inicio => {
    if (desde && inicio >= desde) return;
    desde = inicio; parar?.();
    parar = F.onSnapshot(F.query(pedidos, F.where("dataRetirada", ">=", desde)), r => { doPeriodo = ler(r); desenhar(); }, falha);
  };
  ouvirPeriodo(hoje.slice(0, 8) + "01");
  F.onSnapshot(F.doc(db, "loja", "calendario"), d => { fechados = d.data()?.dias || []; desenhar(); }, falha);
})();
