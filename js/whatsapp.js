/* Emilly Calçados · whatsapp.js
   Monta a mensagem do pedido e o link que abre o WhatsApp da loja. */
import { CONFIG, LOJA } from "./config.js";
import { brl } from "./format.js";

const NUMERO_PADRAO = "5511900000000";

export const whatsappConfigurado = () => CONFIG.whatsappLoja && CONFIG.whatsappLoja !== NUMERO_PADRAO;

/* "2026-12-19" → "sábado, 19/12/2026" (lê a data como dia local, sem fuso) */
export function dataExtenso(iso) {
  const [a, m, d] = String(iso).split("-").map(Number);
  const dia = new Date(a, m - 1, d);
  const semana = dia.toLocaleDateString("pt-BR", { weekday: "long" });
  return `${semana}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${a}`;
}

/* "cor Preto — " (ou nada, quando o modelo não tem cor) */
const corTexto = i => i.cor ? `cor ${i.cor} — ` : "";

const enderecoEmUmaLinha = e =>
  `${e.rua}, ${e.numero}${e.complemento ? ` (${e.complemento})` : ""}, ${e.bairro}, ${e.cidade}/${e.uf}, CEP ${e.cep}`;

export const enderecoDaLoja = () => {
  const e = LOJA.endereco;
  return [`${e.rua}, ${e.numero}`, e.local, e.complemento, e.bairro, `${e.cidade}/${e.uf}`, e.cep && `CEP ${e.cep}`].filter(Boolean).join(", ");
};

/* A mensagem completa de um pedido já gravado (o objeto que o pedidos.js devolve):
   itens com número e quantidade, cupom, desconto, total, dados da pessoa, entrega ou retirada e o código. */
export function mensagemCompra(pedido) {
  const entrega = pedido.tipo === "entrega";
  const linhas = [
    "Olá! Fiz um pedido pelo site da Emilly Calçados.",
    `Pedido ${pedido.codigo}`,
    "",
    "Itens:",
    ...pedido.itens.map(i => `• ${i.nome} — ${corTexto(i)}nº ${i.tamanho} — ${i.quantidade}x — ${brl(i.preco)} cada (${brl(i.preco * i.quantidade)})`),
    "",
    `Produtos: ${brl(pedido.subtotal)}`
  ];
  if (pedido.cupom) linhas.push(`Cupom ${pedido.cupom.codigo}: −${brl(pedido.desconto)}`);
  linhas.push(`${entrega ? "Total dos produtos" : "Total"}: ${brl(pedido.total)}`);
  if (entrega) linhas.push("Frete: combinar por aqui.");
  linhas.push("", entrega ? "Quero receber em casa e pagar por Pix." : "Quero reservar e retirar na loja.");
  linhas.push(`Nome: ${pedido.cliente.nome}`);
  if (pedido.cliente.telefone) linhas.push(`WhatsApp: ${pedido.cliente.telefone}`);
  if (entrega) linhas.push(`Endereço: ${enderecoEmUmaLinha(pedido.endereco)}`);
  else linhas.push(`Retirada em: ${dataExtenso(pedido.dataRetirada)}`, `Loja: ${enderecoDaLoja()}`);
  return linhas.join("\n");
}

/* Pedido de mais prazo na retirada: o cliente ainda não fechou o pedido, então vai o que ele escolheu até agora.
   Estender a reserva tem sinal; o valor a loja combina na conversa. */
export function mensagemExtensaoReserva({ cliente, itens, dataDesejada }) {
  const linhas = [
    "Olá! Quero reservar para retirar na loja, mas preciso de mais prazo do que os dias liberados no site.",
    "",
    "Itens:",
    ...itens.map(i => `• ${i.nome} — ${corTexto(i)}nº ${i.tamanho} — ${i.quantidade}x`)
  ];
  if (dataDesejada) linhas.push("", `Data em que eu gostaria de retirar: ${dataExtenso(dataDesejada)}`);
  linhas.push("", "Sei que para estender a reserva é cobrado um sinal. Pode me dizer o valor e como pagar?", `Nome: ${cliente.nome}`);
  if (cliente.telefone) linhas.push(`WhatsApp: ${cliente.telefone}`);
  return linhas.join("\n");
}

/* Conversa sobre um pedido que já existe (botão na aba Pedidos da conta): leva o código e o essencial. */
export function mensagemSobrePedido(pedido) {
  const entrega = pedido.tipo === "entrega";
  const itens = pedido.itens.map(i => `${i.quantidade}x ${i.nome} (${i.cor ? `${i.cor}, ` : ""}nº ${i.tamanho})`).join(", ");
  const linhas = [
    `Olá! Quero falar sobre o pedido ${pedido.codigo}.`,
    `Itens: ${itens}`,
    entrega ? "Tipo: entrega (Pix)" : `Tipo: retirada na loja em ${dataExtenso(pedido.dataRetirada)}`,
    `Total dos produtos: ${brl(pedido.total)}`,
    `Nome: ${pedido.cliente.nome}`
  ];
  return linhas.join("\n");
}

/* Cancelamento de um pedido ou reserva.
   - { pago: false } (padrão): a pessoa já cancelou pelo site; a mensagem só avisa a loja.
   - { pago: true }: o pedido já foi pago, então quem cancela é a loja; a mensagem pede o cancelamento e o reembolso. */
export function mensagemCancelamento(pedido, { pago = false } = {}) {
  const entrega = pedido.tipo === "entrega";
  const coisa = entrega ? "pedido" : "reserva";
  const itens = pedido.itens.map(i => `${i.quantidade}x ${i.nome} (${i.cor ? `${i.cor}, ` : ""}nº ${i.tamanho})`).join(", ");
  const linhas = [
    pago ? `Olá! Quero cancelar o pedido ${pedido.codigo}, que já está pago.` : `Olá! Cancelei ${entrega ? "o pedido" : "a reserva"} ${pedido.codigo} pelo site.`,
    `Itens: ${itens}`,
    entrega ? `Total dos produtos: ${brl(pedido.total)}` : `Retirada que eu tinha marcado: ${dataExtenso(pedido.dataRetirada)}`,
    pago ? "Pode me ajudar com o cancelamento e o reembolso do Pix?" : `Só estou avisando para vocês liberarem o ${coisa}.`,
    `Nome: ${pedido.cliente.nome}`
  ];
  return linhas.join("\n");
}

export const linkWhatsapp = texto => `https://wa.me/${CONFIG.whatsappLoja}?text=${encodeURIComponent(texto)}`;