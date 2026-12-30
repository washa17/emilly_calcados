import { pinSvg } from "./loja-cartao.js";

/* Rodapé. Escrito uma vez, usado em todas as telas. */
export function montarRodape() {
  const rodape = document.createElement("footer");
  rodape.className = "rodape";
  rodape.innerHTML = `
    <div class="rodape__marca" aria-label="Emilly Calçados"><span class="linha" aria-hidden="true">Emilly</span><span class="linha" aria-hidden="true">Calçados</span></div>
    <div class="rodape__grade">
      <div><p>Calçados escolhidos um a um. Reserve ou compre pelo site e finalize pelo WhatsApp, com pagamento por Pix.</p></div>
      <div><h4>Institucional</h4><a href="index.html#sobre">Sobre</a><a href="loja.html">Loja</a><a href="#loja" data-abrir-loja>${pinSvg()}Onde fica a loja</a></div>
      <div><h4>Atendimento</h4><a href="trocas.html">Trocas e devoluções</a><a href="privacidade.html">Política de privacidade</a><a href="contato.html">Fale conosco</a></div>
      <div><h4>Siga</h4><a href="https://www.instagram.com/emilly_calcados_box65?dmpr=cmtyMDA4a2NhMDl4" target="_blank" rel="noopener">Instagram</a></div>
    </div>`;
  document.body.append(rodape);
}