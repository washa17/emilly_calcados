/* Muda o status de um pedido da loja. Usado em Pedidos e em Retiradas. */
import { STATUS_ROTULOS } from "./pedidos.js";
import { PIX_PRAZO_HORAS } from "./config.js";
import { conferirCupom } from "./cupom-conferir.js";

const SEGUINTE = { aguardando: "pago", pago: "enviado", enviado: "entregue", reservado: "retirado" };
const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/* muda o pedido e o estoque juntos: ou tudo, ou nada.
   Confirmar reserva o par (r). Pago ou retirado dá baixa (d e r). Cancelar devolve. */
export async function mudar(fb, eu, codigo, acao, de, rastreio = "") {
  const { db, F } = fb;
  /* o cupom do pedido vem do celular da cliente: busca o verdadeiro antes de confirmar */
  const cupomReal = acao !== "cancelar" && de === "solicitado" ? await conferirCupom(fb, codigo) : null;
  return F.runTransaction(db, async t => {
    const ref = F.doc(db, "pedidos", codigo), p = (await t.get(ref)).data();
    if (p.status !== de) throw new Error("Esse pedido já mudou.");
    const cancelar = acao === "cancelar", confirmar = !cancelar && de === "solicitado";
    const novo = cancelar ? "cancelado" : confirmar ? (p.tipo === "entrega" ? "aguardando" : "reservado") : SEGUINTE[de];
    const baixar = novo === "pago" || novo === "retirado";
    const mexe = confirmar || baixar || (cancelar && (p.reservou || p.baixou));
    const modelos = new Map();
    if (mexe) for (const i of p.itens) {
      if (!modelos.has(i.id)) {
        const d = await t.get(F.doc(db, "modelos", i.id));
        if (d.exists()) modelos.set(i.id, d.data());
        else if (confirmar) throw new Error(`${i.nome} não existe mais no catálogo.`);
      }
      const m = modelos.get(i.id);
      if (!m) continue;
      const n = (i.cor ? m.cores.find(c => c.nome === i.cor) : m.cores[0])?.estoque[i.tamanho];
      if (confirmar) {
        if (!Number.isInteger(i.quantidade) || i.quantidade < 1) throw new Error("Quantidade inválida no pedido.");
        if (!n || n.d - n.r < i.quantidade) throw new Error(`Sem estoque: ${i.nome}, nº ${i.tamanho}.`);
        if (i.preco !== m.preco) throw new Error(`O preço de ${i.nome} no catálogo é ${brl(m.preco)}, diferente do pedido. Recuse e peça um pedido novo.`);
        n.r += i.quantidade;
      } else if (!n) continue;
      else if (baixar) { n.d = Math.max(0, n.d - i.quantidade); if (p.reservou) n.r = Math.max(0, n.r - i.quantidade); }
      else if (p.baixou) n.d += i.quantidade;
      else n.r = Math.max(0, n.r - i.quantidade);
    }
    /* o total vem do celular da cliente: a loja refaz a soma antes de aceitar */
    if (confirmar) {
      const soma = p.itens.reduce((v, i) => v + i.preco * i.quantidade, 0);
      if (![soma, p.desconto, p.total].every(Number.isFinite) || p.total < 0) throw new Error("Os valores desse pedido são inválidos. Recuse o pedido.");
      let teto = 0;
      if (p.cupom) {
        if (!cupomReal || p.cupom.codigo !== cupomReal.codigo) throw new Error("O cupom desse pedido não confere. Recuse e peça um pedido novo.");
        if (soma < cupomReal.minimo) throw new Error("A compra não atinge o mínimo do cupom. Recuse o pedido.");
        teto = Math.min(soma, cupomReal.tipo === "percentual" ? soma * cupomReal.valor / 100 : cupomReal.valor);
      }
      if (p.desconto < 0 || p.desconto > teto + .01 || Math.abs(soma - p.desconto - p.total) > .01)
        throw new Error("O total desse pedido não confere. Recuse e peça um pedido novo.");
    }
    const agora = new Date();
    modelos.forEach((m, id) => t.update(F.doc(db, "modelos", id), { cores: m.cores }));
    t.update(ref, {
      status: novo, atualizadoEm: agora.toISOString(),
      ...(confirmar ? { reservou: true } : {}),
      ...(confirmar && p.tipo === "entrega" ? { expiraEm: new Date(+agora + PIX_PRAZO_HORAS * 3600000).toISOString() } : {}),
      ...(baixar ? { reservou: false, baixou: true, pagoEm: agora.toISOString() } : {}),
      ...(novo === "enviado" ? { rastreio: rastreio.trim() || null } : {}),
      ...(cancelar ? { canceladoPor: "loja", reservou: false, baixou: false } : {})
    });
    t.set(F.doc(F.collection(db, "auditoria")), { quem: eu.email, area: "pedidos", oque: `marcou ${codigo} como ${STATUS_ROTULOS[novo]}`, quando: F.serverTimestamp() });
  });
}

