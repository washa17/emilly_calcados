import { resumoReserva } from "./reserva.js";
/* Tela: Minha conta (conta.html) — o que a pessoa vê depois do cadastro ou do login.
   Topo compacto, resumo (pontos, carrinho, pedidos) e três abas: Meu número (régua + modelos),
   Pedidos (os de verdade, de pedidos.js, em três grupos: em andamento, concluídos e cancelados) e Perfil (dados, endereços, ajuda e saída em seções que abrem). Sem sessão, volta para entrar.html. */
import { $, $$ } from "./dom.js";
import { listarModelos, contarModelos, opcoesDeFiltro, obterModelos } from "./api.js";
import { ativarRotas } from "./rotas.js";
import { avisar } from "./toast.js";
import { montarRodape } from "./rodape.js";
import { card, cardsCarregando, ativarCarrinho } from "./card.js";
import { contarItens, adicionarItem, situacaoItem } from "./carrinho.js";
import { acompanharPedidos, listarPedidos, contarPedidos, grupoDoPedido, cancelarPedido, podeCancelarSozinho, podePedirCancelamento, STATUS_ROTULOS, FLUXO, prazoDe } from "./pedidos.js";
import { resumoPontos, pontosDoPedido } from "./pontos.js";
import { dataExtenso, enderecoDaLoja, mensagemSobrePedido, mensagemCancelamento } from "./whatsapp.js";
import { horarioDoDia, textoHorario, carregarFechados, FECHADOS } from "./retirada.js";
import { brl, esc } from "./format.js";
import { aoMudar, lerLocal, gravarLocal, avisarMudanca } from "./estado.js";
import { usuarioAtual, atualizarPerfil, sair, lerBoasVindas, listarEnderecos, salvarEndereco, removerEndereco, restaurarEndereco } from "./autenticacao.js";
import { regras, mascaraTelefone } from "./formulario.js";
import { ativarCep, regrasEndereco, linhaRua, linhaCidade } from "./endereco.js";
import { linkWhatsapp } from "./whatsapp.js";
import { podeAnimar, dividirLetras, criarTrilha, pisar, pulsar, carimbar, magnetizar, acompanharCursor, cobrirTela } from "./movimento.js";
import { semEntrada } from "./movimento.js";

const CHAVE_NUMERO = "emilly-numero";   // o número do pé, guardado neste aparelho
const animar = podeAnimar();
const celular = () => matchMedia("(max-width:860px)").matches;

function iniciar(usuario) {
  if (!animar) document.documentElement.classList.remove("anim");   // sem GSAP ou com "reduzir movimento": tudo visível

  montarRodape();
  ativarRotas();
  ativarCarrinho();

  const abas = montarAbas();
  const topo = montarTopo(usuario);
  montarResumo(abas);
  montarNumero(topo, abas);
  montarPedidos(abas);
  montarPerfil(usuario, topo, abas);
  abas.iniciar();            // por último: já sabe quem precisa ser avisado quando a aba aparece
  if (animar) animarPagina();
}

/* ================= ABAS ================= */
/* Três assuntos, uma tela por vez. O endereço da página acompanha (conta.html#pedidos, #perfil, #enderecos...),
   então o botão voltar, o recarregar e os links de outras telas continuam funcionando. */
function montarAbas() {
  const NOMES = ["numero", "pedidos", "perfil"];
  const ALIAS = { numero: "numero", pedidos: "pedidos", andamento: "pedidos", concluidos: "pedidos", cancelados: "pedidos", perfil: "perfil", dados: "perfil", enderecos: "perfil" };
  const botoes = $$(".c-aba"), faixa = $(".c-abas"), ind = $(".c-abas__ind"), paineis = $("#c-paineis");
  const ganchos = {};    // o que cada aba precisa fazer quando aparece
  const extras = [];     // quem quer saber do #dados / #enderecos
  let atual = null;

  const marcar = nome => {
    botoes.forEach(b => {
      const ligado = b.dataset.aba === nome;
      b.setAttribute("aria-selected", ligado);
      b.tabIndex = ligado ? 0 : -1;
    });
    const b = botoes.find(x => x.dataset.aba === nome);
    ind.style.setProperty("--x", `${b.offsetLeft}px`);
    ind.style.setProperty("--w", `${b.offsetWidth}px`);
  };

  /* rola só se a pessoa já desceu além do começo das abas (ou se pedir "sempre") */
  const rolar = sempre => {
    const alvo = paineis.getBoundingClientRect().top + scrollY - faixa.offsetHeight - 92;
    if (sempre || scrollY > alvo) scrollTo({ top: Math.max(0, alvo), behavior: animar ? "smooth" : "auto" });
  };

  const mostrar = (nome, { rolagem = false, sempre = false } = {}) => {
    if (!NOMES.includes(nome)) nome = "numero";
    const primeira = atual === null, mudou = nome !== atual;
    NOMES.forEach(n => { $(`#p-${n}`).hidden = n !== nome; });
    marcar(nome);
    atual = nome;
    if (mudou) {
      ganchos[nome]?.();
      if (animar && !primeira) {
        gsap.from($(`#p-${nome}`).children, { autoAlpha: 0, y: 20, duration: .55, ease: "expo.out", stagger: .07, clearProps: "opacity,visibility,transform" });
      }
      setTimeout(() => window.ScrollTrigger?.refresh(), 350);   // recalcula a rolagem depois que o botão terminou de deslizar
    }
    if (rolagem || sempre) rolar(sempre);
  };

  const ir = (nome, opcoes) => {
    try { history.replaceState(null, "", `#${nome}`); } catch { /* sem histórico: segue sem endereço */ }
    mostrar(nome, opcoes);
  };

  const lerEndereco = () => {
    const h = location.hash.slice(1);
    mostrar(ALIAS[h] ?? "numero", { rolagem: true });
    extras.forEach(f => f(h));
  };

  botoes.forEach(b => b.addEventListener("click", () => ir(b.dataset.aba, { rolagem: true })));
  faixa.addEventListener("keydown", e => {
    const i = NOMES.indexOf(atual);
    const alvo = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: NOMES.length - 1 }[e.key];
    if (alvo === undefined) return;
    e.preventDefault();
    const nome = NOMES[Math.max(0, Math.min(NOMES.length - 1, alvo))];
    ir(nome);
    $(`.c-aba[data-aba="${nome}"]`).focus();
  });

  /* o atalho do número, no topo, e o "Pedidos" do resumo abrem a aba certa na hora */
  $("#c-chip").addEventListener("click", () => ir("numero", { sempre: true }));
  $('a[href="#pedidos"]').addEventListener("click", e => { e.preventDefault(); ir("pedidos", { sempre: true }); });
  addEventListener("hashchange", lerEndereco);

  let refazer;
  addEventListener("resize", () => { clearTimeout(refazer); refazer = setTimeout(() => marcar(atual), 120); });
  document.fonts?.ready.then(() => atual && marcar(atual));

  return {
    ir,
    aoMostrar: (nome, fn) => { ganchos[nome] = fn; },
    aoEndereco: fn => extras.push(fn),
    iniciar: lerEndereco,
    atual: () => atual
  };
}

