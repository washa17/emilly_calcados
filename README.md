# Emilly Calçados

Site estático (HTML, CSS e JavaScript puros). Uma página por tela.

## Como rodar
Os scripts usam módulos (`type="module"`), então o site precisa ser aberto por um servidor
(Live Server, `python -m http.server`, Netlify, Vercel...). Abrir o arquivo direto no navegador não funciona.

## Pastas
- `index.html`            tela inicial
- `entrar.html`, `cadastro.html`, `recuperar-senha.html`   telas de conta
- `conta.html`            tela de logado (depois do cadastro ou do login): saudação, resumo (Pontos, No carrinho, Pedidos), régua "Seu número", pedidos, dados e sair
- `carrinho.html`         Carrinho (junta o que antes eram favoritos e carrinho): itens, número, quantidade, seleção e total
- `pagamento.html`        Finalizar compra em passos: itens (conferir cor, número e quantidade), como receber, endereço ou data de retirada, revisão com cupom e pedido feito
- `passos.html`           Passos: pontos, trilha de 5 pegadas, extrato e cupons (`passos.html?demo=1` roda a demonstração)
- `privacidade.html`      política de privacidade / LGPD (os botões de pedido abrem o WhatsApp da loja)
- `trocas.html`          trocas e devoluções (prazos, condições, passo a passo e botões do WhatsApp; os prazos vêm de `TROCA` em `js/config.js`)
- `produto.html`          página do produto (`produto.html?id=1`)
- `loja.html`             coleção com busca, faixa de atalhos e folha de filtros
  (não existe mais `favoritos.html`: favoritos e carrinho viraram uma coisa só, o Carrinho)
- `css/`
  - `tokens.css`          cores, fontes, espaços, formas e movimentos (mude o visual do site aqui)
  - `base.css`            reset, tipografia, foco, seleção
  - `layout.css`          cabeçalho, menu, rodapé, barra inferior
  - `components.css`      botão, card, foto, aviso, carregando
  - `home.css`            só a tela inicial
  - `auth.css`            telas de conta
  - `produto.css`         página do produto
  - `privacidade.css`     só a tela da LGPD
  - `trocas.css`          só o que a tela de trocas tem a mais (usa `privacidade.css` de base)
  - `conta.css`           só a tela da conta
  - `conta-pedidos.css`   só a lista de pedidos da conta
  - `carrinho.css`        só o Carrinho
  - `pagamento.css`       só o pagamento (passos, opções, calendário, cupom, pedido feito)
  - `passos.css`          só a tela Passos (saldo, trilha, abas, extrato, cupons em forma de bilhete)
  - `loja.css`            só a loja (busca, faixa, grade, folha de filtros)
- `js/`
  - `config.js`           Firebase, WhatsApp, dados da loja (endereço e horários) e todas as regras de pontos, cupons e prazos
  - `api.js`              ÚNICO acesso aos dados (hoje com `mock.js`; depois, Firestore)
  - `movimento.js`        ferramentas de animação (GSAP, ScrollTrigger, Lenis)
  - `header.js`, `rodape.js`, `tabbar.js`, `card.js`, `toast.js`, `foto.js`, `simbolos.js`   peças usadas em várias telas
  - `carrinho.js`, `pedidos.js`, `pontos.js`, `cupons.js`, `retirada.js`   dados e regras da compra (veja "Compra e Passos")
  - `estado.js`, `rotas.js`, `format.js`, `dom.js`         regras gerais
  - `carrinho-tela.js`, `pagamento.js`, `passos.js`   uma por tela nova
  - `home.js`             só a tela inicial
  - `entrar.js`, `cadastro.js`, `recuperar.js`   uma por tela de conta
  - `privacidade.js`      só a tela da LGPD (sumário que acompanha a rolagem e botões de pedido)
  - `conta.js`            só a tela da conta
  - `loja.js`             só a loja (filtros, busca, folha, endereço da página)
  - `produto.js`, `galeria.js`, `whatsapp.js`   página do produto, galeria de fotos e mensagens do WhatsApp (pedido, extensão de prazo e conversa sobre um pedido)
  - `autenticacao.js`     ÚNICO acesso ao login (hoje simulado; depois, Firebase Authentication)
  - `endereco.js`         CEP (máscara e busca que preenche o endereço), regras e texto dos endereços
  - `formulario.js`       validação, máscara, medidor de senha e entrada animada das telas de conta
  - `gsap.min.js`, `ScrollTrigger.min.js`, `lenis.min.js`   bibliotecas de animação (cópias locais)
