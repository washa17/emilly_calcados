/* Dados da equipe. As permissões de verdade são conferidas pelo firestore.rules. */
import { REAL } from "./autenticacao.js";

/* estado: "demo", "fora" (sem login), "verificar", "sem" (não é da equipe) ou "ok" */
const GUARDADA = "emilly-ficha";

/* escreve o objeto sempre na mesma ordem: o banco pode devolver os campos embaralhados,
   e isso não pode contar como mudança */
const assinatura = v => JSON.stringify(v, (_, x) =>
  x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);

/* abre na hora com a ficha desta sessão e confere no banco por trás */
export async function minhaFicha() {
  if (!REAL) return { estado: "demo" };
  const { auth, A, db, F } = await import("./firebase.js");
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    /* sem login no Firebase: apaga a sessão antiga, senão entrar.html manda de volta para o painel sem parar */
    localStorage.removeItem("emilly-sessao");
    return { estado: "fora" };
  }
  /* só vai à rede quando o token guardado ainda não diz que o e-mail foi confirmado */
  if (!(await user.getIdTokenResult()).claims.email_verified) {
    await user.reload();
    if (!user.emailVerified) return { estado: "verificar", reenviar: () => A.sendEmailVerification(user) };
    await user.getIdToken(true);
  }
  const email = user.email.toLowerCase();
  const buscar = async () => {
    const doc = await F.getDocFromServer(F.doc(db, "equipe", email));
    if (!doc.exists() || doc.data().ativo !== true) { sessionStorage.removeItem(GUARDADA); localStorage.removeItem("emilly-equipe"); return { estado: "sem" }; }
    localStorage.setItem("emilly-equipe", email);   // o botão "Modo loja" aparece na hora
    const ficha = { estado: "ok", email, ...doc.data() };
    sessionStorage.setItem(GUARDADA, JSON.stringify(ficha));
    return ficha;
  };
  const antes = JSON.parse(sessionStorage.getItem(GUARDADA) || "null");
  if (antes?.email !== email) return buscar();
  /* se o acesso ou as permissões mudaram, recarrega a tela */
  buscar().then(f => { if (assinatura(f) !== assinatura(antes)) location.reload(); }, e => console.warn(e));
  return antes;
}

export async function listarEquipe() {
  const { db, F } = await import("./firebase.js");
  const lista = await F.getDocs(F.collection(db, "equipe"));
  return lista.docs.map(d => ({ email: d.id, ...d.data() }));
}

/* cria ou altera uma ficha e anota no histórico, tudo de uma vez */
export async function salvarPessoa({ email, ...dados }, nova, quem) {
  const { db, F } = await import("./firebase.js");
  const ficha = F.doc(db, "equipe", email);
  if (nova && (await F.getDoc(ficha)).exists()) throw new Error("Esse e-mail já está na equipe.");
  const lote = F.writeBatch(db);
  lote.set(ficha, dados);
  lote.set(F.doc(F.collection(db, "auditoria")), {
    quem, quando: F.serverTimestamp(), area: "equipe",
    oque: `${nova ? "convidou" : dados.ativo ? "alterou" : "desativou"} ${email}`
  });
  await lote.commit();
}

export async function listarHistorico(quantos = 20) {
  const { db, F } = await import("./firebase.js");
  const r = await F.getDocs(F.query(F.collection(db, "auditoria"), F.orderBy("quando", "desc"), F.limit(quantos)));
  return r.docs.map(d => d.data());
}