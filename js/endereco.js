/* Emilly Calçados · endereco.js
   Tudo sobre endereço e CEP, usado no cadastro (entrar.js) e em "Minha conta" (conta.js):
   máscara do CEP, busca que preenche rua/bairro/cidade/UF sozinha, regras de validação e texto para mostrar.

   A busca usa o ViaCEP (base dos Correios, aberta e sem chave). Se ele falhar ou não achar,
   tenta a BrasilAPI. A API oficial dos Correios exige contrato e token e não aceita chamadas direto do navegador. */
import { $ } from "./dom.js";

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
const LIMITE_MS = 6000;
const cache = new Map();   // CEP já consultado nesta visita: não busca de novo

export const soNumeros = v => String(v ?? "").replace(/\D/g, "");
export const formatarCep = v => { const n = soNumeros(v).slice(0, 8); return n.length > 5 ? `${n.slice(0, 5)}-${n.slice(5)}` : n; };

/* ---------- Regras de validação (devolvem o texto do erro, ou "" se estiver certo) ---------- */
export const regrasEndereco = {
  apelido: v => v.trim() ? "" : "Dê um nome ao endereço (ex.: Casa).",
  cep: v => soNumeros(v).length === 8 ? "" : "Digite os 8 números do CEP.",
  rua: v => v.trim() ? "" : "Digite a rua.",
  numero: v => v.trim() ? "" : "Digite o número (ou S/N).",
  complemento: () => "",
  bairro: v => v.trim() ? "" : "Digite o bairro.",
  cidade: v => v.trim() ? "" : "Digite a cidade.",
  uf: v => UFS.includes(v.trim().toUpperCase()) ? "" : "Use a sigla do estado (ex.: SP)."
};

/* ---------- Texto para mostrar ---------- */
export const linhaRua = e => `${e.rua}, ${e.numero}${e.complemento ? ` — ${e.complemento}` : ""}`;
export const linhaCidade = e => `${e.bairro} · ${e.cidade}/${e.uf} · CEP ${e.cep}`;

/* ---------- Busca ---------- */
async function viaCep(cep, sinal) {
  const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: sinal });
  if (!r.ok) throw new Error("rede");
  const d = await r.json();
  if (d.erro) return null;   // o ViaCEP responde 200 com { erro: true } quando o CEP não existe
  return { rua: d.logradouro || "", bairro: d.bairro || "", cidade: d.localidade || "", uf: d.uf || "" };
}

async function brasilApi(cep, sinal) {
  const r = await fetch(`https://brasilapi.com.br/api/cep/v1/${cep}`, { signal: sinal });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("rede");
  const d = await r.json();
  return { rua: d.street || "", bairro: d.neighborhood || "", cidade: d.city || "", uf: d.state || "" };
}

/* Devolve { rua, bairro, cidade, uf }, ou null se o CEP não existe.
   Se nenhuma das duas fontes responder, lança Error("rede"). `sinal` cancela a busca (AbortError). */
export async function buscarCep(cep, sinal) {
  const n = soNumeros(cep);
  if (n.length !== 8) return null;
  if (cache.has(n)) return cache.get(n);

  let falhas = 0;
  for (const fonte of [viaCep, brasilApi]) {
    const interno = new AbortController();
    const cancelar = () => interno.abort();
    sinal?.addEventListener("abort", cancelar);
    const relogio = setTimeout(cancelar, LIMITE_MS);
    try {
      const achou = await fonte(n, interno.signal);
      if (achou) { cache.set(n, achou); return achou; }
    } catch (erro) {
      if (sinal?.aborted) throw erro;   // a própria pessoa mudou o CEP: para tudo
      falhas++;                          // rede caiu ou passou do tempo: tenta a outra fonte
    } finally {
      clearTimeout(relogio);
      sinal?.removeEventListener("abort", cancelar);
    }
  }
  if (falhas === 2) throw new Error("rede");
  return null;
}

/* ---------- Liga o campo de CEP ----------
   Espera, na página, os campos #<prefixo>-cep, -rua, -numero, -bairro, -cidade, -uf e a linha de aviso #d-<prefixo>-cep.
   - aoCompletar: o CEP chegou aos 8 números (o cadastro usa para abrir os campos do endereço)
   - aoEsvaziar:  o CEP foi apagado por inteiro (o cadastro usa para fechá-los) */
export function ativarCep({ prefixo: p, aoCompletar, aoEsvaziar }) {
  const campo = id => $(`#${p}-${id}`);
  const cep = campo("cep"), uf = campo("uf"), dica = $(`#d-${p}-cep`);
  let controle = null, ultimo = "";

  const dizer = (texto, tipo = "") => {
    dica.textContent = texto;
    if (tipo) dica.dataset.tipo = tipo; else delete dica.dataset.tipo;
  };

  /* o preenchimento avisa cada campo, para o erro antigo (se houver) sumir sozinho */
  const preencher = achou => {
    for (const id of ["rua", "bairro", "cidade", "uf"]) {
      campo(id).value = achou[id];
      campo(id).dispatchEvent(new Event("input", { bubbles: true }));
    }
  };

  uf.addEventListener("input", () => {
    const v = uf.value.replace(/[^a-z]/gi, "").toUpperCase().slice(0, 2);
    if (v !== uf.value) uf.value = v;
  });

  cep.addEventListener("input", async () => {
    const n = soNumeros(cep.value).slice(0, 8);
    cep.value = formatarCep(n);

    if (n.length < 8) {
      controle?.abort();
      controle = null;
      ultimo = "";
      dizer("");
      if (!n.length) aoEsvaziar?.();
      return;
    }
    if (n === ultimo) return;
    ultimo = n;
    aoCompletar?.();

    controle?.abort();
    const meu = controle = new AbortController();
    dizer("Buscando endereço…", "busca");
    try {
      const achou = await buscarCep(n, meu.signal);
      if (meu !== controle) return;   // a pessoa já mudou o CEP
      if (!achou) { dizer("CEP não encontrado. Confira os números ou preencha o endereço.", "erro"); return; }
      preencher(achou);
      dizer("Endereço encontrado. Confira e informe o número.", "ok");
      campo("numero").focus();
    } catch (erro) {
      if (meu !== controle) return;
      dizer("Não foi possível buscar o CEP agora. Preencha o endereço.", "erro");
    }
  });

  return {
    /* limpa o aviso e cancela qualquer busca em andamento (ao abrir ou fechar um formulário) */
    reiniciar() { controle?.abort(); controle = null; ultimo = ""; dizer(""); }
  };
}