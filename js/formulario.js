/* Emilly Calçados · formulario.js
   Ferramentas das telas de entrar, cadastrar e recuperar senha:
   validação, máscara de telefone, medidor de senha, estado de carregamento e coreografia de entrada. */
import { $, $$ } from "./dom.js";
import { podeAnimar, dividirPalavras, criarTrilha, pisar, pulsar } from "./movimento.js";
import { semEntrada } from "./movimento.js";

/* ---------- Regras de validação (devolvem o texto do erro, ou "" se estiver certo) ---------- */
export const regras = {
  email: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? "" : "Digite um e-mail válido.",
  senha: v => v ? "" : "Digite sua senha.",
  senhaNova: v => v.length >= 8 ? "" : "Use ao menos 8 caracteres.",
  nome: v => /\S+\s+\S+/.test(v.trim()) ? "" : "Digite nome e sobrenome.",
  telefone: v => { const n = v.replace(/\D/g, "").length; return n === 10 || n === 11 ? "" : "Digite o DDD e o número."; },
  aceite: (_, el) => el.checked ? "" : "Aceite a política para continuar."
};

/* ---------- Detalhes de campo ---------- */
export function mascaraTelefone(input) {
  input.addEventListener("input", () => {
    const v = input.value.replace(/\D/g, "").slice(0, 11);
    input.value = v.length > 10 ? v.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3")
      : v.length > 6 ? v.replace(/^(\d{2})(\d{4})(\d{0,4})$/, "($1) $2-$3")
      : v.length > 2 ? v.replace(/^(\d{2})(\d{0,5})$/, "($1) $2")
      : v ? "(" + v : "";
  });
}

/* 0 = vazia, 1 = fraca, 2 = média, 3 = forte */
export function medirSenha(v) {
  if (!v) return 0;
  let nivel = 1;
  if (v.length >= 8 && /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v)) nivel++;
  if (v.length >= 12 || /[^A-Za-z0-9]/.test(v)) nivel++;
  return v.length >= 8 ? nivel : 1;
}

export function ativarMostrarSenha() {
  $$("[data-ver]").forEach(b => b.addEventListener("click", () => {
    const campo = $("#" + b.dataset.ver), mostrar = campo.type === "password";
    campo.type = mostrar ? "text" : "password";
    b.textContent = mostrar ? "Ocultar" : "Mostrar";
    b.setAttribute("aria-pressed", mostrar);
    b.setAttribute("aria-label", mostrar ? "Ocultar senha" : "Mostrar senha");
  }));
}

/* ---------- Formulário completo ---------- */
export function ativarFormulario({ form, campos, aoEnviar, status: seletorStatus = "#status" }) {
  form = $(form);
  const status = $(seletorStatus), botao = $("button[type=submit]", form), cartao = $(".auth__card");

  const dizer = (mensagem, tipo = "ok") => {
    status.textContent = mensagem;
    status.className = "status" + (mensagem ? ` status--${tipo}` : "");
  };
  const setErro = (id, mensagem) => {
    const el = $("#" + id);
    $("#e-" + id).textContent = mensagem;
    $("#c-" + id).classList.toggle("campo--erro", !!mensagem);
    mensagem ? el.setAttribute("aria-invalid", "true") : el.removeAttribute("aria-invalid");
    return !mensagem;
  };
  const checar = c => {
    const el = $("#" + c.id), regra = typeof c.regra === "function" ? c.regra : regras[c.regra];
    return setErro(c.id, regra(el.type === "checkbox" ? "" : el.value, el));
  };
  const ocupado = ligado => {
    botao.setAttribute("aria-busy", ligado);
    botao.disabled = ligado;
  };

  campos.forEach(c => {
    const el = $("#" + c.id), caixa = el.type === "checkbox";
    el.addEventListener("blur", () => { if (caixa || el.value) checar(c); });
    el.addEventListener(caixa ? "change" : "input", () => { if ($("#c-" + c.id).classList.contains("campo--erro")) checar(c); });
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    dizer("");
    let primeiro = null;
    campos.forEach(c => { if (!checar(c) && !primeiro) primeiro = c; });
    if (primeiro) { $("#" + primeiro.id).focus(); pulsar(cartao, "tremer"); return; }

    ocupado(true);
    try {
      const valores = Object.fromEntries(campos.map(c => [c.id, $("#" + c.id).value]));
      const resposta = await aoEnviar(valores);
      typeof resposta === "string" ? dizer(resposta, "ok") : dizer(resposta.texto, resposta.tipo || "ok");
    } catch (erro) {
      dizer(erro.message || "Algo deu errado. Tente de novo.", "erro");
    } finally {
      ocupado(false);
    }
  });

  return { dizer, form };
}

/* ---------- Coreografia de entrada das telas de conta ---------- */
export function animarEntradaAuth() {
  const marca = $(".auth__marca");
  if (!marca) return;
  const celular = matchMedia("(max-width:860px)").matches;
  const trilha = criarTrilha($(".auth__trilha"), celular
    ? { de: [.05, 1.03], para: [.95, .30], passos: 9 }
    : { de: [.18, 1.03], para: [.82, .22], passos: 11 });

  if (!podeAnimar()) return;   // pegadas ficam paradas e tudo aparece de uma vez

  /* indo de uma tela de conta para outra, o painel amarelo não repete a entrada: só o cartão se renova */
  const veioDeConta = /(entrar|recuperar-senha)\.html/.test(document.referrer);
  gsap.set("[data-entra]", { autoAlpha: 1 });
  const palavras = dividirPalavras($(".auth__marca h2"));
  const filhos = $$(".auth__card > .seg, .auth__pane:not([hidden]) > *");
  const tl = gsap.timeline({ defaults: { ease: "expo.out" } });

  if (veioDeConta) {
    gsap.set(trilha.pegadas, { autoAlpha: .18 });
  } else {
    gsap.set(palavras, { yPercent: 115 });
    gsap.set(".auth__mono", { scale: 0, rotation: -90 });
    gsap.set(".auth__lista li", { autoAlpha: 0, x: -24 });
    gsap.set(trilha.pegadas, { autoAlpha: 0 });
    tl.fromTo(marca, { clipPath: "inset(100% 0 0 0 round 48px)" }, { clipPath: "inset(0% 0 0 0 round 48px)", duration: 1.2, clearProps: "clipPath" }, 0)
      .to(".auth__mono", { scale: 1, rotation: 0, duration: 1.1, ease: "back.out(1.6)" }, .35)
      .to(palavras, { yPercent: 0, duration: 1.1, stagger: .07 }, .45)
      .add(pisar(trilha.pegadas, { intervalo: .12, opacidadeFinal: .18 }), .5)
      .to(".auth__lista li", { autoAlpha: 1, x: 0, duration: .8, stagger: .1 }, .9);
  }

  gsap.set(filhos, { autoAlpha: 0, y: 26 });
  tl.fromTo(".auth__card", { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1, clearProps: "transform" }, veioDeConta ? 0 : .3)
    .to(filhos, { autoAlpha: 1, y: 0, duration: .9, stagger: .06 }, veioDeConta ? .1 : .5);
  if (semEntrada()) tl.progress(1);
}
