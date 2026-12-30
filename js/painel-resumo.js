/* Tela: Loja. Resumo financeiro, só para quem tem "Resumo de vendas". */
import { minhaFicha } from "./equipe.js";
import { prazoDe } from "./pedidos.js";
import { paraIso } from "./retirada.js";
import { brl } from "./format.js";

const VENDIDO = ["pago", "enviado", "entregue", "retirado"];
const alvo = document.querySelector("#resumo");

(async () => {
  const eu = await minhaFicha();
  if (eu.estado !== "ok" || (eu.papel === "funcionaria" && !eu.permissoes?.includes("loja.resumo"))) return;
  const { db, F } = await import("./firebase.js");
  const agora = new Date(), dia = n => new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - n);
  const hoje = dia(0), semana = dia(6), mes = new Date(agora.getFullYear(), agora.getMonth(), 1);
  let vendas, abertos, aba = 0, mostrado = 0, quadro, contou = false;
  const PERIODOS = [["Hoje", hoje], ["7 dias", semana], ["No mês", mes]];

  /* o tamanho da letra vem do maior valor dos três períodos: trocar de aba não mexe no cartão */
  const desenhar = () => {
    if (!vendas || !abertos) return;
    const totais = PERIODOS.map(([, desde]) => {
      /* pedidos antigos não têm pagoEm: vale a última alteração */
      const l = vendas.filter(p => VENDIDO.includes(p.status) && new Date(p.pagoEm || p.atualizadoEm) >= desde);
      return { valor: l.reduce((t, p) => t + p.total, 0), pares: l.reduce((t, p) => t + p.itens.reduce((s, i) => s + i.quantidade, 0), 0) };
    });
    const retiradas = abertos.filter(p => p.status === "reservado" && p.dataRetirada === paraIso(agora)).reduce((t, p) => t + p.total - (p.sinal || 0), 0);
    const pix = abertos.filter(p => p.status === "aguardando" && new Date(prazoDe(p)) >= agora).reduce((t, p) => t + p.total, 0);
    const letras = (...v) => Math.max(...v.map(x => brl(x).length));
    alvo.innerHTML = `<div class="cx vendas" style="--n:${letras(...totais.map(t => t.valor))}"><div class="seg" role="group" aria-label="Período das vendas">${PERIODOS.map(([n], i) => `<button type="button" data-p="${i}">${n}</button>`).join("")}</div><b class="val"></b><small></small></div>
      <h2>A receber</h2><div class="duas" style="--n:${letras(retiradas, pix)}"><div class="cx"><small>Retiradas de hoje</small><b>${brl(retiradas)}</b></div><div class="cx"><small>Pix em aberto</small><b>${brl(pix)}</b></div></div>`;
    const botoes = alvo.querySelectorAll("[data-p]"), val = alvo.querySelector(".val");
    const mostrar = animar => {
      const { valor, pares } = totais[aba], de = animar ? mostrado : valor, inicio = performance.now();
      mostrado = valor;
      botoes.forEach((b, i) => b.setAttribute("aria-pressed", i === aba));
      alvo.querySelector(".vendas small").textContent = `${pares} ${pares === 1 ? "par vendido" : "pares vendidos"}`;
      cancelAnimationFrame(quadro);
      val.textContent = brl(de);
      const passo = t => {
        const k = Math.max(0, Math.min(1, (t - inicio) / 450));
        val.textContent = brl(de + (valor - de) * (1 - (1 - k) ** 3));
        if (k < 1) quadro = requestAnimationFrame(passo);
      };
      if (de !== valor) quadro = requestAnimationFrame(passo);
    };
    botoes.forEach((b, i) => b.onclick = () => { aba = i; mostrar(!matchMedia("(prefers-reduced-motion: reduce)").matches); });
    /* na primeira vez o valor sobe do zero; nas atualizações do banco, só troca */
    mostrar(!contou && !matchMedia("(prefers-reduced-motion: reduce)").matches);
    contou = true;
  };
  const falha = e => { console.error(e); alvo.innerHTML = "<p>Não consegui abrir o resumo. Confira a internet e as regras do Firestore.</p>"; };
  const pedidos = F.collection(db, "pedidos");
  F.onSnapshot(F.query(pedidos, F.where("atualizadoEm", ">=", new Date(Math.min(semana, mes)).toISOString())), r => { vendas = r.docs.map(d => d.data()); desenhar(); }, falha);
  F.onSnapshot(F.query(pedidos, F.where("status", "in", ["aguardando", "reservado"])), r => { abertos = r.docs.map(d => d.data()); desenhar(); }, falha);
})().catch(e => console.error(e));
