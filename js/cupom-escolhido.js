/* O cupom que a cliente escolheu, levado do Carrinho ao Pagamento (só o código, nesta aba). */
const CHAVE = "emilly-cupom-escolhido";
export const lerCupomEscolhido = () => sessionStorage.getItem(CHAVE) || "";
export const guardarCupomEscolhido = codigo => codigo ? sessionStorage.setItem(CHAVE, codigo) : sessionStorage.removeItem(CHAVE);
