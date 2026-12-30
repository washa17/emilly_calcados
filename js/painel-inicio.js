/* Tela: Início do painel (painel-inicio.html) */
import { minhaFicha } from "./equipe.js";
import { listarModelos } from "./api.js";
import { lerVitrines, escolher, salvarVitrine } from "./vitrines.js";
import { esc, brl } from "./format.js";

const tela = document.querySelector("#tela");
const NOMES = { maisVendidos: "Mais vendidos", selecao: "Seleção da semana", lancamentos: "Lançamentos", ofertas: "Ofertas especiais" };
const LAPIS = '<svg viewBox="0 0 24 24"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/></svg>';
let eu, modelos, vitrines;
const pode = p => eu.papel !== "funcionaria" || eu.permissoes?.includes(p);

function pintar() {
  const lapis = (nome, perm, rotulo) => pode(perm) ? `<button class="lapis" data-v="${nome}" aria-label="Editar ${rotulo}">${LAPIS}</button>` : "";
  tela.innerHTML = Object.entries(NOMES).map(([n, titulo]) => `<section class="vt"><div class="cab"><h2>${titulo}</h2>${lapis(n, "inicio.editar-vitrines", titulo)}</div><div class="fila">${escolher(n, vitrines[n], modelos).map(m => `<div class="c"><img src="${esc(m.miniatura)}" alt=""><b>${esc(m.nome)}</b><small>${brl(m.preco)}</small></div>`).join("") || "<p>Vitrine vazia.</p>"}</div></section>`).join("")
    + `<section class="vt"><div class="cab"><h2>Sobre</h2>${lapis("sobre", "inicio.editar-textos", "texto Sobre")}</div><p class="sobre">${esc(vitrines.sobre?.texto || "O site mostra o texto padrão.")}</p></section>`;
  tela.querySelectorAll("[data-v]").forEach(b => b.onclick = () => folha(b.dataset.v));
}

function folha(nome) {
  const d = document.body.appendChild(document.createElement("dialog"));
  const oferta = nome === "ofertas", max = nome === "maisVendidos" || nome === "selecao" ? 3 : Infinity;
  let ids = nome === "sobre" ? [] : escolher(nome, vitrines[nome], modelos).map(m => m.id);
  let fora = [...(vitrines[nome]?.fora || [])], buscando = false;
  const desenhar = () => {
    const livres = modelos.filter(m => !m.esgotado && !ids.includes(m.id) && (!oferta || m.precoAntigo));
    d.innerHTML = nome === "sobre"
      ? `<h2>Sobre</h2><textarea rows="7" maxlength="600">${esc(vitrines.sobre?.texto || "")}</textarea>`
      : `<h2>${NOMES[nome]}</h2>` + ids.map((id, i) => { const m = modelos.find(x => x.id === id); return `<div class="l"><img src="${esc(m.miniatura)}" alt=""><span>${esc(m.nome)}</span><button data-s="-1" data-i="${i}" aria-label="Subir" ${i ? "" : "disabled"}>↑</button><button data-s="1" data-i="${i}" aria-label="Descer" ${i < ids.length - 1 ? "" : "disabled"}>↓</button><button data-x="${id}" aria-label="Tirar">✕</button></div>`; }).join("")
        + (ids.length >= max ? "<p>Vitrine cheia. Tire um para trocar.</p>" : buscando
          ? livres.map(m => `<button class="btn btn--contorno" data-a="${m.id}">+ ${esc(m.nome)}</button>`).join("") || "<p>Não há outro tênis disponível.</p>"
          : '<button class="btn btn--contorno" data-mais>+ Adicionar modelo</button>');
    d.insertAdjacentHTML("beforeend", '<p role="status"></p><button class="btn" data-ok>Salvar</button><button class="btn btn--contorno" data-f>Fechar</button>');
  };
  d.onclick = async e => {
    const b = e.target.closest("button");
    if (!b) return;
    const c = b.dataset;
    if ("f" in c) return d.close();
    if ("ok" in c) {
      const antigos = (vitrines[nome]?.ids || []).filter(id => !ids.includes(id) && modelos.find(m => m.id === id)?.esgotado !== false);
      const dados = nome === "sobre" ? { texto: d.querySelector("textarea").value.trim() } : { ids: [...ids, ...antigos], ...(oferta && { fora }) };
      b.disabled = true;
      try { await salvarVitrine(nome, dados, eu.email); vitrines[nome] = dados; d.close(); pintar(); }
      catch (erro) { console.error(erro); b.disabled = false; d.querySelector('[role="status"]').textContent = "Não salvou. Confira as regras do Firestore."; }
      return;
    }
    if (c.s) { const i = Number(c.i), j = i + Number(c.s); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    else if (c.x) { ids = ids.filter(id => id !== c.x); if (oferta) fora.push(c.x); }
    else if (c.a) { ids.push(c.a); fora = fora.filter(id => id !== c.a); buscando = false; }
    else if ("mais" in c) buscando = true;
    desenhar();
  };
  d.onclose = () => d.remove();
  desenhar();
  d.showModal();
}

(async () => {
  eu = await minhaFicha();
  if (eu.estado !== "ok") return location.replace("painel.html");
  if (!pode("inicio.ver")) return document.querySelector("#topo-titulo").hidden = true, tela.innerHTML = '<h1>Sem permissão</h1><a class="btn" href="painel.html">Voltar</a>';
  [modelos, vitrines] = await Promise.all([listarModelos(), lerVitrines()]);
  /* a animação de abertura só roda na primeira vez, não a cada salvamento */
  tela.classList.add("entrando");
  pintar();
  setTimeout(() => tela.classList.remove("entrando"), 1200);
})().catch(e => { console.error(e); document.querySelector("#topo-titulo").hidden = true; tela.innerHTML = "<h1>Ops</h1><p>Não consegui abrir o Início. Confira as regras do Firestore.</p>"; });
