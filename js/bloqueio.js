/* Site desativado pelo painel (loja/site): clientes vão para fechado.html.
   A equipe logada continua navegando, com um aviso. */
import { CONFIG } from "./config.js";
import { usuarioAtual } from "./autenticacao.js";

const GUARDADO = "emilly-fechado";   // o site estava fechado da última vez
const PAGINA = new URL("../fechado.html", import.meta.url).href;
const pagina = document.documentElement;
let aviso, vez = 0;

const bloquear = () => { localStorage.setItem(GUARDADO, "1"); pagina.style.visibility = "hidden"; location.replace(PAGINA); };
const liberar = () => { localStorage.removeItem(GUARDADO); pagina.style.visibility = ""; };
const tirarAviso = () => { aviso?.remove(); aviso = null; };

/* se já estava fechado, não mostra a loja enquanto confere */
function conferirGuardado() {
  if (localStorage.getItem(GUARDADO) === null) return;
  if (!usuarioAtual()) return bloquear();
  pagina.style.visibility = "hidden";
}

async function iniciar() {
  conferirGuardado();
  addEventListener("pageshow", e => { if (e.persisted) conferirGuardado(); });   // botão "voltar"
  const { db, F } = await import("./firebase.js");
  F.onSnapshot(F.doc(db, "loja", "site"), async d => {
    const minha = ++vez;
    if (d.data()?.ativo !== false) { tirarAviso(); return liberar(); }
    const { minhaFicha } = await import("./equipe.js");
    const eu = await minhaFicha().catch(() => ({}));
    if (minha !== vez) return;
    if (eu.estado !== "ok") return bloquear();
    liberar();
    if (aviso) return;
    aviso = document.body.appendChild(document.createElement("a"));
    aviso.href = "painel.html";
    aviso.textContent = "Site desativado para clientes";
    aviso.style.cssText = "position:fixed;left:50%;translate:-50% 0;bottom:calc(96px + env(safe-area-inset-bottom,0px));z-index:999;background:#B3261E;color:#fff;padding:8px 16px;border-radius:99px;font-weight:700;font-size:13px;white-space:nowrap";
  }, e => console.warn(e));
}

if (CONFIG.firebase.apiKey) iniciar().catch(e => console.warn(e));
