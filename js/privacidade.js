/* Tela: Privacidade e LGPD (privacidade.html) */
import { $, $$ } from "./dom.js";
import { ativarRotas } from "./rotas.js";
import { montarCabecalho } from "./header.js";
import { montarRodape } from "./rodape.js";
import { montarBarraInferior } from "./tabbar.js";
import { podeAnimar } from "./movimento.js";
import { linkWhatsapp } from "./whatsapp.js";

if (!podeAnimar()) document.documentElement.classList.remove("anim");
montarCabecalho();
montarRodape();
montarBarraInferior();
ativarRotas();

/* Botões de pedido: abrem o WhatsApp da loja com a mensagem já escrita */
$$("[data-pedido]").forEach(a => {
  a.href = linkWhatsapp(`Olá! Sobre a LGPD (privacidade dos meus dados): ${a.dataset.pedido}`);
});

/* Sumário: destaca a seção que está na tela */
const links = new Map($$(".lgpd__sumario a").map(a => [a.hash.slice(1), a]));
const marcar = id => links.forEach((a, k) => k === id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
if ("IntersectionObserver" in window) {
  const obs = new IntersectionObserver(itens => {
    const visivel = itens.filter(i => i.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (visivel) marcar(visivel.target.id);
  }, { rootMargin: "-20% 0px -65% 0px" });
  $$(".lgpd__texto section").forEach(s => obs.observe(s));
}

/* Entrada suave do topo */
if (podeAnimar()) {
  gsap.from(".lgpd__topo > :not(.lgpd__mono)", { y: 36, opacity: 0, duration: .9, stagger: .09, ease: "power3.out", clearProps: "all" });
}
