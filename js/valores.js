/* Números e valores ficam em esqueleto até o dado chegar.
   No HTML, marque o elemento com data-espera. Ele sai sozinho quando o valor é escrito. */
(() => {
  document.querySelectorAll("[data-espera]").forEach(el => {
    const pronto = () => { el.removeAttribute("data-espera"); olho.disconnect(); };
    const olho = new MutationObserver(pronto);
    olho.observe(el, { childList: true, characterData: true, subtree: true });
    setTimeout(pronto, 10000);   // se algo falhar, o valor aparece
  });
})();
