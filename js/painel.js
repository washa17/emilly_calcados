/* Tela: Painel da loja (painel.html) */
import { minhaFicha, listarEquipe, salvarPessoa, listarHistorico } from "./equipe.js";
import { urlDeEntrada } from "./rotas.js";
import { esc } from "./format.js";

const tela = document.querySelector("#painel");
const PAPEL = { proprietaria: "Proprietária", administradora: "Administradora", funcionaria: "Funcionária" };
const mostrar = (titulo, texto, extra = "") => tela.innerHTML = `<h1>${titulo}</h1><p>${texto}</p>${extra}`;

async function abrir() {
  const f = await minhaFicha();
  if (f.estado === "fora") return location.replace(urlDeEntrada("painel.html"));
  if (f.estado === "demo") return mostrar("Falta ligar", "Coloque as chaves do Firebase em js/config.js.");
  if (f.estado === "sem") return mostrar("Sem permissão", "Este e-mail não tem acesso ao painel.", '<a class="btn" href="conta.html">Voltar</a>');
  if (f.estado === "verificar") {
    mostrar("Confirme seu e-mail", "Abra o link que enviamos e volte aqui.", '<button class="btn" id="ja">Já confirmei</button><button class="btn btn--contorno" id="de-novo">Enviar o link de novo</button><p id="aviso" role="status"></p>');
    document.querySelector("#ja").onclick = () => location.reload();
    document.querySelector("#de-novo").onclick = () => f.reenviar()
      .then(() => "Link enviado.", () => "Não deu certo. Espere um pouco e tente de novo.")
      .then(t => document.querySelector("#aviso").textContent = t);
    return;
  }
  if (f.papel === "funcionaria") return mostrar("Olá", `${esc(f.nome)}, use o menu para abrir as telas liberadas para você.`);
  await equipe(f);
}

/* [área, [chave, nome, sensível]] */
const AREAS = [
  ["Início", [["inicio.ver","Ver"],["inicio.editar-vitrines","Editar vitrines"],["inicio.editar-textos","Editar textos"]]],
  ["Catálogo", [["catalogo.ver","Ver"],["catalogo.editar","Editar"],["catalogo.preco","Mudar preço",1],["catalogo.visibilidade","Mostrar e ocultar"],["catalogo.estoque","Estoque"],["catalogo.fotos","Fotos"],["catalogo.excluir","Excluir",1]]],
  ["Pedidos", [["pedidos.ver","Ver"],["pedidos.dados-cliente","Ver telefone e endereço",1],["pedidos.pagar","Marcar pago",1],["pedidos.enviar","Enviar"],["pedidos.entregar","Entregar"],["pedidos.retirar","Retirada"],["pedidos.cancelar","Cancelar",1],["pedidos.desfazer","Desfazer",1],["pedidos.extensao","Liberar extensão",1],["pedidos.devolucao","Devolução",1]]],
  ["Cupons e Passos", [["cupons.ver","Ver cupons"],["cupons.editar","Editar cupons",1],["pontos.ver","Ver pontos"],["pontos.ajustar","Ajustar pontos",1]]],
  ["Loja", [["loja.calendario","Calendário"],["loja.config","Configurações",1],["loja.resumo","Resumo de vendas",1],["loja.lgpd","Dados de clientes (LGPD)",1]]]
];
const ATALHOS = {
  Atendimento: ["pedidos.ver","pedidos.dados-cliente","pedidos.enviar","pedidos.entregar","pedidos.retirar"],
  Estoque: ["catalogo.ver","catalogo.editar","catalogo.estoque","catalogo.fotos"],
  Marketing: ["inicio.ver","inicio.editar-vitrines","inicio.editar-textos","cupons.ver","cupons.editar"]
};

