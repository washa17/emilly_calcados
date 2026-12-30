/* Tela: Cupons da loja (painel-cupons.html) */
import { minhaFicha } from "./equipe.js";
import { esc, brl } from "./format.js";
import { premio } from "./cupons.js";
import { abrirRegra, receberRegras, regraAtual } from "./painel-regra.js";

let chegou = false;
const tela = document.querySelector("#tela");
const hoje = () => new Date().toISOString().slice(0, 10);
const dataLocal = valor => {
  if (!valor) return "—";
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
};
const dataInput = valor => valor ? new Date(valor).toISOString().slice(0, 10) : "";
const textoTipo = c => c.tipo === "percentual" ? `${Number(c.valor)}%` : brl(c.valor);
const statusCupom = c => new Date(c.validade) < new Date() ? "expirado" : !c.ativo ? "inativo" : "ativo";
const limparCodigo = c => String(c ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const pode = p => eu.papel !== "funcionaria" || eu.permissoes?.includes(p);

let eu, fb, cupons = [], usos = {}, formulario = null;
let travado = false;   // segura o redesenho enquanto o interruptor se move
let abertos = null;   // código do cupom que está aberto
/* um filtro só, que junta situação e visibilidade */
const FILTROS = {
  Todos: () => true,
  Ativos: c => statusCupom(c) === "ativo",
  Ocultos: c => c.oculto === true,
  Desligados: c => statusCupom(c) === "inativo",
  Expirados: c => statusCupom(c) === "expirado"
};
let formDesenhado = null;
let edicao = null;   // formulário de edição aberto dentro de um card
let filtro = "Todos", busca = "", aviso = "", avisoTipo = "";

function ordenar(lista) {
  return [...lista].sort((a, b) => {
    const ordem = { ativo: 0, inativo: 1, expirado: 2 };
    return (ordem[statusCupom(a)] - ordem[statusCupom(b)]) || (Number(a.oculto === true) - Number(b.oculto === true)) || String(a.codigo).localeCompare(String(b));
  });
}

function visiveis() {
  const termo = limparCodigo(busca);
  /* quem pesquisa procura em todos os cupons, não só no filtro escolhido */
  return ordenar(cupons.filter(c => termo ? limparCodigo(c.codigo).includes(termo) : FILTROS[filtro](c)));
}

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/* a parte fixa da tela é criada uma vez só: a busca não perde o foco e o marcador do filtro desliza */
function montar() {
  tela.innerHTML = `<div class="cab-c">
      <h1>Cupons</h1>
      <div class="busca-c" role="search">
        <button type="button" data-a="lupa" aria-label="Pesquisar cupom" aria-expanded="false">${svg("M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM20 20l-4-4")}</button>
        <input id="busca-cupom" type="search" placeholder="Código do cupom" aria-label="Código do cupom" autocapitalize="characters">
        <button type="button" data-a="fechar-busca" data-fecha aria-label="Fechar pesquisa">${svg("M6 6l12 12M18 6L6 18")}</button>
      </div>
      <span class="cab-c__vaga" aria-hidden="true"></span>
      ${pode("cupons.editar") ? `<button type="button" class="redondo redondo--novo" data-a="novo" aria-label="Novo cupom">${svg("M12 5v14M5 12h14")}</button>` : ""}
    </div>
    <div id="form"></div>
    <div id="fid"></div>
    <div class="um-filtro" role="group" aria-label="Mostrar cupons"><span class="um-filtro__marca" aria-hidden="true"></span>${Object.keys(FILTROS).map(n => `<button type="button" data-a="filtro" data-v="${n}"><b>0</b>${n}</button>`).join("")}</div>
    <p class="cupons-admin__status" role="status"></p>
    <ul class="cupons-admin__lista"></ul>`;
  formDesenhado = null;
  if (!chegou) tela.querySelector(".cupons-admin__lista").innerHTML = document.querySelector("#sk-lista").innerHTML;
}

/* cartão fidelidade com a regra salva: um ponto por par até ganhar o cupom */
function fidelidadeHtml() {
  const { meta, porPar, tipo, valor, dias } = regraAtual();
  const pares = Math.ceil(meta / porPar);
  const premioCurto = tipo === "percentual" ? `${valor}%` : brl(valor).replace(/,00$/, "");
  return `<button type="button" class="fid" data-a="regra">
    <span class="fid__topo"><span class="fid__moeda">${esc(premioCurto)}</span><span class="fid__t"><b>Cupom dos pontos</b><small>A cada ${pares} ${pares === 1 ? "par" : "pares"}, vale ${dias} dias</small></span></span>
    <span class="fid__acao">Ajustar desconto e validade${svg("M9 6l6 6-6 6")}</span>
  </button>`;
}

function abrirBusca(abrir) {
  const caixa = tela.querySelector(".busca-c"), campo = caixa.querySelector("input"), lupa = caixa.querySelector('[data-a="lupa"]');
  caixa.classList.toggle("aberta", abrir);
  lupa.setAttribute("aria-expanded", abrir);
  if (abrir) { abertos = formulario = edicao = null; campo.focus(); }
  else { campo.value = busca = ""; lupa.focus(); }
  desenhar();
}

function formularioHtml(c = null) {
  const editando = Boolean(c && c.codigo);
  return `<form class="cupom-form" data-codigo="${editando ? esc(c.codigo) : ""}" novalidate>
    <h2>${editando ? "Editar cupom" : "Novo cupom"}</h2>
    <label class="chave"><span>Público<small>Desligado, só usa quem digitar o código</small></span><input type="checkbox" role="switch" name="publico" value="1" ${c?.oculto ? "" : "checked"}><i></i></label>
    ${editando ? "" : `<button class="btn btn--contorno" type="button" data-a="sortear">Sortear código difícil</button>`}
    <div class="cupom-form__grid">
      <label>Código<input name="codigo" maxlength="32" placeholder="NATAL15" autocapitalize="characters" value="${esc(c?.codigo || "")}" ${editando ? "readonly" : ""} required></label>
      <label>Tipo<select name="tipo"><option value="percentual" ${c?.tipo !== "valor" ? "selected" : ""}>Porcentagem (%)</option><option value="valor" ${c?.tipo === "valor" ? "selected" : ""}>Valor em reais (R$)</option></select></label>
      <label>Desconto<input name="valor" type="number" min="0.01" step="0.01" inputmode="decimal" value="${c ? esc(c.valor) : ""}" required></label>
      <label>Compra mínima (R$)<input name="minimo" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(c?.minimo ?? 0)}"></label>
      <label>Válido até<input name="validade" type="date" min="${hoje()}" value="${esc(dataInput(c?.validade))}" required></label>
      <label>Limite por cliente<input name="usoMax" type="number" min="1" step="1" inputmode="numeric" value="${esc(c?.usoMax ?? 1)}"></label>
    </div>
    <p role="alert"></p>
    <div class="cupom-form__acoes"><button class="btn" type="submit">${editando ? "Salvar alterações" : "Criar cupom"}</button><button class="btn btn--contorno" type="button" data-a="fechar-form">Cancelar</button></div>
  </form>`;
}

function cartao(c) {
  const estado = statusCupom(c);
  const uso = Number(usos[c.codigo] || 0);
  const editar = pode("cupons.editar");
  const aberto = abertos === c.codigo;
  const cod = esc(c.codigo);
  const chave = (nome, ligado, acao) => `<button type="button" class="chave" role="switch" aria-checked="${ligado}" data-a="${acao}" data-codigo="${cod}"><span>${nome}</span><i></i></button>`;
  return `<li class="cupom${estado !== "ativo" ? " off" : ""}${c.oculto ? " oculto" : ""}${aberto ? " aberto" : ""}">
    <button type="button" class="cupom__topo" data-a="abrir" data-codigo="${cod}" aria-expanded="${aberto}">
      <span class="cupom__v">${esc(textoTipo(c).replace(/,00$/, ""))}</span>
      <span class="cupom__i"><b>${cod}</b><span>${c.oculto ? "Oculto" : "Público"} · ${estado === "expirado" ? "expirou" : estado === "inativo" ? "desligado" : "até"} ${esc(dataLocal(c.validade).slice(0, 5))} · ${uso} uso${uso === 1 ? "" : "s"}</span></span>
      <span class="cupom__mais" aria-hidden="true">⋯</span>
    </button>
    <div class="cupom__gaveta"><div><div class="cupom__painel">
      <p>${c.minimo ? `Compra acima de ${esc(brl(c.minimo))}` : "Sem compra mínima"} · limite de ${Number(c.usoMax || 1)} por cliente</p>
      ${editar ? chave("Público", !c.oculto, "publico") + chave("Ativo", c.ativo === true, "alternar") : ""}
      <div class="cupom__acoes"><button type="button" data-a="copiar" data-codigo="${cod}">Copiar</button>${editar ? `<button type="button" data-a="editar" data-codigo="${cod}">Editar</button><button type="button" class="perigo" data-a="excluir" data-codigo="${cod}">Excluir</button>` : ""}</div>
      <div class="cupom__edita"><div></div></div>
    </div></div></div>
  </li>`;
}

async function salvarRegra(r) {
  try {
    const { db, F } = fb;
    await F.setDoc(F.doc(db, "loja", "passos"), { regras: F.arrayUnion({ desde: new Date().toISOString(), ...r }) }, { merge: true });
    aviso = "Regra salva."; avisoTipo = "ok";
    auditar(`mudou o cupom dos pontos: ${r.meta} pontos, ${premio(r)}, ${r.dias} dias`).catch(console.warn);
    return true;
  } catch (e) { console.error(e); aviso = "Não consegui salvar a regra. Confira a internet."; avisoTipo = "erro"; return false; }
  finally { setTimeout(desenhar); }
}

function desenhar() {
  if (!eu || !chegou || travado) return;
  if (!tela.querySelector(".cab-c")) montar();
  const lista = visiveis();
  /* onde cada card estava antes de redesenhar */
  /* durante a busca os resultados sobem para perto do campo, acima do teclado */
  tela.classList.toggle("buscando", tela.querySelector(".busca-c").classList.contains("aberta"));
  const novo = tela.querySelector('[data-a="novo"]');
  if (novo) {
    novo.classList.toggle("aberto", Boolean(formulario));
    novo.setAttribute("aria-label", formulario ? "Fechar formulário" : "Novo cupom");
  }
  const foco = edicao?.contains(document.activeElement) ? document.activeElement : null;
  const antes = new Map([...tela.querySelectorAll(".cupom__topo")].map(t => [t.dataset.codigo, t.parentElement.getBoundingClientRect().top]));

  const fid = tela.querySelector("#fid"), html = eu.papel === "funcionaria" ? "" : fidelidadeHtml();
  if (fid.dataset.html !== html) fid.innerHTML = fid.dataset.html = html;   // só recria se a regra mudou

  tela.querySelector(".um-filtro").style.setProperty("--pos", Object.keys(FILTROS).indexOf(filtro));
  tela.querySelectorAll('[data-a="filtro"]').forEach(b => {
    b.querySelector("b").textContent = cupons.filter(FILTROS[b.dataset.v]).length;
    b.setAttribute("aria-pressed", b.dataset.v === filtro);
  });

  const status = tela.querySelector(".cupons-admin__status");
  status.className = `cupons-admin__status ${avisoTipo}`;
  status.textContent = aviso;

  /* o formulário só é recriado quando muda: o que está sendo digitado não se perde */
  if (formDesenhado !== formulario) {
    const area = tela.querySelector("#form");
    area.innerHTML = formulario ? formularioHtml() : "";
    formDesenhado = formulario;
  }

  tela.querySelector(".cupons-admin__lista").innerHTML = lista.map(cartao).join("") || `<li class="cupons-admin__vazio">${cupons.length ? busca.trim() ? "Nenhum cupom com esse código." : "Nenhum cupom aqui." : "Nenhum cupom criado ainda."}</li>`;
  /* a lista foi refeita: devolve ao card a mesma edição, com o que já foi digitado */
  if (edicao) {
    const caixa = caixaDe(edicao.dataset.codigo);
    if (!caixa) edicao = null;
    else {
      caixa.firstElementChild.append(edicao);
      caixa.classList.add("aberta");
      marcarEditar(caixa, true);
      foco?.focus({ preventScroll: true });
    }
  }
  deslizar(antes);
}

const caixaDe = codigo => [...tela.querySelectorAll(".cupom__topo")].find(t => t.dataset.codigo === codigo)?.parentElement.querySelector(".cupom__edita");
const marcarEditar = (caixa, sim) => caixa.parentElement.querySelector('[data-a="editar"]')?.setAttribute("aria-expanded", sim);

function fecharEdicao() {
  if (!edicao) return;
  const caixa = edicao.closest(".cupom__edita");
  edicao = null;
  if (!caixa) return;
  caixa.classList.remove("aberta");
  marcarEditar(caixa, false);
  setTimeout(() => { if (!caixa.classList.contains("aberta")) caixa.firstElementChild.replaceChildren(); }, 500);
}

function abrirEdicao(c) {
  fecharEdicao();
  const caixa = caixaDe(c.codigo), molde = document.createElement("div");
  molde.innerHTML = formularioHtml(c);
  edicao = molde.firstElementChild;
  caixa.firstElementChild.replaceChildren(edicao);
  void caixa.offsetHeight;   // parte do fechado para a animação acontecer
  caixa.classList.add("aberta");
  marcarEditar(caixa, true);
  setTimeout(() => edicao?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 350);
}

/* cada card que mudou de lugar desliza do ponto antigo até o novo */
function deslizar(antes) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  tela.querySelectorAll(".cupom__topo").forEach(t => {
    const card = t.parentElement, velho = antes.get(t.dataset.codigo);
    if (velho === undefined) return;
    const d = velho - card.getBoundingClientRect().top;
    if (Math.abs(d) > 1) card.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 550, easing: "cubic-bezier(.16,1,.3,1)" });
  });
}