/* ================= TOPO ================= */
const primeiroNome = nome => (nome || "").trim().split(/\s+/)[0] || "cliente";
const rotular = (botao, texto) => { const t = botao.querySelector(".btn__txt"); t.textContent = texto; t.dataset.txt = texto; };

function montarTopo(usuario) {
  const chegada = lerBoasVindas();
  const linhaNome = $("#c-nome"), h1 = $("#c-titulo"), num = $("#c-num-t");
  const chip = $("#c-chip"), chipN = $("#c-chip-n"), chipL = $("#c-chip-l");

  /* o nome fica numa linha só; se for comprido, a letra diminui até caber na tela */
  const caber = () => {
    h1.style.removeProperty("--c-fs");
    const maior = Math.max(...$$(".l", h1).map(l => l.getBoundingClientRect().width));
    const livre = $(".c-hero__texto").clientWidth;
    if (maior > livre) h1.style.setProperty("--c-fs", `${parseFloat(getComputedStyle(h1).fontSize) * livre / maior * .97}px`);
  };
  const escreverNome = nome => {
    linhaNome.removeAttribute("aria-hidden");
    linhaNome.textContent = `${nome}.`;
    h1.setAttribute("aria-label", `Oi, ${nome}.`);
    caber();
    return dividirLetras([linhaNome], "c");
  };

  const desde = usuario.criadoEm ? `Cliente desde ${new Date(usuario.criadoEm).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}.` : "";
  const [olho, sub] = {
    criou:  ["Conta criada", "Tudo pronto. Escolha o seu número e veja só os modelos que servem em você."],
    entrou: ["Que bom te ver", "Seu carrinho e o seu número continuam aqui, do jeito que você deixou."]
  }[chegada] || ["Sua conta", desde];
  $("#c-olho").textContent = olho;
  $("#c-sub").textContent = sub;

  /* o contorno gigante e o atalho mostram o número guardado; sem número, a inicial do nome e "Escolher meu número" */
  const escreverNumero = (n, nome) => {
    num.textContent = n ?? (nome.trim()[0] || "E").toUpperCase();
    chipN.textContent = n ?? "";
    chipL.textContent = n ? "Meu número" : "Escolher meu número";
    n ? chip.removeAttribute("data-sem") : chip.setAttribute("data-sem", "");
  };
  escreverNumero(lerLocal(CHAVE_NUMERO, null), usuario.nome);

  escreverNome(primeiroNome(usuario.nome));
  const letrasOi = dividirLetras([$(".l", h1)], "c");

  const trilha = criarTrilha($("#c-trilha"), celular()
    ? { de: [-.05, .97], para: [1.0, .72], passos: 8 }
    : { de: [.46, 1.04], para: [1.03, .34], passos: 9 });

  let refazer;
  addEventListener("resize", () => { clearTimeout(refazer); refazer = setTimeout(caber, 150); });
  document.fonts?.ready.then(caber);

  if (animar) {
    const letras = [...letrasOi, ...$$(".c", linhaNome)];
    gsap.set("[data-entra]", { autoAlpha: 1 });
    gsap.set(letras, { yPercent: 118, rotation: 5 });
    gsap.set([".c-hero__olho", ".c-hero__sub", ".c-chip"], { autoAlpha: 0, y: 30 });
    gsap.set(num, { autoAlpha: 0, yPercent: 14 });
    gsap.set(trilha.pegadas, { autoAlpha: 0 });

    /* alguém chega andando, o número aparece e o nome sobe letra por letra */
    const tl = gsap.timeline({ defaults: { ease: "expo.out" } })
      .to(num, { autoAlpha: 1, yPercent: 0, duration: 1.2 }, 0)
      .add(pisar(trilha.pegadas, { intervalo: .12, opacidadeFinal: .18 }), .1)
      .to(".c-hero__olho", { autoAlpha: 1, y: 0, duration: .7 }, .2)
      .to(letras, { yPercent: 0, rotation: 0, duration: 1, stagger: .04 }, .3)
      .to([".c-hero__sub", ".c-chip"], { autoAlpha: 1, y: 0, duration: .8, stagger: .1 }, .8);
    if (semEntrada()) tl.progress(1);

    /* o número se afasta devagar quando o topo sai da tela */
    gsap.to("#c-num", { yPercent: -14, ease: "none", scrollTrigger: { trigger: ".c-hero", start: "top top", end: "bottom top", scrub: true } });
  }

  return {
    escreverNumero: n => {
      escreverNumero(n, usuario.nome);
      if (animar) gsap.fromTo(num, { yPercent: 18, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: .8, ease: "expo.out" });
    },
    /* nome mudou nos dados: as letras novas sobem de novo */
    escreverNome: nome => {
      const letras = escreverNome(primeiroNome(nome));
      if (animar) gsap.fromTo(letras, { yPercent: 118, rotation: 5 }, { yPercent: 0, rotation: 0, duration: .9, ease: "expo.out", stagger: .04 });
    }
  };
}

/* ================= RESUMO ================= */
function montarResumo() {
  /* os pontos vêm de pontos.js (assíncrono, como virá do Firestore); carrinho e pedidos são lidos na hora */
  const valores = async () => ({ pontos: (await resumoPontos()).saldo, carrinho: contarItens(), pedidos: contarPedidos() });
  const campos = $$("[data-stat]");
  let anterior = null;

  const atualizar = async () => {
    const agora = await valores();
    campos.forEach(b => {
      const k = b.dataset.stat;
      if (anterior && agora[k] === anterior[k]) return;
      b.textContent = agora[k];
      if (anterior) pulsar(b, "contador--pulso");
    });
    anterior = agora;
  };
  campos.forEach(b => { b.textContent = "0"; });
  atualizar();

  /* pontos, carrinho e pedidos mudam em outras telas e abas: o resumo acompanha */
  aoMudar(atualizar);
}

