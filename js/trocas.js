/* Tela: Trocas e devoluções (trocas.html).
   O caso escolhido (não serviu · defeito · desistência) decide qual etiqueta aparece. O endereço da página acompanha
   (trocas.html#defeito), então o link pode ser compartilhado. Os prazos escritos vêm de TROCA, em config.js. */
import { $, $$ } from "./dom.js";
import { ativarRotas } from "./rotas.js";
import { montarCabecalho } from "./header.js";
import { montarRodape } from "./rodape.js";
import { montarBarraInferior } from "./tabbar.js";
import { linkWhatsapp } from "./whatsapp.js";
import { TROCA } from "./config.js";

montarCabecalho();
montarRodape();
montarBarraInferior();
ativarRotas();

/* prazos: uma só fonte (config.js) */
$$("[data-troca]").forEach(el => { const v = TROCA[el.dataset.troca]; if (v != null) el.textContent = v; });

/* botões: abrem o WhatsApp da loja com a mensagem já escrita */
$$("[data-pedido]").forEach(a => {
  a.href = linkWhatsapp(`Olá! Sobre troca ou devolução: ${a.dataset.pedido} Código do pedido: `);
});

/* ---------- casos ---------- */
const CASOS = ["numero", "defeito", "desistir"];
const abas = $$("[data-caso]");
let atual = null;

function mostrar(nome, { imprimir = true } = {}) {
  if (!CASOS.includes(nome)) nome = "numero";
  if (nome === atual) return;
  atual = nome;
  abas.forEach(b => {
    const ligado = b.dataset.caso === nome;
    b.setAttribute("aria-selected", ligado);
    b.tabIndex = ligado ? 0 : -1;
  });
  CASOS.forEach(c => {
    const p = $(`#p-${c}`);
    p.hidden = c !== nome;
    p.classList.remove("imprime");
    /* a etiqueta "sai impressa" quando a pessoa troca de caso (na carga da página, aparece parada) */
    if (c === nome && imprimir) { void p.offsetWidth; p.classList.add("imprime"); }
  });
}

const ir = nome => {
  try { history.replaceState(null, "", `#${nome}`); } catch { /* sem histórico: segue sem endereço */ }
  mostrar(nome);
};

abas.forEach(b => b.addEventListener("click", () => ir(b.dataset.caso)));
$(".tr-casos").addEventListener("keydown", e => {
  const i = CASOS.indexOf(atual);
  const alvo = { ArrowUp: i - 1, ArrowLeft: i - 1, ArrowDown: i + 1, ArrowRight: i + 1, Home: 0, End: CASOS.length - 1 }[e.key];
  if (alvo === undefined) return;
  e.preventDefault();
  const nome = CASOS[Math.max(0, Math.min(CASOS.length - 1, alvo))];
  ir(nome);
  $(`[data-caso="${nome}"]`).focus();
});

addEventListener("hashchange", () => { const h = location.hash.slice(1); if (CASOS.includes(h)) mostrar(h); });
const inicial = location.hash.slice(1);
mostrar(CASOS.includes(inicial) ? inicial : "numero", { imprimir: false });