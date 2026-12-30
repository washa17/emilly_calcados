/* Tela: Fale com a gente (contato.html) */
import { $ } from "./dom.js";
import { ativarRotas } from "./rotas.js";
import { montarCabecalho } from "./header.js";
import { montarRodape } from "./rodape.js";
import { montarBarraInferior } from "./tabbar.js";
import { linkWhatsapp } from "./whatsapp.js";

montarCabecalho();
montarRodape();
montarBarraInferior();
ativarRotas();

/* o número vem de config.js */
$("[data-zap]").href = linkWhatsapp("Olá! Vim pelo site da Emilly Calçados.");
