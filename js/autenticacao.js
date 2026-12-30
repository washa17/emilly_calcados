/* Emilly Calçados · autenticacao.js
   ÚNICO ponto de acesso ao login. Hoje simula as respostas (demonstração) e guarda a sessão
   neste aparelho; com o Firebase Authentication pronto, só o corpo destas funções muda.
   A senha nunca é guardada. */
import { CONFIG } from "./config.js";
import { lerLocal, gravarLocal, avisarMudanca } from "./estado.js";
import { formatarCep } from "./endereco.js";
import { sincronizar, esquecer } from "./sincronia.js";

const SESSAO = "emilly-sessao";            // quem está logado: { nome, email, telefone, criadoEm, enderecos }
const CONTAS = "emilly-contas";            // (só na demonstração) contas criadas neste aparelho
const BOAS_VINDAS = "emilly-boas-vindas";  // "entrou" ou "criou": a tela da conta lê uma vez e apaga

const espera = ms => new Promise(r => setTimeout(r, ms));
/* com as chaves em config.js o login é de verdade; sem elas, continua em demonstração */
export const REAL = !!CONFIG.firebase.apiKey;
const fb = () => import("./firebase.js");
/* o mesmo e-mail é sempre a mesma conta, com maiúsculas, minúsculas ou espaços */
const limparEmail = email => email.trim().toLowerCase();
let ligarDepois = null;   // credencial do Google esperando a pessoa confirmar a senha

const ERROS = {
  "auth/invalid-credential": "E-mail ou senha incorretos. Se você criou a conta com o Google, toque em Continuar com Google.",
  "auth/email-already-in-use": "Esse e-mail já tem conta. Toque em Entrar ou em Continuar com Google.",
  "auth/popup-blocked": "O navegador bloqueou a janela do Google. Libere os pop-ups e toque de novo.",
  "auth/operation-not-supported-in-this-environment": "Abra o site no Chrome ou no Safari para entrar com o Google.",
  "auth/weak-password": "Escolha uma senha com pelo menos 6 caracteres.",
  "auth/too-many-requests": "Muitas tentativas. Espere alguns minutos.",
  "auth/network-request-failed": "Sem internet. Confira a conexão."
};
const tentar = async fn => {
  try { return await fn(); }
  catch (e) { console.error(e); throw new Error(ERROS[e.code] || "Não deu certo agora. Tente de novo."); }
};

/* carrinho e número são cuidados pela sincronia.js */
const semCompras = ({ carrinho, numero, ...resto } = {}) => resto;

async function perfilDe(user) {
  const { db, F } = await fb();
  const doc = await F.getDoc(F.doc(db, "clientes", user.uid));
  return { nome: user.displayName || nomeDoEmail(user.email), telefone: "", criadoEm: user.metadata.creationTime, enderecos: [], ...semCompras(doc.data()), uid: user.uid, email: user.email };
}

/* mantém a sessão guardada igual à do Firebase */
if (REAL) fb().then(({ auth, A }) => A.onAuthStateChanged(auth, async user => {
  const antes = lerLocal(SESSAO, null);
  if (!user) { esquecer(); if (antes) { localStorage.removeItem(SESSAO); avisarMudanca(); } return; }
  sincronizar(user.uid);
  const perfil = await perfilDe(user);
  if (JSON.stringify(antes) !== JSON.stringify(perfil)) { gravarLocal(SESSAO, perfil); avisarMudanca(); }
})).catch(e => console.error(e));

/* ---------- Sessão ---------- */
export const usuarioAtual = () => lerLocal(SESSAO, null);

/* Identificação de quem está logado (pedidos, pontos e cupons guardam isto em `clienteId`).
   Hoje é o e-mail; com o Firebase Authentication passa a ser o uid. */
export const idDoCliente = () => usuarioAtual()?.uid ?? usuarioAtual()?.email ?? null;

function abrirSessao(perfil, como) {
  gravarLocal(SESSAO, perfil);
  try { sessionStorage.setItem(BOAS_VINDAS, como); } catch { /* navegador bloqueou */ }
  avisarMudanca();
  return perfil;
}

