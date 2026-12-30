/* Guarda o carrinho e o "Meu número" na conta (clientes/{uid}).
   O aparelho continua com uma cópia, que é o que as telas leem. */
import { lerLocal, gravarLocal, avisarMudanca, aoMudar } from "./estado.js";

const CARRINHO = "emilly-carrinho", NUMERO = "emilly-numero";
const DONO = "emilly-dono";          // de qual conta é a cópia deste aparelho (vazio = visitante)
const PENDENTE = "emilly-pendente";  // há mudança que ainda não chegou à nuvem

const copia = () => ({ carrinho: lerLocal(CARRINHO, []), numero: lerLocal(NUMERO, null) });
const linha = i => `${i.id}|${i.cor ?? ""}|${i.tamanho ?? ""}`;
let uid = null, enviado = "", carga = null;

async function enviar() {
  const atual = copia(), texto = JSON.stringify(atual);
  if (!uid || lerLocal(DONO, null) !== uid || texto === enviado) return;
  enviado = texto;
  gravarLocal(PENDENTE, true);
  try {
    const { db, F } = await import("./firebase.js");
    await F.setDoc(F.doc(db, "clientes", uid), atual, { merge: true });
    if (enviado === texto) gravarLocal(PENDENTE, false);
  } catch (e) { console.error(e); enviado = ""; }
}
aoMudar(enviar);

async function carregar(id) {
  const { db, F } = await import("./firebase.js");
  const nuvem = (await F.getDoc(F.doc(db, "clientes", id))).data() || {};
  const local = copia(), dono = lerLocal(DONO, null);
  let { carrinho = [], numero = null } = nuvem;
  if (!dono) {   // o que a pessoa juntou antes de entrar vai para a conta
    const ja = new Set(carrinho.map(linha));
    carrinho = [...carrinho, ...local.carrinho.filter(i => !ja.has(linha(i)))];
    if (!("numero" in nuvem)) numero = local.numero;
  } else if (dono === id && lerLocal(PENDENTE, false)) {
    ({ carrinho, numero } = local);
  }
  uid = id;
  enviado = JSON.stringify({ carrinho: nuvem.carrinho, numero: nuvem.numero });
  gravarLocal(DONO, id);
  gravarLocal(CARRINHO, carrinho);
  gravarLocal(NUMERO, numero);
  avisarMudanca();   // atualiza a tela e envia o que mudou
}

/* chamada ao entrar e em cada página aberta com a conta */
export function sincronizar(id) {
  if (!carga || carga.id !== id) {
    carga = { id, fim: carregar(id).catch(e => { console.error(e); carga = null; }) };
  }
  return carga.fim;
}

/* ao sair, o aparelho não fica com as coisas da conta */
export function esquecer() {
  if (!lerLocal(DONO, null)) return;
  uid = null; carga = null; enviado = "";
  try { [CARRINHO, NUMERO, DONO, PENDENTE, "emilly-compra-agora"].forEach(c => localStorage.removeItem(c)); } catch { /* navegador bloqueou */ }
  avisarMudanca();
}