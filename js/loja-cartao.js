/* Emilly Calçados · loja-cartao.js
   Cartão com o endereço da loja: aparece por cima da tela, com o fundo desfocado (não é uma página nova).
   Para abrir de qualquer lugar, basta um link com o atributo data-abrir-loja:
     <a href="#loja" data-abrir-loja>Onde fica a loja</a>
   Endereço e horários vêm de LOJA, em config.js. */
import { LOJA } from "./config.js";
import { horarioDaSemana, horarioDoDia, paraIso, carregarFechados, FECHADOS } from "./retirada.js";
import { enderecoDaLoja } from "./whatsapp.js";
import { textoHorario } from "./retirada.js";
import { reduzido } from "./movimento.js";

const PIN = `<svg class="ico-pin" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;

/* ícone do pin pronto para colocar em links (rodapé, menu, tela de retirada) */
export const pinSvg = () => PIN;

const NOMES = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const ORDEM = [1, 2, 3, 4, 5, 6, 0];   // a semana começa na segunda
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const maiuscula = s => s[0].toUpperCase() + s.slice(1);
const hora = s => { const [h, m] = s.split(":").map(Number); return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`; };
const minutos = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

/* junta dias seguidos com o mesmo horário: "Segunda a sexta · das 9h às 18h" */
function linhasDeHorario() {
  const grupos = [];
  ORDEM.forEach(d => {
    const h = horarioDaSemana(d || 7), chave = JSON.stringify(h), ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.chave === chave) ultimo.dias.push(d);
    else grupos.push({ chave, h, dias: [d] });
  });
  return grupos.map(({ h, dias }) => {
    const nome = dias.length === 1 ? maiuscula(NOMES[dias[0]])
      : dias.length === 2 ? `${maiuscula(NOMES[dias[0]])} e ${NOMES[dias[1]]}`
      : `${maiuscula(NOMES[dias[0]])} a ${NOMES[dias[dias.length - 1]]}`;
    return `<li><span>${esc(nome)}</span><b>${h ? esc(textoHorario(h)) : "Fechada"}</b></li>`;
  }).join("");
}

/* "Aberta agora · fecha às 18h" | "Fechada agora · abre hoje às 9h" | "Fechada hoje" */
function situacaoAgora(agora = new Date()) {
  const iso = paraIso(agora), h = FECHADOS.has(iso) ? null : horarioDoDia(iso);
  if (!h) return { aberta: false, texto: "Fechada hoje" };
  const min = agora.getHours() * 60 + agora.getMinutes();
  if (min < minutos(h.abre)) return { aberta: false, texto: `Fechada agora · abre hoje às ${hora(h.abre)}` };
  if (min < minutos(h.fecha)) return { aberta: true, texto: `Aberta agora · fecha às ${hora(h.fecha)}` };
  return { aberta: false, texto: "Fechada agora" };
}

const linkMapa = () => {
  if (LOJA.mapa) return LOJA.mapa;   // opcional: cole em LOJA.mapa o link do Google Maps da loja
  const e = LOJA.endereco;
  const busca = [e.local, `${e.rua}, ${e.numero}`, e.bairro, `${e.cidade} - ${e.uf}`, e.cep].filter(Boolean).join(", ");   // corredor e box ficam de fora: atrapalham a busca
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(busca)}`;
};

let cartao = null, abridor = null, fechando = false, timerCopia = null;

function montar() {
  const e = LOJA.endereco;
  cartao = document.createElement("dialog");
  cartao.className = "cartao-loja";
  cartao.setAttribute("aria-labelledby", "cartao-loja-titulo");
  cartao.innerHTML = `
    <div class="cartao-loja__corpo">
      <button class="cartao-loja__fechar" type="button" data-fechar>Fechar</button>
      <span class="cartao-loja__selo" aria-hidden="true">${PIN}</span>
      <h2 id="cartao-loja-titulo">${esc(LOJA.nome)}</h2>
      <address class="cartao-loja__fim">
        <span>${esc(e.rua)}, ${esc(e.numero)}</span>
        ${e.local ? `<b>${esc(e.local)}</b>` : ""}
        ${e.complemento ? `<span>${esc(e.complemento)}</span>` : ""}
        ${e.bairro ? `<span>${esc(e.bairro)}</span>` : ""}
        <span>${esc(e.cidade)}/${esc(e.uf)}${e.cep ? ` · CEP ${esc(e.cep)}` : ""}</span>
      </address>
      <p class="cartao-loja__status" data-status><i aria-hidden="true"></i><span></span></p>
      <ul class="cartao-loja__horas" aria-label="Horário de funcionamento">${linhasDeHorario()}</ul>
      <div class="cartao-loja__acoes">
        <a class="btn" href="${esc(linkMapa())}" target="_blank" rel="noopener"><span class="btn__corte"><span class="btn__txt" data-txt="Como chegar pelo Google Maps">Como chegar pelo Google Maps</span></span></a>
        <button class="btn btn--contorno" type="button" data-copiar><span class="btn__corte"><span class="btn__txt" data-txt="Copiar endereço">Copiar endereço</span></span></button>
      </div>
      <p class="cartao-loja__maps">Abre no Google Maps, no app ou no navegador</p>
    </div>`;
  document.body.append(cartao);

  cartao.addEventListener("click", ev => {
    if (ev.target === cartao || ev.target.closest("[data-fechar]")) fechar();      // toque fora do cartão ou no Fechar
    else if (ev.target.closest("[data-copiar]")) copiar(ev.target.closest("[data-copiar]"));
  });
  cartao.addEventListener("cancel", ev => { ev.preventDefault(); fechar(); });     // tecla Esc
}

async function copiar(botao) {
  const txt = botao.querySelector(".btn__txt");
  const mostrar = t => { txt.textContent = t; txt.dataset.txt = t; };
  try { await navigator.clipboard.writeText(enderecoDaLoja()); mostrar("Endereço copiado"); }
  catch { mostrar("Não consegui copiar"); }
  clearTimeout(timerCopia);
  timerCopia = setTimeout(() => mostrar("Copiar endereço"), 2200);
}

function pintarSituacao() {
  const s = situacaoAgora(), status = cartao.querySelector("[data-status]");
  status.classList.toggle("cartao-loja__status--aberta", s.aberta);
  status.querySelector("span").textContent = s.texto;
}

function abrir(origem) {
  if (!cartao) montar();
  carregarFechados().then(() => {
    cartao.querySelector(".cartao-loja__horas").innerHTML = linhasDeHorario();
    pintarSituacao();
  });
  if (cartao.open) return;
  abridor = origem || null;
  pintarSituacao();
  document.documentElement.style.overflow = "hidden";
  document.dispatchEvent(new CustomEvent("menu:estado", { detail: true }));      // para a rolagem suave por baixo
  cartao.showModal();
  void cartao.offsetWidth;                                                       // garante o ponto de partida da animação
  cartao.classList.add("visivel");
}

function fechar() {
  if (!cartao?.open || fechando) return;
  fechando = true;
  cartao.classList.remove("visivel");
  setTimeout(() => {
    cartao.close();
    document.documentElement.style.overflow = "";
    document.dispatchEvent(new CustomEvent("menu:estado", { detail: false }));
    try { abridor?.focus({ preventScroll: true }); } catch {}
    fechando = false;
  }, reduzido() ? 0 : 320);
}

export const abrirCartaoLoja = abrir;

document.addEventListener("click", e => {
  const alvo = e.target.closest("[data-abrir-loja]");
  if (!alvo) return;
  e.preventDefault();
  abrir(alvo);
});