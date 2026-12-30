/* Formas SVG compartilhadas. A pegada é o símbolo da marca ("Seu novo passo"):
   aparece no hero, no botão de favoritar e na chamada final. */
const SVG = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
<g id="pegada-forma">
<path d="M9 3.4c2.6-.5 4.6 1 4.6 3.6 0 2.3-.8 4-.9 5.4H8.3C7.9 11 7 9.5 7 7.3c0-2 .9-3.5 2-3.9z"/>
<path d="M8.4 15.2h4.2c.4 0 .7.3.7.7v.8c0 1.7-1.2 3-2.8 3s-2.8-1.3-2.8-3v-.8c0-.4.3-.7.7-.7z"/>
</g></defs></svg>`;

if (!document.getElementById("pegada-forma")) document.body.insertAdjacentHTML("afterbegin", SVG);

export const pegadaSvg = (classe = "pegada") =>
  `<svg class="${classe}" viewBox="6.5 2.8 8 17.5" aria-hidden="true" focusable="false"><use href="#pegada-forma"/></svg>`;
