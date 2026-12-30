/* Emilly Calçados · pontos.js
   Pontos do "Passos". Cada PAR comprado rende pontos; ao juntar o bastante nasce
   um cupom e esses pontos saem do saldo (120 vira 1 cupom + 20 de saldo). Tudo em config.js.
   Os pontos só entram quando o pedido fica PAGO (entrega) ou RETIRADO (retirada): quem chama é o pedidos.js.
   Se um pedido pago for cancelado, os pontos voltam (saem do saldo) e o cupom que ele gerou, se ainda não usado, é desfeito.
   Guarda uma lista de movimentos por cliente (no Firestore, uma subcoleção):
   { id, tipo: "credito"|"estorno"|"troca"|"desfeito"|"demo", pontos (+ ou −), pedido, cupom, descricao, em } */
import { regraEm, premio } from "./cupons.js";

import { lerLocal, gravarLocal, avisarMudanca } from "./estado.js";
import { idDoCliente, REAL } from "./autenticacao.js";
import { criarCupomDePontos, retirarCupomDePontos, carregarDoBanco, banco, movimentosDePontos } from "./cupons.js";

const CHAVE = "emilly-pontos";

/* quantos pontos um pedido rende (pares × pontos por par) */
export const pontosDoPedido = pedido =>
  (pedido.itens || []).reduce((soma, i) => soma + (Number(i.quantidade) || 0), 0) * regraEm().porPar;

const tudo = () => { const d = lerLocal(CHAVE, {}); return d && typeof d === "object" && !Array.isArray(d) ? d : {}; };
const movimentosDe = cliente => REAL ? movimentosDePontos(banco().pedidos, cliente).movs : tudo()[cliente] || [];
const gravarMovimentos = (cliente, lista) => { gravarLocal(CHAVE, { ...tudo(), [cliente]: lista }); avisarMudanca(); };
const bruto = lista => lista.reduce((soma, m) => soma + m.pontos, 0);
const saldoDe = cliente => Math.max(0, bruto(movimentosDe(cliente)));   // o saldo mostrado nunca fica negativo

const movimento = (tipo, pontos, extra = {}) => ({
  id: `mov-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  tipo, pontos, pedido: null, cupom: null, descricao: "", em: new Date().toISOString(), ...extra
});

function exigirCliente(cliente) {
  if (!cliente) throw new Error("Entre na sua conta para ganhar pontos.");
  return cliente;
}

/* a cada 100 pontos: cria o cupom e desconta os 100 */
async function converterEmCupons(cliente) {
  const novos = [];
  while (bruto(movimentosDe(cliente)) >= regraEm().meta) {
    const cupom = await criarCupomDePontos(cliente);
    gravarMovimentos(cliente, [...movimentosDe(cliente), movimento("troca", -regraEm().meta, {
      cupom: cupom.codigo, descricao: `Cupom de ${premio()} criado`
    })]);
    novos.push(cupom);
  }
  return novos;
}

async function somar(cliente, mov) {
  gravarMovimentos(cliente, [...movimentosDe(cliente), mov]);
  const cuponsNovos = await converterEmCupons(cliente);
  return { pontos: mov.pontos, cuponsNovos, saldo: saldoDe(cliente) };
}

/* ================= LER ================= */

/* para a tela Passos: saldo, quantas pegadas encher e o que falta */
export async function resumoPontos(cliente = idDoCliente()) {
  await carregarDoBanco();
  const meta = regraEm().meta;
  const pegadas = Math.ceil(meta / regraEm().porPar);      // 5
  const saldo = cliente ? saldoDe(cliente) : 0;
  const cheias = Math.min(pegadas, Math.floor(saldo / regraEm().porPar));
  return {
    logado: !!cliente, saldo, meta, pontosPorPar: regraEm().porPar, pegadas, cheias,
    faltamPares: Math.max(0, Math.ceil((meta - saldo) / regraEm().porPar)), faltamPontos: meta - saldo
  };
}

/* o histórico, do mais novo para o mais antigo */
export async function extrato(cliente = idDoCliente()) {
  await carregarDoBanco();
  return cliente ? [...movimentosDe(cliente)].reverse() : [];
}

/* ================= MUDAR (o pedidos.js chama estas duas) ================= */

/* credita os pontos de um pedido pago/retirado. Chamar duas vezes não credita duas vezes. */
export async function creditarPedido(pedido) {
  if (REAL) return null;
  const cliente = pedido.clienteId;
  if (!cliente) return null;
  if (movimentosDe(cliente).some(m => m.tipo === "credito" && m.pedido === pedido.codigo)) return null;
  const pontos = pontosDoPedido(pedido);
  if (!pontos) return null;
  return somar(cliente, movimento("credito", pontos, { pedido: pedido.codigo, descricao: `Pedido ${pedido.codigo}` }));
}

/* pedido pago foi cancelado: os pontos voltam. Se isso deixar o saldo negativo, desfaz cupons de pontos ainda não usados. */
export async function estornarPedido(pedido) {
  if (REAL) return null;
  const cliente = pedido.clienteId;
  if (!cliente) return null;
  const movs = movimentosDe(cliente);
  const credito = movs.find(m => m.tipo === "credito" && m.pedido === pedido.codigo);
  if (!credito || movs.some(m => m.tipo === "estorno" && m.pedido === pedido.codigo)) return null;
  gravarMovimentos(cliente, [...movs, movimento("estorno", -credito.pontos, { pedido: pedido.codigo, descricao: `Pedido ${pedido.codigo} cancelado` })]);
  while (bruto(movimentosDe(cliente)) < 0) {
    const cupom = await retirarCupomDePontos(cliente);
    if (!cupom) break;   // o cupom já foi usado: o saldo mostrado fica em 0
    gravarMovimentos(cliente, [...movimentosDe(cliente), movimento("desfeito", regraEm().meta, {
      pedido: pedido.codigo, cupom: cupom.codigo, descricao: "Cupom desfeito"
    })]);
  }
  return { pontos: -credito.pontos, saldo: saldoDe(cliente) };
}

/* MODO DEMONSTRAÇÃO (passos.html?demo=1): soma pontos de mentira para ver a trilha encher e o cupom nascer */
export async function adicionarPontosDemo(pontos = regraEm().porPar) {
  const cliente = exigirCliente(idDoCliente());
  return somar(cliente, movimento("demo", pontos, { descricao: "Pontos de demonstração" }));
}
