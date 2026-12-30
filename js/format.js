/* Formatação e segurança de texto */
export const brl = n => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/* Escapa texto antes de colocar em HTML (evita que dados do banco quebrem a página). */
export const esc = valor => String(valor ?? "").replace(/[&<>"']/g, c => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
));

export const desconto = (preco, antigo) => antigo ? Math.round(100 - (preco / antigo) * 100) : 0;
