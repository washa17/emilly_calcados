/* Vitrines do Início. Usado pela loja (ler) e pelo painel (ler e salvar). */
import { REAL } from "./autenticacao.js";
export { REAL };

export async function lerVitrines() {
  if (!REAL) return {};
  const { db, F } = await import("./firebase.js");
  const r = await F.getDocs(F.collection(db, "vitrines"));
  return Object.fromEntries(r.docs.map(d => [d.id, d.data()]));
}

/* o que aparece em cada vitrine; esgotado nunca entra, e oculto nem chega aqui */
export function escolher(nome, cfg, modelos) {
  const tem = modelos.filter(m => !m.esgotado);
  if (nome === "ofertas") {
    const ordem = id => { const i = cfg?.ids.indexOf(id) ?? -1; return i < 0 ? 999 : i; };
    return tem.filter(m => m.precoAntigo && !cfg?.fora?.includes(m.id)).sort((a, b) => ordem(a.id) - ordem(b.id));
  }
  /* lista salva em que nenhum modelo existe mais (códigos antigos de exemplo) vale como não montada */
  if (cfg?.ids?.length && !cfg.ids.some(id => modelos.some(m => m.id === id))) cfg = null;
  const lista = cfg ? cfg.ids.map(id => tem.find(m => m.id === id)).filter(Boolean)
    : nome === "lancamentos" ? tem.filter(m => m.lancamento) : tem;   // ainda não montada
  return nome === "lancamentos" ? lista : lista.slice(0, 3);
}

export async function salvarVitrine(nome, dados, quem) {
  const { db, F } = await import("./firebase.js");
  const lote = F.writeBatch(db);
  lote.set(F.doc(db, "vitrines", nome), dados);
  lote.set(F.doc(F.collection(db, "auditoria")), { quem, area: "inicio", oque: `mudou a vitrine ${nome}`, quando: F.serverTimestamp() });
  await lote.commit();
}
