/* Bolinhas com números na navegação do painel: mostram quais telas precisam de ação.
   Pedidos: todos os que ainda não terminaram (novos e os que faltam entregar ou retirar).
   Catálogo: modelos publicados com menos de 5 pares livres (inclui os esgotados). */
import { minhaFicha } from "./equipe.js";
import { pulsar } from "./movimento.js";

const ABERTOS = ["solicitado", "aguardando", "reservado", "pago", "enviado"];
const POUCO = 5;   // mesmo limite do filtro "Pouco estoque" do Catálogo

const livres = m => (m.cores || []).reduce((s, c) => s + Object.values(c.estoque || {}).reduce((t, n) => t + n.d - n.r, 0), 0);

const GUARDADOS = "emilly-contadores";   // últimos números, para a bolinha não sumir na troca de tela
const ler = () => JSON.parse(sessionStorage.getItem(GUARDADOS) || "{}");

/* põe o número no menu de cima (computador) e na barra de baixo (celular) */
function mostrar(href, n, descricao) {
  sessionStorage.setItem(GUARDADOS, JSON.stringify({ ...ler(), [href]: [n, descricao] }));
  document.querySelectorAll(`.nav__menu a[href="${href}"], .tabbar__item[href="${href}"]`).forEach(a => {
    const baixo = a.classList.contains("tabbar__item");
    let b = a.querySelector("b");
    if (!b) {
      b = a.appendChild(document.createElement("b"));
      b.className = baixo ? "tabbar__contador" : "contador";
      b.setAttribute("aria-hidden", "true");
      a.dataset.nome = a.getAttribute("aria-label") || a.textContent.trim();
    }
    const texto = n > 99 ? "99+" : String(n), mudou = b.dataset.z !== undefined && b.dataset.z !== String(n);
    b.textContent = texto;
    b.dataset.z = n;          // a barra de baixo esconde quando é 0
    b.hidden = !n;
    a.setAttribute("aria-label", n ? `${a.dataset.nome}, ${n} ${descricao}` : a.dataset.nome);
    if (mudou && n) pulsar(b, baixo ? "tabbar__contador--pulso" : "contador--pulso");
  });
}

/* bolinha vermelha na aba Loja enquanto o site está desativado */
const FECHADO = "emilly-painel-fechado";
function avisarLoja(fechado) {
  if (fechado) sessionStorage.setItem(FECHADO, "1"); else sessionStorage.removeItem(FECHADO);
  document.querySelectorAll('.nav__menu a[href="painel.html"], .tabbar__item[href="painel.html"]').forEach(a => {
    let b = a.querySelector(".bola");
    a.setAttribute("aria-label", fechado ? "Loja, site desativado" : "Loja");
    if (!fechado) return b?.remove();
    if (b) return;
    b = a.appendChild(document.createElement("b"));
    b.className = "bola";
    b.setAttribute("aria-hidden", "true");
  });
}

export async function iniciarContadores() {
  /* desenha na hora o que a tela anterior já sabia; o banco confere em seguida */
  if (sessionStorage.getItem("emilly-ficha")) {
    Object.entries(ler()).forEach(([href, v]) => mostrar(href, ...v));
    if (sessionStorage.getItem(FECHADO)) avisarLoja(true);
  }
  const eu = await minhaFicha();
  if (eu.estado !== "ok") {
    sessionStorage.removeItem(GUARDADOS);
    avisarLoja(false);
    document.querySelectorAll(".nav__menu .contador, .tabbar__contador").forEach(b => b.remove());
    return;
  }
  const pode = p => eu.papel !== "funcionaria" || eu.permissoes?.includes(p);
  const { db, F } = await import("./firebase.js");
  const falha = e => console.warn("Contadores do painel:", e);

  /* ao vivo: o número muda sozinho quando chega pedido ou o estoque é alterado.
     A leitura só do aparelho pode estar incompleta, então espera a do banco. */
  const ouvir = (consulta, usar) => F.onSnapshot(consulta, { includeMetadataChanges: true },
    r => { if (!r.metadata.fromCache) usar(r); }, falha);
  F.onSnapshot(F.doc(db, "loja", "site"), { includeMetadataChanges: true },
    d => { if (!d.metadata.fromCache) avisarLoja(d.data()?.ativo === false); }, falha);

  if (pode("pedidos.ver"))
    ouvir(F.query(F.collection(db, "pedidos"), F.where("status", "in", ABERTOS)),
      r => mostrar("painel-pedidos.html", r.size, "para resolver"));

  if (pode("catalogo.ver"))
    ouvir(F.collection(db, "modelos"),
      r => mostrar("painel-catalogo.html", r.docs.map(d => d.data()).filter(m => m.publicado && livres(m) < POUCO).length, "com pouco estoque"));
}
