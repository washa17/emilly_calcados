/* Emilly Calçados · pedidos.js
   Pedidos gravados neste aparelho, no formato que o Firestore vai usar:
   { codigo, tipo: "entrega"|"retirada", itens, subtotal, cupom, desconto, total, endereco | dataRetirada,
     status, criadoEm, expiraEm, clienteId, cliente, rastreio }
   - itens: [{ id, nome, cor, tamanho, quantidade, preco }]  (cor = nome da cor na hora da compra, ou null; foto não é guardada)
   - cupom: { codigo, tipo, valor } ou null. O desconto é só sobre os produtos (o frete é combinado no WhatsApp).
   - dataRetirada: "AAAA-MM-DD".

   ESTOQUE (quando houver banco): cada numeração terá "estoque" e "reservado". Ao criar o pedido, segurar os pares
   (reservado + quantidade) até pagar (PIX_PRAZO_HORAS) ou até a data da retirada. Se expirar ou cancelar, o estoque volta.
   "pago" ou "retirado" dá baixa. Os pontos marcados "ESTOQUE" aqui embaixo são onde isso entra. */
import { PIX_PRAZO_HORAS, CODIGO_PEDIDO } from "./config.js";
import { lerLocal, gravarLocal, avisarMudanca } from "./estado.js";
import { usuarioAtual, idDoCliente, REAL } from "./autenticacao.js";
import { aplicarCupom, marcarComoUsado, liberarUso } from "./cupons.js";
import { creditarPedido, estornarPedido } from "./pontos.js";
import { diaDisponivel } from "./retirada.js";

const CHAVE = "emilly-pedidos";
const SEQUENCIA = "emilly-pedidos-seq";

export const TIPOS = { ENTREGA: "entrega", RETIRADA: "retirada" };

export const STATUS_ROTULOS = {
  solicitado: "Aguardando confirmação", aguardando: "Aguardando pagamento", pago: "Pago", enviado: "Enviado", entregue: "Entregue",
  reservado: "Reservado", retirado: "Retirado", cancelado: "Cancelado", expirado: "Expirado"
};

/* o caminho de cada tipo (para desenhar o "passo a passo" do pedido) */
export const FLUXO = {
  entrega: ["solicitado", "aguardando", "pago", "enviado", "entregue"],
  retirada: ["solicitado", "reservado", "retirado"]
};

/* de qual status dá para ir para qual */
const TRANSICOES = {
  entrega: { aguardando: ["pago", "cancelado", "expirado"], pago: ["enviado", "cancelado"], enviado: ["entregue", "cancelado"], entregue: [], cancelado: [], expirado: [] },
  retirada: { reservado: ["retirado", "cancelado", "expirado"], retirado: [], cancelado: [], expirado: [] }
};

const arred = n => Math.round(n * 100) / 100;

/* ================= GUARDAR / LER ================= */
const lerPedidos = () => { const l = lerLocal(CHAVE, []); return Array.isArray(l) ? l : []; };
const gravarPedidos = lista => { gravarLocal(CHAVE, lista); avisarMudanca(); };

/* código curto e em ordem: EC-1042, EC-1043... (no Firestore, um contador dentro de uma transação) */
function proximoCodigo() {
  const n = Number(lerLocal(SEQUENCIA, CODIGO_PEDIDO.primeiro - 1)) + 1;
  gravarLocal(SEQUENCIA, n);
  return `${CODIGO_PEDIDO.prefixo}-${n}`;
}

/* RT-2712-K7P (retirada) ou EN-2712-K7P (envio): tipo, dia e mês do pedido e 3 sorteados (sem 0, O, 1, I e L, que confundem) */
/* Na reserva vale a data de retirada atual (a loja pode estender); na entrega, o prazo do Pix. */
export const prazoDe = p => p.status === "reservado" ? `${p.dataRetirada}T23:59:59` : p.expiraEm;