/* "criou", "entrou" ou null. Lê uma vez só, para a mensagem de boas-vindas não repetir. */
export function lerBoasVindas() {
  try {
    const v = sessionStorage.getItem(BOAS_VINDAS);
    sessionStorage.removeItem(BOAS_VINDAS);
    return v;
  } catch { return null; }
}

/* na demonstração não existe nome vindo de um banco: usa a parte antes do @ ("ana.silva@..." → "Ana Silva") */
const nomeDoEmail = email => {
  const partes = email.split("@")[0].replace(/\d+/g, "").split(/[._\-+]+/).filter(Boolean);
  return partes.length ? partes.map(p => p[0].toUpperCase() + p.slice(1)).join(" ") : "Cliente";
};

/* ---------- Entrar, criar conta, sair ---------- */
export async function entrar({ email, senha }) {
  if (REAL) return tentar(async () => {
    const { auth, A } = await fb();
    const { user } = await A.signInWithEmailAndPassword(auth, limparEmail(email), senha);
    if (ligarDepois && ligarDepois.email === user.email) {
      await A.linkWithCredential(user, ligarDepois.credencial).catch(e => console.error(e));
      ligarDepois = null;
    }
    await sincronizar(user.uid);
    return abrirSessao(await perfilDe(user), "entrou");
  });
  await espera(1100);
  const chave = limparEmail(email);
  const contas = lerLocal(CONTAS, {});
  const perfil = contas[chave] || { nome: nomeDoEmail(chave), email: chave, telefone: "", criadoEm: new Date().toISOString() };
  contas[chave] = perfil;
  gravarLocal(CONTAS, contas);
  return abrirSessao(perfil, "entrou");
}

export async function criarConta({ nome, telefone, email, senha, endereco = null }) {
  if (REAL) return tentar(async () => {
    const { auth, A, db, F } = await fb();
    const { user } = await A.createUserWithEmailAndPassword(auth, limparEmail(email), senha);
    const dados = { nome: nome.trim(), telefone, criadoEm: new Date().toISOString(), enderecos: endereco ? [novoEndereco(endereco)] : [] };
    await F.setDoc(F.doc(db, "clientes", user.uid), dados, { merge: true });
    await sincronizar(user.uid);
    await A.sendEmailVerification(user).catch(e => console.error(e));
    return abrirSessao({ ...dados, uid: user.uid, email: user.email }, "criou");
  });
  await espera(1300);
  const chave = limparEmail(email);
  const perfil = { nome: nome.trim(), email: chave, telefone, criadoEm: new Date().toISOString(), enderecos: endereco ? [novoEndereco(endereco)] : [] };
  gravarLocal(CONTAS, { ...lerLocal(CONTAS, {}), [chave]: perfil });
  return abrirSessao(perfil, "criou");
}

/* Entra (ou cria a conta) com o Google. O Firebase usa a mesma conta do e-mail que já existir.
   Devolve null se a pessoa fechar a janela. */
export async function entrarComGoogle() {
  const { auth, A, db, F } = await fb();
  const provedor = new A.GoogleAuthProvider();
  provedor.setCustomParameters({ prompt: "select_account" });
  let user;
  try {
    ({ user } = await A.signInWithPopup(auth, provedor));
  } catch (e) {
    if (["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"].includes(e.code)) return null;
    console.error(e);
    if (e.code === "auth/account-exists-with-different-credential") {
      ligarDepois = { email: e.customData?.email?.toLowerCase(), credencial: A.GoogleAuthProvider.credentialFromError(e) };
      throw new Error("Esse e-mail já tem conta com senha. Entre com a senha uma vez para ligar o Google.");
    }
    throw new Error(ERROS[e.code] || "Não deu certo agora. Tente de novo.");
  }
  return tentar(async () => {
    const ref = F.doc(db, "clientes", user.uid);
    const nova = !(await F.getDoc(ref)).data()?.criadoEm;
    if (nova) await F.setDoc(ref, { nome: user.displayName || nomeDoEmail(user.email), telefone: "", criadoEm: new Date().toISOString(), enderecos: [] }, { merge: true });
    await sincronizar(user.uid);
    return abrirSessao(await perfilDe(user), nova ? "criou" : "entrou");
  });
}