/* ================= ABA: MEU NÚMERO ================= */
async function montarNumero(topo, abas) {
  const pista = $("#c-pista"), grande = $("#c-num-v"), palco = $("#c-palco");
  const menos = $("#c-menos"), mais = $("#c-mais"), guardar = $("#c-guardar"), ok = $("#c-ok"), status = $("#c-num-status");
  const grade = $("#c-grade");
  grade.innerHTML = cardsCarregando(4);
  acompanharCursor(grade);

  let tamanhos;
  try {
    tamanhos = (await opcoesDeFiltro()).tamanhos;
    if (!tamanhos.length) throw new Error("sem numerações");
  } catch {
    palco.innerHTML = `<p class="vazio" style="padding:0 var(--e-5);color:var(--noite-m)">Não foi possível carregar as numerações agora. Tente atualizar a página.</p>`;
    grade.innerHTML = "";
    grade.removeAttribute("aria-busy");
    return;
  }

  pista.innerHTML = tamanhos.map(t =>
    `<button type="button" class="c-num__item${t.disponivel ? "" : " off"}" data-t="${t.tamanho}" aria-pressed="false" tabindex="-1"${t.disponivel ? "" : ` aria-label="${t.tamanho}, sem estoque"`}><span aria-hidden="true">${t.tamanho}</span></button>`).join("");
  const itens = $$(".c-num__item", pista);

  const guardado = () => lerLocal(CHAVE_NUMERO, null);
  const largura = () => itens[0].offsetWidth || 76;     // aba escondida: medida de reserva
  const limitar = i => Math.max(0, Math.min(tamanhos.length - 1, i));
  const numeroEm = i => tamanhos[i].tamanho;

  const iGuardado = tamanhos.findIndex(t => t.tamanho === guardado());
  let indice = iGuardado >= 0 ? iGuardado : Math.floor(tamanhos.length / 2);
  let mostrado = -1;      // índice dos modelos que estão na tela
  let mexeu = false;      // só vibra e anima depois que a pessoa mexe na régua

  /* ---- número grande: o novo sobe para dentro da máscara ---- */
  const escreverGrande = (valor, sentido) => {
    if (grande.textContent === String(valor)) return;
    grande.textContent = valor;
    if (animar && sentido) gsap.fromTo(grande, { yPercent: 55 * sentido, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: .38, ease: "expo.out", overwrite: true });
  };

  const estadoDoBotao = () => {
    const n = numeroEm(indice), igual = guardado() === n;
    guardar.hidden = igual;
    ok.hidden = !igual;
    if (!igual) rotular(guardar, `Guardar o número ${n}`);
  };

  /* ---- pinta o que está selecionado ---- */
  const pintar = (sentido = 0) => {
    itens.forEach((el, i) => {
      const ligado = i === indice;
      el.classList.toggle("on", ligado);
      el.setAttribute("aria-pressed", ligado);
      el.tabIndex = ligado ? 0 : -1;
    });
    menos.disabled = indice === 0;
    mais.disabled = indice === tamanhos.length - 1;
    escreverGrande(numeroEm(indice), sentido);
    estadoDoBotao();
  };

  /* ---- modelos do número ---- */
  let rodada = 0;
  const carregarModelos = async () => {
    const minha = ++rodada, n = numeroEm(indice);
    $("#c-ver").href = `loja.html?tam=${n}`;
    grade.classList.add("grade--atualizando");
    grade.setAttribute("aria-busy", "true");
    let lista, total;
    try {
      [lista, total] = await Promise.all([listarModelos({ tamanho: n, limite: 4 }), contarModelos({ tamanho: n })]);
    } catch {
      if (minha !== rodada) return;
      grade.innerHTML = `<p class="vazio">Não foi possível carregar os modelos agora. Tente atualizar a página.</p>`;
      grade.classList.remove("grade--atualizando");
      grade.removeAttribute("aria-busy");
      return;
    }
    if (minha !== rodada) return;   // a pessoa já passou para outro número

    mostrado = indice;
    $("#c-nota").textContent = total
      ? `${total === 1 ? "1 modelo tem" : `${total} modelos têm`} o número ${n} em estoque.`
      : `Nenhum modelo com o número ${n} em estoque agora.`;
    grade.innerHTML = lista.length
      ? lista.map(m => card(m, { compacto: true })).join("")
      : `<p class="vazio">Deslize a régua para ver os modelos de outros números.</p>`;
    grade.classList.remove("grade--atualizando");
    grade.removeAttribute("aria-busy");
    if (animar) {
      const cards = $$(".card", grade);
      if (cards.length) gsap.from(cards, { autoAlpha: 0, y: 28, duration: .7, ease: "expo.out", stagger: .07, clearProps: "opacity,visibility,transform" });
    }
    status.textContent = `Número ${n}. ${total === 1 ? "1 modelo disponível" : `${total} modelos disponíveis`}.`;
  };

  /* ---- movimento da régua ---- */
  const ir = i => {
    i = limitar(i);
    pista.scrollTo({ left: i * largura(), behavior: animar ? "smooth" : "auto" });
  };

  /* efeito de esticar: cada número recebe --f (1 no centro, 0 longe), a partir de onde a régua está agora */
  let quadro = 0;
  const esticar = () => {
    quadro = 0;
    const pos = pista.scrollLeft / largura();
    itens.forEach((el, i) => {
      const d = Math.abs(i - pos), t = Math.max(0, 1 - d / 2.4);
      el.style.setProperty("--f", (t * t * (3 - 2 * t)).toFixed(3));
    });
  };
  const pedirEsticar = () => { if (!quadro) quadro = requestAnimationFrame(esticar); };

  let assentar;
  pista.addEventListener("scroll", () => {
    pedirEsticar();
    const i = limitar(Math.round(pista.scrollLeft / largura()));
    if (i !== indice) {
      const sentido = i > indice ? 1 : -1;
      indice = i;
      pintar(mexeu ? sentido : 0);
      if (mexeu) try { navigator.vibrate?.(5); } catch { /* aparelho sem vibração */ }
    }
    /* quando a régua para de se mover, troca os modelos */
    clearTimeout(assentar);
    assentar = setTimeout(() => { if (indice !== mostrado) carregarModelos(); }, 160);
  }, { passive: true });

  pista.addEventListener("pointerdown", () => { mexeu = true; });
  pista.addEventListener("wheel", () => { mexeu = true; }, { passive: true });
  itens.forEach((el, i) => el.addEventListener("click", () => { mexeu = true; ir(i); }));
  menos.addEventListener("click", () => { mexeu = true; ir(indice - 1); });
  mais.addEventListener("click", () => { mexeu = true; ir(indice + 1); });
  pista.addEventListener("keydown", e => {
    const alvo = { ArrowLeft: indice - 1, ArrowRight: indice + 1, Home: 0, End: tamanhos.length - 1 }[e.key];
    if (alvo === undefined) return;
    e.preventDefault();
    mexeu = true;
    ir(alvo);
    itens[limitar(alvo)].focus({ preventScroll: true });
  });

  /* ---- guardar como meu número ---- */
  const aplicar = n => {
    gravarLocal(CHAVE_NUMERO, n);   // n = null apaga
    avisarMudanca();
    topo.escreverNumero(n);
    estadoDoBotao();
  };
  guardar.addEventListener("click", () => {
    const n = numeroEm(indice), antes = guardado();
    guardar.disabled = true;
    gravarLocal(CHAVE_NUMERO, n);
    avisarMudanca();
    topo.escreverNumero(n);
    carimbar(guardar);   // a pegada "carimba" o botão
    setTimeout(() => {
      guardar.disabled = false;
      estadoDoBotao();
      if (animar) gsap.fromTo(ok, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: .6, ease: "expo.out" });
    }, animar ? 750 : 0);
    avisar(`Número ${n} guardado`, { acao: { texto: "Desfazer", fn: () => aplicar(antes) } });
  });

  /* ---- a régua chega no número certo (e de novo sempre que a aba reaparece, pois escondida ela não tem medida) ---- */
  pintar(0);
  esticar();
  const centralizar = () => { if (!$("#p-numero").hidden) { pista.scrollLeft = indice * largura(); esticar(); } };
  let abriu = false;
  const aoMostrar = () => {
    centralizar();
    if (abriu) return;
    abriu = true;
    if (animar) {
      /* a régua "abre" a partir do centro na primeira vez que aparece */
      gsap.from(itens, { scaleY: 0, transformOrigin: "50% 100%", duration: .8, ease: "expo.out", stagger: { each: .03, from: "center" }, clearProps: "transform" });
      magnetizar([guardar]);
    }
  };
  abas.aoMostrar("numero", aoMostrar);
  if (!$("#p-numero").hidden) { centralizar(); aoMostrar(); }
  document.fonts?.ready.then(centralizar);
  addEventListener("resize", centralizar);

  await carregarModelos();
}