const LETRAS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
function codigoDoDia(tipo, data = new Date()) {
  const dois = n => String(n).padStart(2, "0");
  const sorteio = [...crypto.getRandomValues(new Uint8Array(3))].map(n => LETRAS[n % LETRAS.length]).join("");
  return `${tipo === TIPOS.RETIRADA ? "RT" : "EN"}-${dois(data.getDate())}${dois(data.getMonth() + 1)}-${sorteio}`;
}

/* Pedido que passou do prazo sem pagar (ou da data de retirada) vira "expirado" e o cupom volta.
   Hoje isso acontece quando a lista é aberta; no Firebase, uma função agendada faz o mesmo. */
async function varrerExpirados() {
  const lista = lerPedidos();
  const agora = Date.now();
  let mudou = false;
  if (REAL) return lista;   // com banco, quem encerra é a loja, para o estoque voltar certo
  for (const p of lista) {
    if ((p.status === "aguardando" || p.status === "reservado") && new Date(prazoDe(p)).getTime() < agora) {
      p.status = "expirado";
      p.atualizadoEm = new Date().toISOString();
      mudou = true;
      if (p.cupom) await liberarUso(p.cupom.codigo, p.codigo);
      /* ESTOQUE: devolver os pares reservados */
    }
  }
  if (mudou) gravarPedidos(lista);
  return lista;
}

/* traz os pedidos da conta e guarda uma cópia no aparelho */
async function buscarNoBanco(uid) {
  const { db, F } = await import("./firebase.js");
  const r = await F.getDocs(F.query(F.collection(db, "pedidos"), F.where("clienteId", "==", uid)));
  const meus = r.docs.map(d => d.data());
  for (const p of meus) if (p.status === "cancelado" && p.cupom) await liberarUso(p.cupom.codigo, p.codigo);
  const nova = [...lerPedidos().filter(p => p.clienteId !== uid), ...meus];
  if (JSON.stringify(nova) !== JSON.stringify(lerPedidos())) gravarPedidos(nova);   // só avisa se mudou
}

/* com a conta aberta, o que a loja mudar aparece sozinho */
export async function acompanharPedidos() {
  const uid = idDoCliente();
  if (!REAL || !uid) return;
  const { db, F } = await import("./firebase.js");
  F.onSnapshot(F.query(F.collection(db, "pedidos"), F.where("clienteId", "==", uid)),
    () => buscarNoBanco(uid).catch(e => console.error(e)), e => console.error(e));
}

/* ================= CONSULTAR ================= */

/* Os três grupos da conta: em andamento, concluídos e cancelados (cancelado e vencido ficam juntos). */
export const GRUPOS_STATUS = {
  andamento: ["solicitado", "aguardando", "reservado", "pago", "enviado"],
  concluido: ["entregue", "retirado"],
  cancelado: ["cancelado", "expirado"]
};
const passouDoPrazo = p => (p.status === "aguardando" || p.status === "reservado") && new Date(prazoDe(p)).getTime() < Date.now();

export function grupoDoPedido(p) {
  if (passouDoPrazo(p)) return "cancelado";   // já venceu, mesmo que a lista ainda não tenha sido aberta
  return GRUPOS_STATUS.concluido.includes(p.status) ? "concluido" : GRUPOS_STATUS.cancelado.includes(p.status) ? "cancelado" : "andamento";
}

/* quantos pedidos a pessoa tem em cada grupo. Lê na hora, sem esperar. */
export function contarPorGrupo() {
  const cliente = idDoCliente();
  const n = { andamento: 0, concluido: 0, cancelado: 0 };
  if (cliente) lerPedidos().filter(p => p.clienteId === cliente).forEach(p => { n[grupoDoPedido(p)]++; });
  return n;
}

/* quantos pedidos valem (para o resumo da conta): em andamento + concluídos. Cancelados e vencidos não contam. */
export function contarPedidos() {
  const n = contarPorGrupo();
  return n.andamento + n.concluido;
}

/* os pedidos de quem está logado, do mais novo para o mais antigo */
export async function listarPedidos() {
  const cliente = idDoCliente();
  if (!cliente) return [];
  if (REAL) await buscarNoBanco(cliente);
  return (await varrerExpirados()).filter(p => p.clienteId === cliente).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}

