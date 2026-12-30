/* Tela: Início (index.html) */
import { $, $$ } from "./dom.js";
import { esc } from "./format.js";
import { listarModelos } from "./api.js";
import { REAL, lerVitrines, escolher } from "./vitrines.js";
import { ativarRotas } from "./rotas.js";
import { montarRodape } from "./rodape.js";
import { card, cardsCarregando, ativarFavoritos } from "./card.js";
import { podeAnimar, dividirPalavras, dividirLetras, criarTrilha, pisar, magnetizar, acompanharCursor, iniciarRolagemSuave } from "./movimento.js";
import { semEntrada } from "./movimento.js";

const animar = podeAnimar();
const celular = () => matchMedia("(max-width:860px)").matches;
const esperar = ms => new Promise(r => setTimeout(r, ms));

if (!animar) document.documentElement.classList.remove("anim");   // sem GSAP ou com "reduzir movimento": tudo visível de cara
montarRodape();
ativarRotas();
ativarFavoritos();

/* ================= DADOS ================= */
/* com o banco ligado, quem manda é a vitrine montada no painel */
const vitrines = lerVitrines().catch(e => { console.error(e); return {}; });
const VITRINE = { "#lista-mais": "maisVendidos", "#lista-lancamentos": "lancamentos", "#lista-selecao": "selecao", "#lista-ofertas": "ofertas" };

const BLOCOS = [
  { alvo: "#lista-mais",        esqueletos: 3, filtro: { maisVendido: true, limite: 3 } },
  { alvo: "#lista-lancamentos", esqueletos: 3, filtro: { lancamento: true } },
  { alvo: "#lista-selecao",     esqueletos: 3, filtro: { selecao: true, limite: 3 } },
  { alvo: "#lista-ofertas",     esqueletos: 3, filtro: { oferta: true } }
];

async function preencher({ alvo, esqueletos, filtro }) {
  const lugar = $(alvo);
  lugar.innerHTML = cardsCarregando(esqueletos);
  try {
    const nome = VITRINE[alvo];
    const modelos = REAL ? escolher(nome, (await vitrines)[nome], await listarModelos()) : await listarModelos(filtro);
    lugar.innerHTML = modelos.length ? modelos.map(card).join("") : `<p class="vazio">Nenhum modelo por aqui ainda. Volte em breve.</p>`;
  } catch {
    lugar.innerHTML = `<p class="vazio">Não foi possível carregar os modelos agora. Tente atualizar a página.</p>`;
  } finally {
    lugar.removeAttribute("aria-busy");
  }
}
const texto = vitrines.then(v => { if (v.sobre?.texto) $("#texto-sobre").textContent = v.sobre.texto; });
const dados = Promise.all([...BLOCOS.map(preencher), texto]);

/* ================= HERO ================= */
const configTrilha = () => celular()
  ? { de: [-.05, .97], para: [.95, .82], passos: 8 }
  : { de: [-.04, .93], para: [.64, .30], passos: 10 };