/* ================= PEDIDOS ================= */
const dataCurta = iso => new Date(iso).toLocaleDateString("pt-BR");
const dataHora = iso => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/* um cartão de pedido: código, status, itens, como recebe, passos e botão do WhatsApp */
function pedidoHtml(p) {
  const entrega = p.tipo === "entrega";
  const fluxo = FLUXO[p.tipo], atual = fluxo.indexOf(p.status);   // -1 quando foi cancelado ou venceu
  const fim = p.status === "cancelado" || p.status === "expirado";
  const classe = fim ? "fim" : ["solicitado", "aguardando", "reservado"].includes(p.status) ? "pendente" : "ok";

  const itens = p.itens.slice(0, 3).map(i => `<li><b>${i.quantidade}×</b> ${esc(i.nome)} <small>${i.cor ? `${esc(i.cor)}, ` : ""}nº ${i.tamanho}</small></li>`).join("")
    + (p.itens.length > 3 ? `<li class="pedido__mais">e mais ${p.itens.length - 3} ${p.itens.length - 3 === 1 ? "item" : "itens"}</li>` : "");

  const info = [];
  if (entrega) {
    info.push(`<p>Entrega em <b>${esc(p.endereco.apelido)}</b>: ${esc(linhaRua(p.endereco))}, ${esc(linhaCidade(p.endereco))}</p>`);
    if (p.status === "aguardando") info.push(`<p>Pague o Pix até <b>${dataHora(p.expiraEm)}</b>. A loja envia o Pix pelo WhatsApp.</p>`);
    if (p.rastreio) info.push(`<p>Código de rastreio: <b class="pedido__rastreio">${esc(p.rastreio)}</b></p>`);
  } else {
    info.push(p.status === "reservado"
      ? `${resumoReserva(p)}<p>${esc(textoHorario(horarioDoDia(p.dataRetirada)))}. No balcão, diga <b>${esc(p.codigo.split("-").pop())}</b></p>
        <p>Precisa de mais prazo? Combine com a loja pelo WhatsApp.</p>
        ${FECHADOS.has(p.dataRetirada) ? "<p><b>A loja vai fechar nesse dia. Fale com a gente.</b></p>" : ""}`
      : `<p>Retirada em <b>${esc(dataExtenso(p.dataRetirada))}</b></p>`);
    info.push(`<p>${esc(enderecoDaLoja())}</p>`);
    if (p.status === "expirado") info.push("<p>A data da retirada passou e o pedido venceu.</p>");
  }
  if (p.cupom) info.push(fim
    ? `<p>O cupom <b>${esc(p.cupom.codigo)}</b> voltou e pode ser usado de novo, se ainda estiver no prazo.</p>`
    : `<p>Cupom <b>${esc(p.cupom.codigo)}</b>: −${brl(p.desconto)}</p>`);
  if (p.status === "cancelado") info.push(`<p>${p.canceladoPor === "cliente" ? "Você cancelou" : "A loja cancelou"} ${entrega ? "este pedido" : "esta reserva"}${p.atualizadoEm ? ` em ${dataCurta(p.atualizadoEm)}` : ""}.</p>`);

  const pts = pontosDoPedido(p);
  const ganhou = p.status === "pago" || p.status === "enviado" || p.status === "entregue" || p.status === "retirado";
  if (!fim) info.push(`<p class="pedido__pts">${ganhou ? `Este pedido rendeu <b>+${pts} pontos</b>.` : `Rende <b>+${pts} pontos</b> quando ${entrega ? "o pagamento for confirmado" : "você retirar"}.`}</p>`);

  const passos = fim ? "" : `<ol class="pedido__fluxo" aria-label="Como o seu pedido anda">${fluxo.map((s, i) =>
    `<li class="${i < atual ? "feito" : i === atual ? "atual" : ""}"${i === atual ? ' aria-current="step"' : ""}><i aria-hidden="true"></i><span>${STATUS_ROTULOS[s]}</span></li>`).join("")}</ol>`;

  const textoBotao = p.status === "aguardando" ? "Pagar pelo WhatsApp" : p.status === "reservado" ? "Pedir mais prazo (sinal pelo WhatsApp)" : "Falar deste pedido no WhatsApp";

  /* cancelar: sozinho enquanto não foi pago/retirado; pago, só pela loja (reembolso); enviado, é devolução */
  const cancelar = podeCancelarSozinho(p)
    ? `<button class="pedido__cancelar" type="button" data-cancelar="${esc(p.codigo)}">${entrega ? "Cancelar pedido" : "Cancelar reserva"}</button>`
    : podePedirCancelamento(p)
      ? `<a class="pedido__cancelar" href="${linkWhatsapp(mensagemCancelamento(p, { pago: p.status === "pago" }))}" target="_blank" rel="noopener">Pedir o cancelamento à loja</a>`
      : p.status === "enviado" || p.status === "entregue"
        ? `<a class="pedido__cancelar pedido__cancelar--neutro" href="trocas.html">Trocas e devoluções</a>` : "";
  return `<li class="pedido pedido--${classe}" data-codigo="${esc(p.codigo)}">
    <div class="pedido__topo">
      <div><b class="pedido__cod">${esc(p.codigo)}</b><span class="pedido__data">Pedido de ${dataCurta(p.criadoEm)}</span></div>
      <span class="pedido__selo pedido__selo--${classe}">${STATUS_ROTULOS[p.status]}</span>
    </div>
    <ul class="pedido__itens">${itens}</ul>
    <div class="pedido__info">${info.join("")}</div>
    ${passos}
    <div class="pedido__rodape">
      <p class="pedido__total"><span>${entrega ? "Total dos produtos" : "Total"}</span><b>${brl(p.total)}</b></p>
      <a class="btn btn--contorno" href="${linkWhatsapp(mensagemSobrePedido(p))}" target="_blank" rel="noopener"><span class="btn__corte"><span class="btn__txt" data-txt="${textoBotao}">${textoBotao}</span></span></a>
      ${cancelar}
    </div>
  </li>`;
}

