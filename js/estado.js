/* Avisa as partes da tela (cabeçalho, barra inferior) quando favoritos ou carrinho mudam. */
const EVENTO = "emilly:atualizar";

export const avisarMudanca = () => document.dispatchEvent(new Event(EVENTO));
export const aoMudar = fn => {
  document.addEventListener(EVENTO, fn);
  addEventListener("storage", fn);   // outra aba do navegador
};

export const lerLocal = (chave, padrao) => {
  try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; }
};
export const gravarLocal = (chave, valor) => {
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* navegador bloqueou */ }
};