function montarHero() {
  const trilha = criarTrilha($(".hero__trilha"), configTrilha());
  if (!animar) return;

  const letras = dividirLetras($$(".hero h1 .l"), "c");
  const num = $("#tam-num"), alvo = Number(num.textContent), tick = { n: 34 };

  /* estado inicial (os contêineres ficam escondidos pelo CSS até aqui) */
  gsap.set("[data-entra]", { autoAlpha: 1 });
  gsap.set(letras, { yPercent: 118, rotation: 5 });
  gsap.set([".hero__sub", ".hero .btn"], { autoAlpha: 0, y: 36 });
  gsap.set(".hero__disco .slot", { clipPath: "circle(0% at 50% 50%)" });
  gsap.set(".hero__disco img", { scale: 1.45 });
  gsap.set(".hero__anel", { autoAlpha: 0, rotation: -100, scale: .86 });
  gsap.set(".selo", { scale: 0, rotation: -80 });
  gsap.set(trilha.pegadas, { autoAlpha: 0 });
  gsap.set(num, { autoAlpha: 0 });
  num.textContent = tick.n;

  /* coreografia de entrada: alguém chega andando e a frase se forma a cada passo */
  const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
  tl.add(pisar(trilha.pegadas, { intervalo: .13, opacidadeFinal: .18 }), .15)
    .to(num, { autoAlpha: 1, duration: .3 }, .4)
    .to(tick, { n: alvo, duration: 1.6, ease: "power3.out", onUpdate: () => { num.textContent = Math.round(tick.n); } }, .4)
    .to(letras, { yPercent: 0, rotation: 0, duration: 1.15, stagger: .04 }, .85)
    .to(".hero__disco .slot", { clipPath: "circle(72% at 50% 50%)", duration: 1.3 }, 1)
    .to(".hero__disco img", { scale: 1, duration: 1.9 }, 1)
    .to(".hero__anel", { autoAlpha: 1, rotation: 0, scale: 1, duration: 1.5 }, 1)
    .to(".selo", { scale: 1, rotation: 0, duration: 1.2, ease: "back.out(1.6)" }, 1.5)
    .to([".hero__sub", ".hero .btn"], { autoAlpha: 1, y: 0, duration: .9, stagger: .12 }, 1.5)
    .set(".hero__disco .slot", { clearProps: "clipPath" })
    .add(() => {
      gsap.to(".hero__anel", { rotation: "+=360", duration: 80, ease: "none", repeat: -1 });
      gsap.to(".selo__texto", { rotation: 360, duration: 28, ease: "none", repeat: -1 });
    });

  if (semEntrada()) tl.progress(1);

  /* o cenário se afasta devagar quando o hero sai da tela (só elementos decorativos) */
  const rolar = { trigger: ".hero", start: "top top", end: "bottom top", scrub: true };
  gsap.to(".hero__disco", { yPercent: -10, ease: "none", scrollTrigger: rolar });
  gsap.to(".hero__tam", { yPercent: -16, ease: "none", scrollTrigger: rolar });
  gsap.to(".hero__trilha", { yPercent: -8, ease: "none", scrollTrigger: rolar });

  /* paralaxe com o mouse */
  if (matchMedia("(hover:hover) and (pointer:fine)").matches) {
    const mover = (alvo, prop) => gsap.quickTo(alvo, prop, { duration: 1.1, ease: "power3" });
    const discoX = mover(".hero__disco", "x"), discoY = mover(".hero__disco", "y");
    const seloX = mover(".selo", "x"), seloY = mover(".selo", "y");
    const trilhaX = mover(".hero__trilha", "x");
    const hero = $(".hero");
    hero.addEventListener("pointermove", e => {
      const r = hero.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
      discoX(px * -22); discoY(py * -16); seloX(px * 34); seloY(py * 26); trilhaX(px * 16);
    });
  }
}

/* ================= RÉGUA DE NUMERAÇÃO ================= */
function montarRegua() {
  const regua = $("#regua"), pista = $("#pista");
  const tamanhos = Array.from({ length: 13 }, (_, i) => 34 + i);
  pista.innerHTML = Array.from({ length: 4 }, () => tamanhos.map(t => `<span class="regua__item">${t}</span>`).join("")).join("");
  const itens = $$(".regua__item", pista);
  const largura = () => itens[0].offsetWidth;
  const marcar = indice => itens.forEach((el, i) => el.classList.toggle("on", i === indice));

  if (!animar) {   // versão parada: o 42 fica sob a marca
    pista.style.transform = `translateX(${regua.clientWidth / 2 - (13 + 8.5) * largura()}px)`;
    marcar(13 + 8);
    return;
  }

  const x0 = () => regua.clientWidth / 2 - (13 + 2.5) * largura();   // começa no 36
  const x1 = () => x0() - 8 * largura();                              // termina no 44
  const inclinar = gsap.quickTo(pista, "skewX", { duration: .5, ease: "power3" });

  gsap.fromTo(pista, { x: x0 }, {
    x: x1, ease: "none",
    scrollTrigger: {
      trigger: regua, start: "top bottom", end: "bottom top", scrub: true, invalidateOnRefresh: true,
      onUpdate: self => {
        const indice = Math.round((regua.clientWidth / 2 - gsap.getProperty(pista, "x")) / largura() - .5);
        marcar(indice);
        inclinar(gsap.utils.clamp(-9, 9, self.getVelocity() / -260));   // a régua "arrasta" com a velocidade da rolagem
      }
    }
  });
  ScrollTrigger.addEventListener("scrollEnd", () => inclinar(0));
}