/* ================= ABA: PEDIDOS ================= */
/* três grupos: em andamento, concluídos e cancelados (cancelado e vencido). O endereço acompanha:
   conta.html#pedidos abre em andamento; #concluidos e #cancelados abrem direto no grupo. */
const GRUPO_DO_ENDERECO = { andamento: "andamento", concluidos: "concluido", cancelados: "cancelado" };
const ENDERECO_DO_GRUPO = { andamento: "andamento", concluido: "concluidos", cancelado: "cancelados" };
const ROTULO_DO_GRUPO = { andamento: "Pedidos em andamento", concluido: "Pedidos concluídos", cancelado: "Pedidos cancelados" };
const VAZIO_DO_GRUPO = {
  andamento: ["Nenhum pedido em andamento.", "Quando você comprar, o pedido aparece aqui até ser entregue ou retirado."],
  concluido: ["Nenhum pedido concluído ainda.", "Os pedidos entregues e retirados ficam guardados aqui."],
  cancelado: ["Nenhum pedido cancelado.", "Pedidos cancelados ou vencidos aparecem aqui."]
};

/* quem precisa de ação vem primeiro (pagar o Pix, retirar), do prazo mais perto para o mais longe; o resto, do mais novo para o mais antigo */
const horaDoPedido = p => p.atualizadoEm || p.criadoEm;
function ordenarGrupo(lista, grupo) {
  if (grupo !== "andamento") return lista.sort((a, b) => horaDoPedido(b).localeCompare(horaDoPedido(a)));
  const pendente = p => p.status === "aguardando" || p.status === "reservado";
  return lista.sort((a, b) => Number(pendente(b)) - Number(pendente(a))
    || (pendente(a) && pendente(b) ? new Date(prazoDe(a)) - new Date(prazoDe(b)) : b.criadoEm.localeCompare(a.criadoEm)));
}

/* cartão do grupo Cancelados: mais simples, com o motivo, o que voltou para a pessoa e "Comprar de novo" */
function pedidoCanceladoHtml(p) {
  const entrega = p.tipo === "entrega", vencido = p.status === "expirado";
  const itens = p.itens.slice(0, 3).map(i => `<li><b>${i.quantidade}×</b> ${esc(i.nome)} <small>${i.cor ? `${esc(i.cor)}, ` : ""}nº ${i.tamanho}</small></li>`).join("")
    + (p.itens.length > 3 ? `<li class="pedido__mais">e mais ${p.itens.length - 3} ${p.itens.length - 3 === 1 ? "item" : "itens"}</li>` : "");
  const motivo = vencido
    ? (entrega ? `O prazo para pagar o Pix terminou em <b>${dataHora(p.expiraEm)}</b> e o pedido foi encerrado.`
               : `A data da retirada (<b>${esc(dataExtenso(p.dataRetirada))}</b>) passou e a reserva foi encerrada.`)
    : `${p.canceladoPor === "cliente" ? "Você cancelou" : "A loja cancelou"} ${entrega ? "este pedido" : "esta reserva"}${p.atualizadoEm ? ` em <b>${dataCurta(p.atualizadoEm)}</b>` : ""}.`;
  const info = [`<p>${motivo}</p>`];
  if (p.cupom) info.push(`<p>O cupom <b>${esc(p.cupom.codigo)}</b> (desconto de ${brl(p.desconto)}) voltou para você e pode ser usado de novo, se ainda estiver no prazo.</p>`);
  if (p.pontosDevolvidos) info.push(`<p>Os <b>${p.pontosDevolvidos} pontos</b> deste pedido foram devolvidos.</p>`);
  return `<li class="pedido pedido--fim pedido--cancelado" data-codigo="${esc(p.codigo)}">
    <div class="pedido__topo">
      <div><b class="pedido__cod">${esc(p.codigo)}</b><span class="pedido__data">Pedido de ${dataCurta(p.criadoEm)}</span></div>
      <span class="pedido__selo pedido__selo--fim">${vencido ? "Vencido" : "Cancelado"}</span>
    </div>
    <ul class="pedido__itens">${itens}</ul>
    <div class="pedido__info">${info.join("")}</div>
    <div class="pedido__rodape">
      <p class="pedido__total pedido__total--riscado"><span>${entrega ? "Total dos produtos" : "Total"}</span><b>${brl(p.total)}</b></p>
      <button class="btn" type="button" data-recomprar="${esc(p.codigo)}"><span class="btn__corte"><span class="btn__txt" data-txt="Comprar de novo">Comprar de novo</span></span></button>
      <a class="pedido__cancelar pedido__cancelar--neutro" href="${linkWhatsapp(mensagemSobrePedido(p))}" target="_blank" rel="noopener">Falar deste pedido no WhatsApp</a>
    </div>
  </li>`;
}

