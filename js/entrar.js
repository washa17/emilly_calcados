/* Tela: Entrar e Criar conta (entrar.html) — as duas ficam na mesma página; o botão deslizante troca o painel */
import { $, $$ } from "./dom.js";
import { ativarRotas, destinoDoLogin } from "./rotas.js";
import { avisar } from "./toast.js";
import { montarRodape } from "./rodape.js";
import { podeAnimar, magnetizar, cobrirTela } from "./movimento.js";
import { entrar, criarConta, entrarComGoogle, usuarioAtual, REAL } from "./autenticacao.js";
import { ativarFormulario, ativarMostrarSenha, animarEntradaAuth, mascaraTelefone, medirSenha } from "./formulario.js";
import { ativarCep, regrasEndereco } from "./endereco.js";

if (!podeAnimar()) document.documentElement.classList.remove("anim");
if (usuarioAtual()) location.replace(destinoDoLogin());   // quem já está logado vai direto para a conta (ou para a página de onde veio)
montarRodape();
ativarRotas();

ativarMostrarSenha();

/* ---------- Entrar ---------- */
ativarFormulario({
  form: "#form-entrar",
  status: "#status-entrar",
  campos: [{ id: "email", regra: "email" }, { id: "senha", regra: "senha" }],
  aoEnviar: async valores => {
    await entrar({ email: valores.email, senha: valores.senha });
    await cobrirTela(destinoDoLogin());
    return { texto: "Tudo certo. Abrindo sua conta.", tipo: "ok" };
  }
});
$("#google").addEventListener("click", async e => {
  if (!REAL) return avisar("O login com Google só funciona com o Firebase ligado.");
  const botao = e.currentTarget, status = $("#status-entrar");
  botao.disabled = true;
  status.textContent = "";
  try {
    if (await entrarComGoogle()) await cobrirTela(destinoDoLogin());
  } catch (erro) {
    status.textContent = erro.message;
    avisar(erro.message);
  }
  botao.disabled = false;
});

/* ---------- Criar conta ---------- */
mascaraTelefone($("#n-telefone"));

const ROTULOS = ["Mínimo de 8 caracteres.", "Senha fraca", "Senha média", "Senha forte"];
const pintarMedidor = valor => {
  const nivel = medirSenha(valor);
  $$("#medidor i").forEach((barra, i) => barra.classList.toggle("on", i < nivel));
  $("#dica").textContent = ROTULOS[nivel];
};
$("#n-senha").addEventListener("input", e => pintarMedidor(e.target.value));

/* CEP é opcional: vazio, o cadastro segue sem endereço. Preenchido, os campos do endereço passam a valer. */
const blocoEndereco = $("#n-endereco");
const abrirEndereco = () => {
  if (!blocoEndereco.hidden) return;
  blocoEndereco.hidden = false;
  if (podeAnimar() && window.gsap) gsap.from(blocoEndereco, { autoAlpha: 0, y: 14, duration: .55, ease: "expo.out", clearProps: "opacity,visibility,transform" });
};
ativarCep({ prefixo: "n", aoCompletar: abrirEndereco, aoEsvaziar: () => { blocoEndereco.hidden = true; } });

const temCep = () => $("#n-cep").value.trim() !== "";
const seTemCep = regra => (v, el) => temCep() ? regra(v, el) : "";
const campoEndereco = id => ({ id: `n-${id}`, regra: seTemCep(regrasEndereco[id]) });

const cadastro = ativarFormulario({
  form: "#form-cadastro",
  status: "#status-cadastro",
  campos: [
    { id: "n-nome", regra: "nome" }, { id: "n-telefone", regra: "telefone" },
    { id: "n-email", regra: "email" },
    { id: "n-cep", regra: v => v.trim() ? regrasEndereco.cep(v) : "" },
    ...["apelido", "rua", "numero", "complemento", "bairro", "cidade", "uf"].map(campoEndereco),
    { id: "n-senha", regra: "senhaNova" }, { id: "n-aceite", regra: "aceite" }
  ],
  aoEnviar: async v => {
    const endereco = v["n-cep"].trim() ? {
      apelido: v["n-apelido"], cep: v["n-cep"], rua: v["n-rua"], numero: v["n-numero"],
      complemento: v["n-complemento"], bairro: v["n-bairro"], cidade: v["n-cidade"], uf: v["n-uf"]
    } : null;
    await criarConta({ nome: v["n-nome"], telefone: v["n-telefone"], email: v["n-email"], senha: v["n-senha"], endereco });
    await cobrirTela(destinoDoLogin());
    return { texto: "Conta criada. Abrindo sua conta.", tipo: "ok" };
  }
});

/* ---------- Botão deslizante: troca de painel sem sair da página ---------- */
const seg = $(".seg"), caixa = $(".auth__paineis");
const abas = $$(".seg [role=tab]");
const paineis = { entrar: $("#painel-entrar"), cadastro: $("#painel-cadastro") };
const TITULOS = { entrar: "Entrar — Emilly Calçados", cadastro: "Criar conta — Emilly Calçados" };
let atual = "entrar";

function trocar(nome) {
  if (nome === atual) return;
  const de = paineis[atual], para = paineis[nome], sentido = nome === "cadastro" ? 1 : -1;
  atual = nome;

  /* o indicador desliza só com a troca de data-ativa (CSS) */
  seg.dataset.ativa = nome;
  abas.forEach(a => {
    const ligada = a.dataset.aba === nome;
    a.setAttribute("aria-selected", ligada);
    a.tabIndex = ligada ? 0 : -1;
  });
  document.title = TITULOS[nome];

  if (!podeAnimar() || !window.gsap) {
    de.hidden = true;
    para.hidden = false;
    return;
  }

  /* se clicar de novo no meio da animação, começa do estado atual sem quebrar nada */
  gsap.killTweensOf([caixa, de, para]);
  const alturaAntes = caixa.offsetHeight;
  gsap.set(caixa, { height: alturaAntes, overflow: "hidden" });
  gsap.set([de, para], { clearProps: "opacity,visibility,transform" });
  de.hidden = false;
  para.hidden = true;

  gsap.to(de, {
    autoAlpha: 0, x: -28 * sentido, duration: .22, ease: "power2.in",
    onComplete() {
      de.hidden = true;
      gsap.set(de, { clearProps: "opacity,visibility,transform" });
      para.hidden = false;
      const alturaDepois = para.offsetHeight;
      gsap.set(para, { autoAlpha: 0, x: 28 * sentido });
      gsap.to(caixa, { height: alturaDepois, duration: .5, ease: "expo.out", onComplete: () => gsap.set(caixa, { clearProps: "height,overflow" }) });
      gsap.to(para, { autoAlpha: 1, x: 0, duration: .55, ease: "expo.out", clearProps: "opacity,visibility,transform" });
    }
  });
}

abas.forEach(a => a.addEventListener("click", () => trocar(a.dataset.aba)));
$$("[data-ir]").forEach(b => b.addEventListener("click", () => {
  trocar(b.dataset.ir);
  $(`#aba-${b.dataset.ir}`).focus({ preventScroll: true });
}));
seg.addEventListener("keydown", e => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  e.preventDefault();
  const alvo = e.key === "ArrowRight" ? "cadastro" : "entrar";
  trocar(alvo);
  $(`#aba-${alvo}`).focus();
});

animarEntradaAuth();
magnetizar($$(".auth .btn"));
