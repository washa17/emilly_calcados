/* Emilly Calçados · movimento.js
   Ferramentas de animação compartilhadas (GSAP + ScrollTrigger + Lenis).
   Regra de ouro: sem GSAP, ou com "reduzir movimento" ligado, tudo continua visível e funcional. */
import { pegadaSvg } from "./simbolos.js";

export const temGsap = () => typeof window.gsap !== "undefined";
export const reduzido = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const podeAnimar = () => temGsap() && !reduzido();
const ponteiroFino = () => matchMedia("(hover:hover) and (pointer:fine)").matches;

if (temGsap() && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

/* ---------- Texto ---------- */

/* Palavra por palavra, cada uma dentro de uma "máscara" (para subir de baixo). Devolve os elementos que se movem. */
/* Troca de tela dentro do site: a página já chega pronta, sem repetir a animação de entrada. */
const doSite = document.referrer.startsWith(location.origin + "/");
if (doSite) document.documentElement.classList.add("troca");
export const semEntrada = () => doSite && performance.now() < 5000;

export function dividirPalavras(el) {
  const texto = el.textContent.trim();
  el.setAttribute("aria-label", texto);
  el.textContent = "";
  return texto.split(/\s+/).map((palavra, i, todas) => {
    const caixa = document.createElement("span");
    caixa.className = "palavra";
    caixa.setAttribute("aria-hidden", "true");
    const interno = document.createElement("span");
    interno.textContent = palavra;
    caixa.append(interno);
    el.append(caixa);
    if (i < todas.length - 1) el.append(" ");
    return interno;
  });
}

/* Letra por letra dentro de linhas já existentes. Devolve todas as letras. */
export function dividirLetras(linhas, classe) {
  return [...linhas].flatMap(linha => {
    const texto = linha.textContent;
    linha.textContent = "";
    linha.setAttribute("aria-hidden", "true");
    return [...texto].map(letra => {
      const s = document.createElement("span");
      s.className = classe;
      s.textContent = letra === " " ? "\u00a0" : letra;
      linha.append(s);
      return s;
    });
  });
}

/* ---------- Detalhes de interação ---------- */

/* reinicia uma animação CSS (ex.: contador que "pula" ao mudar) */
export function pulsar(el, classe) {
  el.classList.remove(classe);
  void el.offsetWidth;
  el.classList.add(classe);
}

/* Pegada que "carimba" o botão ao favoritar: o gesto da marca ("Seu novo passo") */
export function carimbar(botao) {
  if (!podeAnimar()) return;
  botao.insertAdjacentHTML("beforeend", pegadaSvg("pegada-fav"));
  const marca = botao.lastElementChild;
  gsap.timeline({ onComplete: () => marca.remove() })
    .fromTo(marca, { scale: 2.6, autoAlpha: 0, rotation: gsap.utils.random(-28, 28) },
                   { scale: 1, autoAlpha: 1, duration: .26, ease: "power3.in" })
    .to(botao, { scale: .88, duration: .09, ease: "power2.out" }, ">-.04")
    .to(botao, { scale: 1, duration: .7, ease: "elastic.out(1,.4)" })
    .to(marca, { autoAlpha: 0, y: -16, duration: .45, ease: "power2.out" }, "-=.55");
}

/* Botões que seguem o cursor de leve (só com mouse) */
export function magnetizar(lista) {
  if (!podeAnimar() || !ponteiroFino()) return;
  lista.forEach(el => {
    const x = gsap.quickTo(el, "x", { duration: .6, ease: "power3" });
    const y = gsap.quickTo(el, "y", { duration: .6, ease: "power3" });
    el.addEventListener("pointermove", e => {
      const r = el.getBoundingClientRect();
      x((e.clientX - r.left - r.width / 2) * .3);
      y((e.clientY - r.top - r.height / 2) * .4);
    });
    el.addEventListener("pointerleave", () => { x(0); y(0); });
  });
}

/* A foto do card acompanha o cursor (só com mouse) */
export function acompanharCursor(raiz) {
  if (!podeAnimar() || !ponteiroFino()) return;
  raiz.addEventListener("pointermove", e => {
    const caixa = e.target.closest(".card__img");
    if (!caixa) return;
    const img = caixa.querySelector("img"), r = caixa.getBoundingClientRect();
    if (!img) return;
    gsap.to(img, { scale: 1.1, x: ((e.clientX - r.left) / r.width - .5) * -26, y: ((e.clientY - r.top) / r.height - .5) * -26, duration: .8, ease: "power3.out", overwrite: "auto" });
  });
  raiz.addEventListener("pointerout", e => {
    const caixa = e.target.closest(".card__img");
    if (!caixa || caixa.contains(e.relatedTarget)) return;
    const img = caixa.querySelector("img");
    if (img) gsap.to(img, { scale: 1, x: 0, y: 0, duration: .9, ease: "power3.out", overwrite: "auto" });
  });
}

/* ---------- Pegadas (símbolo da marca) ---------- */

/* Cria uma trilha de pegadas alternando pé direito/esquerdo entre dois pontos (em frações do container). */
export function criarTrilha(container, { de, para, passos }) {
  container.innerHTML = "";
  const pegadas = Array.from({ length: passos }, () => {
    container.insertAdjacentHTML("beforeend", pegadaSvg("pegada"));
    return container.lastElementChild;
  });

  const posicionar = () => {
    const W = container.clientWidth, H = container.clientHeight;
    const x0 = de[0] * W, y0 = de[1] * H, dx = para[0] * W - x0, dy = para[1] * H - y0;
    const rot = Math.atan2(dx, -dy) * 180 / Math.PI;
    const compr = Math.hypot(dx, dy) || 1, nx = -dy / compr, ny = dx / compr;
    pegadas.forEach((p, i) => {
      const t = passos > 1 ? i / (passos - 1) : 0;
      const w = p.getBoundingClientRect().width || 40, h = w * 17.5 / 8;
      const lado = i % 2 ? 1 : -1;
      const x = x0 + dx * t + nx * lado * w * .8 - w / 2;
      const y = y0 + dy * t + ny * lado * w * .8 - h / 2;
      /* pé esquerdo = forma espelhada dentro do próprio SVG (assim a escala continua livre para animar) */
      p.querySelector("use").setAttribute("transform", lado === -1 ? "translate(21 0) scale(-1 1)" : "");
      if (temGsap()) gsap.set(p, { x, y, rotation: rot });
      else p.style.transform = `translate(${x}px,${y}px) rotate(${rot}deg)`;
    });
  };
  posicionar();
  addEventListener("resize", posicionar);
  return { pegadas, posicionar };
}

/* Anima as pegadas "pisando" uma depois da outra. Devolve a timeline. */
export function pisar(pegadas, { intervalo = .13, opacidadeFinal = .18 } = {}) {
  const tl = gsap.timeline();
  pegadas.forEach((p, i) => {
    tl.fromTo(p, { autoAlpha: 0, scale: 1.9 }, { autoAlpha: opacidadeFinal, scale: 1, duration: .34, ease: "power3.in" }, i * intervalo);
  });
  return tl;
}

/* ---------- Rolagem suave (só com mouse) ---------- */
export function iniciarRolagemSuave() {
  if (!podeAnimar() || typeof Lenis === "undefined" || !ponteiroFino()) return null;
  const lenis = new Lenis({ duration: 1.1, easing: t => 1 - Math.pow(1 - t, 4), anchors: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  document.addEventListener("menu:estado", e => e.detail ? lenis.stop() : lenis.start());
  return lenis;
}

/* ---------- Troca de página ---------- */

/* Cortina amarela que sobe e cobre a tela antes de abrir outra página (entrar → conta, sair → início).
   Sem animação, só abre a página. A promessa termina quando a troca começa. */
export function cobrirTela(destino) {
  return new Promise(resolve => {
    const ir = () => { location.href = destino; resolve(); };
    if (!podeAnimar()) { ir(); return; }

    const cortina = document.createElement("div");
    cortina.setAttribute("aria-hidden", "true");
    cortina.style.cssText = "position:fixed;inset:0;z-index:70;display:grid;place-items:center;background:var(--y);pointer-events:all";
    cortina.innerHTML = `<i style="width:84px;height:84px;background:var(--tinta);-webkit-mask:url(img/monograma.png) center/contain no-repeat;mask:url(img/monograma.png) center/contain no-repeat"></i>`;
    document.body.append(cortina);

    /* voltar pelo botão do navegador não pode deixar a cortina presa na tela */
    addEventListener("pageshow", e => { if (e.persisted) cortina.remove(); }, { once: true });

    const marca = cortina.firstElementChild;
    gsap.timeline({ onComplete: ir })
      .fromTo(cortina, { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", duration: .7, ease: "expo.inOut" })
      .fromTo(marca, { scale: 0, rotation: -90 }, { scale: 1, rotation: 0, duration: .6, ease: "back.out(1.6)" }, .25)
      .to({}, { duration: .15 });
  });
}
