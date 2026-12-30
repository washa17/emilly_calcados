/* Catálogo de exemplo com modelos e cores REAIS (formato igual ao que vai existir no Firestore).
   - Marcas, modelos e cores existem de verdade. Preços são aproximados e o ESTOQUE É INVENTADO (só para testar as telas).
   - Fotos: arquivos soltos na pasta img/, com nome fixo: <modelo>-<cor>-<número>.jpg
     (ex.: img/nike-air-force-1-07-branco-1.jpg). São 2 fotos por cor: -1 (principal e miniatura) e -2.
     A lista completa de nomes está em img/LISTA-DE-FOTOS.md. Foto que não existe some e a moldura fica com o texto.
   - No Firebase, 'miniatura' e 'fotos' serão base64.
   - 'destaque' é uma marcação feita pelo admin (o card ganha a cor da marca).
   - Cada cor tem as próprias fotos e o próprio estoque por número; o estoque do modelo é a soma das cores. */

const TAM_M = { 38: 1, 39: 3, 40: 3, 41: 2, 42: 4, 43: 2, 44: 1 };
const TAM_F = { 34: 1, 35: 2, 36: 4, 37: 3, 38: 2, 39: 1 };

const HEX = {
  "Preto": "#1B1B1D", "Branco": "#F1EFE9", "Azul": "#2F5DA8", "Azul Marinho": "#1F2A44",
  "Cinza": "#9A9A9A", "Vermelho": "#C0332B", "Preto e Branco": "#1B1B1D"
};

const slug = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const foto = (arquivo, cor, n) => `img/${arquivo}-${slug(cor)}-${n}.jpg`;

/* estoque inventado: varia por cor, zero continua zero */
const derivar = (estoque, k) => Object.fromEntries(Object.entries(estoque).map(([t, q]) => {
  if (q <= 0) return [t, 0];
  const n = Number(t);
  return [t, (n + k) % 4 === 0 ? 0 : Math.max(1, q + ((n + k) % 3 === 0 ? 1 : -1))];
}));

const somar = lista => lista.reduce((total, e) => {
  for (const [n, q] of Object.entries(e)) total[n] = (total[n] || 0) + q;
  return total;
}, {});

/* arquivo = começo do nome das fotos; f = marcações (l lançamento, v mais vendido, s seleção, d destaque) */
const modelo = (id, arquivo, marca, nome, categoria, preco, precoAntigo, f, descricao, cores, esgotado = false) => {
  const base = categoria === "Masculino" ? TAM_M : TAM_F;
  const lista = cores.map((cor, k) => ({
    id: slug(cor), nome: cor, hex: HEX[cor],
    miniatura: foto(arquivo, cor, 1), fotos: [foto(arquivo, cor, 1), foto(arquivo, cor, 2)],
    estoque: esgotado ? Object.fromEntries(Object.keys(base).map(t => [t, 0])) : derivar(base, Number(id) + k)
  }));
  return {
    id, nome, marca, categoria, descricao, preco, precoAntigo,
    lancamento: f.includes("l"), maisVendido: f.includes("v"), selecao: f.includes("s"), destaque: f.includes("d"), publicado: true,
    miniatura: lista[0].miniatura, fotos: lista[0].fotos,
    estoque: somar(lista.map(c => c.estoque)), cores: lista
  };
};

export const MODELOS = [
  /* ---------- Masculino ---------- */
  modelo("1", "nike-air-force-1-07", "Nike", "Air Force 1 '07", "Masculino", 759.99, 799.99, "v",
    "O tênis de basquete de 1982 que virou clássico de rua. Cabedal em couro, amortecimento Nike Air e solado de borracha.", ["Branco", "Preto"]),
  modelo("2", "nike-court-vision-low", "Nike", "Court Vision Low", "Masculino", 389.99, 549.99, "v",
    "Visual de basquete dos anos 80 em perfil baixo, para o dia a dia.", ["Preto", "Branco"]),
  modelo("3", "nike-air-max-excee", "Nike", "Air Max Excee", "Masculino", 489.99, 799.99, "s",
    "Inspirado no Air Max 90, com entressola marcante e amortecimento Air.", ["Preto", "Azul"]),
  modelo("4", "adidas-samba-og", "Adidas", "Samba OG", "Masculino", 799.99, null, "lvd",
    "Nascido nos campos de futsal, virou ícone casual. Couro, detalhe em camurça na ponta e solado de borracha.", ["Preto", "Branco"]),
  modelo("5", "puma-suede-classic-xxi", "Puma", "Suede Classic XXI", "Masculino", 449.99, 549.99, "s",
    "Camurça e a faixa lateral que a Puma usa desde os anos 60.", ["Preto", "Azul Marinho", "Vermelho"]),
  modelo("6", "new-balance-574", "New Balance", "574", "Masculino", 599.99, null, "ls",
    "Camurça e malha com entressola ENCAP, um dos clássicos da New Balance.", ["Cinza", "Azul Marinho", "Preto"]),
  modelo("7", "vans-old-skool", "Vans", "Old Skool", "Masculino", 399.99, null, "l",
    "Lona e camurça, com a faixa lateral da Vans e solado de borracha waffle.", ["Preto", "Azul Marinho"]),
  modelo("8", "converse-chuck-taylor-all-star", "Converse", "Chuck Taylor All Star", "Masculino", 299.99, null, "v",
    "O All Star de cano baixo em lona, com biqueira de borracha.", ["Preto", "Branco", "Vermelho"]),

  /* ---------- Feminino ---------- */
  modelo("9", "nike-dunk-low", "Nike", "Dunk Low", "Feminino", 799.99, null, "lvd",
    "Do basquete universitário para a rua: couro, perfil baixo e cores em bloco.", ["Preto e Branco", "Cinza"]),
  modelo("10", "nike-revolution-7", "Nike", "Revolution 7", "Feminino", 349.99, 399.99, "s",
    "Tênis de corrida leve, com amortecimento macio para o treino e o dia a dia.", ["Preto", "Branco"]),
  modelo("11", "adidas-gazelle", "Adidas", "Gazelle", "Feminino", 699.99, null, "lv",
    "Camurça, três listras e visual retrô que voltou com tudo.", ["Azul Marinho", "Preto"]),
  modelo("12", "adidas-grand-court-2", "Adidas", "Grand Court 2.0", "Feminino", 349.99, 399.99, "",
    "Estilo de quadra limpo, fácil de combinar e de cuidar.", ["Branco", "Preto"]),
  modelo("13", "puma-carina-2", "Puma", "Carina 2.0", "Feminino", 349.99, null, "",
    "Casual com leve plataforma e a identidade Puma.", ["Branco", "Preto"], true),
  modelo("14", "converse-chuck-taylor-all-star", "Converse", "Chuck Taylor All Star", "Feminino", 299.99, null, "s",
    "O All Star de cano baixo em lona, com biqueira de borracha.", ["Preto", "Branco", "Vermelho"]),
  modelo("15", "vans-old-skool", "Vans", "Old Skool", "Feminino", 399.99, null, "l",
    "Lona e camurça, com a faixa lateral da Vans e solado de borracha waffle.", ["Preto", "Azul Marinho"])
];