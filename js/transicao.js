/* Emilly Calçados · transicao.js
   Transição "card → página do produto", sem parecer troca de página.

   SAÍDA (na página do card)
     1. um fundo com a cara do card cresce até cobrir a tela e vira a cor da página;
     2. o texto e os botões do card somem; a foto fica no lugar;
     3. guarda onde a foto estava (sessionStorage) e abre produto.html.

   ENTRADA (em produto.html)
     1. o <head> da página já pinta o véu (fundo + foto no mesmo lugar): o primeiro quadro é igual ao último da saída;
     2. a foto desliza até a galeria, o fundo se dissolve e o resto da página entra.

   Sem GSAP, com "reduzir movimento" ou em qualquer erro: a navegação normal acontece, sem efeito. */
import { podeAnimar } from "./movimento.js";

const CHAVE = "emilly:transicao";
const DURACAO_SAIDA = .62;
let emSaida = false;

const veuAtual = () => document.getElementById("tr-veu");

/* ======================= SAÍDA ======================= */

export function ativarTransicao() {
  const aquecidos = new Set();
  const aquecer = e => {            // começa a baixar a página do produto antes do clique
    const href = destinoDe(e.target.closest?.(".card"));
    if (!href || aquecidos.has(href)) return;
    aquecidos.add(href);
    const l = document.createElement("link"); l.rel = "prefetch"; l.href = href; document.head.append(l);
  };
  document.addEventListener("pointerover", aquecer, { passive: true });
  document.addEventListener("touchstart", aquecer, { passive: true });

  document.addEventListener("click", e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const card = e.target.closest(".card");
    if (!card || card.classList.contains("card--carregando")) return;
    if (e.target.closest("[data-fav]")) return;                 // favoritar continua como antes
    const link = e.target.closest("a[href]");
    if (link && !card.contains(link)) return;
    if (link && link.getAttribute("target") === "_blank") return;
    const href = destinoDe(card);
    if (!href || !podeAnimar() || emSaida) return;

    e.preventDefault();
    sair(card, href);
  });

  /* voltar pelo botão do navegador pode restaurar a página com o véu: tira o véu */
  addEventListener("pageshow", e => {
    emSaida = false;
    const v = veuAtual();
    if (!v || !e.persisted) return;
    if (window.gsap) gsap.to(v, { autoAlpha: 0, duration: .35, onComplete: () => v.remove() });
    else v.remove();
  });
}

function destinoDe(card) {
  const a = card?.querySelector(".card__img[href], a.card__ir[href]");
  return a ? new URL(a.getAttribute("href"), location.href).href : null;
}

