/* Emilly Calçados · carrinho.js
   O carrinho (junta o que antes eram favoritos e carrinho). Fica neste aparelho e funciona sem conta.
   Cada linha: { id, cor (id da cor ou null), tamanho (número do pé ou null), quantidade, selecionado }.
   Uma "linha" é um modelo + uma cor + um número: o mesmo modelo em dois números (ou duas cores) vira duas linhas.
   Modelo sem cores, ou com uma cor só, fica com cor null.
   As funções que mudam o carrinho são assíncronas (como as do autenticacao.js), para a tela
   continuar igual quando o carrinho passar a ser guardado no Firestore. */
import { regraEm } from "./cupons.js";
import { lerLocal, gravarLocal, avisarMudanca } from "./estado.js";
import { CARRINHO_MAX_QTD } from "./config.js";

const CHAVE = "emilly-carrinho";
const CHAVE_AGORA = "emilly-compra-agora";   // o par do botão "Comprar agora" (não passa pelo carrinho)

/* identifica a linha: "3|preto|41" (modelo 3, cor preta, número 41) ou "3||" (modelo 3, sem cor e sem número) */
export const chaveItem = i => `${i.id}|${i.cor ?? ""}|${i.tamanho ?? ""}`;

const arred = n => Math.round(n * 100) / 100;

/* deixa a linha sempre no formato certo (também arruma o carrinho antigo, que não tinha "selecionado") */
const normalizar = i => {
  const t = i.tamanho == null || i.tamanho === "" ? null : Number(i.tamanho);
  return {
    id: String(i.id),
    cor: i.cor ? String(i.cor) : null,
    tamanho: Number.isFinite(t) ? t : null,
    quantidade: Math.min(CARRINHO_MAX_QTD, Math.max(1, Math.round(Number(i.quantidade)) || 1)),
    selecionado: i.selecionado !== false
  };
};

/* ================= LER ================= */
export function listarItens() {
  const lista = lerLocal(CHAVE, []);
  return Array.isArray(lista) ? lista.filter(i => i && i.id != null).map(normalizar) : [];
}
export const contarItens = () => listarItens().reduce((soma, i) => soma + i.quantidade, 0);
export const modeloNoCarrinho = id => listarItens().some(i => i.id === String(id));

/* ================= MUDAR ================= */
function gravar(itens) {
  gravarLocal(CHAVE, itens);
  avisarMudanca();
  return itens;
}

/* troca o carrinho inteiro (usada no "Desfazer") */
export async function definirItens(itens) {
  return gravar(itens.map(normalizar));
}

/* Põe um modelo no carrinho. Se a linha (modelo + número) já existe, soma a quantidade.
   O coração dos cards chama sem cor e sem número; o botão da página do produto chama com os dois escolhidos. */
export async function adicionarItem({ id, cor = null, tamanho = null, quantidade = 1 }) {
  const novo = normalizar({ id, cor, tamanho, quantidade, selecionado: true });
  const itens = listarItens();
  const existente = itens.find(i => chaveItem(i) === chaveItem(novo));
  if (existente) {
    existente.quantidade = Math.min(CARRINHO_MAX_QTD, existente.quantidade + novo.quantidade);
    gravar(itens);
    return { item: existente, jaEstava: true };
  }
  gravar([...itens, novo]);
  return { item: novo, jaEstava: false };
}

export async function removerItem(chave) {
  gravar(listarItens().filter(i => chaveItem(i) !== chave));
}

/* tira todas as linhas de um modelo (o coração do card "desmarca") */
export async function removerModelo(id) {
  gravar(listarItens().filter(i => i.id !== String(id)));
}

export async function mudarQuantidade(chave, quantidade) {
  const itens = listarItens();
  const item = itens.find(i => chaveItem(i) === chave);
  if (!item) return;
  item.quantidade = Math.min(CARRINHO_MAX_QTD, Math.max(1, Math.round(Number(quantidade)) || 1));
  gravar(itens);
}

/* "Escolha o número": dá um número a uma linha que não tinha, ou troca o número dela.
   Se já existir outra linha com o mesmo modelo e número, as duas se juntam. */
export async function definirTamanho(chave, tamanho) {
  const itens = listarItens();
  const item = itens.find(i => chaveItem(i) === chave);
  if (!item) return;
  const t = Number(tamanho);
  if (!Number.isFinite(t)) return;
  const igual = itens.find(i => i !== item && i.id === item.id && i.cor === item.cor && i.tamanho === t);
  if (igual) {
    igual.quantidade = Math.min(CARRINHO_MAX_QTD, igual.quantidade + item.quantidade);
    igual.selecionado = igual.selecionado || item.selecionado;
    gravar(itens.filter(i => i !== item));
    return;
  }
  item.tamanho = t;
  gravar(itens);
}

/* "Escolha a cor": dá uma cor a uma linha que não tinha, ou troca a cor dela.
   Se já existir outra linha com o mesmo modelo, cor e número, as duas se juntam. */
