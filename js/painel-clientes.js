/* Tela: Loja. Lista de clientes, só para quem tem "Dados de clientes (LGPD)". */
import { minhaFicha } from "./equipe.js";
import { STATUS_ROTULOS } from "./pedidos.js";
import { esc, brl } from "./format.js";

const VENDIDO = ["pago", "enviado", "entregue", "retirado"];
const alvo = document.querySelector("#clientes");
const limpa = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const inicial = c => esc((c.nome || "?").trim()[0] || "?");
const dia = d => d ? new Date(d).toLocaleDateString("pt-BR") : "";

/* junta o cadastro com os pedidos; se as regras não deixarem ler o cadastro, usa só os pedidos */
async function carregar() {
  const { db, F } = await import("./firebase.js");
  const [cad, ped] = await Promise.allSettled([F.getDocs(F.collection(db, "clientes")), F.getDocs(F.collection(db, "pedidos"))]);
  if (cad.status === "rejected" && ped.status === "rejected") throw ped.reason;
  const mapa = new Map();
  if (cad.status === "fulfilled") cad.value.docs.forEach(d => mapa.set(d.id, { ...d.data(), pedidos: [] }));
  if (ped.status === "fulfilled") ped.value.docs.map(d => d.data()).forEach(p => {
    const id = p.clienteId || p.cliente.email;
    const c = mapa.get(id) || { pedidos: [] };
    for (const k of ["nome", "telefone", "email"]) c[k] ||= p.cliente[k];
    c.pedidos.push(p);
    mapa.set(id, c);
  });
  const lista = [...mapa.values()].map(c => ({ ...c, total: c.pedidos.filter(p => VENDIDO.includes(p.status)).reduce((t, p) => t + p.total, 0) }))
    .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
  return { lista, parcial: cad.status === "rejected" || ped.status === "rejected" };
}

function ficha(c) {
  const tel = String(c.telefone || "").replace(/\D/g, "");
  const compras = c.pedidos.filter(p => VENDIDO.includes(p.status)).length;
  return `<button class="fechar" data-volta>‹ Clientes</button><h2>${esc(c.nome || "Sem nome")}</h2>
    <p>${[c.telefone, c.email].filter(Boolean).map(esc).join("<br>") || "Sem contato"}${c.criadoEm ? `<br>Conta criada em ${dia(c.criadoEm)}` : ""}</p>
    <div class="din"><div><span>Compras</span><b>${compras}</b></div><div><span>Total comprado</span><b>${brl(c.total)}</b></div></div>
    ${tel ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${tel.length <= 11 ? "55" : ""}${tel}">Chamar no WhatsApp</a>` : ""}
    ${(c.enderecos || []).map(e => `<p><b>${esc(e.apelido || "Endereço")}</b><br>${esc([e.rua, e.numero, e.complemento, e.bairro, e.cidade, e.uf].filter(Boolean).join(", "))}</p>`).join("")}
    <h3>Pedidos</h3>${[...c.pedidos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).map(p =>
      `<div class="linha"><span><b>${esc(p.codigo)}</b><small>${dia(p.criadoEm)} · ${STATUS_ROTULOS[p.status]}</small></span><strong>${brl(p.total)}</strong></div>`).join("") || "<p>Nenhum pedido ainda.</p>"}`;
}

async function abrir() {
  const d = document.body.appendChild(document.createElement("dialog"));
  d.onclose = () => d.remove();
  d.innerHTML = '<div class="folha"><p role="status">Abrindo as clientes…</p><button class="fechar" data-x>Fechar</button></div>';
  let lista = [], parcial = false, busca = "";
  const linhas = () => lista.map((c, i) => [c, i]).filter(([c]) => limpa(`${c.nome} ${c.telefone} ${c.email}`).includes(limpa(busca.trim()))).map(([c, i]) =>
    `<button class="linha" data-i="${i}"><i class="ini" aria-hidden="true">${inicial(c)}</i><span><b>${esc(c.nome || "Sem nome")}</b><small>${c.pedidos.length} ${c.pedidos.length === 1 ? "pedido" : "pedidos"}</small></span><strong>${brl(c.total)}</strong></button>`).join("") || "<p>Nenhuma cliente encontrada.</p>";
  const listar = () => {
    d.innerHTML = `<div class="folha"><h2>Clientes (${lista.length})</h2>${parcial ? "<p>Lista incompleta: confira as regras do Firestore.</p>" : ""}
      <input type="search" value="${esc(busca)}" placeholder="Buscar nome, telefone ou e-mail" aria-label="Buscar cliente"><div id="lc">${linhas()}</div><button class="fechar" data-x>Fechar</button></div>`;
  };
  d.oninput = e => { busca = e.target.value; d.querySelector("#lc").innerHTML = linhas(); };
  d.onclick = e => {
    if (e.target === d || e.target.closest("[data-x]")) return d.close();
    const b = e.target.closest("button");
    if (b?.dataset.i) { d.innerHTML = `<div class="folha">${ficha(lista[b.dataset.i])}</div>`; d.scrollTop = 0; }
    else if (b && "volta" in b.dataset) listar();
  };
  d.showModal();
  try { ({ lista, parcial } = await carregar()); listar(); }
  catch (e) { console.error(e); d.querySelector('[role="status"]').textContent = "Não consegui abrir. Confira a internet e as regras do Firestore."; }
}

(async () => {
  const eu = await minhaFicha();
  if (eu.estado !== "ok" || (eu.papel === "funcionaria" && !eu.permissoes?.includes("loja.lgpd"))) return;
  alvo.innerHTML = '<button class="cx it"><i aria-hidden="true">C</i><span><b>Clientes</b><small>Contato, compras e endereços</small></span>›</button>';
  alvo.firstChild.onclick = abrir;
})().catch(e => console.error(e));