/* mostra a mudança no próprio card e só depois deixa a lista se reorganizar */
function mostrarTroca(botao, acao) {
  const card = botao.closest(".cupom"), ligado = botao.getAttribute("aria-checked") !== "true";
  botao.setAttribute("aria-checked", ligado);
  if (acao === "publico") card.classList.toggle("oculto", !ligado);
  else card.classList.toggle("off", !ligado);
  travado = true;
  setTimeout(() => { travado = false; desenhar(); }, 500);
}

async function auditar(oque) {
  const { db, F } = fb;
  await F.addDoc(F.collection(db, "auditoria"), { quem: eu.email, area: "cupons", oque, quando: F.serverTimestamp() });
}

async function gravar(codigo, dados, descricao) {
  const { db, F } = fb;
  const lote = F.writeBatch(db);
  lote.set(F.doc(db, "cupons", codigo), dados, { merge: true });
  lote.set(F.doc(F.collection(db, "auditoria")), { quem: eu.email, area: "cupons", oque: descricao, quando: F.serverTimestamp() });
  await lote.commit();
}

async function excluir(c) {
  if (!window.confirm(`Excluir o cupom ${c.codigo}? Essa ação não pode ser desfeita.`)) return;
  const { db, F } = fb;
  const lote = F.writeBatch(db);
  lote.delete(F.doc(db, "cupons", c.codigo));
  lote.set(F.doc(F.collection(db, "auditoria")), { quem: eu.email, area: "cupons", oque: `excluiu o cupom ${c.codigo}`, quando: F.serverTimestamp() });
  await lote.commit();
  aviso = `Cupom ${c.codigo} excluído.`; avisoTipo = "ok";
}

