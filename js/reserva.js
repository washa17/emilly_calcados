/* Resumo da reserva (loja e cliente) e o formulário de prazo e sinal (só gerência). */
import { paraIso, deIso, horarioDoDia, aplicarAgenda } from "./retirada.js";
import { esc } from "./format.js";

const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const curta = iso => deIso(iso).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
const somar = (iso, n) => { const d = deIso(iso); d.setDate(d.getDate() + n); return paraIso(d); };
const hojeIso = () => paraIso(new Date());

export function resumoReserva(p) {
  const n = Math.round((deIso(p.dataRetirada) - deIso(hojeIso())) / 864e5);
  const falta = n < 0 ? "Atrasada" : n === 0 ? "Vence hoje" : n === 1 ? "Vence amanhã" : `Faltam ${n} dias`;
  return `<div class="resumo${n <= 0 ? " resumo--urgente" : ""}">
    <div class="resumo__data"><span>Retirar até</span><b>${curta(p.dataRetirada)}</b><span>${falta}${p.dataAnterior ? ` · antes <s>${curta(p.dataAnterior)}</s>` : ""}</span></div>
    <dl><div><dt>Total</dt><dd>${brl(p.total)}</dd></div><div><dt>Sinal pago</dt><dd>${p.sinal ? brl(p.sinal) : "Nenhum"}</dd></div>
    <div class="resumo__falta"><dt>Falta pagar</dt><dd>${brl(p.total - (p.sinal || 0))}</dd></div></dl></div>`;
}

let ext = null, fechados = [], fb, eu, redesenhar, avisar;

export function iniciarReserva(opcoes) {
  ({ fb, eu, redesenhar, avisar } = opcoes);
  const { db, F } = fb;
  F.onSnapshot(F.doc(db, "loja", "calendario"), d => { aplicarAgenda(d.data()); fechados = d.data()?.dias || []; redesenhar(); }, e => console.error(e));
}

const aberto = iso => horarioDoDia(iso) && !fechados.includes(iso);

export function formPrazo(p) {
  if (!eu || eu.papel === "funcionaria") return "";
  const c = esc(p.codigo);
  if (ext?.codigo !== p.codigo) return `<button class="btn btn--contorno" data-prazo="${c}">Estender prazo ou lançar sinal</button>`;
  const base = p.dataRetirada > hojeIso() ? p.dataRetirada : hojeIso();
  const atalhos = [...new Set([3, 7, 14].map(n => { let d = somar(base, n); for (let i = 0; i < 14 && !aberto(d); i++) d = somar(d, 1); return d; }))];
  const mudou = ext.data !== p.dataRetirada;
  return `<div class="prazo"><p><b>Nova data</b></p>
    <div class="atalhos">${[p.dataRetirada, ...atalhos].map((d, i) => `<button data-dia="${d}" aria-pressed="${ext.data === d}">${i ? curta(d) : "Manter"}</button>`).join("")}</div>
    <label>Ou escolha outro dia<input type="date" data-campo="data" min="${somar(base, 1)}" value="${esc(ext.data)}"></label>
    <label>Sinal total já recebido (R$)<input type="number" inputmode="decimal" min="0" step="0.01" data-campo="sinal" value="${esc(ext.sinal)}" placeholder="0,00"></label>
    ${ext.erro ? `<p role="alert"><b>${esc(ext.erro)}</b></p>` : ""}
    <button class="btn" data-salvar="${c}">${ext.certo ? `Confirmar: ${mudou ? `até ${curta(ext.data)}, ` : ""}sinal ${brl(Number(ext.sinal || 0))}` : "Salvar"}</button>
    <button class="btn btn--contorno" data-prazo="">Voltar sem salvar</button></div>`;
}

export const prazoAberto = codigo => ext?.codigo === codigo;
export const fecharPrazo = () => { ext = null; };

/* digitar não redesenha (o teclado fecharia) */
export function campoReserva(ev) {
  const c = ev.target.dataset.campo;
  if (!c || !ext) return;
  ext[c] = ev.target.value; ext.certo = false; ext.erro = "";
  const b = ev.target.closest(".prazo").querySelector("[data-salvar]");
  b.textContent = "Salvar";
}

async function salvar(codigo, data, sinal) {
  const { db, F } = fb;
  await F.runTransaction(db, async t => {
    const ref = F.doc(db, "pedidos", codigo), p = (await t.get(ref)).data();
    if (p.status !== "reservado") throw new Error("Essa reserva já mudou.");
    const mudouData = data !== p.dataRetirada;
    if (mudouData && (!data || data < p.dataRetirada || data <= hojeIso())) throw new Error("Escolha uma data depois da atual.");
    if (mudouData && !aberto(data)) throw new Error("A loja não abre nesse dia.");
    if (!(sinal >= 0 && sinal < p.total)) throw new Error("O sinal precisa ser menor que o total.");
    if (!mudouData && sinal === (p.sinal || 0)) throw new Error("Nada mudou.");
    t.update(ref, { dataRetirada: data, sinal, atualizadoEm: new Date().toISOString(), ...(mudouData ? { dataAnterior: p.dataRetirada } : {}) });
    t.set(F.doc(F.collection(db, "auditoria")), { quem: eu.email, area: "pedidos", oque: `reserva ${codigo}: até ${data}, sinal ${brl(sinal)}`, quando: F.serverTimestamp() });
  });
}

/* devolve true quando o toque era daqui */
export async function cliqueReserva(ev, pedidos) {
  const b = ev.target.closest("[data-prazo], [data-dia], [data-salvar]");
  if (!b) return false;
  if ("prazo" in b.dataset) {
    const p = pedidos.find(x => x.codigo === b.dataset.prazo);
    ext = p ? { codigo: p.codigo, data: p.dataRetirada, sinal: p.sinal || "" } : null;
  } else if (b.dataset.dia) Object.assign(ext, { data: b.dataset.dia, certo: false, erro: "" });
  else if (!ext.certo) ext.certo = true;
  else {
    b.disabled = true;
    try { await salvar(ext.codigo, ext.data, Number(ext.sinal || 0)); ext = null; avisar("Reserva atualizada."); }
    catch (e) { console.error(e); ext.certo = false; ext.erro = e.code ? "Não consegui salvar. Confira a internet e as regras." : e.message; }
  }
  redesenhar();
  return true;
}
