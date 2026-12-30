/* Emilly Calçados · api.js
   ÚNICO ponto de acesso aos dados. As telas só chamam estas funções.
   Hoje usa dados de exemplo; com o Firebase pronto, só o corpo destas funções muda. */
import { CONFIG } from "./config.js";
import { MODELOS } from "./mock.js";
import { urlDaImagem } from "./imagens.js";

/* com as chaves do Firebase, a loja mostra o que foi publicado no painel */
const BANCO = !!CONFIG.firebase.apiKey;
const HEX = { preto: "#1B1B1D", branco: "#F1EFE9", azul: "#2F5DA8", "azul marinho": "#1F2A44", cinza: "#9A9A9A", vermelho: "#C0332B", verde: "#2E7D4F", rosa: "#E58FB1", amarelo: "#F2C200", marrom: "#7A4E2D", bege: "#D9C7A7" };

const espera = ms => new Promise(r => setTimeout(r, ms));

const esgotado = m => Object.values(m.estoque).every(q => q <= 0);

const numeracoesDe = estoque => Object.entries(estoque).map(([tamanho, qtd]) => ({ tamanho: Number(tamanho), disponivel: qtd > 0, quantidade: qtd }));

/* acrescenta o que as telas precisam: esgotado, lista de numerações e, quando o modelo tem cores,
   as cores (cada uma com suas fotos, esgotado e numerações). O estoque do modelo já é a soma das cores. */
const preparar = m => ({
  ...m,
  esgotado: esgotado(m),
  numeracoes: numeracoesDe(m.estoque),
  cores: (m.cores || []).map(c => ({ ...c, esgotado: esgotado(c), numeracoes: numeracoesDe(c.estoque) }))
});

/* busca sem se importar com acento nem maiúscula ("vortice" acha "Vórtice") */
const limpar = t => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/* documento do banco -> formato que as telas já usam; o estoque mostrado é o livre */
function converter(id, d) {
  const faixa = d.categoria === "Feminino" ? [34, 39] : d.categoria === "Unissex" ? [34, 44] : [38, 44];
  const cores = (d.cores || []).map(c => {
    const estoque = {};
    for (const [n, e] of Object.entries(c.estoque)) if (e.d > 0 || (n >= faixa[0] && n <= faixa[1])) estoque[n] = e.d - e.r;
    const fotos = c.fotos.length ? c.fotos.map(f => urlDaImagem(f, 900)) : ["img/icone-192.png"];
    return { id: c.codigo, nome: c.nome, hex: HEX[limpar(c.nome)] || "#9A9A9A", fotos, miniatura: fotos[0], estoque };
  });
  const estoque = {};
  cores.forEach(c => Object.entries(c.estoque).forEach(([n, q]) => estoque[n] = (estoque[n] || 0) + q));
  return { ...d, id, precoAntigo: d.precoAntigo || null, cores, estoque,
    fotos: cores[0]?.fotos || ["img/icone-192.png"], miniatura: cores[0]?.miniatura || "img/icone-192.png" };
}

let carga = null;   // uma leitura por página
function catalogo() {
  if (!BANCO) return Promise.resolve(MODELOS);
  carga ||= (async () => {
    const { db, F } = await import("./firebase.js");
    const r = await F.getDocs(F.query(F.collection(db, "modelos"), F.where("publicado", "==", true)));
    return r.docs.map(x => converter(x.id, x.data()));
  })().catch(e => { carga = null; console.error(e); throw new Error("Não consegui carregar a loja. Confira a internet."); });
  return carga;
}

/* a regra dos filtros fica num lugar só (a lista e a contagem usam a mesma) */
function filtrar(MODELOS_DA_LOJA, f = {}) {
  const busca = limpar(f.busca);
  return MODELOS_DA_LOJA.filter(m =>
    m.publicado &&
    (!f.categoria || m.categoria === f.categoria || m.categoria === "Unissex") &&
    (!f.marca || m.marca === f.marca) &&
    (!f.lancamento || m.lancamento) &&
    (!f.oferta || m.precoAntigo) &&
    (!f.maisVendido || BANCO || m.maisVendido) &&
    (!f.selecao || BANCO || m.selecao) &&
    (!f.tamanho || m.estoque[f.tamanho] > 0) &&
    (f.precoMin == null || m.preco > f.precoMin) &&      // acima de precoMin
    (f.precoMax == null || m.preco <= f.precoMax) &&     // até precoMax
    (!busca || limpar(`${m.nome} ${m.marca} ${m.categoria === "Unissex" ? "unissex masculino feminino" : m.categoria}`).includes(busca))
  );
}

/* ordem: "" (padrão: o que tem estoque vem primeiro), "menor", "maior" ou "novos" */
function ordenar(lista, ordem) {
  const copia = [...lista];
  if (ordem === "menor") return copia.sort((a, b) => a.preco - b.preco);
  if (ordem === "maior") return copia.sort((a, b) => b.preco - a.preco);
  if (ordem === "novos") return copia.sort((a, b) => Number(b.lancamento) - Number(a.lancamento) || Number(esgotado(a)) - Number(esgotado(b)));
  return copia.sort((a, b) => Number(esgotado(a)) - Number(esgotado(b)));
}

/* filtros: categoria, marca, lancamento, oferta, maisVendido, selecao, busca, tamanho, precoMin, precoMax, ordem, limite */
export async function listarModelos(f = {}) {
  await espera(150);
  let lista = ordenar(filtrar(await catalogo(), f), f.ordem);
  if (f.limite) lista = lista.slice(0, f.limite);
  return lista.map(preparar);
}

/* quantos modelos o filtro acha (usada no botão "Ver N modelos" da loja) */
export async function contarModelos(f = {}) {
  await espera(60);
  return filtrar(await catalogo(), f).length;
}

/* o que existe para filtrar: marcas e numerações (com "disponivel" = alguma peça em estoque) */
export async function opcoesDeFiltro() {
  await espera(60);
  const publicados = (await catalogo()).filter(m => m.publicado);
  const marcas = [...new Set(publicados.map(m => m.marca))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const tamanhos = new Map();
  publicados.forEach(m => Object.entries(m.estoque).forEach(([t, q]) => {
    tamanhos.set(Number(t), (tamanhos.get(Number(t)) || false) || q > 0);
  }));
  return {
    marcas,
    tamanhos: [...tamanhos].sort((a, b) => a[0] - b[0]).map(([tamanho, disponivel]) => ({ tamanho, disponivel }))
  };
}

/* vários modelos de uma vez, na ordem dos ids pedidos (usada em Favoritos).
   Ids que não existem mais, ou saíram da vitrine, ficam de fora.
   Com o Firestore: buscar em grupos (o filtro "in" aceita até 30 ids por vez). */
export async function obterModelos(ids = []) {
  await espera(150);
  const todos = await catalogo();
  return ids.map(id => todos.find(x => x.id === String(id) && x.publicado)).filter(Boolean).map(preparar);
}

export async function obterModelo(id) {
  await espera(150);
  const m = (await catalogo()).find(x => x.id === String(id) && x.publicado);
  return m ? preparar(m) : null;
}