/* Decide como as fotos dos produtos são enviadas e carregadas.
   As imagens fixas do site continuam na pasta img. */
const CLOUD = "ihe83kef";    // Cloud name do Cloudinary
const PRESET = "emilly_fotos";   // nome do upload preset "Unsigned"

export const urlDaImagem = (ref, lado = 600) => !ref || /^(img\/|https?:|data:)/.test(ref) ? ref || "img/icone-192.png"
  : `https://res.cloudinary.com/${CLOUD}/image/upload/f_auto,q_auto,c_pad,b_white,w_${lado},h_${lado}/${ref}`;

/* diminui no próprio celular e devolve o "nome" da foto no Cloudinary */
export async function enviarFoto(arquivo) {
  if (!CLOUD || !PRESET) throw new Error("Falta configurar o Cloudinary em js/imagens.js.");
  const foto = await createImageBitmap(arquivo);
  const k = Math.min(1, 1000 / Math.max(foto.width, foto.height));
  const tela = Object.assign(document.createElement("canvas"), { width: Math.round(foto.width * k), height: Math.round(foto.height * k) });
  tela.getContext("2d").drawImage(foto, 0, 0, tela.width, tela.height);
  const corpo = new FormData();
  corpo.append("file", await new Promise(ok => tela.toBlob(ok, "image/webp", .8)));
  corpo.append("upload_preset", PRESET);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: "POST", body: corpo });
  if (!r.ok) throw new Error("O Cloudinary recusou a foto. Confira o preset.");
  return (await r.json()).public_id;
}