/* Emilly Calçados · cupons.js
   Cupons de desconto. Formato igual ao que a página admin vai criar no Firestore:
   { codigo, tipo: "percentual"|"valor", valor, validade, usoMax, minimo, clienteId (ou null), ativo, origem: "pontos"|"loja" }
   - usoMax = quantas vezes CADA cliente pode usar (cupom de pontos: 1; o da loja pode ser de todo mundo, com clienteId null).
   - minimo = valor mínimo da compra (só dos produtos) para o cupom valer.
   - O desconto é só sobre os produtos, nunca sobre o frete, e vale também para itens em oferta.
   Os usos ficam separados, em { codigo: [{ pedido, clienteId, em }] } (no Firestore, uma subcoleção). */
import { CUPOM_PERCENTUAL, CUPOM_VALIDADE_DIAS, MOSTRAR_CUPONS_DE_EXEMPLO } from "./config.js";
import { lerLocal, gravarLocal, avisarMudanca } from "./estado.js";
import { idDoCliente, REAL } from "./autenticacao.js";
import { PONTOS_POR_PAR, PONTOS_PARA_CUPOM } from "./config.js";
import { brl } from "./format.js";

const CUPONS = "emilly-cupons";         // cupons criados (de pontos ou pela loja)
const USOS = "emilly-cupons-usos";

/* ---------- Cupons de EXEMPLO da loja (demonstração; desligue em config.js) ---------- */
const EXEMPLOS = [
  { codigo: "BEMVINDA10", tipo: "percentual", valor: 10, validade: "2027-12-31T23:59:59", usoMax: 1, minimo: 0,   clienteId: null, ativo: true, origem: "loja", demonstracao: true },
  { codigo: "VALE50",     tipo: "valor",      valor: 50, validade: "2027-12-31T23:59:59", usoMax: 1, minimo: 400, clienteId: null, ativo: true, origem: "loja", demonstracao: true },
  { codigo: "NATAL2025",  tipo: "percentual", valor: 15, validade: "2025-12-31T23:59:59", usoMax: 1, minimo: 0,   clienteId: null, ativo: true, origem: "loja", demonstracao: true }   // já vencido, para ver a lista de expirados
];

const arred = n => Math.round(n * 100) / 100;
export const limparCodigo = c => String(c ?? "").replace(/\s+/g, "").toUpperCase();

/* ---------- Leitura (sempre confere o formato, caso o armazenamento esteja bagunçado) ---------- */
const criados = () => { const l = lerLocal(CUPONS, []); return Array.isArray(l) ? l : []; };
const BANCO = "emilly-cupons-banco";   // última cópia do banco: { uid, loja: [], pedidos: [] }
export const banco = () => { const b = lerLocal(BANCO, null); return b && b.uid === idDoCliente() ? b : { loja: [], pedidos: [] }; };

/* Pontos saem dos pedidos pagos ou retirados. Nada de saldo gravado: a cliente não tem o que alterar. */
export function movimentosDePontos(pedidos, uid) {
  const movs = [], cupons = [];
  let saldo = 0;
  pedidos.filter(p => ["pago", "enviado", "entregue", "retirado"].includes(p.status))
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm)).forEach(p => {
      const pts = p.itens.reduce((t, i) => t + i.quantidade, 0) * regraEm(p.criadoEm).porPar;
      saldo += pts;
      movs.push({ tipo: "credito", pontos: pts, descricao: `Pedido ${p.codigo}`, em: p.criadoEm });
      const regra = regraEm(p.criadoEm), { meta } = regra;
      while (saldo >= meta) {
        saldo -= meta;
        const codigo = `PASSOS-${uid.slice(0, 4).toUpperCase()}-${cupons.length + 1}`;
        cupons.push({ codigo, tipo: regra.tipo, valor: regra.valor, usoMax: 1, minimo: regra.minimo, clienteId: uid, ativo: true, origem: "pontos",
          validade: new Date(+new Date(p.criadoEm) + regra.dias * 86400000).toISOString() });
        movs.push({ tipo: "troca", pontos: -meta, cupom: codigo, descricao: `Cupom de ${premio(regra)} criado`, em: p.criadoEm });
      }
    });
  return { movs, cupons, saldo };
}

