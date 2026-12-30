/* Controle de navegação entre as telas.
   PRONTAS lista as páginas que já existem. Links para telas ainda não construídas
   mostram um aviso em vez de abrir uma página inexistente.
   Ao terminar uma tela, acrescente o nome dela aqui. */
import { avisar } from "./toast.js";
import { ativarTransicao } from "./transicao.js";

export const PRONTAS = new Set(["index.html", "loja.html", "entrar.html", "recuperar-senha.html", "produto.html", "privacidade.html", "conta.html", "carrinho.html", "pagamento.html", "passos.html", "trocas.html", "painel.html", "404.html", "contato.html"]);
const MENSAGEM = "Esta tela ainda vai ser construída.";

/* ---------- Entrar e voltar ---------- */
/* Quem precisa entrar no meio de um caminho (ex.: tocou em Comprar sem conta) vai para entrar.html
   com ?voltar=<página>, e depois de entrar ou criar a conta volta para ela. */
const DESTINO_OK = /^[a-z0-9-]+\.html(\?[\w=&%.-]*)?(#[\w-]*)?$/i;   // só páginas deste site, nunca endereço de fora

export const urlDeEntrada = (voltar = location.pathname.split("/").pop() + location.search) =>
  `entrar.html?voltar=${encodeURIComponent(voltar)}`;

export function destinoDoLogin(padrao = "conta.html") {
  const v = new URLSearchParams(location.search).get("voltar");
  if (!v || !DESTINO_OK.test(v)) return padrao;
  const nome = v.split(/[?#]/)[0];
  return nome !== "entrar.html" && PRONTAS.has(nome) ? v : padrao;
}

export function ativarRotas() {
  ativarTransicao();   // card → produto (precisa registrar o clique antes do aviso de "tela em construção")
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;

    if (a.hasAttribute("data-em-breve")) { e.preventDefault(); avisar(MENSAGEM); return; }

    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;
    const nome = url.pathname.split("/").pop() || "index.html";
    if (!nome.endsWith(".html") || PRONTAS.has(nome)) return;

    e.preventDefault();
    avisar(MENSAGEM);
  });
}