- `fonts/`                Dela Gothic One e DM Sans (locais, sem depender do Google)
- `img/`                  logo, monograma, ícones e as fotos dos produtos (nomes em `img/LISTA-DE-FOTOS.md`)

## Loja (filtros)
Os filtros ficam no endereço da página, então dá para compartilhar e o botão voltar funciona:
`loja.html?cat=Feminino&novo=1&tam=38&marca=Nike&preco=ate600&q=air%20force&ordem=menor`
- Faixa rápida: Masculino, Feminino, Lançamentos, Ofertas. Botão "Filtrar" abre a folha com todos os filtros.
  A faixa mora dentro do cabeçalho (segunda linha). Ao rolar para cima o cabeçalho se expande e a faixa desce dele; ao rolar para baixo ele volta ao tamanho normal.
  Para a faixa só aparecer ao rolar para cima (e ficar escondida no topo da página), mude `MOSTRAR_NO_TOPO` para `false` em `js/loja.js`.
  Outras telas podem usar o mesmo recurso: `montarCabecalho({ extra: elemento })` e ligar/desligar a classe `nav--filtros-aberta` no `.nav`.
- As faixas de preço estão em `FAIXAS`, no começo de `js/loja.js` (mude os valores ali e os botões em `loja.html`).
- Marcas e numerações da folha vêm de `opcoesDeFiltro()` em `js/api.js`; nada fica escrito à mão.
- Links do menu e da barra inferior para a própria loja só trocam os filtros, sem recarregar.

## Conta (depois do login)
- `autenticacao.js` guarda a sessão neste aparelho (`emilly-sessao`). Sem sessão, `conta.html` volta para `entrar.html`; com sessão, `entrar.html` abre a conta. O cabeçalho mostra "Conta" e a aba Perfil aponta para `conta.html`.
- O número do pé fica em `emilly-numero`. Na régua, mexer só filtra os modelos; o botão "Guardar" é que grava.
- Entrar/sair usam a cortina amarela `cobrirTela()` (em `movimento.js`).
- Resumo do topo: Pontos (saldo), No carrinho e Pedidos. Os três acompanham mudanças feitas em outras telas e abas. O número de Pedidos conta só os que valem (em andamento e concluídos); cancelados e vencidos ficam de fora (`contarPedidos()`, `contarPorGrupo()` e `grupoDoPedido()` em `pedidos.js`).
- Pedidos: três grupos dentro da aba, cada um com seu número: Em andamento (aguardando, reservado, pago e enviado; quem precisa de ação, como pagar o Pix, vem primeiro), Concluídos (entregue e retirado) e Cancelados (cancelado e vencido). O endereço acompanha: `conta.html#pedidos` abre em andamento, `#concluidos` e `#cancelados` abrem direto no grupo. O cartão de cancelado mostra o motivo, o cupom que voltou, os pontos devolvidos (`pontosDevolvidos`, gravado em `mudarStatus`) e o botão "Comprar de novo", que põe no carrinho os pares que ainda têm estoque e avisa o que acabou. Um pedido que vence ou é cancelado com a conta aberta muda de grupo sozinho. Cada cartão mostra código, status, itens, como recebe (endereço, ou data e horário da retirada), prazo do Pix, código de rastreio, cupom, pontos e o caminho do pedido. O botão abre o WhatsApp da loja já falando daquele pedido. Sem pedidos, mostra o convite e o caminho que um pedido faz. A lista se atualiza sozinha quando o status muda.