export async function obterPedido(codigo) {
  return (await varrerExpirados()).find(p => p.codigo === codigo) || null;
}

/* para a futura página admin: todos os pedidos, com filtro opcional { status, tipo } */
export async function listarTodosPedidos({ status, tipo } = {}) {
  return (await varrerExpirados())
    .filter(p => (!status || p.status === status) && (!tipo || p.tipo === tipo))
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}

/* ================= CRIAR ================= */

/* `itens`: [{ id, nome, cor, tamanho, quantidade, preco }] (todos com número), `cupom`: código ou null.
   Entrega pede `endereco`; retirada pede `dataRetirada` ("AAAA-MM-DD") dentro dos dias liberados (retirada.js).
   `estender: true` (só para a loja/admin, depois de combinar o sinal) aceita uma data fora do prazo. Devolve o pedido gravado. */
export async function criarPedido({ tipo, itens, cupom = null, endereco = null, dataRetirada = null, estender = false }) {
  const cliente = usuarioAtual();
  if (!cliente) throw new Error("Entre na sua conta para finalizar a compra.");
  if (!Object.values(TIPOS).includes(tipo)) throw new Error("Escolha entrega ou retirada.");
  if (!Array.isArray(itens) || !itens.length) throw new Error("Não há itens para comprar.");
  if (itens.some(i => i.tamanho == null || !(Number(i.quantidade) >= 1) || !(Number(i.preco) > 0))) {
    throw new Error("Escolha o número de todos os pares antes de comprar.");
  }
  if (tipo === TIPOS.ENTREGA && !endereco) throw new Error("Escolha o endereço de entrega.");
  if (tipo === TIPOS.RETIRADA && !/^\d{4}-\d{2}-\d{2}$/.test(String(dataRetirada))) throw new Error("Escolha a data da retirada.");
  if (tipo === TIPOS.RETIRADA && !estender && !diaDisponivel(dataRetirada)) throw new Error("Esse dia não está disponível para retirada. Escolha outro.");

  const linhas = itens.map(i => ({ id: String(i.id), nome: i.nome, cor: i.cor ? String(i.cor) : null, tamanho: Number(i.tamanho), quantidade: Math.round(Number(i.quantidade)), preco: Number(i.preco) }));
  const subtotal = arred(linhas.reduce((soma, i) => soma + i.preco * i.quantidade, 0));

  let desconto = 0, cupomGravado = null;
  if (cupom) {
    const r = await aplicarCupom(cupom, subtotal);   // confere de novo na hora de fechar
    if (!r.ok) throw new Error(r.motivo);
    desconto = r.desconto;
    cupomGravado = { codigo: r.cupom.codigo, tipo: r.cupom.tipo, valor: r.cupom.valor };
  }

  const agora = new Date();
  const expiraEm = tipo === TIPOS.ENTREGA
    ? new Date(agora.getTime() + PIX_PRAZO_HORAS * 3600000)
    : new Date(`${dataRetirada}T23:59:59`);   // vale até o fim do dia escolhido

  const pedido = {
    codigo: REAL ? codigoDoDia(tipo) : proximoCodigo(),
    tipo,
    itens: linhas,
    subtotal,
    cupom: cupomGravado,
    desconto,
    total: arred(subtotal - desconto),
    ...(tipo === TIPOS.ENTREGA ? { endereco: { ...endereco } } : { dataRetirada }),
    status: REAL ? "solicitado" : tipo === TIPOS.ENTREGA ? "aguardando" : "reservado",
    criadoEm: agora.toISOString(),
    expiraEm: expiraEm.toISOString(),
    clienteId: idDoCliente(),
    cliente: { nome: cliente.nome, telefone: cliente.telefone || "", email: cliente.email },
    rastreio: null
  };

  if (REAL) {
    const { db, F } = await import("./firebase.js");
    await F.setDoc(F.doc(db, "pedidos", pedido.codigo), JSON.parse(JSON.stringify(pedido)));
  }
  gravarPedidos([...lerPedidos(), pedido]);
  if (cupomGravado) await marcarComoUsado(cupomGravado.codigo, pedido.codigo, pedido.clienteId);
  /* ESTOQUE: reservar os pares (reservado += quantidade em cada numeração) */
  return pedido;
}

