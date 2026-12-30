/* Tela: Loja. Botão para desativar ou reativar o site (só a gerência). */
import { minhaFicha } from "./equipe.js";
import { esc } from "./format.js";

const alvo = document.querySelector("#site");

(async () => {
  const eu = await minhaFicha();
  if (eu.estado !== "ok" || eu.papel === "funcionaria") return;
  const { db, F } = await import("./firebase.js");
  const ref = F.doc(db, "loja", "site");
  let dados = {};

  function confirmar() {
    const fechada = dados.ativo === false;
    const d = document.body.appendChild(document.createElement("dialog"));
    d.innerHTML = `<form class="folha"><h2>${fechada ? "Reativar o site?" : "Desativar o site?"}</h2>
      <p>${fechada ? "As clientes voltam a ver a loja e a fazer pedidos." : "As clientes veem só a tela de loja fechada e não conseguem fazer pedidos. O painel continua funcionando."}</p>
      ${fechada ? "" : `<label>Mensagem para as clientes (opcional)<input name="mensagem" maxlength="140" value="${esc(dados.mensagem || "")}"></label>`}
      <button class="btn">${fechada ? "Reativar" : "Desativar"}</button><button type="button" class="fechar">Cancelar</button><p role="status"></p></form>`;
    d.onclose = () => d.remove();
    d.querySelector(".fechar").onclick = () => d.close();
    const form = d.querySelector("form");
    form.onsubmit = async e => {
      e.preventDefault();
      const botao = form.querySelector(".btn");
      botao.disabled = true;
      try {
        const lote = F.writeBatch(db);
        lote.set(ref, { ativo: fechada, mensagem: form.elements.mensagem?.value.trim() ?? dados.mensagem ?? "" });
        lote.set(F.doc(F.collection(db, "auditoria")), { quem: eu.email, area: "loja", oque: `${fechada ? "reativou" : "desativou"} o site`, quando: F.serverTimestamp() });
        await lote.commit();
        d.close();
      } catch (erro) {
        console.error(erro);
        botao.disabled = false;
        form.querySelector('[role="status"]').textContent = "Não consegui. Confira a internet e as regras.";
      }
    };
    d.showModal();
  }

  F.onSnapshot(ref, s => {
    dados = s.data() || {};
    const fechada = dados.ativo === false;
    alvo.innerHTML = `<button class="cx it"><i aria-hidden="true"${fechada ? ' style="background:var(--err);color:#fff"' : ""}>${fechada ? "✕" : "✓"}</i><span><b>${fechada ? "Site desativado" : "Site no ar"}</b><small>Toque para ${fechada ? "reativar" : "desativar"}</small></span>›</button>`;
    alvo.firstChild.onclick = confirmar;
  }, e => console.warn(e));
})().catch(e => console.error(e));