## Endereços
- Cadastro (`entrar.html`): o CEP é opcional. Ao digitar os 8 números, o site busca o endereço (ViaCEP, com BrasilAPI de reserva) e abre os campos já preenchidos; a pessoa só confere e informa o número. Sem CEP, a conta é criada sem endereço.
- Minha conta (`conta.html`, seção "Seus endereços"): adicionar, editar e remover, quantos quiser; cada um tem um nome (Casa, Trabalho...). Remover mostra "Desfazer". Lá o CEP é obrigatório.
- Os endereços ficam em `enderecos` dentro do perfil (`autenticacao.js`); com o Firebase, só o corpo dessas funções muda.

## WhatsApp da loja
Troque `whatsappLoja` em `js/config.js` pelo número real (DDI + DDD + número, só dígitos).
A mensagem completa do pedido (itens, números, quantidades, cupom, desconto, total, dados da pessoa, endereço ou retirada e código) é montada por `mensagemCompra()` em `js/whatsapp.js` e abre quando a pessoa confirma o pedido no pagamento.

## Compra e Passos
Com as chaves do Firebase em `js/config.js`, login, pedidos, modelos, cupons e equipe ficam no Firebase (Authentication e Firestore) e as fotos no Cloudinary (`js/imagens.js`). Sem as chaves, o site roda em demonstração, guardando os dados no aparelho.

### O que está pronto
- Carrinho (`carrinho.html`): funciona sem conta. Item = `{ id, tamanho (ou null), quantidade, selecionado }`. O coração/pegada dos cards põe o modelo sem número; o botão "Adicionar ao carrinho" da página do produto põe com o número. "Comprar agora" leva só aquele par ao pagamento. Item sem número mostra "Escolha o número"; item sem estoque fica apagado e não pode ser marcado. O total soma só os itens marcados e o botão "Comprar (n)" só liga quando todos os marcados têm número.
- Entrar e voltar: quem toca em Comprar sem conta vai para `entrar.html?voltar=carrinho.html` e volta para lá depois de entrar (`urlDeEntrada()` e `destinoDoLogin()` em `rotas.js`; só aceitam páginas do próprio site).
- Pagamento (`pagamento.html`), em passos: 1) itens (cada linha mostra foto da cor, cor, número e quantidade, que dá para trocar ali mesmo; avisos de estoque, pontos do pedido e aviso de reserva; "Tirar" só tira do pedido, o item continua no carrinho; o Continuar fica travado enquanto faltar cor ou número ou o par esgotar); 2) Pix pelo WhatsApp (receber em casa) ou reservar e retirar na loja; 3) endereço (os da conta, ou adicionar outro ali mesmo) ou data de retirada; 4) revisão com cupom. Ao confirmar: grava o pedido, tira do carrinho só o que foi comprado e abre o WhatsApp da loja. A tela final tem "Abrir o WhatsApp de novo".
- Retirada na loja (`retirada.js`): só os próximos `RESERVA_MAX_DIAS` dias (contando hoje) ficam livres; dias em que a loja fecha ficam bloqueados; hoje só vale antes do horário de fechar. Depois do último dia, tudo fica bloqueado com o aviso do sinal e um botão que abre o WhatsApp da loja pedindo mais prazo (o valor do sinal é combinado na conversa).
- Pedidos (`pedidos.js`): `{ codigo, tipo: "entrega"|"retirada", itens, subtotal, cupom, desconto, total, endereco | dataRetirada, status, criadoEm, expiraEm, clienteId, cliente, rastreio }`, com código curto (EC-1042, EC-1043...).
  - Status da entrega: aguardando pagamento (`PIX_PRAZO_HORAS`), pago, enviado (com rastreio), entregue, cancelado, expirado.
  - Status da retirada: reservado (até o fim do dia escolhido), retirado, cancelado, expirado.
  - `mudarStatus()` respeita o caminho permitido, credita ou devolve pontos e libera o cupom; pedidos vencidos viram "expirado" sozinhos.