function montarPedidos(abas) {
  const lista = $("#c-ped-lista"), vazio = $("#c-ped-vazio"), como = $("#c-ped-como");
  const grupos = $("#c-ped-grupos"), vazioGrupo = $("#c-ped-grupo-vazio");
  let assinatura = null, grupo = "andamento";

  /* sem pedidos, o quadro mostra o caminho que um pedido faz; as pegadas "pisam" na primeira vez que a aba aparece */
  if (animar) {
    const passos = $$("#c-trilha-ped li"), pegadas = $$("#c-trilha-ped i");
    gsap.set(pegadas, { scale: 1.9, autoAlpha: 0 });
    gsap.set(passos.map(p => p.lastElementChild), { autoAlpha: 0, x: 18 });
    let tocou = false;
    abas.aoMostrar("pedidos", () => {
      if (tocou) return;
      tocou = true;
      magnetizar($$(".c-ped__vazio .btn"));
      const tl = gsap.timeline({ delay: .35 });
      passos.forEach((p, i) => {
        tl.to(pegadas[i], { scale: 1, autoAlpha: i === passos.length - 1 ? 1 : .5, duration: .34, ease: "power3.in" }, i * .22)
          .to(p.lastElementChild, { autoAlpha: 1, x: 0, duration: .8, ease: "expo.out" }, i * .22 + .1);
      });
    });
  }

  const desenhar = async (troca = false) => {
    await carregarFechados();
    const pedidos = await listarPedidos();
    const sig = grupo + JSON.stringify(pedidos) + [...FECHADOS];
    if (sig === assinatura) return;
    assinatura = sig;

    const tem = pedidos.length > 0;
    grupos.hidden = !tem;
    vazio.hidden = tem;
    como.hidden = tem;
    vazioGrupo.hidden = true;
    lista.hidden = true;
    if (!tem) return;

    const contagem = { andamento: 0, concluido: 0, cancelado: 0 };
    pedidos.forEach(p => { contagem[grupoDoPedido(p)]++; });
    $$("[data-n]", grupos).forEach(b => { b.textContent = contagem[b.dataset.n]; });

    const doGrupo = ordenarGrupo(pedidos.filter(p => grupoDoPedido(p) === grupo), grupo);
    lista.setAttribute("aria-label", ROTULO_DO_GRUPO[grupo]);
    if (!doGrupo.length) {
      $("#c-ped-gv-t").textContent = VAZIO_DO_GRUPO[grupo][0];
      $("#c-ped-gv-p").textContent = VAZIO_DO_GRUPO[grupo][1];
      vazioGrupo.hidden = false;
      return;
    }
    lista.innerHTML = doGrupo.map(p => grupo === "cancelado" ? pedidoCanceladoHtml(p) : pedidoHtml(p)).join("");
    lista.hidden = false;
    if (troca && animar) gsap.from(lista.children, { autoAlpha: 0, y: 16, duration: .5, ease: "expo.out", stagger: .06, clearProps: "opacity,visibility,transform" });
  };

  const escolher = (novo, { troca = true, endereco = true } = {}) => {
    if (!ROTULO_DO_GRUPO[novo]) return;
    grupo = novo;
    $$("[data-grupo]", grupos).forEach(b => b.setAttribute("aria-pressed", b.dataset.grupo === novo));
    if (endereco) { try { history.replaceState(null, "", `#${ENDERECO_DO_GRUPO[novo]}`); } catch { /* sem histórico: segue sem endereço */ } }
    desenhar(troca);
  };
  grupos.addEventListener("click", e => {
    const b = e.target.closest("[data-grupo]");
    if (b && b.dataset.grupo !== grupo) escolher(b.dataset.grupo);
  });
  abas.aoEndereco(h => { if (GRUPO_DO_ENDERECO[h]) escolher(GRUPO_DO_ENDERECO[h], { troca: false, endereco: false }); });

  desenhar();
  acompanharPedidos();
  aoMudar(() => desenhar());   // pedido pago, enviado, cancelado ou vencido: a lista acompanha e o pedido muda de grupo
  montarCancelamento(lista);
  montarRecompra(lista);
}

/* ---- "Comprar de novo": põe no carrinho os pares de um pedido cancelado que ainda têm estoque ---- */
function montarRecompra(lista) {
  lista.addEventListener("click", async e => {
    const botao = e.target.closest("[data-recomprar]");
    if (!botao || botao.hasAttribute("aria-busy")) return;
    const pedido = (await listarPedidos()).find(p => p.codigo === botao.dataset.recomprar);
    if (!pedido) return;
    botao.setAttribute("aria-busy", "true");
    try {
      const modelos = new Map((await obterModelos([...new Set(pedido.itens.map(i => i.id))])).map(m => [m.id, m]));
      let levou = 0;
      const faltou = [];
      for (const i of pedido.itens) {
        const m = modelos.get(String(i.id));
        const cor = i.cor ? m?.cores?.find(c => c.nome === i.cor) : null;
        const linha = { id: String(i.id), cor: cor?.id ?? null, tamanho: i.tamanho, quantidade: i.quantidade };
        const s = situacaoItem(linha, m);
        if (!m || (i.cor && !cor) || s.semEstoque || s.maximo < 1) { if (!faltou.includes(i.nome)) faltou.push(i.nome); continue; }
        await adicionarItem({ ...linha, quantidade: Math.min(i.quantidade, s.maximo) });
        levou++;
      }
      if (!levou) { avisar("Esses pares não estão disponíveis agora."); return; }
      avisar(`${levou === 1 ? "1 item" : `${levou} itens`} no carrinho${faltou.length ? `. Sem estoque: ${faltou.join(", ")}` : ""}`,
        { acao: { texto: "Ver carrinho", fn: () => { location.href = "carrinho.html"; } } });
    } catch {
      avisar("Não foi possível pôr no carrinho agora. Tente de novo.");
    } finally {
      botao.removeAttribute("aria-busy");
    }
  });
}

/* ---- cancelar pedido ou reserva: pergunta antes, cancela e oferece avisar a loja ---- */
function montarCancelamento(lista) {
  document.body.insertAdjacentHTML("beforeend", `<dialog class="confirmar" id="c-cancelar" aria-labelledby="c-cancelar-titulo" aria-describedby="c-cancelar-texto">
    <div class="confirmar__caixa">
      <h2 id="c-cancelar-titulo"></h2>
      <p id="c-cancelar-texto"></p>
      <div class="confirmar__botoes">
        <button class="btn btn--contorno" type="button" id="c-cancelar-voltar"><span class="btn__corte"><span class="btn__txt" data-txt="Voltar">Voltar</span></span></button>
        <button class="btn btn--tinta" type="button" id="c-cancelar-sim"><span class="btn__corte"><span class="btn__txt" data-txt="Sim, cancelar">Sim, cancelar</span></span></button>
      </div>
    </div>
  </dialog>`);
  const caixa = $("#c-cancelar"), sim = $("#c-cancelar-sim");
  let alvo = null;   // o pedido que a pessoa está cancelando

  caixa.addEventListener("click", e => { if (e.target === caixa) caixa.close(); });   // toque fora fecha
  $("#c-cancelar-voltar").addEventListener("click", () => caixa.close());

  lista.addEventListener("click", async e => {
    const botao = e.target.closest("[data-cancelar]");
    if (!botao) return;
    const pedido = (await listarPedidos()).find(p => p.codigo === botao.dataset.cancelar);
    if (!pedido || !podeCancelarSozinho(pedido)) { avisar("Esse pedido não pode mais ser cancelado por aqui."); return; }
    alvo = pedido;
    const entrega = pedido.tipo === "entrega";
    $("#c-cancelar-titulo").textContent = `Cancelar ${entrega ? "o pedido" : "a reserva"} ${pedido.codigo}?`;
    $("#c-cancelar-texto").textContent = (entrega
      ? "Os pares voltam para a vitrine. Se você ainda não pagou o Pix, não precisa fazer mais nada."
      : `Os pares voltam para a vitrine e a retirada de ${dataExtenso(pedido.dataRetirada)} é desmarcada.`)
      + (pedido.cupom ? ` O cupom ${pedido.cupom.codigo} volta para você.` : "");
    caixa.showModal();
  });

  sim.addEventListener("click", async () => {
    if (!alvo || sim.hasAttribute("aria-busy")) return;
    sim.setAttribute("aria-busy", "true");
    try {
      const feito = await cancelarPedido(alvo.codigo);   // a lista se redesenha sozinha (aoMudar)
      caixa.close();
      const entrega = feito.tipo === "entrega";
      avisar(`${entrega ? "Pedido" : "Reserva"} ${feito.codigo} cancelad${entrega ? "o" : "a"}`, {
        acao: { texto: "Avisar a loja", fn: () => { const j = window.open(linkWhatsapp(mensagemCancelamento(feito)), "_blank"); if (j) j.opener = null; } }
      });
    } catch (falha) {
      caixa.close();
      avisar(falha.message || "Não foi possível cancelar agora. Tente de novo.");
    } finally {
      sim.removeAttribute("aria-busy");
      alvo = null;
    }
  });
}