/* Regra dos pontos, definida no painel: loja/passos = { regras: [{ desde, meta, percentual }] }.
   Cada pedido usa a regra que valia na data dele, então mudar a regra não mexe nos cupons já ganhos. */
const REGRA = "emilly-regra-pontos";
/* cada par vale 10 pontos; pedidos feitos antes desta data continuam valendo 20 */
const POR_PAR = 10, DEZ_DESDE = "2026-12-28T22:00:00.000Z";
export function regraCompleta(r = {}) {
  const antiga = r.percentual ? { valor: r.percentual } : {};   // formato salvo antes
  return { porPar: POR_PAR, meta: PONTOS_PARA_CUPOM, tipo: "percentual", valor: CUPOM_PERCENTUAL, dias: CUPOM_VALIDADE_DIAS, minimo: 0, ...antiga, ...r, porPar: POR_PAR };
}
export const premio = (r = regraEm()) => r.tipo === "valor" ? brl(r.valor) : `${r.valor}%`;
export function regraEm(quando = new Date().toISOString()) {
  const lista = lerLocal(REGRA, []);
  const valendo = Array.isArray(lista) ? lista.filter(r => r.desde <= quando).sort((a, b) => a.desde.localeCompare(b.desde)).at(-1) : null;
  const regra = regraCompleta(valendo || {});
  return quando < DEZ_DESDE ? { ...regra, porPar: PONTOS_POR_PAR } : regra;
}
export async function carregarRegra() {
  try {
    const { db, F } = await import("./firebase.js");
    const lista = (await F.getDoc(F.doc(db, "loja", "passos"))).data()?.regras || [];
    if (JSON.stringify(lista) !== JSON.stringify(lerLocal(REGRA, []))) { gravarLocal(REGRA, lista); avisarMudanca(); }
  } catch (e) { console.error(e); }
}

if (REAL) carregarRegra();

export async function carregarDoBanco() {
  const uid = idDoCliente();
  if (REAL) await carregarRegra();
  if (!REAL || !uid) return;
  try {
    const { db, F } = await import("./firebase.js");
    const [c, p] = await Promise.all([F.getDocs(F.query(F.collection(db, "cupons"), F.where("oculto", "==", false))), F.getDocs(F.query(F.collection(db, "pedidos"), F.where("clienteId", "==", uid)))]);
    /* ocultos: só os que esta conta já digitou, buscados um a um pelo código */
    const conta = (await F.getDoc(F.doc(db, "clientes", uid))).data() || {};
    const loja = c.docs.map(d => d.data());
    const faltam = (conta.cuponsCodigos || []).filter(cod => !loja.some(x => x.codigo === cod));
    const achados = await Promise.all(faltam.map(cod => F.getDoc(F.doc(db, "cupons", cod))));
    achados.forEach(d => { if (d.exists()) loja.push(d.data()); });
    const novo = { uid, loja, pedidos: p.docs.map(d => d.data()) };
    if (JSON.stringify(novo) !== JSON.stringify(lerLocal(BANCO, null))) { gravarLocal(BANCO, novo); avisarMudanca(); }
  } catch (e) { console.error(e); }
}

const todos = () => REAL ? [...banco().loja, ...movimentosDePontos(banco().pedidos, idDoCliente() || "").cupons]
  : [...(MOSTRAR_CUPONS_DE_EXEMPLO ? EXEMPLOS : []), ...criados()];
const usosGravados = () => { const u = lerLocal(USOS, {}); return u && typeof u === "object" && !Array.isArray(u) ? u : {}; };
const usosDo = (codigo, cliente) => REAL ? banco().pedidos.filter(p => p.cupom?.codigo === codigo && p.status !== "cancelado" && p.status !== "expirado").length
  : (usosGravados()[codigo] || []).filter(u => u.clienteId === cliente).length;
const doCliente = (c, cliente) => c.clienteId == null || c.clienteId === cliente;

