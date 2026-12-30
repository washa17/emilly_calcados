/* Emilly Calçados · config.js
   Configurações do site. Quando o Firebase estiver pronto:
   1) cole aqui os dados do app web (Firebase Console → Configurações do projeto → Seus apps)
   2) troque usarMock para false */

export const CONFIG = {
  usarMock: false,
  firebase: {
    apiKey: "AIzaSyC1uwISW8OZCTx3QLWqBswr083qF1GVvk4",
    authDomain: "emilly-a27bb.firebaseapp.com",
    projectId: "emilly-a27bb",
    messagingSenderId: "114389266045",
    appId: "1:114389266045:web:90121ce82a9b1d7ef04b14"
  },
  whatsappLoja: "5511951251232"   // DDI + DDD + número, só dígitos
};

/* ---------- A loja ---------- */
/* Endereço da loja. Bairro e CEP podem ficar vazios ("") que o site simplesmente não mostra.
   ATENÇÃO: os horários abaixo ainda são DE EXEMPLO. Troque pelos reais. */
export const LOJA = {
  nome: "Emilly Calçados",
  endereco: { rua: "Rua Marechal Rondon", numero: "50", local: "Feira Popular Lauro Gomes", complemento: "Corredor P2 (do meio), Box 90", bairro: "", cidade: "São Bernardo do Campo", uf: "SP", cep: "" },
  /* 0 = domingo, 1 = segunda ... 6 = sábado. null = a loja fica fechada o dia todo */
  funcionamento: {
    0: null,
    1: { abre: "09:00", fecha: "18:00" },
    2: { abre: "09:00", fecha: "18:00" },
    3: { abre: "09:00", fecha: "18:00" },
    4: { abre: "09:00", fecha: "18:00" },
    5: { abre: "09:00", fecha: "18:00" },
    6: { abre: "09:00", fecha: "14:00" }
  }
};

/* ---------- Carrinho ---------- */
export const CARRINHO_MAX_QTD = 10;          // quantas unidades de um mesmo modelo e número cabem numa linha

/* ---------- Pedidos ---------- */
export const PIX_PRAZO_HORAS = 24;           // tempo para pagar o Pix de uma entrega antes do pedido expirar
export const RESERVA_MAX_DIAS = 7;           // retirada: quantos dias à frente (contando hoje) dá para escolher
export const SINAL_AVISO = "Precisa de mais prazo? Fale com a loja. Para estender é cobrado um sinal.";   // o valor do sinal é combinado na conversa
export const FRETE_TEXTO = "Frete combinado pelo WhatsApp";
export const CODIGO_PEDIDO = { prefixo: "EC", primeiro: 1042 };   // o primeiro pedido será EC-1042

/* ---------- Passos (pontos e cupons) ---------- */
export const PONTOS_POR_PAR = 20;            // cada par comprado rende 20 pontos
export const PONTOS_PARA_CUPOM = 100;        // a cada 100 pontos nasce um cupom
export const CUPOM_PERCENTUAL = 10;          // o cupom de pontos dá 10% de desconto
export const CUPOM_VALIDADE_DIAS = 90;       // o cupom de pontos vale por 90 dias
export const MOSTRAR_CUPONS_DE_EXEMPLO = true;   // cupons de demonstração da loja (ponha false quando a loja tiver os dela)

/* ---------- Trocas e devoluções (trocas.html) ---------- */
/* ATENÇÃO: 7 dias de arrependimento e 30 dias para defeito vêm do Código de Defesa do Consumidor.
   Os outros dois valores são DE EXEMPLO (política da loja): confirme e troque pelos reais. */
export const TROCA = {
  arrependimentoDias: 7,      // compras com entrega: desistir depois de receber (CDC, art. 49)
  defeitoDias: 30,            // reclamar de defeito aparente em calçado (CDC, art. 26)
  numeracaoDias: 7,           // troca por outro número ou modelo (política da loja)
  reembolsoDiasUteis: 7       // prazo para devolver o dinheiro depois que a loja recebe o par
};