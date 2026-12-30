/* Emilly Calçados · galeria.js
   Galeria de fotos do produto: faixa que desliza (dedo ou setas), miniaturas, pontos,
   zoom ao passar o mouse e foto ampliada. A foto aparece inteira, sem cortes. */
import { $, $$ } from "./dom.js";
import { esc } from "./format.js";

export function montarGaleria(raiz, fotos, nome) {
  /* se já havia uma galeria (a pessoa trocou de cor), tira as miniaturas e a foto ampliada antigas */
  $$(".galeria__miniaturas, .lightbox", raiz).forEach(no => no.remove());
  const n = fotos.length;
  /* a moldura (.galeria__palco) já existe no HTML (esqueleto) e é reaproveitada */
  const palco = $(".galeria__palco", raiz);
  if (n > 1) raiz.insertAdjacentHTML("afterbegin", `<div class="galeria__miniaturas">${fotos.map((f, i) =>
    `<button class="miniatura" type="button" data-i="${i}" aria-label="Ver foto ${i + 1} de ${n}" aria-current="${i === 0}"><img src="${esc(f)}" alt="" loading="lazy" draggable="false"></button>`).join("")}</div>`);
  palco.innerHTML = `
    <div class="galeria__faixa" tabindex="0" role="group" aria-roledescription="carrossel" aria-label="Fotos de ${esc(nome)}">
      ${fotos.map((f, i) => `<figure class="slide" aria-label="Foto ${i + 1} de ${n}"><img src="${esc(f)}" alt="${esc(nome)}, foto ${i + 1}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} draggable="false"></figure>`).join("")}
    </div>
    ${n > 1 ? `<div class="galeria__pontos" aria-hidden="true">${fotos.map((_, i) => `<i${i === 0 ? ' class="on"' : ""}></i>`).join("")}</div>` : ""}
    <button class="galeria__ampliar" type="button" aria-label="Ampliar foto">Ampliar</button>`;
  raiz.insertAdjacentHTML("beforeend", `<dialog class="lightbox" aria-label="Foto ampliada"><button class="lightbox__fechar" type="button">Fechar</button><img alt=""></dialog>`);

  const faixa = $(".galeria__faixa", raiz), pontos = $$(".galeria__pontos i", raiz), minis = $$(".miniatura", raiz);
  const caixa = $(".lightbox", raiz), caixaImg = $("img", caixa);
  let atual = 0;

  const indice = () => Math.round(faixa.scrollLeft / faixa.clientWidth);
  const marcar = i => {
    atual = i;
    minis.forEach((m, k) => m.setAttribute("aria-current", k === i));
    pontos.forEach((p, k) => p.classList.toggle("on", k === i));
  };
  faixa.addEventListener("scroll", () => { const i = indice(); if (i !== atual) marcar(i); }, { passive: true });
  minis.forEach(m => m.addEventListener("click", () => faixa.scrollTo({ left: Number(m.dataset.i) * faixa.clientWidth, behavior: "smooth" })));

  /* zoom que acompanha o mouse */
  $$(".slide", raiz).forEach(slide => {
    slide.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      const r = slide.getBoundingClientRect();
      slide.style.setProperty("--zx", `${((e.clientX - r.left) / r.width) * 100}%`);
      slide.style.setProperty("--zy", `${((e.clientY - r.top) / r.height) * 100}%`);
    });
  });

  /* foto ampliada */
  const ampliar = () => { caixaImg.src = fotos[atual]; caixaImg.alt = `${nome}, foto ${atual + 1}`; caixa.showModal(); };
  $(".galeria__ampliar", raiz).addEventListener("click", ampliar);
  faixa.addEventListener("click", ampliar);
  $(".lightbox__fechar", raiz).addEventListener("click", () => caixa.close());
  caixa.addEventListener("click", e => { if (e.target === caixa) caixa.close(); });
}
