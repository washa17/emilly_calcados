/* Foto dentro de uma moldura (.slot). Se a imagem falhar, a moldura continua com o texto. */
import { esc } from "./format.js";

export const slot = (src, alt = "") =>
  `<div class="slot"><span>Carregando foto…</span><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async"></div>`;

/* 'error' não sobe na árvore, por isso a escuta é feita na fase de captura */
document.addEventListener("error", e => {
  if (e.target instanceof HTMLImageElement && e.target.closest(".slot")) e.target.remove();
}, true);