function sair(card, href) {
  emSaida = true;
  try {
    const r = card.getBoundingClientRect();
    const caixaFoto = card.querySelector(".card__img");
    const img = caixaFoto?.querySelector("img");
    const rf = caixaFoto.getBoundingClientRect();
    const cs = getComputedStyle(card);
    const raioFoto = getComputedStyle(caixaFoto).borderRadius;
    const corPagina = getComputedStyle(document.body).backgroundColor;

    const veu = document.createElement("div");
    veu.id = "tr-veu";

    /* fundo: nasce idêntico ao card e cresce até a tela inteira */
    const fundo = document.createElement("div");
    fundo.className = "tr-fundo";
    Object.assign(fundo.style, {
      left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px",
      background: cs.backgroundColor, border: `1px solid ${cs.borderTopColor}`, borderRadius: cs.borderRadius
    });

    /* cópia do card por cima (sem fundo e sem borda): só o texto e os botões somem, a foto fica */
    const copia = card.cloneNode(true);
    copia.classList.add("tr-card");
    copia.setAttribute("aria-hidden", "true");
    copia.setAttribute("inert", "");
    copia.querySelectorAll("[data-fav]").forEach(b => b.removeAttribute("data-fav"));
    Object.assign(copia.style, {
      left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px",
      transform: "none", opacity: "1", visibility: "visible", transition: "none",
      background: "transparent", borderColor: "transparent", boxShadow: "none"
    });

    veu.append(fundo, copia);
    document.body.append(veu);

    /* não deixa a página rolar por baixo enquanto abre */
    const travar = ev => ev.preventDefault();
    veu.addEventListener("wheel", travar, { passive: false });
    veu.addEventListener("touchmove", travar, { passive: false });

    /* o que a página do produto precisa para continuar de onde paramos */
    const tf = img ? getComputedStyle(img).transform : "none";
    sessionStorage.setItem(CHAVE, JSON.stringify({
      alvo: new URL(href).searchParams.get("id"),
      t: Date.now(), vw: innerWidth, vh: innerHeight,
      src: img?.currentSrc || img?.src || "",
      x: rf.left, y: rf.top, w: rf.width, h: rf.height,
      raio: raioFoto, tf: tf === "none" ? "" : tf
    }));

    const irParaPagina = () => { location.href = href; };
    const textos = copia.querySelectorAll(".card__selo,.card__fav,.card__info,.card__ir");

    gsap.timeline({ onComplete: irParaPagina })
      .to(textos, { autoAlpha: 0, duration: .24, ease: "power1.out" }, 0)
      .to(fundo, {
        left: 0, top: 0, width: innerWidth, height: innerHeight,
        borderRadius: 0, backgroundColor: corPagina, borderColor: corPagina,
        duration: DURACAO_SAIDA, ease: "power3.inOut"
      }, 0);

    /* se a navegação não acontecer por algum motivo, solta a tela */
    setTimeout(() => { if (document.body.contains(veu) && emSaida) { veu.remove(); emSaida = false; sessionStorage.removeItem(CHAVE); } }, 4000);
  } catch {
    emSaida = false;
    location.href = href;            // qualquer problema: navegação normal
  }
}

/* ======================= ENTRADA ======================= */

/* Chamado quando a galeria já está na tela. Devolve true se a foto vai "voar" até ela. */
export function concluirEntrada(palco) {
  const veu = veuAtual();
  if (!veu) return false;
  const limpar = () => { veu.remove(); document.documentElement.classList.remove("tr-entra"); };
  if (!podeAnimar() || !palco) { limpar(); return false; }

  const fundo = veu.querySelector(".tr-fundo");
  const foto = veu.querySelector(".tr-foto");
  const alvo = palco.getBoundingClientRect();
  const raio = getComputedStyle(palco).borderRadius;
  const img = palco.querySelector(".slide img");

  /* a galeria de verdade espera escondida até a foto chegar */
  gsap.set(palco, { autoAlpha: 0 });

  const pronta = !img || img.complete ? Promise.resolve() : new Promise(ok => {
    img.addEventListener("load", ok, { once: true });
    img.addEventListener("error", ok, { once: true });
    setTimeout(ok, 1500);
  });

  const tl = gsap.timeline({ defaults: { ease: "power3.inOut" } });
  if (foto) {
    tl.to(foto, { left: alvo.left, top: alvo.top, width: alvo.width, height: alvo.height, borderRadius: raio, duration: .8 }, 0);
    tl.to(foto.querySelector("img"), { x: 0, y: 0, scale: 1, duration: .8 }, 0);
  }
  tl.to(fundo, { autoAlpha: 0, duration: .55, ease: "power1.inOut" }, .12);
  tl.call(() => pronta.then(() => {
    gsap.set(palco, { autoAlpha: 1 });
    gsap.to(foto || veu, { autoAlpha: 0, duration: .35, ease: "power1.out", onComplete: limpar });
  }));
  return true;
}

/* Quando a página não vai usar a transição (modelo não encontrado etc.) */
export function liberarEntrada() {
  const veu = veuAtual();
  if (!veu) return;
  const limpar = () => { veu.remove(); document.documentElement.classList.remove("tr-entra"); };
  window.gsap ? gsap.to(veu, { autoAlpha: 0, duration: .3, onComplete: limpar }) : limpar();
}