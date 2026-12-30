/* Tela: loja fechada (fechado.html). Se o site voltar, ou se for da equipe, segue para o início. */
import { CONFIG } from "./config.js";
import { usuarioAtual, sair } from "./autenticacao.js";
import { minhaFicha } from "./equipe.js";

const login = document.querySelector("#login");
document.querySelector("#zap").href = `https://wa.me/${CONFIG.whatsappLoja}`;
/* tocar na porta faz ela tremer, como porta trancada */
const porta = document.querySelector("#porta");
porta.onclick = () => {
  porta.classList.remove("treme");
  void porta.offsetWidth;
  porta.classList.add("treme");
  navigator.vibrate?.(30);
};

if (usuarioAtual()) login.textContent = "Entrar com outra conta";

/* quem já está logado precisa sair antes: senão entrar.html manda de volta para cá */
login.onclick = async e => {
  e.preventDefault();
  if (usuarioAtual()) await sair().catch(erro => console.warn(erro));
  location.href = login.href;
};

const entrarNoSite = () => { localStorage.removeItem("emilly-fechado"); location.replace("index.html"); };

async function iniciar() {
  const { db, F } = await import("./firebase.js");
  F.onSnapshot(F.doc(db, "loja", "site"), async d => {
    if (d.data()?.ativo !== false) return entrarNoSite();
    if (d.data().mensagem) document.querySelector("#mensagem").textContent = d.data().mensagem;
    const eu = await minhaFicha().catch(() => ({}));
    if (eu.estado === "ok") entrarNoSite();
  }, e => console.warn(e));
}
if (CONFIG.firebase.apiKey) iniciar().catch(e => console.warn(e));
