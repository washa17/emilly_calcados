/* Tela "Cupom dos pontos": abre por um botão no painel de Cupons. */
import { brl } from "./format.js";
import { regraCompleta } from "./cupons.js";

let salva = regraCompleta(), r, tela, salvar;
export function receberRegras(lista) { if (lista?.length) salva = regraCompleta([...lista].sort((a, b) => a.desde.localeCompare(b.desde)).at(-1)); }

export const regraAtual = () => salva;

const $ = s => tela.querySelector(s);
const plural = n => `${n} ${n === 1 ? "par" : "pares"}`;
const bate = e => { e.classList.remove("bate"); void e.offsetWidth; e.classList.add("bate"); };
const opcoes = (k, lista) => lista.map(([v, n]) => `<button type="button" data-${k}="${v}">${n}</button>`).join("");

function criar() {
  tela = document.createElement("dialog");
  tela.className = "rgd";
  tela.setAttribute("aria-labelledby", "rgd-titulo");
  tela.innerHTML = `<div class="rgd__corpo">
    <header><h1 id="rgd-titulo">Cupom dos pontos</h1><button type="button" data-fechar>Voltar</button></header>
    <section class="bilhete">
      <div class="topo"><div class="tipo">${opcoes("t", [["percentual", "Porcentagem"], ["valor", "Reais"]])}</div>
        <div class="num"><button type="button" data-v="-5" aria-label="Menos desconto">−</button><b id="rg-v"></b><button type="button" data-v="5" aria-label="Mais desconto">+</button></div><span>de desconto</span></div>
      <p class="base" id="rg-frase" aria-live="polite"></p>
    </section>
    <section><h2>Quantos pares para ganhar?</h2><div class="qtd"><button type="button" data-q="-1" aria-label="Menos um par">−</button><div><b id="rg-pares"></b><span id="rg-pts"></span></div><button type="button" data-q="1" aria-label="Mais um par">+</button></div></section>
    <section><h2>Depois de ganho, vale por</h2><div class="op">${opcoes("d", [30, 60, 90, 180].map(d => [d, `${d} dias`]))}</div><input class="outro" data-i="dias" type="number" inputmode="numeric" min="1" max="730" placeholder="Outro número de dias" aria-label="Outro número de dias"></section>
    <section><h2>Compra mínima</h2><div class="op">${opcoes("m", [0, 100, 200, 300].map(m => [m, m ? `R$ ${m}` : "Nenhuma"]))}</div><input class="outro" data-i="minimo" type="number" inputmode="numeric" min="0" placeholder="Outro valor em reais" aria-label="Outro valor em reais"></section>
    <p class="rgd__nota">Vale para pedidos feitos depois de salvar. Cada cupom pode ser usado uma vez.</p>
    <p class="rgd__erro" role="alert"></p>
    <button class="btn" type="button" data-salvar>Salvar regra</button>
  </div>`;
  document.body.append(tela);

  tela.addEventListener("input", e => {
    const k = e.target.dataset.i, n = Math.floor(Number(e.target.value));
    if (k && e.target.value && n >= (k === "dias" ? 1 : 0) && (k !== "dias" || n <= 730)) { r[k] = n; pintar(); }
  });
  tela.addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset, teto = () => r.tipo === "percentual" ? 100 : 500;
    if ("fechar" in d) return tela.close();
    if ("salvar" in d) {
      b.disabled = true; $(".rgd__erro").textContent = "";
      const ok = await salvar({ ...r });
      b.disabled = false;
      if (ok) tela.close(); else $(".rgd__erro").textContent = "Não consegui salvar. Confira a internet e tente de novo.";
      return;
    }
    if (d.t) { r.tipo = d.t; r.valor = Math.min(r.valor, teto()); }
    if (d.v) { r.valor = Math.max(5, Math.min(teto(), r.valor + Number(d.v))); bate($("#rg-v")); }
    if (d.q) { r.meta = Math.max(1, Math.min(20, r.meta / r.porPar + Number(d.q))) * r.porPar; bate($("#rg-pares")); }
    if (d.d) { r.dias = Number(d.d); $('[data-i="dias"]').value = ""; }
    if (d.m) { r.minimo = Number(d.m); $('[data-i="minimo"]').value = ""; }
    pintar();
  });
}

function pintar() {
  const pares = Math.ceil(r.meta / r.porPar);
  $("#rg-v").textContent = r.tipo === "percentual" ? `${r.valor}%` : brl(r.valor).replace(/,00$/, "");
  for (const [k, c] of [["t", "tipo"], ["d", "dias"], ["m", "minimo"]]) tela.querySelectorAll(`[data-${k}]`).forEach(b => b.setAttribute("aria-pressed", b.dataset[k] === String(r[c])));
  $("#rg-pares").textContent = plural(pares);
  $("#rg-pts").textContent = `${pares * r.porPar} pontos (${r.porPar} por par)`;
  $("#rg-frase").textContent = `Ao comprar ${plural(pares)}. Vale ${r.dias} dias${r.minimo ? `, em compras a partir de ${brl(r.minimo)}` : ""}.`;
}

export function abrirRegra(aoSalvar) {
  if (!tela) criar();
  salvar = aoSalvar;
  const { porPar, meta, tipo, valor, dias, minimo } = salva;
  r = { porPar, meta: Math.ceil(meta / porPar) * porPar, tipo, valor, dias, minimo };
  tela.querySelectorAll(".outro").forEach(i => i.value = "");
  $(".rgd__erro").textContent = "";
  pintar();
  tela.showModal();
}
