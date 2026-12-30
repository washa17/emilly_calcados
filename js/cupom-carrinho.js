/* Caixa de cupom dentro do resumo do Carrinho. */
import { $ } from "./dom.js";
import { brl, esc } from "./format.js";
import { listarCupons, validarCupom, calcularDesconto } from "./cupons.js";
import { lerCupomEscolhido, guardarCupomEscolhido } from "./cupom-escolhido.js";
import { usuarioAtual } from "./autenticacao.js";
import { urlDeEntrada } from "./rotas.js";
import { avisar } from "./toast.js";

const texto = c => c.tipo === "percentual" ? `${c.valor}% de desconto` : `${brl(c.valor)} de desconto`;

export function montarCupomCarrinho(antesDe, subtotal, aoMudar) {
  const caixa = document.createElement("section");
  caixa.className = "cupom";
  caixa.setAttribute("aria-label", "Cupom de desconto");
  antesDe.before(caixa);
  let cupom = null, lista = [];
  const desconto = () => cupom && subtotal() >= (cupom.minimo || 0) ? calcularDesconto(cupom, subtotal()) : 0;

  if (!usuarioAtual()) {
    caixa.innerHTML = `<a class="cupom__abrir" href="${urlDeEntrada("carrinho.html")}"><span>Usar cupom</span><small>entre na conta</small></a>`;
    return { desconto, codigo: () => "" };
  }
  caixa.innerHTML = `<button class="cupom__abrir" type="button" aria-expanded="false"><span>Usar cupom</span><small></small></button>
    <div class="cupom__corpo" hidden><ul class="cupom__lista"></ul>
      <form class="cupom__form" novalidate><label for="cart-cupom">Tenho um código</label>
        <div class="cupom__campo"><input id="cart-cupom" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false">
        <button class="btn btn--tinta" type="submit"><span class="btn__corte"><span class="btn__txt" data-txt="Aplicar">Aplicar</span></span></button></div>
        <small class="erro" role="alert"></small></form></div>
    <div class="cupom__aplicado" hidden><p><b></b><span></span></p><button class="lnk" type="button">Remover</button></div>`;
  const abrir = $(".cupom__abrir", caixa), corpo = $(".cupom__corpo", caixa), ok = $(".cupom__aplicado", caixa);
  const abre = v => { corpo.hidden = !v; abrir.setAttribute("aria-expanded", v); };

  function pintar() {
    abrir.hidden = !!cupom;
    ok.hidden = !cupom;
    if (cupom) {
      abre(false);
      const falta = (cupom.minimo || 0) - subtotal();
      $("b", ok).textContent = `Cupom ${cupom.codigo}`;
      $("span", ok).textContent = falta > 0 ? `Faltam ${brl(falta)} para ele valer` : `−${brl(desconto())} nos produtos`;
    }
    $("small", abrir).textContent = lista.length ? `${lista.length} ${lista.length === 1 ? "disponível" : "disponíveis"}` : "tenho um código";
    $(".cupom__lista", caixa).innerHTML = lista.map(c => `<li><button class="cupom__item" type="button" data-codigo="${esc(c.codigo)}"${subtotal() < (c.minimo || 0) ? " disabled" : ""}>
      <b>${esc(c.codigo)}</b><span>${texto(c)}</span><small>Vale até ${new Date(c.validade).toLocaleDateString("pt-BR")}${c.minimo ? `. Compras a partir de ${brl(c.minimo)}` : ""}</small></button></li>`).join("");
  }

  async function usar(codigo) {
    const r = await validarCupom(codigo, { subtotal: subtotal() });
    if (!r.ok) { $(".erro", caixa).textContent = r.motivo; return; }
    cupom = r.cupom;
    guardarCupomEscolhido(cupom.codigo);
    $("input", caixa).value = $(".erro", caixa).textContent = "";
    aoMudar();
    pintar();
    avisar(`Cupom ${cupom.codigo} aplicado`);
  }

  abrir.addEventListener("click", () => abre(corpo.hidden));
  $(".cupom__lista", caixa).addEventListener("click", e => { const b = e.target.closest("[data-codigo]"); if (b) usar(b.dataset.codigo); });
  $("form", caixa).addEventListener("submit", e => { e.preventDefault(); usar($("input", caixa).value); });
  $("input", caixa).addEventListener("input", () => { $(".erro", caixa).textContent = ""; });
  $(".lnk", ok).addEventListener("click", () => { cupom = null; guardarCupomEscolhido(""); aoMudar(); pintar(); avisar("Cupom removido"); });

  /* carrega a lista e recupera o cupom já escolhido */
  (async () => {
    lista = (await listarCupons()).filter(c => c.situacao === "disponivel");
    const guardado = lerCupomEscolhido();
    if (guardado) {
      const r = await validarCupom(guardado, { subtotal: Infinity });
      if (r.ok) cupom = r.cupom; else guardarCupomEscolhido("");
    }
    aoMudar();
    pintar();
  })().catch(console.error);

  return { desconto, codigo: () => cupom?.codigo || "", pintar };
}