function situacaoDe(c, cliente) {
  if (!c.ativo) return "inativo";
  if (usosDo(c.codigo, cliente) >= c.usoMax) return "usado";
  if (new Date(c.validade) < new Date()) return "expirado";
  return "disponivel";
}
const descrever = (c, cliente) => ({ ...c, situacao: situacaoDe(c, cliente), usos: usosDo(c.codigo, cliente) });

/* quantos cupons a pessoa pode usar agora (a bolinha da aba Passos). Lê na hora, sem esperar. */
export function contarCuponsDisponiveis() {
  const cliente = idDoCliente();
  if (!cliente) return 0;
  return todos().filter(c => doCliente(c, cliente) && situacaoDe(c, cliente) === "disponivel").length;
}

/* os cupons da pessoa: disponíveis primeiro, depois usados e expirados */
export async function listarCupons() {
  await carregarDoBanco();
  const cliente = idDoCliente();
  if (!cliente) return [];
  const ordem = { disponivel: 0, usado: 1, expirado: 2 };
  return todos()
    .filter(c => doCliente(c, cliente))
    .map(c => descrever(c, cliente))
    .filter(c => c.situacao !== "inativo")
    .sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || new Date(a.validade) - new Date(b.validade));
}

export const agruparCupons = lista => ({
  disponiveis: lista.filter(c => c.situacao === "disponivel"),
  usados: lista.filter(c => c.situacao === "usado"),
  expirados: lista.filter(c => c.situacao === "expirado")
});

/* ---------- Valer ou não valer ---------- */
export function calcularDesconto(cupom, subtotal) {
  const bruto = cupom.tipo === "percentual" ? subtotal * cupom.valor / 100 : cupom.valor;
  return arred(Math.min(Math.max(bruto, 0), subtotal));   // nunca passa do valor dos produtos
}

/* código de cupom oculto: se existir e estiver ligado, fica guardado na conta */
async function revelar(codigo, uid) {
  const { db, F } = await import("./firebase.js");
  const d = await F.getDoc(F.doc(db, "cupons", codigo));
  const c = d.exists() ? d.data() : null;
  if (!c || !c.ativo || !doCliente(c, uid)) return null;
  await F.setDoc(F.doc(db, "clientes", uid), { cuponsCodigos: F.arrayUnion(codigo) }, { merge: true });
  await carregarDoBanco();
  return c;
}

/* devolve { ok: true, cupom } ou { ok: false, motivo } (o motivo já é o texto para mostrar) */
export async function validarCupom(codigo, { subtotal = 0 } = {}) {
  const cod = limparCodigo(codigo);
  if (!cod) return { ok: false, motivo: "Digite o código do cupom." };
  await carregarDoBanco();
  const cliente = idDoCliente();
  if (!cliente) return { ok: false, motivo: "Entre na sua conta para usar um cupom." };
  let achado = todos().find(c => c.codigo === cod && doCliente(c, cliente));
  if (!achado && REAL && /^[A-Z0-9]{4,32}$/.test(cod)) {
    try { achado = await revelar(cod, cliente); }
    catch (e) { console.error(e); return { ok: false, motivo: "Não consegui conferir agora. Veja sua internet e tente de novo." }; }
  }
  if (!achado) return { ok: false, motivo: "Não encontramos esse cupom." };
  const c = descrever(achado, cliente);
  if (c.situacao === "inativo") return { ok: false, motivo: "Esse cupom não está mais valendo." };
  if (c.situacao === "usado") return { ok: false, motivo: "Você já usou esse cupom." };
  if (c.situacao === "expirado") return { ok: false, motivo: "Esse cupom venceu." };
  if (subtotal < c.minimo) return { ok: false, motivo: `Esse cupom vale para compras a partir de ${brl(c.minimo)}.` };
  return { ok: true, cupom: c };
}