/* ================= ABA: PERFIL ================= */
function montarPerfil(usuario, topo, abas) {
  const acordeoes = montarAcordeoes(abas);
  montarDados(usuario, topo);
  montarEnderecos();
  montarAjuda();
}

/* seções que abrem e fecham no lugar; só uma fica aberta por vez, para a tela não crescer demais */
function montarAcordeoes(abas) {
  const todos = $$(".c-acc");
  const abrir = (acc, ligado) => {
    acc.classList.toggle("aberto", ligado);
    $(".c-acc__cab", acc).setAttribute("aria-expanded", ligado);
  };
  const so = (acc, ligar = true) => todos.forEach(o => abrir(o, ligar && o === acc));

  todos.forEach(acc => $(".c-acc__cab", acc).addEventListener("click", () => {
    const ligar = !acc.classList.contains("aberto");
    so(acc, ligar);
    if (ligar) setTimeout(() => acc.scrollIntoView({ block: "nearest", behavior: animar ? "smooth" : "auto" }), 260);
  }));

  /* conta.html#dados e conta.html#enderecos abrem a seção certa */
  abas.aoEndereco(h => { const acc = $(`#acc-${h}`); if (acc) so(acc); });
  return { abrir: id => so($(`#acc-${id}`)) };
}

/* ---- dados ---- */
function montarDados(usuario, topo) {
  const lista = $("#c-lista"), form = $("#c-form"), editar = $("#c-editar"), status = $("#c-status-dados");
  const botao = $("button[type=submit]", form);
  const nome = $("#d-nome"), telefone = $("#d-telefone");
  mascaraTelefone(telefone);

  const desenhar = () => {
    lista.replaceChildren(...[["Nome", usuario.nome], ["E-mail", usuario.email], ["WhatsApp", usuario.telefone]].map(([rotulo, valor]) => {
      const linha = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = rotulo;
      dd.textContent = valor || "Não informado";
      if (!valor) dd.className = "vazio";
      linha.append(dt, dd);
      return linha;
    }));
    /* o resumo da seção já avisa o que falta, sem precisar abrir */
    $("#c-dados-resumo").textContent = usuario.telefone ? usuario.email : "Falta informar o seu WhatsApp";
  };
  desenhar();

  const erro = (campo, texto) => {
    $(`#e-${campo.id}`).textContent = texto;
    $(`#c-${campo.id}`).classList.toggle("campo--erro", !!texto);
    texto ? campo.setAttribute("aria-invalid", "true") : campo.removeAttribute("aria-invalid");
    return !texto;
  };
  const dizer = (texto, tipo = "ok") => { status.textContent = texto; status.className = "status" + (texto ? ` status--${tipo}` : ""); };

  const abrir = ligado => {
    lista.hidden = ligado;
    form.hidden = !ligado;
    editar.textContent = ligado ? "Cancelar" : "Editar";
    editar.setAttribute("aria-expanded", ligado);
    dizer("");
    if (!ligado) return;
    nome.value = usuario.nome || "";
    telefone.value = usuario.telefone || "";
    erro(nome, ""); erro(telefone, "");
    if (animar) gsap.from(form.children, { autoAlpha: 0, y: 16, duration: .5, ease: "expo.out", stagger: .05, clearProps: "opacity,visibility,transform" });
    nome.focus({ preventScroll: true });
  };
  editar.addEventListener("click", () => abrir(form.hidden));

  nome.addEventListener("input", () => { if ($("#c-d-nome").classList.contains("campo--erro")) erro(nome, regras.nome(nome.value)); });
  telefone.addEventListener("input", () => { if ($("#c-d-telefone").classList.contains("campo--erro")) erro(telefone, regras.telefone(telefone.value)); });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    dizer("");
    const okNome = erro(nome, regras.nome(nome.value));
    const okTel = erro(telefone, telefone.value.trim() ? regras.telefone(telefone.value) : "");   // o WhatsApp é opcional aqui
    if (!okNome || !okTel) { (okNome ? telefone : nome).focus(); pulsar($("#acc-dados"), "tremer"); return; }

    botao.setAttribute("aria-busy", "true");
    botao.disabled = true;
    try {
      const novo = await atualizarPerfil({ nome: nome.value, telefone: telefone.value });
      const mudouNome = novo.nome !== usuario.nome;
      Object.assign(usuario, novo);
      desenhar();
      abrir(false);
      if (mudouNome) topo.escreverNome(usuario.nome);
      avisar("Dados salvos");
    } catch (erroSalvar) {
      dizer(erroSalvar.message || "Não foi possível salvar. Tente de novo.", "erro");
    } finally {
      botao.removeAttribute("aria-busy");
      botao.disabled = false;
    }
  });
}

/* ---- endereços ---- */
/* A pessoa pode ter vários endereços, cada um com um nome (Casa, Trabalho...). Aqui o CEP é obrigatório:
   sem ele a loja não consegue calcular o envio. */
