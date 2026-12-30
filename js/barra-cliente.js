/* Cabeçalho e barra de baixo da cliente, montados sozinhos (como no painel), sem esperar o resto da página.
   Cada tela informa no <body>: data-aba (aba ativa da barra) e data-menu (item ativo do cabeçalho). */
import { montarCabecalho } from "./header.js";
import { montarBarraInferior } from "./tabbar.js";

const { aba, menu } = document.body.dataset;
montarCabecalho({ ativo: menu, extra: document.querySelector("#faixa") || undefined });   // na Busca, os filtros entram no cabeçalho
montarBarraInferior({ ativo: aba });
