/* Tela: Pagamento (pagamento.html, ou pagamento.html?origem=agora para o "Comprar agora")
   Em passos: 1) itens (conferir e ajustar cor, número e quantidade), 2) como receber, 3) endereço (entrega) ou data (retirada), 4) revisão com cupom. Ao confirmar, grava o pedido (pedidos.js),
   tira do carrinho só o que foi comprado e abre o WhatsApp da loja com a mensagem completa.
   Retirada na loja: o passo 2 é um calendário (retirada.js decide quais dias estão livres). */
import { regraEm, premio } from "./cupons.js";
import { $, $$ } from "./dom.js";
import { brl, esc } from "./format.js";
import { obterModelos } from "./api.js";
import { ativarRotas, urlDeEntrada } from "./rotas.js";
import { avisar } from "./toast.js";
import { montarCabecalho } from "./header.js";
import { montarRodape } from "./rodape.js";
import { slot } from "./foto.js";
import { pegadaSvg } from "./simbolos.js";
import { usuarioAtual, listarEnderecos, salvarEndereco } from "./autenticacao.js";
import { ativarCep, regrasEndereco, linhaRua, linhaCidade } from "./endereco.js";
import { listarItens, chaveItem, situacaoItem, corDoItem, removerComprados, lerCompraAgora, limparCompraAgora, guardarCompraAgora, mudarQuantidade, definirTamanho, definirCor, alternarSelecao } from "./carrinho.js";
import { listarCupons, aplicarCupom, calcularDesconto, validarCupom } from "./cupons.js";
import { lerCupomEscolhido, guardarCupomEscolhido } from "./cupom-escolhido.js";
import { criarPedido, obterPedido } from "./pedidos.js";
import { pontosDoPedido, resumoPontos } from "./pontos.js";
import { mensagemCompra, mensagemExtensaoReserva, linkWhatsapp, dataExtenso, enderecoDaLoja } from "./whatsapp.js";
import { estadoDoDia, diaDisponivel, paraIso, deIso, ultimoDiaLiberado, horarioDoDia, textoHorario, carregarFechados } from "./retirada.js";
import { FRETE_TEXTO, PIX_PRAZO_HORAS, RESERVA_MAX_DIAS, SINAL_AVISO } from "./config.js";
import { podeAnimar, pulsar, magnetizar, pisar } from "./movimento.js";

/* quem não tem conta entra e volta para cá (o carrinho funciona sem conta; pagar, não) */
if (!usuarioAtual()) location.replace(urlDeEntrada("pagamento.html" + location.search));
else iniciar();