/* ================= MUDAR O STATUS (a página admin vai usar) ================= */

/* Muda o status respeitando o caminho permitido. No caminho:
   - "pago" (entrega) ou "retirado" (retirada) → credita os pontos;
   - "cancelado" → devolve os pontos, se já tinham sido creditados;
   - "cancelado" ou "expirado" → o cupom volta a poder ser usado.
   Devolve { pedido, pontos } (pontos = o que mudou no saldo, ou null). */
export async function mudarStatus(codigo, novo, { rastreio = "", motivo = "" } = {}) {
  const lista = await varrerExpirados();
  const pedido = lista.find(p => p.codigo === codigo);
  if (!pedido) throw new Error("Pedido não encontrado.");
  if (!(TRANSICOES[pedido.tipo][pedido.status] || []).includes(novo)) {
    throw new Error(`Não dá para mudar de "${STATUS_ROTULOS[pedido.status]}" para "${STATUS_ROTULOS[novo] || novo}".`);
  }
  pedido.status = novo;
  pedido.atualizadoEm = new Date().toISOString();
  if (novo === "enviado" && String(rastreio).trim()) pedido.rastreio = String(rastreio).trim();
  if (novo === "cancelado") pedido.canceladoPor = motivo === "cliente" ? "cliente" : "loja";
  gravarPedidos(lista);

  let pontos = null;
  if (novo === "pago" || novo === "retirado") pontos = await creditarPedido(pedido);   // ESTOQUE: dar baixa
  if (novo === "cancelado") {                                                          // ESTOQUE: devolver
    pontos = await estornarPedido(pedido);
    if (pontos?.pontos) { pedido.pontosDevolvidos = Math.abs(pontos.pontos); gravarPedidos(lista); }   // a conta avisa quantos pontos voltaram
  }
  if ((novo === "cancelado" || novo === "expirado") && pedido.cupom) await liberarUso(pedido.cupom.codigo, pedido.codigo);
  return { pedido, pontos };
}

/* ================= CANCELAR (o cliente cancela o próprio pedido ou reserva) ================= */

/* Sozinho, só dá para cancelar enquanto nada foi pago nem retirado:
   entrega "aguardando" (Pix ainda não pago) e retirada "reservado".
   Depois de pago, o cancelamento e o reembolso passam pela loja (o botão vira conversa no WhatsApp).
   Depois de enviado, é devolução (trocas.html). */
export const podeCancelarSozinho = pedido => REAL ? pedido.status === "solicitado" : pedido.status === "aguardando" || pedido.status === "reservado";
export const podePedirCancelamento = pedido => (pedido.tipo === "entrega" && pedido.status === "pago") || (REAL && ["aguardando", "reservado"].includes(pedido.status));

/* Cancela um pedido de quem está logado. Devolve o pedido já cancelado.
   Por baixo, usa mudarStatus: os pontos (se já tinham sido creditados) voltam, o cupom pode ser usado de novo
   e, quando houver banco, o estoque reservado volta para a vitrine. */
export async function cancelarPedido(codigo) {
  const cliente = idDoCliente();
  if (!cliente) throw new Error("Entre na sua conta para cancelar.");
  const pedido = await obterPedido(codigo);
  if (!pedido || pedido.clienteId !== cliente) throw new Error("Não encontramos esse pedido.");
  if (!podeCancelarSozinho(pedido)) throw new Error("Esse pedido não pode mais ser cancelado por aqui. Fale com a loja.");
  if (!REAL) return (await mudarStatus(codigo, "cancelado", { motivo: "cliente" })).pedido;
  const { db, F } = await import("./firebase.js");
  const mudanca = { status: "cancelado", canceladoPor: "cliente", atualizadoEm: new Date().toISOString() };
  await F.updateDoc(F.doc(db, "pedidos", codigo), mudanca);
  if (pedido.cupom) await liberarUso(pedido.cupom.codigo, codigo);
  await buscarNoBanco(cliente);
  return { ...pedido, ...mudanca };
}