export async function definirCor(chave, cor) {
  const itens = listarItens();
  const item = itens.find(i => chaveItem(i) === chave);
  if (!item || !cor) return;
  const c = String(cor);
  const igual = itens.find(i => i !== item && i.id === item.id && i.cor === c && i.tamanho === item.tamanho);
  if (igual) {
    igual.quantidade = Math.min(CARRINHO_MAX_QTD, igual.quantidade + item.quantidade);
    igual.selecionado = igual.selecionado || item.selecionado;
    gravar(itens.filter(i => i !== item));
    return;
  }
  item.cor = c;
  gravar(itens);
}

export async function alternarSelecao(chave, valor) {
  const itens = listarItens();
  const item = itens.find(i => chaveItem(i) === chave);
  if (!item) return;
  item.selecionado = typeof valor === "boolean" ? valor : !item.selecionado;
  gravar(itens);
}

/* "Selecionar todos". `permitidas` (lista de chaves) deixa de fora o que não pode ser comprado (sem estoque). */
export async function selecionarTodos(valor, permitidas = null) {
  const itens = listarItens();
  itens.forEach(i => {
    if (!valor || !permitidas || permitidas.includes(chaveItem(i))) i.selecionado = !!valor;
    else i.selecionado = false;
  });
  gravar(itens);
}

/* depois de fechar o pedido: sai só o que foi comprado, o resto continua no carrinho */
export async function removerComprados(chaves) {
  gravar(listarItens().filter(i => !chaves.includes(chaveItem(i))));
}

export async function limparCarrinho() {
  gravar([]);
}

/* ================= "COMPRAR AGORA" =================
   Guarda só aquele par e a tela de pagamento lê daqui (fica guardado se a pessoa precisar entrar na conta). */
export function guardarCompraAgora({ id, cor = null, tamanho, quantidade = 1 }) {
  const item = normalizar({ id, cor, tamanho, quantidade, selecionado: true });
  gravarLocal(CHAVE_AGORA, item);
  return item;
}
export function lerCompraAgora() {
  const i = lerLocal(CHAVE_AGORA, null);
  return i && i.id != null ? normalizar(i) : null;
}
export function limparCompraAgora() {
  try { localStorage.removeItem(CHAVE_AGORA); } catch { /* navegador bloqueou */ }
}

/* ================= CONTAS DA TELA =================
   Estas duas funções não mexem no carrinho: só olham as linhas junto com os modelos (vindos do api.js). */

/* a cor que a linha escolheu, ou null (sem cor escolhida, ou cor que não existe mais) */
export const corDoItem = (item, modelo) => (item.cor && modelo?.cores?.find(c => c.id === item.cor)) || null;

/* o modelo tem mais de uma cor, então a pessoa precisa escolher */
export const exigeCor = modelo => (modelo?.cores?.length || 0) > 1;

/* como está uma linha: falta cor? falta número? sem estoque? quantas unidades dá para levar?
   Com cor escolhida, o estoque é o daquela cor; sem cor, é o total do modelo. */
export function situacaoItem(item, modelo) {
  if (!modelo) return { existe: false, semCor: false, semNumero: item.tamanho == null, semEstoque: true, estoque: 0, maximo: 0, podeSelecionar: false };
  const semCor = exigeCor(modelo) && !corDoItem(item, modelo);
  const fonte = corDoItem(item, modelo) || modelo;
  const semNumero = item.tamanho == null;
  const estoque = semNumero ? null : Number(fonte.estoque?.[item.tamanho] ?? 0);
  const semEstoque = semNumero ? !!fonte.esgotado : estoque <= 0;
  const maximo = semNumero ? CARRINHO_MAX_QTD : Math.min(CARRINHO_MAX_QTD, Math.max(0, estoque));
  return { existe: true, semCor, semNumero, semEstoque, estoque, maximo, podeSelecionar: !semEstoque };
}

/* total do que está selecionado: valor, pares, pontos e se o botão "Comprar" pode ficar ligado.
   `modelos` é um Map: id → modelo. */
export function calcularResumo(itens, modelos) {
  let subtotal = 0, pares = 0, semNumero = 0, semCor = 0;
  const comprar = [];
  itens.forEach(item => {
    const modelo = modelos.get(item.id);
    const s = situacaoItem(item, modelo);
    if (!item.selecionado || !s.podeSelecionar) return;
    comprar.push(item);
    pares += item.quantidade;
    subtotal += (modelo.preco || 0) * item.quantidade;
    if (s.semNumero) semNumero++;
    if (s.semCor) semCor++;
  });
  return {
    itens: comprar,
    pares,
    subtotal: arred(subtotal),
    pontos: pares * regraEm().porPar,
    semNumero,
    semCor,
    podeComprar: pares > 0 && semNumero === 0 && semCor === 0
  };
}