function erroFormulario(form, mensagem) {
  const campo = form.querySelector("[role=alert]");
  if (campo) campo.textContent = mensagem;
}

async function salvarFormulario(form) {
  const d = Object.fromEntries(new FormData(form));
  const codigo = limparCodigo(d.codigo), valor = Number(d.valor), minimo = Number(d.minimo || 0), usoMax = Math.max(1, Math.round(Number(d.usoMax)) || 1);
  const original = cupons.find(c => c.codigo === form.dataset.codigo) || null;
  const duplicado = !original && cupons.some(c => c.codigo === codigo);
  const dataValidade = d.validade ? new Date(`${d.validade}T23:59:59`) : null;
  const erro = codigo.length < 4 && !original ? "O código precisa de pelo menos 4 letras ou números." : duplicado ? "Esse código já existe." : !(valor > 0) || (d.tipo === "percentual" && valor > 100) ? "Confira o desconto. Percentuais devem estar entre 0 e 100." : minimo < 0 ? "Confira a compra mínima." : !dataValidade || Number.isNaN(dataValidade.getTime()) || dataValidade < new Date() ? "Escolha uma validade futura." : "";
  if (erro) return erroFormulario(form, erro);
  const botao = form.querySelector("button[type=submit]"); botao.disabled = true;
  const dados = { codigo, oculto: d.publico !== "1", tipo: d.tipo, valor, minimo, validade: dataValidade.toISOString(), usoMax, clienteId: original?.clienteId ?? null, ativo: original?.ativo !== false, origem: original?.origem || "loja", criadoEm: original?.criadoEm || new Date().toISOString() };
  try {
    await gravar(codigo, dados, `${original ? "alterou" : "criou"} o cupom ${codigo}`);
    if (original) fecharEdicao(); else formulario = null;
    aviso = original ? "Cupom atualizado." : "Cupom criado."; avisoTipo = "ok"; desenhar();
  } catch (e) { console.error(e); botao.disabled = false; aviso = "Não consegui salvar. Confira as regras do Firestore e a internet."; avisoTipo = "erro"; desenhar(); }
}

