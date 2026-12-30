/* Aviso rápido na parte de baixo da tela, com botão de ação opcional (ex.: Desfazer). */
let el, texto, botao, timer, acaoAtual;

function montar() {
  el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  el.innerHTML = `<span class="toast__texto"></span><button type="button" class="toast__acao" hidden></button>`;
  document.body.append(el);
  texto = el.querySelector(".toast__texto");
  botao = el.querySelector(".toast__acao");
  botao.addEventListener("click", () => { const fn = acaoAtual; esconder(); fn?.(); });
}

function esconder() { clearTimeout(timer); el.classList.remove("toast--visivel"); }

export function avisar(mensagem, { acao } = {}) {
  if (!el) montar();
  clearTimeout(timer);
  texto.textContent = mensagem;
  acaoAtual = acao?.fn;
  botao.hidden = !acao;
  if (acao) botao.textContent = acao.texto;
  requestAnimationFrame(() => el.classList.add("toast--visivel"));
  timer = setTimeout(esconder, acao ? 5000 : 2600);
}
