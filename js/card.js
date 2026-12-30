/* Card de produto + botão do carrinho (a pegada). Tocar nela põe o modelo no carrinho, sem número;
   tocar de novo tira. O número a pessoa escolhe depois, no carrinho. */
import { brl, esc, desconto } from "./format.js";
import { modeloNoCarrinho, adicionarItem, removerModelo, listarItens, definirItens } from "./carrinho.js";
import { aoMudar } from "./estado.js";
import { slot } from "./foto.js";
import { pegadaSvg } from "./simbolos.js";
import { avisar } from "./toast.js";
import { carimbar } from "./movimento.js";

/* compacto: versão para grades de duas colunas no celular (o CSS decide quando aplicar) */
export function card(m, { compacto = false } = {}) {
  const pct = desconto(m.preco, m.precoAntigo);
  const nome = esc(m.nome);
  const destino = `produto.html?id=${encodeURIComponent(m.id)}`;
  const noCarrinho = modeloNoCarrinho(m.id);

  const selo = m.esgotado ? `<span class="card__selo">Esgotado</span>`
    : m.lancamento ? `<span class="card__selo"><span class="selo__longo">Lançamento</span><span class="selo__curto" aria-hidden="true">Novo</span></span>`
    : pct ? `<span class="card__selo card__selo--oferta" data-pct="${pct}">-${pct}%</span>` : "";

  const tamanhos = m.numeracoes.map(n =>
    `<li${n.disponivel ? "" : ' class="off"'}>${n.tamanho}${n.disponivel ? "" : '<span class="sr-only"> esgotado</span>'}</li>`).join("");

  return `<article class="card${m.esgotado ? " card--esgotado" : ""}${m.destaque ? " card--destaque" : ""}${compacto ? " card--compacto" : ""}">
  ${selo}
  <button class="card__fav" type="button" data-fav="${esc(m.id)}" data-nome="${nome}" aria-pressed="${noCarrinho}" aria-label="Colocar ${nome} no carrinho">${pegadaSvg("")}<span>${noCarrinho ? "No carrinho" : "Adicionar"}</span></button>
  <a class="card__img" href="${destino}" aria-label="${nome}">${slot(m.miniatura, m.nome)}</a>
  <div class="card__info">
    <div class="card__meta"><span>${esc(m.marca)}</span><span>${esc(m.categoria)}</span></div>
    <h3>${nome}</h3>
    <ul class="card__tam" aria-label="Numerações">${tamanhos}</ul>
    <div class="card__preco-linha"><span class="card__preco">${brl(m.preco)}</span>${m.precoAntigo ? `<s class="card__antigo">${brl(m.precoAntigo)}</s>` : ""}</div>
  </div>
  ${m.esgotado ? `<span class="card__ir" aria-disabled="true">Esgotado</span>` : `<a class="card__ir" href="${destino}"><span class="btn__corte"><span class="btn__txt" data-txt="Ver produto">Ver produto</span></span></a>`}
</article>`;
}

/* Cards de esqueleto enquanto os dados carregam */
export const cardsCarregando = n =>
  Array.from({ length: n }, () => `<article class="card card--carregando"><div class="slot esqueleto"></div></article>`).join("");

/* Uma única escuta cuida de todas as pegadas da página */
const rotular = (botao, no) => {
  botao.setAttribute("aria-pressed", no);
  botao.querySelector("span").textContent = no ? "No carrinho" : "Adicionar";
};
const sincronizar = () => document.querySelectorAll("[data-fav]").forEach(b => rotular(b, modeloNoCarrinho(b.dataset.fav)));

let ativo = false;
export function ativarCarrinho() {
  if (ativo) return;
  ativo = true;
  document.addEventListener("click", async e => {
    const botao = e.target.closest("[data-fav]");
    if (!botao) return;
    const id = botao.dataset.fav, nome = botao.dataset.nome;
    const antes = listarItens();
    const estava = antes.some(i => i.id === id);
    if (estava) await removerModelo(id); else await adicionarItem({ id });
    sincronizar();
    const desfazer = async () => { await definirItens(antes); sincronizar(); };
    if (estava) { avisar(`${nome} saiu do carrinho`, { acao: { texto: "Desfazer", fn: desfazer } }); return; }
    carimbar(botao);
    avisar(`${nome} no carrinho`, { acao: { texto: "Desfazer", fn: desfazer } });
  });
  aoMudar(sincronizar);                                            // mudou em outra aba ou tela
  addEventListener("pageshow", e => { if (e.persisted) sincronizar(); });   // voltou com a página guardada pelo navegador
}
/* nome antigo: as outras telas (início, loja, conta) continuam chamando assim */
export const ativarFavoritos = ativarCarrinho;
