/* Confere, no painel, o cupom usado num pedido. Nada do que o pedido diz sobre o cupom é aceito:
   os valores vêm do banco (cupons da loja) ou são refeitos pelos pedidos pagos (cupons de pontos). */
import { carregarRegra, movimentosDePontos } from "./cupons.js";

const EM_USO = ["aguardando", "reservado", "pago", "enviado", "entregue", "retirado"];
const FOLGA = 48 * 3600000;   // cupom que venceu enquanto o pedido esperava a confirmação

export async function conferirCupom({ db, F }, codigoPedido) {
  const pedido = (await F.getDoc(F.doc(db, "pedidos", codigoPedido))).data();
  if (!pedido?.cupom) return null;
  const codigo = pedido.cupom.codigo;
  if (typeof codigo !== "string" || !/^[A-Z0-9_-]{1,40}$/.test(codigo)) throw new Error("Código de cupom inválido. Recuse o pedido.");

  const r = await F.getDocs(F.query(F.collection(db, "pedidos"), F.where("clienteId", "==", pedido.clienteId)));
  const outros = r.docs.map(d => d.data()).filter(p => p.codigo !== codigoPedido);

  let cupom;
  if (codigo.startsWith("PASSOS-")) {
    await carregarRegra();
    cupom = movimentosDePontos(outros, pedido.clienteId).cupons.find(c => c.codigo === codigo);
  } else {
    const d = await F.getDoc(F.doc(db, "cupons", codigo));
    cupom = d.exists() ? d.data() : null;
  }

  const recusar = motivo => { throw new Error(`Cupom ${codigo} ${motivo}. Recuse o pedido.`); };
  if (!cupom) recusar("não existe");
  if (!cupom.ativo) recusar("está desligado");
  if (cupom.clienteId && cupom.clienteId !== pedido.clienteId) recusar("é de outra cliente");
  if (!(new Date(cupom.validade).getTime() + FOLGA >= Date.now())) recusar("está vencido");
  if (outros.filter(p => EM_USO.includes(p.status) && p.cupom?.codigo === codigo).length >= cupom.usoMax) recusar("já foi usado");
  return cupom;
}
