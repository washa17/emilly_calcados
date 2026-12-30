/* Emilly Calçados · retirada.js
   Regras dos dias de retirada na loja. Só cálculo de datas (nada de tela), para valer igual aqui e no futuro admin.
   - Só os próximos RESERVA_MAX_DIAS dias, contando hoje, ficam liberados.
   - Dias em que a loja fecha (LOJA.funcionamento em config.js) ficam bloqueados.
   - Hoje só vale se a loja ainda não fechou.
   - Depois do último dia liberado tudo fica bloqueado: só dá para estender falando com a loja (com sinal).
   As datas viajam como texto "AAAA-MM-DD" (dia local, sem fuso). */
import { RESERVA_MAX_DIAS, LOJA, CONFIG } from "./config.js";

const pad = n => String(n).padStart(2, "0");

export const paraIso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const deIso = iso => { const [a, m, d] = String(iso).split("-").map(Number); return new Date(a, m - 1, d); };
const inicioDoDia = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const minutos = hhmm => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

/* feriados e folgas marcados pela loja (loja/calendario no banco) */
export const FECHADOS = new Set();
/* horários mudados no painel: semana usa 1 (segunda) a 7 (domingo); datas valem por cima */
let SEMANA = {};
export const DATAS = {};
export function aplicarAgenda(a) {
  FECHADOS.clear(); (a?.dias || []).forEach(d => FECHADOS.add(d));
  SEMANA = a?.semana || {};
  Object.keys(DATAS).forEach(k => delete DATAS[k]); Object.assign(DATAS, a?.datas);
}
export const horarioDaSemana = k => (String(k) in SEMANA ? SEMANA[k] : LOJA.funcionamento[k % 7]) || null;
export async function carregarFechados() {
  if (!CONFIG.firebase.apiKey) return;
  try {
    const { db, F } = await import("./firebase.js");
    aplicarAgenda((await F.getDoc(F.doc(db, "loja", "calendario"))).data());
  } catch (e) { console.error(e); }
}
carregarFechados();

/* { abre, fecha } do dia, ou null se a loja fecha */
export const horarioDoDia = iso => DATAS[iso] || horarioDaSemana(deIso(iso).getDay() || 7);

/* "09:00" → "9h", "09:30" → "9h30" */
const hora = s => { const [h, m] = s.split(":").map(Number); return m ? `${h}h${pad(m)}` : `${h}h`; };
export const textoHorario = h => h ? `das ${hora(h.abre)} às ${hora(h.fecha)}` : "";

/* o último dia liberado: hoje + (RESERVA_MAX_DIAS − 1) */
export function ultimoDiaLiberado(agora = new Date()) {
  const d = inicioDoDia(agora);
  d.setDate(d.getDate() + RESERVA_MAX_DIAS - 1);
  return d;
}

/* como está um dia: "livre" | "fechado" | "encerrado" (hoje, depois que a loja fechou) | "alem" (depois do prazo) | "passado" */
export function estadoDoDia(iso, agora = new Date()) {
  const dia = deIso(iso), hoje = inicioDoDia(agora);
  if (dia < hoje) return { estado: "passado" };
  const horario = horarioDoDia(iso);
  if (dia > ultimoDiaLiberado(agora)) return { estado: "alem", horario };
  if (!horario || FECHADOS.has(iso)) return { estado: "fechado" };
  if (dia.getTime() === hoje.getTime() && agora.getHours() * 60 + agora.getMinutes() >= minutos(horario.fecha)) return { estado: "encerrado", horario };
  return { estado: "livre", horario };
}

export const diaDisponivel = (iso, agora = new Date()) => estadoDoDia(iso, agora).estado === "livre";

/* o primeiro dia que dá para escolher (ou null se nenhum dos dias liberados tem a loja aberta) */
export function primeiroDiaLivre(agora = new Date()) {
  for (let i = 0; i < RESERVA_MAX_DIAS; i++) {
    const d = inicioDoDia(agora);
    d.setDate(d.getDate() + i);
    if (diaDisponivel(paraIso(d), agora)) return paraIso(d);
  }
  return null;
}
