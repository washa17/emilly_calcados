/* Tela: Catálogo do painel (painel-catalogo.html) */
import { minhaFicha } from "./equipe.js";
import { listarModelos, salvarModelo, excluirModelo, desocultarModelo } from "./catalogo-dados.js";
import { urlDaImagem, enviarFoto } from "./imagens.js";
import { esc } from "./format.js";

const tela = document.querySelector("#tela");
const NUMEROS = Array.from({ length: 12 }, (_, i) => String(33 + i));
let eu, modelos = [], filtro = new URLSearchParams(location.search).get("filtro") || "Todos", busca = "";
const pode = p => eu.papel !== "funcionaria" || eu.permissoes?.includes(p);
const pares = m => m.cores.reduce((s, c) => s + Object.values(c.estoque).reduce((t, n) => t + n.d - n.r, 0), 0);
const FILTROS = {
  Todos: () => true, Masculino: m => ["Masculino", "Unissex"].includes(m.categoria), Feminino: m => ["Feminino", "Unissex"].includes(m.categoria),
  "Lançamentos": m => m.lancamento, Ofertas: m => m.precoAntigo > 0, Esgotados: m => !pares(m),
  "Pouco estoque": m => pares(m) > 0 && pares(m) < 5, Ocultos: m => !m.publicado
};

async function lista() {
  if (!FILTROS[filtro]) filtro = "Todos";
  modelos = await listarModelos();
  tela.innerHTML = `<h1>Catálogo</h1><input id="busca" type="search" placeholder="Buscar modelo ou marca" aria-label="Buscar" value="${esc(busca)}">
    <div class="chips">${Object.keys(FILTROS).map(n => `<button data-f="${n}">${n}</button>`).join("")}</div><div class="g"></div>
    ${pode("catalogo.editar") && pode("catalogo.preco") ? '<button type="button" class="novo" aria-label="Novo modelo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>' : ""}`;
  const desenhar = () => {
    tela.querySelectorAll("[data-f]").forEach(b => b.setAttribute("aria-pressed", b.dataset.f === filtro));
    tela.querySelector(".g").innerHTML = modelos.filter(m => FILTROS[filtro](m) && `${m.nome} ${m.marca}`.toLowerCase().includes(busca.toLowerCase())).map(m => {
      const n = pares(m);
      return `<article class="m${m.publicado ? "" : " oculto"}"><button class="ab" data-id="${m.id}"><span class="ft"><img src="${esc(urlDaImagem(m.cores[0]?.fotos[0], 400))}" alt=""><span class="tag ${!n ? "zero" : n < 5 ? "pouco" : ""}">${!n ? "Esgotado" : n < 5 ? "Pouco estoque" : n + " pares"}</span></span><b>${esc(m.nome)}</b><small>${esc(m.marca)}${m.publicado ? "" : " · Oculto"}</small><strong>R$ ${m.preco.toFixed(2).replace(".", ",")}</strong></button>${!m.publicado && pode("catalogo.editar") ? `<button type="button" class="mostrar" data-mostrar="${m.id}">Desocultar</button>` : ""}</article>`;
    }).join("") || "<p>Nenhum modelo aqui.</p>";
    tela.querySelectorAll("[data-id]").forEach(b => b.onclick = () => { editor(structuredClone(modelos.find(m => m.id === b.dataset.id))); scrollTo(0, 0); });
    tela.querySelectorAll("[data-mostrar]").forEach(b => b.onclick = async () => {
      const m = modelos.find(x => x.id === b.dataset.mostrar);
      /* incompleto não vai para a loja: abre o editor, que mostra o que falta */
      const completo = m.nome && m.marca && m.categoria && m.preco && m.cores.length && m.cores.every(c => c.fotos.length);
      if (!completo) { editor(structuredClone(m)); return scrollTo(0, 0); }
      b.disabled = true; b.textContent = "Salvando…";
      try { await desocultarModelo(m, eu.email); m.publicado = true; desenhar(); }
      catch (e) { console.error(e); b.disabled = false; b.textContent = "Não deu. Tentar de novo"; }
    });
  };
  tela.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filtro = b.dataset.f; desenhar(); });
  tela.querySelector("#busca").oninput = e => { busca = e.target.value; desenhar(); };
  const novo = tela.querySelector(".novo");
  if (novo) novo.onclick = () => {
    if (novo.classList.contains("abrindo")) return;
    novo.classList.add("abrindo");
    const espera = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420;
    setTimeout(() => {
      if (novo.isConnected) editor({ nome: "", marca: "", categoria: "", descricao: "", preco: 0, precoAntigo: 0, publicado: false, lancamento: false, cores: [] });
    }, espera);
  };
  desenhar();
}

