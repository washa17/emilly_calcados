/* Liga o site ao Firebase. Só é carregado quando config.js tem as chaves. */
import { CONFIG } from "./config.js";
const V = "https://www.gstatic.com/firebasejs/13.5.1/firebase-";
const [app, A, F] = await Promise.all([import(V + "app.js"), import(V + "auth.js"), import(V + "firestore.js")]);
const site = app.initializeApp(CONFIG.firebase);
/* só no painel: guarda os dados no aparelho para a tela abrir na hora */
const painel = /\/painel/.test(location.pathname);
export const auth = A.getAuth(site);
export const db = painel
  ? F.initializeFirestore(site, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) })
  : F.getFirestore(site);
auth.languageCode = "pt-BR";
export { A, F };