tela.addEventListener("input", ev => { if (ev.target.id === "busca-cupom") { busca = ev.target.value; desenhar(); } });
tela.addEventListener("keydown", ev => { if (ev.target.id === "busca-cupom" && ev.key === "Escape") abrirBusca(false); });
tela.addEventListener("click", async ev => {
  const b = ev.target.closest("button[data-a]"); if (!b) return;
  const acao = b.dataset.a, c = cupons.find(x => x.codigo === b.dataset.codigo);
  if (acao === "sortear") {
    const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    b.form.codigo.value = Array.from(crypto.getRandomValues(new Uint8Array(8)), n => abc[n % 32]).join("");
    return;
  }
  if (acao === "copiar") {
    try { await navigator.clipboard.writeText(b.dataset.codigo); b.textContent = "Código copiado"; }
    catch { b.textContent = b.dataset.codigo; }
    return;
  }
  if (acao === "abrir") {   // só troca as classes: redesenhar a lista cortaria a animação
    abertos = abertos === b.dataset.codigo ? null : b.dataset.codigo;
    fecharEdicao();
    tela.querySelectorAll(".cupom__topo").forEach(t => {
      const sim = t.dataset.codigo === abertos;
      t.setAttribute("aria-expanded", sim);
      t.parentElement.classList.toggle("aberto", sim);
    });
    return;
  }
  if (acao === "lupa") return abrirBusca(true);
  if (acao === "fechar-busca") return abrirBusca(false);
  aviso = ""; avisoTipo = "";
  if (acao === "filtro") { filtro = b.dataset.v; return desenhar(); }
  if (acao === "regra") { desenhar(); return abrirRegra(salvarRegra); }
  if (acao === "novo") {
    formulario = formulario ? null : "novo";
    if (formulario) {   // o novo abre sozinho: fecha o card que estiver aberto
      fecharEdicao(); abertos = null;
    }
    return desenhar();
  }
  if (acao === "fechar-form") {
    if (b.closest(".cupom__edita")) return fecharEdicao();
    formulario = null; return desenhar();
  }
  if (!c) return;
  if (acao === "editar") {
    if (edicao?.dataset.codigo === c.codigo) return fecharEdicao();
    formulario = null; desenhar();   // fecha o "novo cupom", se estiver aberto
    return abrirEdicao(c);
  }
  if (!pode("cupons.editar")) return;
  b.disabled = true;
  if (acao === "alternar" || acao === "publico") mostrarTroca(b, acao);
  try {
    if (acao === "alternar") { await gravar(c.codigo, { ativo: !c.ativo }, `${c.ativo ? "desligou" : "ligou"} o cupom ${c.codigo}`); aviso = c.ativo ? "Cupom desligado." : "Cupom ativado."; avisoTipo = "ok"; }
    if (acao === "publico") { await gravar(c.codigo, { oculto: !c.oculto }, `${c.oculto ? "tornou público" : "ocultou"} o cupom ${c.codigo}`); aviso = c.oculto ? "Agora o cupom é público." : "Agora o cupom é oculto."; avisoTipo = "ok"; }
    if (acao === "excluir") await excluir(c);
  } catch (e) { console.error(e); aviso = "Não consegui concluir a ação. Confira as regras do Firestore."; avisoTipo = "erro"; }
  desenhar();
});
tela.addEventListener("submit", ev => { if (ev.target.matches(".cupom-form")) { ev.preventDefault(); salvarFormulario(ev.target); } });