const numero = v => Number(String(v).replace(/\.(?=\d{3})/g, "").replace(",", ".")) || 0;
const reservados = c => Object.values(c.estoque).reduce((s, e) => s + e.r, 0);
const livres = c => Object.values(c.estoque).reduce((s, e) => s + e.d, 0);

function editor(m, atual = 0) {
  const generos = new Set(m.categoria === "Unissex" ? ["Masculino", "Feminino"] : m.categoria ? [m.categoria] : []);
  let mudou = false, enviando = false;
  const dinheiro = v => v ? v.toFixed(2).replace(".", ",") : "";
  const bloco = (n, titulo, corpo) => `<section class="bloco"><h2><i data-ok="${n}">${n}</i>${titulo}</h2>${corpo}</section>`;
  const campo = (nome, rotulo, valor, extra = "") => `<label>${rotulo}<input name="${nome}" value="${esc(valor || "")}" ${extra}></label>`;
  tela.innerHTML = `<button type="button" id="voltar" class="fechar">‹ Catálogo</button><div class="ed"><h1>${m.id ? esc(m.nome) : "Novo modelo"}</h1>
    ${bloco(1, "O produto", `${campo("nome", "Nome", m.nome, 'autocapitalize="words" placeholder="Ex.: Tênis Corrida Leve"')}${campo("marca", "Marca", m.marca, 'autocapitalize="words" list="marcas"')}
      <datalist id="marcas">${[...new Set(modelos.map(x => x.marca).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join("")}</datalist>
      <p class="rot">Para quem é <small>(pode marcar os dois)</small></p><div class="chips">${["Masculino", "Feminino"].map(g => `<button type="button" data-g="${g}" aria-pressed="${generos.has(g)}">${g}</button>`).join("")}</div>
      <label>Descrição (opcional)<textarea name="descricao" rows="3">${esc(m.descricao || "")}</textarea></label>`)}
    ${bloco(2, "Preço", `<div class="linha">${campo("preco", "Preço (R$)", dinheiro(m.preco), 'inputmode="decimal"')}${campo("precoAntigo", "Antes era (oferta)", dinheiro(m.precoAntigo), 'inputmode="decimal" placeholder="opcional"')}</div><p class="dica" id="oferta" role="status"></p>`)}
    ${bloco(3, "Cores, fotos e estoque", '<div id="cores"></div>')}
    ${bloco(4, "Destaque", `<label class="chave"><span>Marcar como lançamento</span><input type="checkbox" role="switch" name="lancamento" ${m.lancamento ? "checked" : ""}><i></i></label><label class="chave"><span>Card amarelo (destaque)</span><input type="checkbox" role="switch" name="destaque" ${m.destaque ? "checked" : ""}><i></i></label>`)}
    ${m.id ? '<button type="button" class="btn btn--contorno" id="duplicar">Duplicar modelo</button>' : ""}
    ${m.id && pode("catalogo.excluir") ? '<button type="button" id="excluir">Excluir modelo</button>' : ""}
    <div class="salvar"><button type="button" class="falta" id="falta"><span class="pontos"><i></i><i></i><i></i></span><span id="aviso" role="status"></span></button><div class="acoes"><button type="button" class="sec" id="rasc">${m.publicado ? "Ocultar" : "Rascunho"}</button><button type="button" class="btn" id="pub">${m.publicado ? "Salvar" : "Publicar"}</button></div></div></div>`;
  const q = s => tela.querySelector(s), todos = (s, f) => tela.querySelectorAll(s).forEach(e => e.onclick = () => f(e));
  const aviso = q("#aviso");

  const faltando = () => {
    const f = [], oferta = m.precoAntigo > 0, ruim = oferta && m.precoAntigo <= m.preco;
    if (!m.nome) f.push("nome"); if (!m.marca) f.push("marca"); if (!generos.size) f.push("para quem é");
    if (!m.preco || ruim) f.push("preço");
    if (!m.cores.length) f.push("uma cor"); else if (m.cores.some(c => !c.fotos.length)) f.push("foto em cada cor");
    const o = q("#oferta");
    o.classList.toggle("erro", ruim);
    o.textContent = ruim ? "“Antes era” precisa ser maior que o preço." : oferta && m.preco ? `Oferta com ${Math.round((1 - m.preco / m.precoAntigo) * 100)}% de desconto.` : "Preencha “Antes era” só se for oferta.";
    [m.nome && m.marca && generos.size, m.preco && !ruim, m.cores.length && m.cores.every(c => c.fotos.length)].forEach((ok, i) => {
      tela.querySelectorAll(".pontos i")[i].classList.toggle("ok", !!ok);
      const e = q(`[data-ok="${i + 1}"]`); e.classList.toggle("ok", !!ok); e.textContent = ok ? "✓" : i + 1;
    });
    aviso.textContent = f.length ? `Falta: ${f[0]} ›` : "Tudo pronto!";
    q("#pub").setAttribute("aria-disabled", f.length > 0);
    return f;
  };
  const alterou = () => { mudou = true; faltando(); };
  /* leva até o primeiro bloco que ainda não está completo e o destaca */
  const ir = () => {
    const b = q('.bloco h2 i:not(.ok):not([data-ok="4"])')?.closest(".bloco");
    if (!b) return;
    b.scrollIntoView({ behavior: "smooth", block: "center" });
    b.classList.add("pisca"); setTimeout(() => b.classList.remove("pisca"), 1200);
  };

  const novaCor = nome => {
    nome = nome.trim(); if (!nome) return;
    let i = m.cores.findIndex(c => c.nome.toLowerCase() === nome.toLowerCase());
    if (i < 0) i = m.cores.push({ codigo: crypto.randomUUID().slice(0, 8), nome, fotos: [], estoque: {} }) - 1;
    atual = i; cores(); alterou();
  };

  function cores() {
    const c = m.cores[atual], usadas = m.cores.map(x => x.nome);
    q("#cores").innerHTML = `${c ? `<div class="chips">${m.cores.map((x, i) => `<button type="button" data-c="${i}" aria-pressed="${i === atual}">${esc(x.nome)} · ${livres(x)}</button>`).join("")}</div>` : '<p class="dica">Toque numa cor para começar.</p>'}
      <div class="chips">${["Preto", "Branco", "Bege", "Rosa", "Azul", "Marrom"].filter(n => !usadas.includes(n)).map(n => `<button type="button" data-nova="${n}">+ ${n}</button>`).join("")}</div>
      <div class="linha"><input id="outra" placeholder="Outra cor" aria-label="Outra cor"><button type="button" class="sec" id="add">Adicionar</button></div>
      ${c ? `<h3>Fotos · ${esc(c.nome)}</h3><div class="fotos">${c.fotos.map((f, i) => `<div class="foto"><button type="button" data-capa="${i}" aria-label="Usar como capa"><img src="${esc(urlDaImagem(f, 400))}" alt=""></button><button type="button" class="x" data-x="${i}" aria-label="Remover foto">×</button>${i ? "" : "<span>Capa</span>"}</div>`).join("")}${c.fotos.length < 4 ? '<label class="mais-foto">+ Foto<input type="file" accept="image/*" multiple id="arquivo" hidden></label>' : ""}</div>
      <p class="dica">Até 4 fotos. Toque numa foto para torná-la a capa.</p>
      <h3>Estoque · <span id="total">${livres(c)}</span> pares</h3><div class="linha"><button type="button" class="sec" id="grade">+1 par do 34 ao 39</button><button type="button" class="sec" id="zerar">Zerar</button></div>
      <div class="tams">${NUMEROS.map(n => { const e = c.estoque[n] || { d: 0, r: 0 }; return `<div class="tam${e.d ? " tem" : ""}"><b>${n}</b><div><button type="button" data-p="-1" data-t="${n}" aria-label="Menos um, ${n}">−</button><input inputmode="numeric" data-q="${n}" value="${e.d}" aria-label="Número ${n}"><button type="button" data-p="1" data-t="${n}" aria-label="Mais um, ${n}">+</button></div><small>${e.r ? e.r + " reserv." : ""}</small></div>`; }).join("")}</div>
      <button type="button" id="tirar">Remover a cor ${esc(c.nome)}</button>` : ""}`;

    const por = (n, v) => {
      const r = c.estoque[n]?.r || 0, d = Math.max(r, Math.floor(Number(v)) || 0);
      c.estoque[n] = { d, r };
      const i = q(`[data-q="${n}"]`); i.value = d; i.closest(".tam").classList.toggle("tem", d > 0);
      q("#total").textContent = livres(c); q(`[data-c="${atual}"]`).textContent = `${c.nome} · ${livres(c)}`; mudou = true;
    };
    todos("[data-c]", b => { atual = Number(b.dataset.c); cores(); });
    todos("[data-nova]", b => novaCor(b.dataset.nova));
    todos("#add", () => novaCor(q("#outra").value));
    if (!c) return;
    todos("[data-x]", b => { c.fotos.splice(Number(b.dataset.x), 1); cores(); alterou(); });
    todos("[data-capa]", b => { c.fotos.unshift(...c.fotos.splice(Number(b.dataset.capa), 1)); cores(); alterou(); });
    todos("[data-p]", b => por(b.dataset.t, (c.estoque[b.dataset.t]?.d || 0) + Number(b.dataset.p)));
    tela.querySelectorAll("[data-q]").forEach(i => { i.onfocus = () => i.select(); i.onchange = () => por(i.dataset.q, i.value); });
    todos("#grade", () => { for (let n = 34; n <= 39; n++) por(n, (c.estoque[n]?.d || 0) + 1); });
    todos("#zerar", () => NUMEROS.forEach(n => por(n, 0)));
    todos("#tirar", b => {
      if (reservados(c)) return b.textContent = "Essa cor tem pares reservados e não pode sair";
      if (!b.dataset.certeza) { b.dataset.certeza = 1; return b.textContent = "Toque de novo para remover"; }
      m.cores.splice(atual, 1); atual = 0; cores(); alterou();
    });
    const arquivo = q("#arquivo");
    if (arquivo) arquivo.onchange = async () => {
      const lista = [...arquivo.files].slice(0, 4 - c.fotos.length);
      enviando = true; arquivo.disabled = true; let erro;
      try { for (const [i, a] of lista.entries()) { aviso.textContent = `Enviando foto ${i + 1} de ${lista.length}…`; c.fotos.push(await enviarFoto(a)); mudou = true; } }
      catch (e) { console.error(e); erro = e.message; }
      enviando = false; if (!aviso.isConnected) return;
      cores(); faltando(); if (erro) aviso.textContent = erro;
    };
  }

  tela.querySelector(".ed").oninput = e => {
    const { name, value, checked } = e.target;
    if (name === "preco" || name === "precoAntigo") m[name] = numero(value);
    else if (name === "lancamento" || name === "destaque") m[name] = checked;
    else if (name) m[name] = value.trim();
    else return;
    alterou();
  };
  todos("[data-g]", b => {
    const g = b.dataset.g;
    generos.has(g) ? generos.delete(g) : generos.add(g);
    b.setAttribute("aria-pressed", generos.has(g));
    m.categoria = generos.size === 2 ? "Unissex" : [...generos][0] || "";
    alterou();
  });
  const tentar = async fn => {
    if (enviando) return aviso.textContent = "Espere as fotos terminarem de enviar.";
    const botoes = tela.querySelectorAll(".salvar button, #duplicar, #excluir");
    botoes.forEach(b => b.disabled = true); aviso.textContent = "Salvando…";
    try { await fn(); await lista(); scrollTo(0, 0); }
    catch (e) { console.error(e); botoes.forEach(b => b.disabled = false); aviso.textContent = e.message === "reservada" ? "Não salvei: uma cor removida acabou de receber reserva." : "Não consegui. Confira a internet, a permissão e as regras."; }
  };
  const salvar = publicado => tentar(() => salvarModelo({ ...m, publicado }, eu.email));
  q("#pub").onclick = () => { if (faltando().length) return ir(); salvar(true); };
  q("#falta").onclick = () => { faltando(); ir(); };
  q("#rasc").onclick = () => m.nome ? salvar(false) : aviso.textContent = "Coloque pelo menos o nome";
  q("#voltar").onclick = e => {
    const b = e.currentTarget;
    if (mudou && !b.dataset.certeza) { b.dataset.certeza = 1; return b.textContent = "Sair sem salvar? Toque de novo"; }
    lista();
  };
  if (q("#duplicar")) q("#duplicar").onclick = () => {
    const copia = structuredClone(m); delete copia.id; copia.nome += " (cópia)"; copia.publicado = false;
    copia.cores.forEach(x => x.estoque = {}); editor(copia); scrollTo(0, 0);
  };
  if (q("#excluir")) q("#excluir").onclick = e => {   // dois toques para confirmar
    const b = e.currentTarget;
    if (b.dataset.certeza) return tentar(() => excluirModelo(m, eu.email));
    b.dataset.certeza = 1; b.textContent = "Toque de novo para excluir";
  };
  cores(); faltando();
}

(async () => {
  eu = await minhaFicha();
  if (eu.estado !== "ok") return location.replace("painel.html");
  if (!pode("catalogo.ver")) return tela.innerHTML = '<h1>Sem permissão</h1><a class="btn" href="painel.html">Voltar</a>';
  await lista();
})().catch(e => { console.error(e); tela.innerHTML = "<h1>Ops</h1><p>Não consegui abrir o catálogo. Confira as regras do Firestore.</p>"; });