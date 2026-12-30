/* Tela: Início. "Precisa de você": tudo o que pede ação no painel.
   O desenho fica em painel-inicio.html (moldes) e em css/precisa.css. */
import { minhaFicha } from "./equipe.js";
import { prazoDe } from "./pedidos.js";
import { paraIso } from "./retirada.js";
import { escolher } from "./vitrines.js";
import { brl } from "./format.js";

const $ = s => document.querySelector(s);
const copia = id => $(id).content.firstElementChild.cloneNode(true);
const AREAS = ["Loja", "Pedidos", "Retiradas", "Estoque", "Catálogo", "Vitrines", "Cupons"];
const VITRINES = { maisVendidos: "Mais vendidos", selecao: "Seleção da semana", lancamentos: "Lançamentos", ofertas: "Ofertas especiais" };
const ABERTOS = ["solicitado", "aguardando", "reservado", "pago", "enviado"];
const dados = {};          // o que já chegou do banco
const esperadas = [];      // o que esta pessoa pode ver
let area = "Tudo", falhou = false, aberto = "";   // aberto: o item que a pessoa abriu

const curta = iso => iso.slice(0, 10).split("-").reverse().slice(0, 2).join("/");
const nomeDe = p => (p.cliente?.nome || p.codigo).trim();
const livres = m => (m.cores || []).reduce((s, c) => s + Object.values(c.estoque || {}).reduce((t, n) => t + n.d - n.r, 0), 0);
const completo = m => m.nome && m.marca && m.categoria && m.preco && m.cores?.length && m.cores.every(c => c.fotos?.length);
const filtroCatalogo = f => `painel-catalogo.html?filtro=${encodeURIComponent(f)}`;

/* monta a lista de tarefas a partir do que veio do banco */
function juntar(pode) {
  const tarefas = [];
  const nova = (onde, titulo, detalhe, acao, link, urgente) => tarefas.push({ onde, titulo, detalhe, acao, link, urgente });
  const hoje = paraIso(new Date());

  /* só a gerência consegue reativar; funcionária nunca tem "loja.site" */
  if (dados.site?.ativo === false && pode("loja.site"))
    nova("Loja", "O site está desativado", "As clientes não conseguem comprar.", "Reativar o site", "painel.html", true);

  const pedidos = [...(dados.pedidos || [])].sort((a, b) => String(a.criadoEm).localeCompare(String(b.criadoEm)));
  let esperando = 0;
  for (const p of pedidos) {
    const valor = brl(p.total), aba = a => `painel-pedidos.html?aba=${a}`;
    if (p.status === "reservado") {
      if (p.dataRetirada < hoje) nova("Retiradas", `${nomeDe(p)} não retirou`, `Era dia ${curta(p.dataRetirada)} · ${valor}`, "Ver reserva", "painel-retiradas.html", true);
      else if (p.dataRetirada === hoje) nova("Retiradas", `${nomeDe(p)} retira hoje`, `Falta pagar ${brl(p.total - (p.sinal || 0))}`, "Ver retirada", "painel-retiradas.html");
    } else if (p.status === "aguardando") {
      if (new Date(prazoDe(p)) < new Date()) nova("Pedidos", `O Pix de ${nomeDe(p)} venceu`, `${valor} · cancele para liberar o par`, "Abrir pedido", aba("atr"), true);
      else esperando++;
    } else if (p.status === "solicitado") nova("Pedidos", `Responder ${nomeDe(p)}`, `Pedido novo · ${valor}`, "Responder", aba("novos"));
    else if (p.status === "pago") nova("Pedidos", `Enviar o pedido de ${nomeDe(p)}`, `Já está pago · ${valor}`, "Enviar", aba("entregas"));
    else if (p.status === "enviado") nova("Pedidos", `Confirmar a entrega para ${nomeDe(p)}`, `Enviado · ${valor}`, "Ver entrega", aba("entregas"));
  }

  const modelos = (dados.modelos || []).map(m => ({ ...m, esgotado: livres(m) <= 0 }));
  const publicados = modelos.filter(m => m.publicado);
  if (pode("catalogo.ver") || pode("inicio.ver")) {
    const acabou = publicados.filter(m => m.esgotado), pouco = publicados.filter(m => !m.esgotado && livres(m) < 5);
    if (acabou.length > 3) nova("Estoque", `${acabou.length} modelos esgotados`, "Reponha ou oculte", "Ver modelos", filtroCatalogo("Esgotados"));
    else acabou.forEach(m => nova("Estoque", `${m.nome} esgotou`, "Reponha ou oculte o modelo", "Ajustar estoque", filtroCatalogo("Esgotados")));
    if (pouco.length) nova("Estoque", pouco.length === 1 ? `${pouco[0].nome} está acabando` : `${pouco.length} modelos acabando`, "Menos de 5 pares livres", "Ver estoque", filtroCatalogo("Pouco estoque"));
  }
  if (pode("catalogo.ver"))
    modelos.filter(m => !m.publicado && !completo(m)).forEach(m =>
      nova("Catálogo", `Completar ${m.nome || "modelo sem nome"}`, "Cadastro incompleto e ainda oculto", "Completar", filtroCatalogo("Ocultos")));

  if (dados.vitrines && dados.modelos)
    Object.entries(VITRINES).forEach(([id, titulo]) => {
      if (!escolher(id, dados.vitrines[id], publicados).length)
        nova("Vitrines", `${titulo} está vazia`, "Esse espaço do Início está sem tênis", "Escolher tênis", `#vitrine-${id}`);
    });

  for (const c of dados.cupons || []) {
    const resta = new Date(c.validade) - new Date();
    if (c.ativo && !c.clienteId && c.origem !== "pontos" && resta > 0 && resta < 7 * 864e5)
      nova("Cupons", `O cupom ${c.codigo} vai vencer`, `Vale até ${new Date(c.validade).toLocaleDateString("pt-BR")}`, "Ver cupom", "painel-cupons.html");
  }
  return { tarefas, esperando };
}