(async () => {
  eu = await minhaFicha();
  if (eu.estado !== "ok") return location.replace("painel.html");
  if (!pode("cupons.ver")) return tela.innerHTML = '<h1>Sem permissão</h1><a class="btn" href="painel.html">Voltar</a>';
  fb = await import("./firebase.js");
  const { db, F } = fb;
  F.onSnapshot(F.doc(db, "loja", "passos"), d => { receberRegras(d.data()?.regras); desenhar(); }, e => console.warn(e));
  F.onSnapshot(F.collection(db, "cupons"), { includeMetadataChanges: true }, r => { if (r.metadata.fromCache && r.empty) return; chegou = true; cupons = r.docs.map(d => ({ ...d.data(), codigo: d.data().codigo || d.id })); desenhar();
    /* cupons antigos não têm o campo "oculto": marca como públicos */
    if (pode("cupons.editar")) r.docs.filter(d => !("oculto" in d.data())).forEach(d => F.updateDoc(d.ref, { oculto: false }).catch(e => console.warn(d.id, e)));
  }, e => { console.error(e); chegou = true; aviso = "Não consegui carregar os cupons."; avisoTipo = "erro"; desenhar(); });
  F.onSnapshot(F.collection(db, "pedidos"), r => { usos = {}; r.docs.forEach(d => { const p = d.data(); const codigo = p.cupom?.codigo || p.cupomCodigo; if (codigo && p.status !== "cancelado") usos[codigo] = (usos[codigo] || 0) + 1; }); desenhar(); }, e => console.warn("Contagem de uso indisponível:", e));
})();