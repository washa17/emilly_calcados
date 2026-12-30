/* Modelos no Firestore. Toda mudança entra no histórico. */
const fb = () => import("./firebase.js");

export async function listarModelos() {
  const { db, F } = await fb();
  return (await F.getDocs(F.collection(db, "modelos"))).docs.map(d => ({ id: d.id, ...d.data() }));
}

async function gravar(id, quem, oque, mudar) {
  const { db, F } = await fb();
  const ref = id ? F.doc(db, "modelos", id) : F.doc(F.collection(db, "modelos"));
  const lote = F.writeBatch(db);
  mudar(lote, ref);
  lote.set(F.doc(F.collection(db, "auditoria")), { quem, oque, area: "catalogo", quando: F.serverTimestamp() });
  await lote.commit();
}

/* ao editar, o "reservado" que vale é o do banco, para não apagar uma reserva feita enquanto a tela estava aberta */
export async function salvarModelo({ id, ...dados }, quem) {
  if (!id) return gravar(id, quem, `salvou ${dados.nome}`, (l, r) => l.set(r, dados));
  const { db, F } = await fb();
  const ref = F.doc(db, "modelos", id);
  await F.runTransaction(db, async t => {
    const atual = (await t.get(ref)).data();
    const saiu = atual?.cores.filter(x => !dados.cores.some(c => c.codigo === x.codigo)) || [];
    if (saiu.some(x => Object.values(x.estoque).some(e => e.r > 0))) throw new Error("reservada");
    for (const c of dados.cores) {
      const antes = atual?.cores.find(x => x.codigo === c.codigo);
      for (const [n, e] of Object.entries(c.estoque)) { e.r = antes?.estoque[n]?.r || 0; e.d = Math.max(e.d, e.r); }
    }
    t.set(ref, dados);
    t.set(F.doc(F.collection(db, "auditoria")), { quem, oque: `salvou ${dados.nome}`, area: "catalogo", quando: F.serverTimestamp() });
  });
}
/* muda só o campo publicado, sem mexer no estoque */
export const desocultarModelo = (m, quem) => gravar(m.id, quem, `desocultou ${m.nome}`, (l, r) => l.update(r, { publicado: true }));
export const excluirModelo = (m, quem) => gravar(m.id, quem, `excluiu ${m.nome}`, (l, r) => l.delete(r));