function montarEnderecos() {
  const lista = $("#c-end-lista"), vazio = $("#c-end-vazio"), form = $("#c-end-form"), novo = $("#c-end-novo");
  const status = $("#c-end-status"), botao = $("button[type=submit]", form);
  const CAMPOS = ["apelido", "cep", "rua", "numero", "complemento", "bairro", "cidade", "uf"];
  const campo = id => $(`#a-${id}`);
  let editando = null;   // id do endereço aberto para edição; null = endereço novo

  const cep = ativarCep({ prefixo: "a" });

  const erro = (id, texto) => {
    $(`#e-a-${id}`).textContent = texto;
    $(`#c-a-${id}`).classList.toggle("campo--erro", !!texto);
    texto ? campo(id).setAttribute("aria-invalid", "true") : campo(id).removeAttribute("aria-invalid");
    return !texto;
  };
  const dizer = (texto, tipo = "ok") => { status.textContent = texto; status.className = "status" + (texto ? ` status--${tipo}` : ""); };

  /* o erro some assim que a pessoa corrige o campo */
  CAMPOS.forEach(id => campo(id).addEventListener("input", () => {
    if ($(`#c-a-${id}`).classList.contains("campo--erro")) erro(id, regrasEndereco[id](campo(id).value));
  }));

  /* ---- lista ---- */
  const botaoDe = (acao, texto, rotulo) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.acao = acao; b.textContent = texto; b.setAttribute("aria-label", rotulo);
    return b;
  };
  const desenhar = () => {
    const itens = listarEnderecos();
    lista.hidden = !itens.length;
    vazio.hidden = itens.length > 0 || !form.hidden;
    /* o resumo da seção mostra o essencial sem abrir */
    $("#c-end-resumo").textContent = !itens.length ? "Nenhum salvo ainda"
      : itens.length === 1 ? itens[0].apelido
      : `${itens[0].apelido} e mais ${itens.length - 1}`;
    lista.replaceChildren(...itens.map(e => {
      const li = document.createElement("li"), txt = document.createElement("div"), acoes = document.createElement("div");
      li.className = "c-end__item"; li.dataset.id = e.id;
      txt.className = "c-end__txt";
      const nome = document.createElement("b"), l1 = document.createElement("span"), l2 = document.createElement("span");
      nome.textContent = e.apelido; l1.textContent = linhaRua(e); l2.textContent = linhaCidade(e);
      txt.append(nome, l1, l2);
      acoes.className = "c-end__acoes";
      acoes.append(botaoDe("editar", "Editar", `Editar o endereço ${e.apelido}`), botaoDe("remover", "Remover", `Remover o endereço ${e.apelido}`));
      li.append(txt, acoes);
      return li;
    }));
  };

  /* ---- formulário ---- */
  const abrir = (endereco = null) => {
    editando = endereco?.id ?? null;
    form.hidden = false;
    novo.hidden = true;                 // o formulário tem o próprio "Cancelar"
    novo.setAttribute("aria-expanded", "true");
    $("#c-end-form-t").textContent = editando ? "Editar endereço" : "Novo endereço";
    rotular($("#c-end-salvar-t").closest(".btn"), editando ? "Salvar alterações" : "Salvar endereço");
    cep.reiniciar();
    dizer("");
    CAMPOS.forEach(id => { campo(id).value = endereco?.[id] ?? ""; erro(id, ""); });
    desenhar();
    if (animar) gsap.from(form.children, { autoAlpha: 0, y: 16, duration: .5, ease: "expo.out", stagger: .04, clearProps: "opacity,visibility,transform" });
    campo("apelido").focus({ preventScroll: !endereco });   // ao editar, a tela rola até o formulário
  };
  const fechar = () => {
    editando = null;
    form.hidden = true;
    novo.hidden = false;
    novo.setAttribute("aria-expanded", "false");
    cep.reiniciar();
    dizer("");
    desenhar();
  };
  novo.addEventListener("click", () => abrir());
  $("#c-end-cancelar").addEventListener("click", () => { fechar(); novo.focus({ preventScroll: true }); });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    dizer("");
    let primeiro = null;
    CAMPOS.forEach(id => { if (!erro(id, regrasEndereco[id](campo(id).value)) && !primeiro) primeiro = id; });
    if (primeiro) { campo(primeiro).focus(); pulsar(form, "tremer"); return; }

    botao.setAttribute("aria-busy", "true");
    botao.disabled = true;
    try {
      await salvarEndereco({ id: editando, ...Object.fromEntries(CAMPOS.map(id => [id, campo(id).value])) });
      const eraEdicao = !!editando;
      fechar();
      avisar(eraEdicao ? "Endereço atualizado" : "Endereço salvo");
    } catch (falha) {
      dizer(falha.message || "Não foi possível salvar. Tente de novo.", "erro");
    } finally {
      botao.removeAttribute("aria-busy");
      botao.disabled = false;
    }
  });

  /* ---- editar e remover (um só ouvinte para a lista inteira) ---- */
  lista.addEventListener("click", async e => {
    const b = e.target.closest("[data-acao]");
    if (!b) return;
    const li = b.closest(".c-end__item"), id = li.dataset.id;

    if (b.dataset.acao === "editar") {
      const endereco = listarEnderecos().find(x => x.id === id);
      if (endereco) abrir(endereco);
      return;
    }

    li.classList.add("c-end__item--saindo");
    $$("button", li).forEach(x => { x.disabled = true; });
    try {
      const { removido, indice } = await removerEndereco(id);
      if (editando === id) fechar();
      desenhar();
      avisar(`Endereço ${removido.apelido} removido`, {
        acao: {
          texto: "Desfazer",
          fn: async () => { try { await restaurarEndereco(removido, indice); desenhar(); } catch (falha) { avisar(falha.message || "Não foi possível desfazer."); } }
        }
      });
    } catch (falha) {
      li.classList.remove("c-end__item--saindo");
      $$("button", li).forEach(x => { x.disabled = false; });
      avisar(falha.message || "Não foi possível remover agora. Tente de novo.");
    }
  });

  desenhar();
}

/* ---- ajuda e saída ---- */
function montarAjuda() {
  $("#c-whats").href = linkWhatsapp("Olá! Preciso de ajuda com a minha conta na Emilly Calçados.");

  const botao = $("#c-sair");
  magnetizar([botao]);
  botao.addEventListener("click", async () => {
    botao.setAttribute("aria-busy", "true");
    botao.disabled = true;
    try {
      await sair();
      await cobrirTela("index.html");
    } catch (erro) {
      botao.removeAttribute("aria-busy");
      botao.disabled = false;
      avisar(erro.message || "Não foi possível sair agora. Tente de novo.");
    }
  });
}

/* ================= ANIMAÇÃO DA PÁGINA ================= */
function animarPagina() {
  ScrollTrigger.config({ ignoreMobileResize: true });

  /* os números do resumo contam até o valor */
  ScrollTrigger.create({
    trigger: ".c-stats", start: "top 92%", once: true,
    onEnter: () => $$("[data-stat]").forEach(b => {
      const alvo = Number(b.textContent), v = { n: 0 };
      if (!alvo) return;
      b.textContent = 0;
      gsap.to(v, { n: alvo, duration: 1.1, ease: "power3.out", delay: .15, onUpdate: () => { b.textContent = Math.round(v.n); }, onComplete: () => { b.textContent = alvo; } });
    })
  });

  magnetizar($$(".c-chip"));
}

/* ================= COMEÇO ================= */
const usuario = usuarioAtual();
if (!usuario) location.replace("entrar.html");
else iniciar(usuario);
/* "Painel da loja": só aparece para quem é da equipe */
import("./equipe.js").then(m => m.minhaFicha()).then(f => {
  if (f.estado === "ok" || f.estado === "verificar")
    document.querySelector("#p-perfil").insertAdjacentHTML("afterbegin", '<a class="btn" href="painel.html" style="justify-content:center;margin-bottom:16px">Painel da loja</a>');
}).catch(e => console.error(e));