/* ================= ANIMAÇÕES DA PÁGINA (criadas de cima para baixo) ================= */
function tituloDe(h) {
  const palavras = dividirPalavras(h);
  gsap.set(palavras, { yPercent: 115 });
  ScrollTrigger.create({ trigger: h, start: "top 88%", once: true,
    onEnter: () => gsap.to(palavras, { yPercent: 0, duration: 1.1, ease: "expo.out", stagger: .07 }) });
}

function revelarCards(lista) {
  if (!lista.length) return;
  gsap.set(lista, { autoAlpha: 0, y: 70 });
  ScrollTrigger.batch(lista, {
    start: "top 90%", once: true,
    onEnter: els => {
      gsap.to(els, { autoAlpha: 1, y: 0, duration: 1.1, ease: "expo.out", stagger: .12 });
      els.forEach((c, i) => {
        const caixa = $(".card__img", c), img = $("img", c);
        gsap.fromTo(caixa, { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", duration: 1.2, ease: "expo.out", delay: .1 + i * .12, clearProps: "clipPath" });
        if (img) gsap.fromTo(img, { scale: 1.3 }, { scale: 1, duration: 1.7, ease: "expo.out", delay: .1 + i * .12 });
      });
    }
  });
}

function lancamentos() {
  const palco = $(".lancamentos__palco"), fila = $("#lista-lancamentos");
  const titulo = $(".lancamentos__titulo"), barra = $(".lancamentos .progresso");
  const definir = p => { titulo.style.setProperty("--p", p); barra.style.setProperty("--prog", p); };
  definir(0);
  const nativo = () => { const max = fila.scrollWidth - fila.clientWidth; definir(max > 0 ? fila.scrollLeft / max : 0); };
  fila.addEventListener("scroll", nativo, { passive: true });
  nativo();
  if (!animar) return;

  /* computador: a seção "gruda" e a rolagem vertical empurra os cards para o lado */
  gsap.matchMedia().add("(min-width:861px)", () => {
    palco.classList.add("modo-pino");
    const distancia = () => Math.max(1, fila.scrollWidth - palco.clientWidth);
    gsap.to(fila, {
      x: () => -distancia(), ease: "none",
      scrollTrigger: { trigger: palco, start: "top top", end: () => "+=" + distancia(), pin: true, scrub: 1, anticipatePin: 1, invalidateOnRefresh: true,
        onUpdate: s => definir(s.progress) }
    });
    return () => { palco.classList.remove("modo-pino"); definir(0); };
  });
}

function ofertas() {
  $$("#lista-ofertas .card").forEach(c => {
    const risco = $(".card__antigo", c), selo = $(".card__selo[data-pct]", c), contagem = { v: 0 };
    const alvo = selo ? Number(selo.dataset.pct) : 0;
    if (risco) gsap.set(risco, { "--risco": 0 });
    if (selo) selo.textContent = "-0%";
    ScrollTrigger.create({ trigger: c, start: "top 88%", once: true, onEnter: () => {
      if (risco) gsap.to(risco, { "--risco": 1, duration: .8, ease: "power3.inOut", delay: .7 });   // o preço antigo é riscado
      if (selo) gsap.to(contagem, { v: alvo, duration: 1.3, delay: .5, ease: "power3.out", onUpdate: () => { selo.textContent = `-${Math.round(contagem.v)}%`; } });
    } });
  });
}

function sobre() {
  const p = $("#texto-sobre"), texto = p.textContent.trim();
  p.setAttribute("aria-label", texto);
  p.innerHTML = texto.split(/\s+/).map(w => `<span class="w" aria-hidden="true">${esc(w)}</span>`).join(" ");
  const palavras = $$(".w", p);
  gsap.set(palavras, { opacity: .2 });
  gsap.to(palavras, { opacity: 1, ease: "none", stagger: .1,
    scrollTrigger: { trigger: p, start: "top 82%", end: "bottom 58%", scrub: true } });   // o texto "acende" conforme se lê

  const foto = $(".sobre .slot");
  gsap.fromTo(foto, { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", duration: 1.4, ease: "expo.out", clearProps: "clipPath",
    scrollTrigger: { trigger: foto, start: "top 85%", once: true } });
  gsap.fromTo($("img", foto), { scale: 1.35 }, { scale: 1, duration: 1.9, ease: "expo.out", scrollTrigger: { trigger: foto, start: "top 85%", once: true } });
  gsap.fromTo(".sobre__marca", { rotation: -8, xPercent: -6 }, { rotation: 6, xPercent: 6, ease: "none",
    scrollTrigger: { trigger: ".sobre", start: "top bottom", end: "bottom top", scrub: true } });
}

function chamadaFinal() {
  const trilha = criarTrilha($(".final__trilha"), celular()
    ? { de: [1.02, .06], para: [.55, .86], passos: 8 }
    : { de: [1.03, .22], para: [.40, .88], passos: 10 });
  gsap.set(trilha.pegadas, { autoAlpha: 0 });
  ScrollTrigger.create({ trigger: ".final", start: "top 55%", once: true, onEnter: () => {
    pisar(trilha.pegadas, { intervalo: .14, opacidadeFinal: .2 })
      .fromTo(".final .btn", { scale: .88 }, { scale: 1, duration: 1, ease: "elastic.out(1,.4)" }, ">-.12");   // a última pegada "aperta" o botão
  } });
}

function marcaDoRodape() {
  const letras = dividirLetras($$(".rodape__marca .linha"), "letra");
  gsap.set(letras, { yPercent: 115 });
  ScrollTrigger.create({ trigger: ".rodape", start: "top 80%", once: true,
    onEnter: () => gsap.to(letras, { yPercent: 0, duration: 1.2, ease: "expo.out", stagger: .04 }) });
}

function animarPagina() {
  ScrollTrigger.config({ ignoreMobileResize: true });
  tituloDe($("#t-mais"));          revelarCards($$("#lista-mais .card"));
  lancamentos();
  tituloDe($("#t-sel"));           revelarCards($$("#lista-selecao .card"));
  $$("#lista-selecao .card .slot").forEach(s => {                                  // fotos deslizam dentro da moldura
    s.classList.add("slot--paralaxe");
    gsap.fromTo($("img", s), { yPercent: -7 }, { yPercent: 7, ease: "none", scrollTrigger: { trigger: s, start: "top bottom", end: "bottom top", scrub: true } });
  });
  tituloDe($("#t-of"));            revelarCards($$("#lista-ofertas .card"));  ofertas();
  tituloDe($("#t-sobre"));         sobre();
  tituloDe($("#t-final"));         chamadaFinal();
  marcaDoRodape();
  magnetizar($$(".btn"));
  acompanharCursor(document.body);
}

/* ================= EXECUÇÃO ================= */
iniciarRolagemSuave();
if (animar) await Promise.race([document.fonts.ready, esperar(1200)]);   // evita "pulo" do texto quando a fonte chega
montarHero();
montarRegua();
await dados;
if (animar) animarPagina();
else lancamentos();
if (animar) { ScrollTrigger.refresh(); addEventListener("load", () => ScrollTrigger.refresh()); document.fonts?.ready.then(() => ScrollTrigger.refresh()); }
