/* Tela: Recuperar senha (recuperar-senha.html) */
import { $ } from "./dom.js";
import { ativarRotas } from "./rotas.js";
import { montarCabecalho } from "./header.js";
import { montarRodape } from "./rodape.js";
import { montarBarraInferior } from "./tabbar.js";
import { podeAnimar, magnetizar } from "./movimento.js";
import { recuperarSenha } from "./autenticacao.js";
import { ativarFormulario, animarEntradaAuth } from "./formulario.js";

if (!podeAnimar()) document.documentElement.classList.remove("anim");
montarCabecalho();
montarRodape();
montarBarraInferior({ ativo: "perfil" });
ativarRotas();

ativarFormulario({
  form: "#form",
  campos: [{ id: "email", regra: "email" }],
  aoEnviar: async valores => {
    const { demo } = await recuperarSenha(valores.email);
    return { texto: "Se esse e-mail tiver conta, enviaremos o link." + (demo ? " (Demonstração: nada é enviado.)" : ""), tipo: "info" };
  }
});

animarEntradaAuth();
magnetizar([$(".auth .btn")]);