- Passos (`passos.html`, `pontos.js`, `cupons.js`): cada PAR comprado rende `PONTOS_POR_PAR`; a cada `PONTOS_PARA_CUPOM` nasce um cupom de `CUPOM_PERCENTUAL`% (uso único, `CUPOM_VALIDADE_DIAS` dias) e esses pontos saem do saldo (120 vira 1 cupom + 20 de saldo). Os pontos só entram quando o pedido fica pago (entrega) ou retirado (retirada); se um pedido pago for cancelado, os pontos voltam. Cupom = `{ codigo, tipo: "percentual"|"valor", valor, validade, usoMax, minimo, clienteId (ou null), ativo, origem: "pontos"|"loja" }`. O desconto é só sobre os produtos (nunca sobre o frete) e vale também para itens em oferta; um cupom por pedido.
- Modo demonstração: `passos.html?demo=1` soma 20 pontos para ver a trilha encher e o cupom nascer. Os cupons de exemplo da loja (marcados "Demonstração") somem com `MOSTRAR_CUPONS_DE_EXEMPLO = false` em `config.js`.

### Painel da loja
- `painel-inicio.html`     "Precisa de você" (pedidos e pouco estoque) e vitrines
- `painel-catalogo.html`   modelos, cores, fotos e estoque
- `painel-cupons.html`     cupons e regras de pontos
- `painel-pedidos.html`    pedidos, retiradas e calendário
- `painel.html`            resumo de vendas, clientes, equipe e histórico

As permissões são conferidas pelas regras do Firestore (`firestore.rules`, publicadas no Firebase Console). Os horários padrão existem em `js/config.js` e também nas regras: mudou em um, mude no outro.

### Estoque
Confirmar um pedido reserva o par; marcar como pago ou retirado dá baixa; cancelar devolve.

### Onde mudar as regras
Tudo em `js/config.js`: `LOJA` (endereço e horários — hoje são de EXEMPLO, troque pelos reais), `RESERVA_MAX_DIAS`, `PIX_PRAZO_HORAS`, `SINAL_AVISO`, `CODIGO_PEDIDO`, `CARRINHO_MAX_QTD`, `PONTOS_POR_PAR`, `PONTOS_PARA_CUPOM`, `CUPOM_PERCENTUAL`, `CUPOM_VALIDADE_DIAS` e `MOSTRAR_CUPONS_DE_EXEMPLO`. Trocas: `TROCA` (7 dias de arrependimento e 30 de defeito vêm do Código de Defesa do Consumidor; `numeracaoDias` e `reembolsoDiasUteis` são de EXEMPLO, confirme com a loja).

### O que fica guardado no aparelho
`emilly-carrinho`, `emilly-compra-agora`, `emilly-pedidos`, `emilly-pedidos-seq` (contador do código), `emilly-pontos`, `emilly-cupons`, `emilly-cupons-usos`, `emilly-sessao`, `emilly-numero`. O último pedido feito fica em `sessionStorage` (`emilly-ultimo-pedido`), só para a tela "pedido feito" sobreviver a um recarregamento. A política de privacidade (`privacidade.html`) cita isso; quando a compra for para o Firebase, revise esse texto.

### Palavras da interface
O nome é "Carrinho". As palavras "favoritos", "salvos", "sacola" e "reservas" não aparecem na interface.

## Ao terminar uma tela nova
Acrescente o nome do arquivo em `PRONTAS`, em `js/rotas.js`.

## Toque nos botões
O retângulo azul do celular foi removido (`-webkit-tap-highlight-color`, em `css/base.css`). No lugar, cada peça tem o próprio retorno ao toque (`:active`): afunda, muda para o amarelo/tinta da marca e volta com mola ao soltar.
As medidas ficam em `css/tokens.css` (`--toque-escala`, `--toque-in`, `--toque-amarelo`, `--toque-tinta`, `--toque-leve`). Os efeitos de `:hover` valem só com mouse (`@media (hover:hover)`), para não "grudarem" depois do toque.
O anel azul de foco continua, mas só aparece para quem navega pelo teclado.

## Acessibilidade e movimento
Com "reduzir movimento" ligado no aparelho, ou se as bibliotecas não carregarem, o site mostra tudo
parado, sem esconder nada.