/* valida e já calcula: { ok: true, cupom, desconto, total } (total = produtos − desconto) */
export async function aplicarCupom(codigo, subtotal) {
  const r = await validarCupom(codigo, { subtotal });
  if (!r.ok) return r;
  const desconto = calcularDesconto(r.cupom, subtotal);
  return { ok: true, cupom: r.cupom, desconto, total: arred(subtotal - desconto) };
}

/* ---------- Usar e devolver ---------- */
export async function marcarComoUsado(codigo, pedido, cliente = idDoCliente()) {
  codigo = limparCodigo(codigo);
  const usos = usosGravados();
  const lista = usos[codigo] || [];
  if (lista.some(u => u.pedido === pedido)) return;
  gravarLocal(USOS, { ...usos, [codigo]: [...lista, { pedido, clienteId: cliente, em: new Date().toISOString() }] });
  avisarMudanca();
}

/* o pedido foi cancelado ou expirou: o cupom volta a poder ser usado */
export async function liberarUso(codigo, pedido) {
  codigo = limparCodigo(codigo);
  const usos = usosGravados();
  if (!(usos[codigo] || []).some(u => u.pedido === pedido)) return;
  gravarLocal(USOS, { ...usos, [codigo]: usos[codigo].filter(u => u.pedido !== pedido) });
  avisarMudanca();
}

/* ---------- Criar ---------- */
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // sem O, I, 0 e 1 (confundem)
function codigoNovo() {
  const existentes = new Set(todos().map(c => c.codigo));
  let cod;
  do { cod = "PASSO-" + Array.from({ length: 6 }, () => LETRAS[Math.floor(Math.random() * LETRAS.length)]).join(""); }
  while (existentes.has(cod));
  return cod;
}

/* cupom que nasce a cada 100 pontos (chamada por pontos.js) */
export async function criarCupomDePontos(clienteId) {
  const agora = new Date();
  const cupom = {
    codigo: codigoNovo(), tipo: regraEm().tipo, valor: regraEm().valor,
    validade: new Date(agora.getTime() + regraEm().dias * 86400000).toISOString(),
    usoMax: 1, minimo: regraEm().minimo, clienteId, ativo: true, origem: "pontos", criadoEm: agora.toISOString()
  };
  gravarLocal(CUPONS, [...criados(), cupom]);
  avisarMudanca();
  return cupom;
}

/* pedido pago foi cancelado e os pontos voltaram: apaga o cupom de pontos mais novo que ainda não foi usado */
export async function retirarCupomDePontos(clienteId) {
  const lista = criados();
  const candidatos = lista
    .filter(c => c.origem === "pontos" && c.clienteId === clienteId && c.ativo && situacaoDe(c, clienteId) === "disponivel")
    .sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
  if (!candidatos.length) return null;
  const alvo = candidatos[0];
  gravarLocal(CUPONS, lista.map(c => c.codigo === alvo.codigo ? { ...c, ativo: false } : c));
  avisarMudanca();
  return alvo;
}

/* para a futura página admin: cria ou troca um cupom da loja (mesmo código = troca) */
export async function salvarCupom(dados) {
  const codigo = limparCodigo(dados.codigo);
  if (!codigo) throw new Error("Dê um código ao cupom.");
  if (!["percentual", "valor"].includes(dados.tipo)) throw new Error("O tipo do cupom é percentual ou valor.");
  const valor = Number(dados.valor);
  if (!(valor > 0) || (dados.tipo === "percentual" && valor > 100)) throw new Error("Valor do cupom inválido.");
  if (!dados.validade || isNaN(new Date(dados.validade))) throw new Error("Informe a validade do cupom.");
  const cupom = {
    codigo, tipo: dados.tipo, valor, validade: dados.validade,
    usoMax: Math.max(1, Math.round(Number(dados.usoMax)) || 1),
    minimo: Math.max(0, Number(dados.minimo) || 0),
    clienteId: dados.clienteId ?? null,
    ativo: dados.ativo !== false,
    origem: "loja",
    criadoEm: dados.criadoEm || new Date().toISOString()
  };
  gravarLocal(CUPONS, [...criados().filter(c => c.codigo !== codigo), cupom]);
  avisarMudanca();
  return cupom;
}