export async function sair() {
  if (REAL) { const { auth, A } = await fb(); await A.signOut(auth); esquecer(); }
  else await espera(450);
  try { localStorage.removeItem(SESSAO); } catch { /* navegador bloqueou */ }
  avisarMudanca();
}

/* ---------- Dados da conta ---------- */
export async function atualizarPerfil({ nome, telefone }) {
  await espera(700);
  const atual = usuarioAtual();
  if (!atual) throw new Error("Sua sessão terminou. Entre de novo.");
  return gravarPerfil({ ...atual, nome: nome.trim(), telefone: telefone.trim() });
}

/* ---------- Endereços (a pessoa pode ter vários, cada um com o seu nome: Casa, Trabalho...) ---------- */
/* { id, apelido, cep, rua, numero, complemento, bairro, cidade, uf } */
const limpar = e => ({
  apelido: e.apelido.trim(), cep: formatarCep(e.cep), rua: e.rua.trim(), numero: e.numero.trim(),
  complemento: (e.complemento || "").trim(), bairro: e.bairro.trim(), cidade: e.cidade.trim(), uf: e.uf.trim().toUpperCase()
});
const novoEndereco = e => ({ id: `end-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, ...limpar(e) });

/* grava o perfil na sessão e, na demonstração, na conta guardada neste aparelho */
async function gravarPerfil(novo) {
  if (REAL) await tentar(async () => {
    const { db, F } = await fb();
    const { uid, email, ...dados } = novo;
    await F.setDoc(F.doc(db, "clientes", uid), dados, { merge: true });
  });
  gravarLocal(SESSAO, novo);
  const contas = lerLocal(CONTAS, {});
  if (contas[novo.email]) gravarLocal(CONTAS, { ...contas, [novo.email]: novo });
  avisarMudanca();
  return novo;
}
function exigirSessao() {
  const atual = usuarioAtual();
  if (!atual) throw new Error("Sua sessão terminou. Entre de novo.");
  return { ...atual, enderecos: atual.enderecos ?? [] };   // contas antigas ainda não têm a lista
}

export const listarEnderecos = () => usuarioAtual()?.enderecos ?? [];

/* sem `id` cria um endereço novo; com `id` troca os dados do que já existe */
export async function salvarEndereco(dados) {
  await espera(600);
  const atual = exigirSessao();
  const existe = dados.id && atual.enderecos.some(e => e.id === dados.id);
  const salvo = existe ? { id: dados.id, ...limpar(dados) } : novoEndereco(dados);
  const enderecos = existe ? atual.enderecos.map(e => e.id === salvo.id ? salvo : e) : [...atual.enderecos, salvo];
  await gravarPerfil({ ...atual, enderecos });
  return salvo;
}

/* devolve o endereço removido e a posição que ele tinha, para o "Desfazer" poder pô-lo de volta */
export async function removerEndereco(id) {
  await espera(400);
  const atual = exigirSessao();
  const indice = atual.enderecos.findIndex(e => e.id === id);
  if (indice < 0) throw new Error("Esse endereço já não existe.");
  const removido = atual.enderecos[indice];
  await gravarPerfil({ ...atual, enderecos: atual.enderecos.filter(e => e.id !== id) });
  return { removido, indice };
}

export async function restaurarEndereco(endereco, indice) {
  const atual = exigirSessao();
  if (atual.enderecos.some(e => e.id === endereco.id)) return;
  const enderecos = [...atual.enderecos];
  enderecos.splice(Math.min(indice, enderecos.length), 0, endereco);
  await gravarPerfil({ ...atual, enderecos });
}

export async function recuperarSenha(email) {
  if (REAL) return tentar(async () => {
    const { auth, A } = await fb();
    await A.sendPasswordResetEmail(auth, limparEmail(email));
    return { demo: false };
  });
  await espera(1000);
  return { demo: true };
}