async function iniciar() {
  montarCabecalho();
  montarRodape();
  ativarRotas();

  const usuario = usuarioAtual();
  const origem = new URLSearchParams(location.search).get("origem") === "agora" ? "agora" : "carrinho";
  const animar = podeAnimar();
  const ULTIMO = "emilly-ultimo-pedido";   // para a tela "pedido feito" sobreviver a um recarregamento

  /* cada tipo tem o seu caminho */
  const TRILHAS = { entrega: ["itens", "forma", "endereco", "revisao"], retirada: ["itens", "forma", "data", "revisao"] };
  const PAINEIS = { itens: "#p-itens", forma: "#p-forma", endereco: "#p-endereco", data: "#p-data", revisao: "#p-revisao", pronto: "#p-pronto", problema: "#p-problema" };

  const estado = { tipo: null, enderecoId: null, data: null, dataDesejada: null, cupom: null, linhas: [], voltarPara: "carrinho.html", pedido: null, url: "" };
  let passoAtual = null, ocupado = false;

  const arred = n => Math.round(n * 100) / 100;
  const paresDe = n => `${n} ${n === 1 ? "par" : "pares"}`;
  const profundidade = () => history.state?.n || 0;

  /* ================= ITENS DA COMPRA ================= */
  /* "Comprar agora" leva só aquele par; senão, vale o que está marcado no carrinho.
     Cada linha volta com o seu "problema" (falta cor ou número, esgotou...), para o passo Itens mostrar e travar o Continuar. */
  async function gravarEdicao(chave, campo, valor) {
    if (origem === "agora") {
      const i = lerCompraAgora();
      if (i) guardarCompraAgora({ ...i, [campo]: valor });
      return;
    }
    if (campo === "quantidade") await mudarQuantidade(chave, valor);
    else if (campo === "tamanho") await definirTamanho(chave, valor);
    else if (campo === "cor") await definirCor(chave, valor);
  }

  async function carregarItens() {
    const brutos = origem === "agora" ? [lerCompraAgora()].filter(Boolean) : listarItens().filter(i => i.selecionado);
    estado.voltarPara = origem === "agora" && brutos[0] ? `produto.html?id=${encodeURIComponent(brutos[0].id)}` : "carrinho.html";
    if (!brutos.length) return { problema: origem === "agora" ? "Não encontramos o par que você escolheu." : "Você não marcou nenhum modelo no carrinho." };

    let modelos;
    try { modelos = new Map((await obterModelos([...new Set(brutos.map(i => i.id))])).map(m => [m.id, m])); }
    catch { return { problema: "Não foi possível conferir os modelos agora. Tente de novo em instantes." }; }

    const linhas = brutos.map(i => {
      const chave = chaveItem(i), m = modelos.get(i.id);
      if (!m) return { chave, id: i.id, nome: "Modelo indisponível", marca: "", cor: null, corId: null, tamanho: i.tamanho, quantidade: i.quantidade, preco: 0, miniatura: "", modelo: null, maximo: 0, estoque: 0, problema: "Esse modelo não está mais à venda. Tire-o do pedido." };
      const s = situacaoItem(i, m), cor = corDoItem(i, m);
      const problema = s.semCor ? "Escolha a cor." : s.semNumero ? "Escolha o número." : s.semEstoque ? "Esgotado nessa cor e número. Troque a cor ou o número." : "";
      return { chave, id: i.id, nome: m.nome, marca: m.marca, cor: cor?.nome || null, corId: i.cor, tamanho: i.tamanho, quantidade: i.quantidade, preco: m.preco, miniatura: cor?.miniatura || m.miniatura, modelo: m, maximo: s.maximo, estoque: s.estoque, problema };
    });

    /* pediu mais pares do que existem: ajusta para o que tem em estoque e avisa */
    const ajustados = [];
    for (const l of linhas) {
      if (!l.problema && l.modelo && l.quantidade > l.maximo) {
        await gravarEdicao(l.chave, "quantidade", l.maximo);
        l.quantidade = l.maximo;
        ajustados.push(`${l.nome} (agora ${l.maximo})`);
      }
    }
    return { linhas, brutos, ajustados };
  }

  const itensOk = () => estado.linhas.length > 0 && estado.linhas.every(l => !l.problema);
  const avisarAjustes = carga => { if (carga.ajustados?.length) avisar(`Ajustamos a quantidade pelo estoque: ${carga.ajustados.join(", ")}.`); };

  const totais = () => {
    const validas = estado.linhas.filter(l => !l.problema);
    const sub = arred(validas.reduce((s, l) => s + l.preco * l.quantidade, 0));
    const desc = estado.cupom && sub >= (estado.cupom.minimo || 0) ? calcularDesconto(estado.cupom, sub) : 0;   // abaixo do mínimo, não desconta
    const pares = validas.reduce((s, l) => s + l.quantidade, 0);
    return { sub, desc, total: arred(sub - desc), pares, pontos: pares * regraEm().porPar };
  };

  /* ================= PASSOS ================= */
  const permitido = passo => ({
    itens: true,
    forma: itensOk(),
    endereco: estado.tipo === "entrega",
    data: estado.tipo === "retirada",
    revisao: (estado.tipo === "entrega" && !!estado.enderecoId) || (estado.tipo === "retirada" && !!estado.data && diaDisponivel(estado.data)),
    pronto: !!estado.pedido
  }[passo] ?? false);

  const anteriorA = passo => { const t = TRILHAS[estado.tipo] || TRILHAS.entrega; return t[Math.max(0, t.indexOf(passo) - 1)]; };

  function pintarPassos(passo) {
    const lista = $("#passos");
    const indice = { itens: 0, forma: 1, endereco: 2, data: 2, revisao: 3 }[passo];
    lista.hidden = indice === undefined;
    $("#passo-meio").textContent = estado.tipo === "retirada" ? "Data" : "Endereço";
    $$("li", lista).forEach((li, i) => {
      li.classList.toggle("feito", indice !== undefined && i < indice);
      li.classList.toggle("atual", i === indice);
      li.toggleAttribute("aria-current", i === indice);
    });
  }

  function atualizarAcao() {
    pintarCupom();
    const barra = $("#acao");
    barra.hidden = !["itens", "forma", "endereco", "revisao"].includes(passoAtual);
    const t = totais();
    $("#acao-total").textContent = brl(t.total);
    $("#acao-rotulo").textContent = t.desc ? "Total com cupom" : passoAtual === "itens" ? "Total dos itens" : "Total dos produtos";
    const pronto = passoAtual === "itens" ? itensOk() : passoAtual === "forma" ? !!estado.tipo : passoAtual === "endereco" ? !!estado.enderecoId : passoAtual === "data" ? !!estado.data : true;
    const botao = $("#avancar"), texto = passoAtual === "revisao" ? "Confirmar pedido" : "Continuar";
    botao.setAttribute("aria-disabled", !pronto);
    const rot = $(".btn__txt", botao); rot.textContent = texto; rot.dataset.txt = texto;
  }

  function mostrar(passo) {
    if (passo === passoAtual) return;
    passoAtual = passo;
    Object.entries(PAINEIS).forEach(([chave, sel]) => { $(sel).hidden = chave !== passo; });
    $("#corpo").removeAttribute("aria-busy");
    pintarPassos(passo);
    /* a mesma caixa de cupom aparece em Itens (no fim) e na Revisão (antes dos totais) */
    if (passo === "itens") { $(PAINEIS.itens).append($("#cupom")); prepararCupons(); }
    if (passo === "revisao") $("#rev-totais").before($("#cupom"));
    if (passo === "itens") desenharItens();
    if (passo === "endereco") desenharEnderecos();
    if (passo === "data") desenharData();
    if (passo === "revisao") desenharRevisao();
    atualizarAcao();

    const painel = $(PAINEIS[passo]);
    scrollTo({ top: 0, behavior: "auto" });
    $("h2", painel)?.focus({ preventScroll: true });
    if (animar) gsap.from([...painel.children], { autoAlpha: 0, y: 20, duration: .7, ease: "expo.out", stagger: .06, clearProps: "opacity,visibility,transform" });
  }

  /* avançar: cria uma entrada no histórico, assim o botão "voltar" do celular volta um passo */
  function ir(passo) {
    history.pushState({ n: profundidade() + 1 }, "", `#${passo}`);
    mostrar(passo);
  }

  addEventListener("hashchange", () => {
    let alvo = location.hash.slice(1) || "itens";
    if (estado.pedido) alvo = "pronto";
    else if (!(alvo in PAINEIS) || !permitido(alvo)) alvo = "itens";
    mostrar(alvo);
  });

  $("#voltar").addEventListener("click", () => {
    if (["itens", "pronto", "problema"].includes(passoAtual)) { location.href = passoAtual === "pronto" ? "loja.html" : estado.voltarPara; return; }
    if (profundidade() > 0) history.back(); else mostrar(anteriorA(passoAtual));
  });

  /* ================= 1. ITENS ================= */
  const corSegura = hex => /^#[0-9a-f]{3,8}$/i.test(hex || "") ? hex : "#9A9A9A";
  const corDaLinha = l => l.modelo?.cores?.find(c => c.id === l.corId) || null;

  function seletorCor(l) {
    const cores = l.modelo?.cores || [];
    if (cores.length < 2) return "";
    return `<label class="item-sel"><span>Cor</span><select data-acao="cor">${l.corId ? "" : '<option value="" selected disabled>Escolha</option>'}${cores.map(c =>
      `<option value="${esc(c.id)}"${c.id === l.corId ? " selected" : ""}>${esc(c.nome)}${c.esgotado ? " (esgotado)" : ""}</option>`).join("")}</select></label>`;
  }

  function seletorNumero(l) {
    const fonte = corDaLinha(l) || l.modelo;
    const lista = fonte?.numeracoes || [];
    if (!lista.length) return "";
    return `<label class="item-sel"><span>Número</span><select data-acao="tamanho">${l.tamanho == null ? '<option value="" selected disabled>Escolha</option>' : ""}${lista.map(n =>
      `<option value="${n.tamanho}"${n.tamanho === l.tamanho ? " selected" : ""}${n.disponivel ? "" : " disabled"}>${n.tamanho}${n.disponivel ? "" : " (esgotado)"}</option>`).join("")}</select></label>`;
  }

  function linhaDoItem(l) {
    const nome = esc(`${l.marca} ${l.nome}`.trim());
    const cor = corDaLinha(l);
    const pouco = !l.problema && l.estoque != null && l.estoque <= 3 ? `Restam ${l.estoque} ${l.estoque === 1 ? "par" : "pares"} neste número.` : "";
    const maisOff = l.tamanho == null || l.quantidade >= Math.max(1, l.maximo);
    return `<li class="item-pag${l.problema ? " item-pag--erro" : ""}" data-chave="${esc(l.chave)}">
      <div class="item-pag__topo">
        ${slot(l.miniatura, l.nome)}
        <div class="item-pag__txt">
          <small>${esc(l.marca)}</small><b>${esc(l.nome)}</b>
          ${cor ? `<span class="item-pag__cor"><i style="background:${corSegura(cor.hex)}" aria-hidden="true"></i>${esc(cor.nome)}</span>` : ""}
          <span class="item-pag__preco">${brl(l.preco * l.quantidade)}${l.quantidade > 1 ? ` <small>(${brl(l.preco)} cada)</small>` : ""}</span>
        </div>
        ${origem === "carrinho" ? `<button class="lnk item-pag__tirar" type="button" data-acao="tirar" aria-label="Tirar ${nome} deste pedido">Tirar</button>` : ""}
      </div>
      <div class="item-pag__ctrl">
        ${seletorCor(l)}${seletorNumero(l)}
        <div class="item-pag__qtd" role="group" aria-label="Quantidade de ${nome}">
          <button type="button" data-acao="menos" aria-label="Diminuir a quantidade"${l.quantidade <= 1 ? " disabled" : ""}>−</button>
          <output aria-live="polite">${l.quantidade}</output>
          <button type="button" data-acao="mais" aria-label="Aumentar a quantidade"${maisOff ? " disabled" : ""}>+</button>
        </div>
      </div>
      <p class="item-pag__aviso${l.problema ? "" : " item-pag__aviso--pouco"}" role="status">${esc(l.problema || pouco)}</p>
    </li>`;
  }

  function desenharItens(foco = null) {
    $("#itens-lista").innerHTML = estado.linhas.map(linhaDoItem).join("");
    $("#itens-reserva").textContent = `O seu par só fica reservado quando você fecha o pedido. Quem recebe em casa tem ${PIX_PRAZO_HORAS} horas para pagar o Pix.`;
    pintarPontosItens();
    atualizarAcao();
    if (foco) {
      const linha = $$(".item-pag")[foco.indice];
      let alvo = linha?.querySelector(`[data-acao="${foco.acao}"]`);
      if (!alvo || alvo.disabled) alvo = linha?.querySelector("select, button:not(:disabled)");
      alvo?.focus({ preventScroll: true });
    }
  }

  async function pintarPontosItens() {
    const caixa = $("#itens-pontos"), t = totais();
    if (!t.pares) { caixa.hidden = true; return; }
    const r = await resumoPontos();
    const total = (r.saldo || 0) + t.pontos;
    const resto = total >= r.meta
      ? `Com eles você ganha um cupom de ${premio()} de desconto.`
      : `Faltam ${r.meta - total} para o próximo cupom de ${premio()}.`;
    caixa.innerHTML = `${pegadaSvg("")}<span>Este pedido vale <b>+${t.pontos} pontos</b> quando for pago ou retirado. ${resto}</span>`;
    caixa.hidden = false;
  }

  async function recarregarItens(foco = null) {
    const carga = await carregarItens();
    if (carga.problema) { mostrarProblema(carga.problema); return; }
    estado.linhas = carga.linhas;
    avisarAjustes(carga);
    desenharItens(foco);
  }

  let editando = false;
  async function editarItem(botaoOuSelect) {
    if (editando) return;
    const acao = botaoOuSelect.dataset.acao, li = botaoOuSelect.closest(".item-pag");
    const indice = $$(".item-pag").indexOf(li), l = estado.linhas.find(x => x.chave === li?.dataset.chave);
    if (!l || indice < 0) return;
    editando = true;
    try {
      if (acao === "mais") await gravarEdicao(l.chave, "quantidade", l.quantidade + 1);
      else if (acao === "menos") await gravarEdicao(l.chave, "quantidade", Math.max(1, l.quantidade - 1));
      else if (acao === "cor") await gravarEdicao(l.chave, "cor", botaoOuSelect.value);
      else if (acao === "tamanho") await gravarEdicao(l.chave, "tamanho", Number(botaoOuSelect.value));
      else if (acao === "tirar") {
        await alternarSelecao(l.chave, false);   // sai só deste pedido; continua no carrinho
        avisar(`${l.nome} saiu deste pedido e continua no carrinho`, { acao: { texto: "Desfazer", fn: async () => { await alternarSelecao(l.chave, true); await recarregarItens(); } } });
        await recarregarItens();
        return;
      }
      await recarregarItens({ indice, acao });
    } finally {
      editando = false;
    }
  }
  $("#itens-lista").addEventListener("click", e => { const b = e.target.closest("button[data-acao]"); if (b && !b.disabled) editarItem(b); });
  $("#itens-lista").addEventListener("change", e => { if (e.target.matches("select[data-acao]")) editarItem(e.target); });

  /* ================= 2. COMO RECEBER ================= */
  $$('input[name="tipo"]').forEach(r => r.addEventListener("change", () => {
    estado.tipo = r.value;
    pintarPassos(passoAtual);
    atualizarAcao();
  }));

  async function avancar() {
    if (ocupado) return;
    if (passoAtual === "itens") {
      if (!itensOk()) { avisar("Resolva os avisos dos itens para continuar."); pulsar($("#itens-lista"), "tremer"); return; }
      ir("forma");
    } else if (passoAtual === "forma") {
      if (!estado.tipo) { avisar("Escolha como você quer receber."); pulsar($("#p-forma .opcoes"), "tremer"); return; }
      ir(TRILHAS[estado.tipo][TRILHAS[estado.tipo].indexOf("forma") + 1]);   // o passo depois de "Como receber": endereço ou data
    } else if (passoAtual === "endereco") {
      if (!estado.enderecoId) { avisar("Escolha ou adicione um endereço de entrega."); pulsar($("#lista-end"), "tremer"); return; }
      ir("revisao");
    } else if (passoAtual === "data") {
      if (!estado.data) { avisar("Escolha o dia da retirada."); pulsar($("#cal"), "tremer"); return; }
      ir("revisao");
    } else if (passoAtual === "revisao") {
      confirmar();
    }
  }
  $("#avancar").addEventListener("click", avancar);

  /* ================= 2. ENDEREÇO ================= */
  const form = $("#end-form"), novoBotao = $("#novo-end"), statusEnd = $("#end-status");
  const CAMPOS = ["apelido", "cep", "rua", "numero", "complemento", "bairro", "cidade", "uf"];
  const campo = id => $(`#p-${id}`);
  const cep = ativarCep({ prefixo: "p" });

  const erro = (id, texto) => {
    $(`#e-p-${id}`).textContent = texto;
    $(`#c-p-${id}`).classList.toggle("campo--erro", !!texto);
    texto ? campo(id).setAttribute("aria-invalid", "true") : campo(id).removeAttribute("aria-invalid");
    return !texto;
  };
  const dizer = (texto, tipo = "ok") => { statusEnd.textContent = texto; statusEnd.className = "status" + (texto ? ` status--${tipo}` : ""); };
  CAMPOS.forEach(id => campo(id).addEventListener("input", () => {
    if ($(`#c-p-${id}`).classList.contains("campo--erro")) erro(id, regrasEndereco[id](campo(id).value));
  }));

  function desenharEnderecos() {
    const lista = listarEnderecos(), alvo = $("#lista-end");
    if (!lista.some(e => e.id === estado.enderecoId)) estado.enderecoId = lista[0]?.id ?? null;
    $("#nota-frete").textContent = `${FRETE_TEXTO}.`;
    alvo.hidden = !lista.length;
    novoBotao.hidden = !lista.length;
    $(".end-form__cancelar").hidden = !lista.length;   // sem nenhum endereço, o formulário é o único caminho
    alvo.innerHTML = lista.map(e => `<label class="opcao"><input type="radio" name="end" value="${esc(e.id)}"${e.id === estado.enderecoId ? " checked" : ""}>
      <span class="opcao__txt"><b>${esc(e.apelido)}</b><span>${esc(linhaRua(e))}</span><small>${esc(linhaCidade(e))}</small></span><span class="opcao__marca" aria-hidden="true"></span></label>`).join("");
    if (!lista.length && form.hidden) abrirForm(false);
    atualizarAcao();
  }
  $("#lista-end").addEventListener("change", e => {
    if (e.target.name !== "end") return;
    estado.enderecoId = e.target.value;
    atualizarAcao();
  });

  function abrirForm(foco = true) {
    form.hidden = false;
    novoBotao.setAttribute("aria-expanded", "true");
    cep.reiniciar(); dizer("");
    CAMPOS.forEach(id => { campo(id).value = ""; erro(id, ""); });
    if (animar) gsap.from(form.children, { autoAlpha: 0, y: 16, duration: .5, ease: "expo.out", stagger: .04, clearProps: "opacity,visibility,transform" });
    if (foco) campo("apelido").focus();
  }
  function fecharForm() {
    form.hidden = true;
    novoBotao.setAttribute("aria-expanded", "false");
    cep.reiniciar(); dizer("");
  }
  novoBotao.addEventListener("click", () => form.hidden ? abrirForm() : fecharForm());
  $("#end-cancelar").addEventListener("click", () => { fecharForm(); novoBotao.focus({ preventScroll: true }); });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    dizer("");
    let primeiro = null;
    CAMPOS.forEach(id => { if (!erro(id, regrasEndereco[id](campo(id).value)) && !primeiro) primeiro = id; });
    if (primeiro) { campo(primeiro).focus(); pulsar(form, "tremer"); return; }
    const botao = $("#end-salvar");
    botao.setAttribute("aria-busy", "true"); botao.disabled = true;
    try {
      const salvo = await salvarEndereco(Object.fromEntries(CAMPOS.map(id => [id, campo(id).value])));
      estado.enderecoId = salvo.id;
      fecharForm();
      desenharEnderecos();
      avisar("Endereço salvo");
    } catch (falha) {
      dizer(falha.message || "Não foi possível salvar. Tente de novo.", "erro");
    } finally {
      botao.removeAttribute("aria-busy"); botao.disabled = false;
    }
  });

  /* ================= 2. DATA DA RETIRADA ================= */
  let calMes = null;   // { ano, mes } do mês mostrado
  const NOMES = { livre: "disponível", fechado: "loja fechada", encerrado: "a loja já fechou hoje", alem: "depois do prazo", passado: "já passou" };

  function desenharData() {
    const agora = new Date(), limite = ultimoDiaLiberado(agora);
    if (estado.data && !diaDisponivel(estado.data, agora)) estado.data = null;   // passou do horário ou mudou o dia
    if (!calMes) { const base = estado.data ? deIso(estado.data) : agora; calMes = { ano: base.getFullYear(), mes: base.getMonth() }; }
    $("#data-nota").textContent = `Os próximos ${RESERVA_MAX_DIAS} dias estão liberados, até ${String(limite.getDate()).padStart(2, "0")}/${String(limite.getMonth() + 1).padStart(2, "0")}. Separamos o seu par até o dia escolhido.`;
    $("#local-end").textContent = enderecoDaLoja();
    desenharMes(false);
    pintarDataEscolhida();
  }

  function desenharMes(animarTroca = true) {
    const agora = new Date(), { ano, mes } = calMes;
    const primeiro = new Date(ano, mes, 1), total = new Date(ano, mes + 1, 0).getDate();
    $("#cal-mes").textContent = primeiro.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    let html = '<span class="cal__vazio"></span>'.repeat(primeiro.getDay());
    for (let d = 1; d <= total; d++) {
      const iso = paraIso(new Date(ano, mes, d)), est = estadoDoDia(iso, agora).estado;
      const rotulo = new Date(ano, mes, d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
      const hojeMarca = iso === paraIso(agora) ? " dia--hoje" : "";
      html += `<button type="button" class="dia dia--${est}${hojeMarca}" data-iso="${iso}" aria-label="${rotulo}, ${NOMES[est]}"${est === "livre" ? ` aria-pressed="${iso === estado.data}"` : ' aria-disabled="true"'}${est === "passado" ? " disabled" : ""}>${d}</button>`;
    }
    const grade = $("#cal-grade");
    grade.innerHTML = html;
    const diff = (ano - agora.getFullYear()) * 12 + mes - agora.getMonth();
    $("#cal-ant").disabled = diff <= 0;
    $("#cal-prox").disabled = diff >= 2;   // dá para espiar até 2 meses à frente (tudo bloqueado depois do prazo)
    if (animar && animarTroca) gsap.from(grade.children, { autoAlpha: 0, y: 8, duration: .45, ease: "expo.out", stagger: .008, clearProps: "opacity,visibility,transform" });
  }

  function pintarDataEscolhida() {
    const caixa = $("#data-info");
    atualizarReserva();
    if (!estado.data) { caixa.className = "data-info data-info--vazio"; caixa.textContent = "Toque em um dia livre do calendário."; atualizarAcao(); return; }
    caixa.className = "data-info data-info--ok";
    caixa.innerHTML = `<b>Retirada em ${esc(dataExtenso(estado.data))}</b><span>Loja aberta ${esc(textoHorario(horarioDoDia(estado.data)))}</span><span>${esc(enderecoDaLoja())}</span>`;
    atualizarAcao();
  }

  /* Confirmar reserva: só liga com um dia livre escolhido. Fora do prazo, a única ação é pedir mais prazo (bloco "estender"). */
  function atualizarReserva() {
    const valido = !!estado.data && diaDisponivel(estado.data);
    $("#confirmar-reserva").setAttribute("aria-disabled", !valido);
    $("#reservar-nota").hidden = valido;
  }

  $("#confirmar-reserva").addEventListener("click", () => {
    if (ocupado || passoAtual !== "data") return;
    if (!estado.data || !diaDisponivel(estado.data)) {
      if (estado.dataDesejada) mostrarExtensao(estado.dataDesejada);   // dia fora do prazo: só estender
      else avisar("Escolha um dia livre para confirmar a reserva.");
      pulsar($("#cal"), "tremer");
      return;
    }
    confirmar();
  });

  function mostrarExtensao(iso) {
    estado.dataDesejada = iso;
    avisar(SINAL_AVISO);
    const caixa = $("#estender");
    caixa.classList.remove("estender--destaque"); void caixa.offsetWidth; caixa.classList.add("estender--destaque");
    caixa.scrollIntoView({ behavior: animar ? "smooth" : "auto", block: "center" });
  }

  $("#cal-grade").addEventListener("click", e => {
    const botao = e.target.closest(".dia");
    if (!botao || botao.disabled) return;
    const iso = botao.dataset.iso, est = estadoDoDia(iso).estado;
    if (est === "livre") {
      estado.data = iso;
      $$(".dia--livre", $("#cal-grade")).forEach(b => b.setAttribute("aria-pressed", b.dataset.iso === iso));
      pintarDataEscolhida();
      if (animar) { gsap.fromTo(botao, { scale: .78 }, { scale: 1, duration: .6, ease: "back.out(2.4)", clearProps: "transform" }); gsap.from("#data-info", { autoAlpha: 0, y: 10, duration: .5, ease: "expo.out", clearProps: "opacity,visibility,transform" }); }
    } else if (est === "fechado") avisar("A loja fecha nesse dia. Escolha outro.");
    else if (est === "encerrado") avisar("A loja já fechou hoje. Escolha outro dia.");
    else if (est === "alem") { estado.data = null; $$(".dia--livre", $("#cal-grade")).forEach(b => b.setAttribute("aria-pressed", "false")); pintarDataEscolhida(); mostrarExtensao(iso); }
  });
  const mudarMes = delta => { const d = new Date(calMes.ano, calMes.mes + delta, 1); calMes = { ano: d.getFullYear(), mes: d.getMonth() }; desenharMes(); };
  $("#cal-ant").addEventListener("click", () => mudarMes(-1));
  $("#cal-prox").addEventListener("click", () => mudarMes(1));

  /* pedir mais prazo: abre o WhatsApp da loja com o que a pessoa escolheu até agora */
  $("#estender-whats").addEventListener("click", () => {
    const texto = mensagemExtensaoReserva({ cliente: usuario, itens: estado.linhas, dataDesejada: estado.dataDesejada });
    const janela = window.open(linkWhatsapp(texto), "_blank");
    if (janela) janela.opener = null;
  });

  /* ================= 3. REVISÃO ================= */
  function desenharRevisao() {
    $("#rev-itens").innerHTML = estado.linhas.map(l => `<li class="rev-item">${slot(l.miniatura, l.nome)}
      <div class="rev-item__txt"><b>${esc(l.nome)}</b><small>${l.cor ? `${esc(l.cor)}, ` : ""}Nº ${l.tamanho}, ${paresDe(l.quantidade)}</small></div>
      <span class="rev-item__preco">${brl(l.preco * l.quantidade)}</span></li>`).join("");

    if (estado.tipo === "retirada") {
      $("#rev-entrega").innerHTML = `<div class="rev-entrega__txt"><b>Retirar na loja: ${esc(dataExtenso(estado.data))}</b><span>Loja aberta ${esc(textoHorario(horarioDoDia(estado.data)))}</span><span>${esc(enderecoDaLoja())}</span></div><button class="lnk" type="button" data-trocar="data">Trocar</button>`;
      $("#rev-prazo").textContent = "Ao confirmar, o pedido vai para a loja. O par fica separado quando ela confirmar, e você paga na retirada.";
    } else {
      const e = listarEnderecos().find(x => x.id === estado.enderecoId);
      $("#rev-entrega").innerHTML = e
        ? `<div class="rev-entrega__txt"><b>Receber em casa: ${esc(e.apelido)}</b><span>${esc(linhaRua(e))}</span><span>${esc(linhaCidade(e))}</span></div><button class="lnk" type="button" data-trocar="endereco">Trocar</button>` : "";
      $("#rev-prazo").textContent = "Ao confirmar, o pedido vai para a loja. Depois que ela confirmar a reserva, você paga pelo WhatsApp.";
    }
    desenharTotais();
    prepararCupons();
  }
  $("#rev-entrega").addEventListener("click", e => { if (e.target.closest("[data-trocar]")) history.state?.n ? history.back() : mostrar(anteriorA("revisao")); });

  function desenharTotais() {
    const t = totais();
    $("#rev-totais").innerHTML =
      `<dt>Produtos (${paresDe(t.pares)})</dt><dd>${brl(t.sub)}</dd>` +
      (t.desc ? `<dt class="rev-totais__desc">Cupom ${esc(estado.cupom.codigo)}</dt><dd class="rev-totais__desc">−${brl(t.desc)}</dd>` : "") +
      (estado.tipo === "retirada" ? `<dt>Retirada</dt><dd>na loja, sem frete</dd>` : `<dt>Frete</dt><dd>combinado pelo WhatsApp</dd>`) +
      `<dt class="rev-totais__total">${estado.tipo === "retirada" ? "Total" : "Total dos produtos"}</dt><dd class="rev-totais__total">${brl(t.total)}</dd>`;
    $("#rev-pontos").innerHTML = `${pegadaSvg("")}<span>Esta compra vale <b>+${t.pontos} pontos</b> ${estado.tipo === "retirada" ? "quando você retirar" : "quando o pagamento for confirmado"}.</span>`;
    atualizarAcao();
  }

  /* abre e fecha um bloco no lugar */
  function alternar(caixa, abrir) {
    if (caixa.hidden !== abrir) return;   // já está assim
    if (!animar) { caixa.hidden = !abrir; return; }
    gsap.killTweensOf(caixa);
    if (abrir) { caixa.hidden = false; gsap.fromTo(caixa, { height: 0, autoAlpha: 0 }, { height: "auto", autoAlpha: 1, duration: .45, ease: "expo.out", clearProps: "height,opacity,visibility" }); }
    else gsap.to(caixa, { height: 0, autoAlpha: 0, duration: .3, ease: "power2.in", onComplete: () => { caixa.hidden = true; gsap.set(caixa, { clearProps: "height,opacity,visibility" }); } });
  }

  /* ---- cupom: um por pedido, só sobre os produtos ---- */
  const descricaoCupom = c => c.tipo === "percentual" ? `${c.valor}% de desconto` : `${brl(c.valor)} de desconto`;

  async function prepararCupons() {
    const { sub } = totais();
    const lista = (await listarCupons()).filter(c => c.situacao === "disponivel");
    $("#cupom-info").textContent = lista.length ? `${lista.length} ${lista.length === 1 ? "disponível" : "disponíveis"}` : "nenhum disponível";
    $("#cupom-lista").innerHTML = lista.length ? lista.map(c => {
      const curto = sub < c.minimo;
      return `<li><button class="cupom__item" type="button" data-codigo="${esc(c.codigo)}"${curto ? " disabled" : ""}>
        <b>${esc(c.codigo)}</b><span>${descricaoCupom(c)}</span>
        <small>Vale até ${new Date(c.validade).toLocaleDateString("pt-BR")}${c.minimo ? `. Compras a partir de ${brl(c.minimo)}` : ""}</small>
        ${c.demonstracao ? "<em>Demonstração</em>" : ""}</button></li>`;
    }).join("") : `<li class="cupom__vazio">Você ainda não tem cupons. Eles nascem a cada ${regraEm().meta} pontos no Passos.</li>`;
    pintarCupom();
  }

  function pintarCupom() {
    const aplicado = !!estado.cupom;
    $("#cupom-abrir").hidden = aplicado;
    $("#cupom-aplicado").hidden = !aplicado;
    if (aplicado) {
      $("#cupom-corpo").hidden = true;
      $("#cupom-nome").textContent = `Cupom ${estado.cupom.codigo}`;
      const falta = (estado.cupom.minimo || 0) - totais().sub;
      $("#cupom-valor").textContent = falta > 0 ? `Faltam ${brl(falta)} para ele valer` : `−${brl(totais().desc)} nos produtos`;
    }
  }

  $("#cupom-abrir").addEventListener("click", () => {
    const abrir = $("#cupom-corpo").hidden;
    $("#cupom-abrir").setAttribute("aria-expanded", abrir);
    alternar($("#cupom-corpo"), abrir);
  });

  async function usarCupom(codigo) {
    const r = await aplicarCupom(codigo, totais().sub);
    if (!r.ok) { $("#cupom-erro").textContent = r.motivo; pulsar($("#cupom-form"), "tremer"); return; }
    $("#cupom-erro").textContent = "";
    $("#cupom-codigo").value = "";
    estado.cupom = r.cupom;
    guardarCupomEscolhido(r.cupom.codigo);
    $("#cupom-abrir").setAttribute("aria-expanded", "false");
    pintarCupom();
    desenharTotais();
    avisar(`Cupom ${r.cupom.codigo} aplicado`);
    if (animar) pulsar($("#rev-totais"), "contador--pulso");
  }
  $("#cupom-lista").addEventListener("click", e => { const b = e.target.closest("[data-codigo]"); if (b) usarCupom(b.dataset.codigo); });
  $("#cupom-form").addEventListener("submit", e => { e.preventDefault(); usarCupom($("#cupom-codigo").value); });
  $("#cupom-codigo").addEventListener("input", () => { $("#cupom-erro").textContent = ""; });
  $("#cupom-remover").addEventListener("click", () => {
    estado.cupom = null;
    guardarCupomEscolhido("");
    pintarCupom();
    desenharTotais();
    atualizarAcao();
    avisar("Cupom removido");
  });

  /* ================= CONFIRMAR ================= */
  async function confirmar() {
    if (ocupado) return;
    ocupado = true;
    const botao = passoAtual === "data" ? $("#confirmar-reserva") : $("#avancar");
    botao.setAttribute("aria-busy", "true");
    try {
      await carregarFechados();
      const novo = await carregarItens();   // confere número e estoque uma última vez
      if (novo.problema) { mostrarProblema(novo.problema); return; }
      estado.linhas = novo.linhas;
      avisarAjustes(novo);
      if (!itensOk()) { avisar("Algum item mudou. Confira os itens antes de fechar o pedido."); ir("itens"); return; }

      if (estado.tipo === "retirada" && !diaDisponivel(estado.data)) {   // passou da hora da loja enquanto a pessoa conferia
        estado.data = null;
        avisar("Esse dia não está mais disponível. Escolha outro.");
        ir("data");
        return;
      }
      const endereco = estado.tipo === "entrega" ? listarEnderecos().find(e => e.id === estado.enderecoId) || null : null;
      const pedido = await criarPedido({
        tipo: estado.tipo,
        itens: estado.linhas.map(({ id, nome, cor, tamanho, quantidade, preco }) => ({ id, nome, cor, tamanho, quantidade, preco })),
        cupom: totais().desc ? estado.cupom.codigo : null,
        endereco,
        dataRetirada: estado.tipo === "retirada" ? estado.data : null
      });
      estado.pedido = pedido;
      guardarCupomEscolhido("");
      sessionStorage.setItem(ULTIMO, pedido.codigo);

      /* sai do carrinho só o que foi comprado; o resto continua lá */
      if (origem === "agora") limparCompraAgora();
      else await removerComprados(novo.brutos.map(chaveItem));

      history.replaceState({ n: profundidade() }, "", "#pronto");
      mostrar("pronto");
      mostrarPronto(pedido);
    } catch (falha) {
      avisar(falha.message || "Não foi possível fechar o pedido. Tente de novo.");
    } finally {
      ocupado = false;
      botao.removeAttribute("aria-busy");
    }
  }

  /* ================= PEDIDO FEITO ================= */
  function mostrarPronto(pedido, bloqueado = false) {
    const entrega = pedido.tipo === "entrega";
    $("#pronto-codigo").textContent = pedido.codigo;
    $("#pronto-status").textContent = "Enviado para a loja. Aguarde a confirmação da reserva.";
    $("#pronto-aviso").textContent = entrega
      ? "Quando a loja confirmar, o botão para pagar pelo WhatsApp aparece em Meus pedidos."
      : `Quando a loja confirmar, retire até ${dataExtenso(pedido.dataRetirada)} e pague na loja.`;
    $("#whats-de-novo").hidden = true;
    $("#pronto-pontos").innerHTML = `${pegadaSvg("")}<span>Este pedido vale <b>+${pontosDoPedido(pedido)} pontos</b> quando ${entrega ? "o pagamento for confirmado" : "você retirar"}.</span>`;

    const trilha = $("#pronto-trilha");
    trilha.innerHTML = Array.from({ length: 5 }, () => pegadaSvg("")).join("");
    if (animar) pisar([...trilha.children], { intervalo: .12, opacidadeFinal: 1 });
  }
  $("#whats-de-novo").addEventListener("click", () => {
    if (!estado.pedido) return;
    estado.url = linkWhatsapp(mensagemCompra(estado.pedido));
    const janela = window.open(estado.url, "_blank");
    if (janela) janela.opener = null;
  });

  function mostrarProblema(texto) {
    $("#prob-texto").textContent = texto;
    const link = $("#prob-link");
    link.href = estado.voltarPara;
    const t = origem === "agora" ? "Voltar ao produto" : "Voltar ao carrinho";
    $(".btn__txt", link).textContent = t; $(".btn__txt", link).dataset.txt = t;
    passoAtual = null;
    mostrar("problema");
  }

  /* ================= COMEÇO ================= */
  magnetizar([$("#avancar")]);

  /* recarregou na tela de "pedido feito": mostra o último pedido desta pessoa */
  const ultimo = sessionStorage.getItem(ULTIMO);
  if (location.hash === "#pronto" && ultimo) {
    const p = await obterPedido(ultimo);
    if (p && p.cliente?.email === usuario.email) {
      estado.pedido = p;
      mostrar("pronto");
      mostrarPronto(p);
      return;
    }
  }

  const carga = await carregarItens();
  if (carga.problema) { mostrarProblema(carga.problema); return; }
  estado.linhas = carga.linhas;
  avisarAjustes(carga);
  const guardado = lerCupomEscolhido();   // cupom escolhido no Carrinho
  if (guardado) {
    const r = await validarCupom(guardado, { subtotal: Infinity });
    if (r.ok) estado.cupom = r.cupom; else { guardarCupomEscolhido(""); avisar(r.motivo); }
  }
  history.replaceState({ n: 0 }, "", location.pathname + location.search);   // começa sempre no primeiro passo
  mostrar("itens");
}