const item = (id, titulo, texto) => `<button class="cx it" id="${id}"><i aria-hidden="true">${titulo[0]}</i><span><b>${titulo}</b><small>${texto}</small></span>›</button>`;
const NOMES_AREA = { pedidos: "Pedidos", catalogo: "Catálogo", cupons: "Cupons", inicio: "Início", equipe: "Equipe", loja: "Loja" };

const topo = t => `<div class="topo"><h2>${t}</h2><button type="button" data-x aria-label="Fechar">×</button></div>`;
const filtros = (opcoes, atual) => `<div class="filtros">${opcoes.map(([k, n]) => `<button type="button" data-f="${k}" aria-pressed="${k === atual}">${n}</button>`).join("")}</div>`;
const inicial = nome => esc((nome || "?").trim()[0]?.toUpperCase() || "?");
const atraso = i => `style="--i:${Math.min(i, 8)}"`;   // os últimos da lista não demoram a aparecer
const hora = q => q.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const quandoDe = h => h.quando?.toDate() || new Date();
/* quantos dias atrás: 0 = hoje, 1 = ontem */
const diasAtras = q => Math.round((new Date().setHours(0, 0, 0, 0) - new Date(q).setHours(0, 0, 0, 0)) / 864e5);
const dia = q => ["Hoje", "Ontem"][diasAtras(q)] || q.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });

async function equipe(eu) {
  let lista = await listarEquipe();
  const cartoes = () => {
    const ativas = lista.filter(p => p.ativo).length;
    tela.innerHTML = item("equipe", "Equipe", `${ativas} ${ativas === 1 ? "pessoa" : "pessoas"} com acesso`) + item("historico", "Histórico", "Quem fez o quê no painel");
    tela.querySelector("#equipe").onclick = () => { abrirJanela(); verEquipe(); };
    tela.querySelector("#historico").onclick = () => { abrirJanela(); verHistorico(); };
  };

  let d;   // uma janela só: equipe, pessoa e histórico trocam o conteúdo dela
  let vez = 0;   // evita que uma resposta atrasada desenhe por cima de outra tela
  const abrirJanela = () => {
    d = document.body.appendChild(document.createElement("dialog"));
    d.className = "eqh";
    const atual = d;
    atual.onclose = () => { vez++; atual.remove(); };
    atual.onclick = e => { if (e.target === atual || e.target.closest("[data-x]")) atual.close(); };
    atual.showModal();
  };
  const pintar = html => { vez++; d.innerHTML = `<div class="folha">${html}</div>`; d.scrollTop = 0; };
  const ligar = (seletor, acao) => d.querySelectorAll(seletor).forEach(el => el.onclick = () => acao(el));

  /* ---------- Equipe ---------- */
  let ultimas = null;   // e-mail -> data da última ação (olha os 100 registros mais recentes)
  const ultimaAcao = p => {
    if (!ultimas) return esc(p.email);
    const q = ultimas.get(p.email);
    if (!q) return "Sem ação recente";
    const n = diasAtras(q);
    return n < 2 ? `Última ação: ${n ? "ontem" : "hoje"}, ${hora(q)}` : `Última ação: há ${n} dias`;
  };

  function verEquipe(filtro = "todas") {
    const vistas = lista.filter(p => filtro === "todas" || !!p.ativo === (filtro === "ativas"));
    pintar(topo("Equipe") + filtros([["todas", "Todas"], ["ativas", "Ativas"], ["desativadas", "Desativadas"]], filtro)
      + (vistas.map((p, i) => `<button type="button" class="p${p.ativo ? "" : " off"}" ${atraso(i)} data-i="${lista.indexOf(p)}"><i aria-hidden="true">${inicial(p.nome)}</i><span><b>${esc(p.nome)}</b><small>${ultimaAcao(p)}</small></span><em class="selo">${p.ativo ? esc(PAPEL[p.papel] || p.papel) : "Desativada"}</em></button>`).join("") || "<p>Ninguém por aqui.</p>")
      + '<button type="button" class="btn" data-novo>+ Convidar</button>');
    ligar("[data-f]", b => verEquipe(b.dataset.f));
    ligar("[data-i]", b => verPessoa(lista[b.dataset.i]));
    ligar("[data-novo]", () => verPessoa());
    if (ultimas) return;
    const minha = vez;
    listarHistorico(100).then(itens => {
      ultimas = new Map();
      itens.forEach(h => { if (!ultimas.has(h.quem)) ultimas.set(h.quem, quandoDe(h)); });
      if (minha === vez) verEquipe(filtro);
    }).catch(e => console.warn(e));
  }

  /* ---------- Pessoa (editar ou convidar) ---------- */
  function verPessoa(p) {
    const travada = p && (p.papel === "proprietaria" || p.email === eu.email);
    const fim = (p ? '<button type="button" class="btn btn--contorno" data-ver>Ver o que fez</button>' : "")
      + '<button type="button" class="voltar" data-volta>‹ Voltar</button>';
    const ligarFim = () => {
      ligar("[data-volta]", () => verEquipe());
      ligar("[data-ver]", () => verHistorico(p.nome));
    };
    if (travada) {
      pintar(topo(esc(p.nome)) + `<p>${p.papel === "proprietaria" ? "A proprietária tem acesso a tudo e não pode ser alterada." : "Você não pode alterar o seu próprio acesso."}</p>` + fim);
      return ligarFim();
    }
    const marcadas = new Set(p?.permissoes || []);
    let papel = p?.papel || "funcionaria";
    const chave = (atributos, nome, extra = "") => `<label class="chave"><span>${nome}</span>${extra}<input type="checkbox" role="switch" ${atributos}><i></i></label>`;
    const cartao = (k, nome, texto) => `<button type="button" data-r="${k}" aria-pressed="${papel === k}">${nome}<small>${texto}</small></button>`;
    pintar(topo(p ? esc(p.nome) : "Convidar") + `<form>
      <label>Nome<input name="nome" required maxlength="60" value="${esc(p?.nome || "")}"></label>
      <label>E-mail<input name="email" type="email" required value="${esc(p?.email || "")}" ${p ? "readonly" : ""}></label>
      <div class="papel">${cartao("funcionaria", "Funcionária", "Você escolhe o que ela faz")}${cartao("administradora", "Administradora", "Acesso a todas as áreas")}</div>
      <div id="perm"><div class="filtros">${Object.keys(ATALHOS).map(n => `<button type="button" data-a="${n}">${n}</button>`).join("")}</div>
      ${AREAS.map(([area, itens]) => `<details><summary>${area}<em class="selo"></em></summary>${chave('class="tudo"', "<b>Marcar a área inteira</b>")}${itens.map(([k, n, sensivel]) =>
        chave(`name="perm" value="${k}" ${marcadas.has(k) ? "checked" : ""}`, n, sensivel ? '<em class="selo">sensível</em>' : "")).join("")}</details>`).join("")}</div>
      ${chave(`name="ativo" ${!p || p.ativo ? "checked" : ""}`, "Acesso ativo")}
      <button class="btn">${p ? "Salvar" : "Convidar"}</button><p role="status"></p></form>` + fim);
    ligarFim();
    const form = d.querySelector("form"), campo = form.elements;
    const atualizar = () => {
      d.querySelector("#perm").hidden = papel === "administradora";
      d.querySelectorAll("details").forEach(det => {
        const caixas = [...det.querySelectorAll('[name="perm"]')], n = caixas.filter(c => c.checked).length;
        det.querySelector("summary .selo").textContent = `${n} de ${caixas.length}`;
        det.querySelector(".tudo").checked = n === caixas.length;
      });
    };
    ligar("[data-r]", b => {
      papel = b.dataset.r;
      d.querySelectorAll("[data-r]").forEach(o => o.setAttribute("aria-pressed", o === b));
      atualizar();
    });
    ligar("[data-a]", b => {
      d.querySelectorAll('[name="perm"]').forEach(c => { if (ATALHOS[b.dataset.a].includes(c.value)) c.checked = true; });
      atualizar();
    });
    form.onchange = e => {
      if (e.target.matches(".tudo")) e.target.closest("details").querySelectorAll('[name="perm"]').forEach(c => c.checked = e.target.checked);
      atualizar();
    };
    form.onsubmit = async e => {
      e.preventDefault();
      const aviso = form.querySelector('[role="status"]'), botao = form.querySelector(".btn");
      botao.disabled = true;
      aviso.textContent = "Salvando…";
      const minha = vez;
      try {
        await salvarPessoa({
          email: campo.email.value.trim().toLowerCase(), nome: campo.nome.value.trim(), papel, ativo: campo.ativo.checked,
          permissoes: papel === "administradora" ? [] : [...form.querySelectorAll('[name="perm"]:checked')].map(c => c.value)
        }, !p, eu.email);
        lista = await listarEquipe();
        ultimas = null;
        cartoes();
        if (minha === vez) verEquipe();
      } catch (erro) {
        console.error(erro);
        aviso.textContent = erro.code ? "Não consegui salvar. Confira se publicou as regras novas." : erro.message;
        botao.disabled = false;
      }
    };
    atualizar();
  }

  /* ---------- Histórico ---------- */
  function verHistorico(busca = "") {
    let itens = [], area = "", quantos = 30;
    const quem = email => lista.find(p => p.email === email)?.nome || email;
    pintar(topo("Histórico") + `<input type="search" placeholder="Buscar ação ou pessoa" aria-label="Buscar ação ou pessoa" value="${esc(busca)}">`
      + filtros([["", "Tudo"], ...Object.entries(NOMES_AREA)], area)
      + '<div class="registros"><p role="status">Abrindo o histórico…</p></div><button type="button" class="btn btn--contorno" data-mais hidden>Ver mais antigos</button>');
    const minha = vez, campo = d.querySelector('input[type="search"]'), alvo = d.querySelector(".registros"), mais = d.querySelector("[data-mais]");
    const limpa = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const desenhar = () => {
      let ultimo = "", i = 0;
      const texto = limpa(campo.value.trim());
      alvo.innerHTML = itens.filter(h => (!area || h.area === area) && limpa(`${h.oque} ${quem(h.quem)}`).includes(texto)).map(h => {
        const q = quandoDe(h), titulo = dia(q), cabeca = titulo !== ultimo ? `<h3 class="dia">${titulo}</h3>` : "";
        ultimo = titulo;
        return `${cabeca}<div class="p" ${atraso(i++)}><i aria-hidden="true">${inicial(quem(h.quem))}</i><span><b>${esc(h.oque)}</b><small>${esc(quem(h.quem))} · ${hora(q)}</small></span><em class="selo">${NOMES_AREA[h.area] || esc(h.area)}</em></div>`;
      }).join("") || "<p>Nada por aqui.</p>";
      mais.hidden = itens.length < quantos;
    };
    const buscar = async () => {
      try {
        const novos = await listarHistorico(quantos);
        if (minha !== vez) return;
        itens = novos;
        mais.disabled = false;
        desenhar();
      } catch (e) {
        console.error(e);
        alvo.innerHTML = "<p>Não consegui abrir o histórico.</p>";
      }
    };
    campo.oninput = desenhar;
    ligar("[data-f]", b => {
      area = b.dataset.f;
      d.querySelectorAll("[data-f]").forEach(o => o.setAttribute("aria-pressed", o === b));
      desenhar();
    });
    mais.onclick = () => { mais.disabled = true; quantos += 30; buscar(); };
    buscar();
  }

  cartoes();
}

abrir().catch(e => { console.error(e); mostrar("Ops", "Não consegui abrir o painel. Confira a internet e as regras do Firestore."); });