function desenhar(pode) {
  /* só desenha quando tudo o que a pessoa pode ver já respondeu */
  if (!esperadas.every(k => k in dados)) return;
  const { tarefas, esperando } = juntar(pode);
  const areas = ["Tudo", ...AREAS.filter(a => tarefas.some(t => t.onde === a))];
  if (!areas.includes(area)) area = "Tudo";

  const rolagem = $("#pz-filtros").scrollLeft;
  $("#pz-filtros").hidden = !tarefas.length;
  $("#pz-filtros").replaceChildren(...areas.map(nome => {
    const b = copia("#pz-t-filtro");
    b.querySelector("span").textContent = nome;
    b.querySelector("b").textContent = nome === "Tudo" ? tarefas.length : tarefas.filter(t => t.onde === nome).length;
    b.setAttribute("aria-pressed", nome === area);
    b.onclick = () => { area = nome; desenhar(pode); };
    return b;
  }));
  $("#pz-filtros").scrollLeft = rolagem;

  const vistas = tarefas.filter(t => area === "Tudo" || t.onde === area);
  const deVenda = t => ["Pedidos", "Retiradas"].includes(t.onde);
  const grupos = [["Urgente", t => t.urgente], ["Para fazer", t => !t.urgente && deVenda(t)], ["Quando puder", t => !t.urgente && !deVenda(t)]];
  $("#pz-lista").replaceChildren(...grupos.flatMap(([nome, regra]) => {
    const itens = vistas.filter(regra);
    if (!itens.length) return [];
    const g = copia("#pz-t-grupo");
    g.classList.toggle("urgente", nome === "Urgente");
    const [titulo, numero] = g.querySelectorAll("h3 span");
    titulo.textContent = nome;
    numero.textContent = itens.length;
    g.querySelector("ul").append(...itens.map(t => {
      const li = copia("#pz-t-linha"), d = li.querySelector("details"), chave = t.link + t.titulo;
      li.querySelector("use").setAttribute("href", `#i-${t.onde}`);
      li.querySelector("b").textContent = t.titulo;
      li.querySelector("p").textContent = t.detalhe;
      const a = li.querySelector("a");
      a.href = t.link;
      a.textContent = t.acao;
      /* o banco atualiza a lista sozinho: o item que estava aberto continua aberto */
      d.open = chave === aberto;
      d.ontoggle = () => { if (d.open) aberto = chave; else if (aberto === chave) aberto = ""; };
      return li;
    }));
    return [g];
  }));

  $("#pz-total").textContent = falhou && !tarefas.length ? "" : tarefas.length;
  $("#pz-conta").textContent = tarefas.length === 1 ? "Toque no item para ver o que fazer." : tarefas.length ? "Toque em um item para ver o que fazer." : falhou ? "" : "Nada pendente";
  $("#pz-erro").hidden = !falhou;
  $("#pz-fim").hidden = !!tarefas.length || falhou;
  $("#pz-esperando").hidden = !esperando;
  $("#pz-esperando").textContent = `${esperando} esperando a cliente pagar`;
  $("#precisa").hidden = false;
}

(async () => {
  const eu = await minhaFicha();
  if (eu.estado !== "ok") return;
  const pode = p => eu.papel !== "funcionaria" || eu.permissoes?.includes(p);
  const { db, F } = await import("./firebase.js");
  const col = nome => F.collection(db, nome);

  const ouvir = (chave, consulta, ler) => {
    esperadas.push(chave);
    return () => F.onSnapshot(consulta, r => { dados[chave] = ler(r); desenhar(pode); },
      e => { console.warn(e); falhou = true; dados[chave] = null; desenhar(pode); });
  };
  /* o código do documento vai junto: é por ele que a vitrine acha cada modelo */
  const lista = r => r.docs.map(d => ({ id: d.id, ...d.data() }));
  const escutas = [ouvir("site", F.doc(db, "loja", "site"), d => d.data() || {})];
  if (pode("pedidos.ver"))
    escutas.push(ouvir("pedidos", F.query(col("pedidos"), F.where("status", "in", ABERTOS)), lista));
  /* sem permissão de Catálogo, o banco só entrega os modelos publicados */
  escutas.push(ouvir("modelos", pode("catalogo.ver") ? col("modelos") : F.query(col("modelos"), F.where("publicado", "==", true)), lista));
  if (pode("inicio.editar-vitrines"))
    escutas.push(ouvir("vitrines", col("vitrines"), r => Object.fromEntries(r.docs.map(d => [d.id, d.data()]))));
  if (pode("cupons.ver"))
    escutas.push(ouvir("cupons", col("cupons"), lista));
  escutas.forEach(comecar => comecar());

  /* vitrine vazia: abre o editor que já existe nesta tela (o botão de lápis) */
  $("#pz-lista").addEventListener("click", e => {
    const a = e.target.closest('a[href^="#vitrine-"]');
    if (!a) return;
    e.preventDefault();
    $(`.lapis[data-v="${a.hash.slice(9)}"]`)?.click();
  });
})().catch(e => console.warn(e));
