# Identidade visual — Loja

Toda tela nova segue este documento. Tela antiga passa a seguir quando for
mexida (ordem em `docs/ESCOPO.md`).

## Conceito: placa de loja e etiqueta de preço

Branco de parede, verde de balcão, amarelo de etiqueta. O sistema fica aberto
o dia inteiro ao lado da maquininha: tem que ser lido de longe e em pé.

- **Linha no lugar de caixa.** Bloco começa com um traço forte em cima; item de
  lista termina com um traço fino. Nada flutua, nada fica dentro de cartão.
- **Amarelo é "o dinheiro entra agora"** e "você está aqui": fechar venda,
  receber, entregar, e o lugar aberto no menu. Nada mais é amarelo.
- **Verde é a loja**: o topo, e o botão de criar coisa nova.
- **Vermelho é só erro, falta e apagar.** Saída e fechar caixa são rotina.
- **Carimbo "PRONTO"** — status é fundo cheio com a palavra, não crachá pastel.

A pergunta para qualquer decisão visual: *isso existiria num balcão de verdade?*

## O menu

Cinco lugares: Balcão, Bancada, Estoque, Dinheiro e Loja (`lib/menu.ts`). No
computador ficam no topo; no celular, embaixo, onde o dedão alcança. As telas
de cada lugar aparecem na faixa logo abaixo do topo. Tela nova entra num dos
cinco: sexto lugar não existe. O `menu.test.ts` reprova rota fora do menu.

## Os outros visuais

Em Configurações > Aparência a loja escolhe o visual. A **Loja** é o padrão e
tem cor própria. O **Balcão** (papel quente, o padrão até 24/12/2026) e os
outros quatro continuam lá, com a cor de destaque escolhida pela loja. Cor,
letra (`--fonte*`) e canto (`--raio`) são todos do visual: quem volta ao
Balcão volta inteiro. Por isso nenhuma tela escreve cor, fonte ou raio fixo.

## Proibido

| Não faça | Por quê |
|---|---|
| Degradê de qualquer cor | É a cara de "template de SaaS"; nada na loja tem degradê |
| Indigo (ou violeta) como cor principal | Mesmo motivo. Indigo só sobra em código legado |
| Glassmorphism (`backdrop-blur` + fundo translúcido) | Some no sol do balcão e no celular barato |
| Emoji como ícone | Chega como `?` em aparelho velho. Ícone é `lucide-react` |
| Cartão com borda em volta de cada item | Dez caixas iguais não dizem o que importa. Use linha |
| Ícone colorido em quadradinho ao lado de cada número | Enfeite. O número é o que a pessoa veio ver |
| Copy genérica ("Eleve seu negócio", "Solução completa") | Ninguém fala assim no balcão |

## Cores

Base neutra, verde de marca, amarelo de etiqueta e cores de status. Não existe
outra camada — cor nova é pergunta, não decisão de quem está escrevendo a tela.

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `papel`, `cartao` | `#FFFFFF` | `#0F1715` | Fundo e superfície (são o mesmo na Loja) |
| `concreto` | `#EAF1EF` | `#192521` | Miolo recuado, passar o mouse |
| `linha` | `#C3CFCB` | `#34443F` | Divisória (1px) |
| `tinta` | `#14201D` | `#EDF3F1` | Texto principal e o traço forte |
| `tinta-suave` | `#50605C` | `#A5B5B0` | Texto secundário, borda de campo |
| `sinal` | `#0B5A52` | `#7FC8BB` | Marca, link, foco |
| `sinal-tinta` | branco | `#0F1715` | Texto sobre `sinal` (nunca `text-white`) |
| `etiqueta` | `#F5C800` | igual | Só fundo, nunca texto |
| `etiqueta-tinta` | `#17201E` | igual | Texto sobre `etiqueta` |

### Status da OS — a paleta nasce daqui

Cada status é um **carimbo**: fundo cheio com texto branco. Todos passam AA
(4,5:1) com branco, e também como texto sobre o papel claro — mas não sobre
o fundo escuro, então **status é sempre fundo cheio**, nunca letra colorida.

| Status | Token | Hex | Branco por cima | Por que essa cor |
|---|---|---|---|---|
| Aberta / recebido | `status-aberta` | `#5E574B` | 7,1:1 | Neutro: ainda ninguém olhou |
| Em análise | `status-analise` | `#3E5C76` | 7,0:1 | Azul-ardósia: trabalho de cabeça, sem pressa |
| Aguardando aprovação | `status-aprovacao` | `#8F5F00` | 5,5:1 | Mostarda: a bola está com o **cliente** |
| Aprovada | `status-aprovada` | `#2B6E62` | 6,0:1 | Verde-petróleo: sinal verde, mas ainda não é o fim |
| Em reparo | `status-reparo` | `#1F4FA3` | 7,8:1 | Azul-caneta: mão na massa |
| Aguardando peça | `status-peca` | `#9C3A0A` | 7,0:1 | Ferrugem: parado por fora da loja |
| Pronta | `status-pronta` | `#1B7A36` | 5,4:1 | Verde-carimbo: o "PRONTO" |
| Entregue | `status-entregue` | `#4B5B45` | 7,3:1 | Verde apagado: terminou, sai de cena |
| Cancelada | `status-cancelada` | `#B42318` | 6,6:1 | Vermelho-carimbo |

"Aguardando peça" e "sinal" são parentes de propósito (os dois são
"atenção"), mas não se confundem: a ferrugem é mais escura e sempre vem com
o texto do status.

Nunca status só por cor: o carimbo sempre leva a palavra. Daltônico lê o
texto.

## Tipografia

| Papel | Fonte | Onde |
|---|---|---|
| Texto | **Sofia Sans** | Tudo que não é título, valor ou código |
| Título e valor | **Sofia Sans Semi Condensed** | `h1` a `h3` e `.valor` |
| Código | **IBM Plex Mono** (`font-codigo`) | IMEI, código de barras, chave Pix |

A condensada deixa "R$ 12.345,67" grande sem estourar no celular. O Plex Mono
fica só em código porque o zero cortado não se confunde com O num IMEI.

**Valor sempre com `.valor`**, que já traz algarismo de largura fixa: sem isso
R$ 111,11 fica mais estreito que R$ 888,88 e a coluna dança.

Escala (celular primeiro):

| Uso | Tamanho | Peso |
|---|---|---|
| Carimbo de status | 1.5rem–2rem, maiúsculas, `tracking-wide` | 800 |
| Título de tela | 1.25rem | 700 |
| Texto | 0.9375rem (15px) | 400 |
| Rótulo de campo | 0.75rem, maiúsculas, `tracking-wider` | 600 |
| Valor em destaque | 1.75rem, `.valor` | 700 |

## Forma

- **Raio**: 2px em tudo, pelas classes de sempre (`rounded`, `rounded-md`...),
  que leem `--raio`. `rounded-full` só em foto e bolinha.
- **Sombra**: só em camada que de fato flutua (modal, menu aberto).
- **Linha tracejada** (`border-dashed`) separa "via do cliente" de "via da
  loja", e o total do resto. É o picote do papel.
- **Carimbo**: `.carimbo` — fundo cheio na cor do status, texto branco,
  contorno duplo na mesma cor (`outline-status-*`), maiúsculas, rotação de
  -2°. Nunca letra na cor do status sobre o papel: no modo escuro ela não
  passa contraste. Só para o estado final que importa (PRONTO, ENTREGUE,
  CANCELADO). Rodar texto em todo lugar vira bagunça.

## Tom de voz: voz de balcão

Escreva como quem atende no balcão fala com o cliente: curto, direto, na
segunda pessoa, sem jargão de sistema. O cliente não "visualiza o status da
ordem"; ele quer saber se tá pronto.

Regras:
1. **Diga o que a pessoa faz agora.** "Pode buscar" em vez de "Disponível
   para retirada".
2. **Verbo antes de substantivo.** "Aprovar orçamento", não "Aprovação".
3. **Sem "por favor" em botão.** Botão é ordem curta.
4. **Erro diz o que houve e a saída** (regra antiga, `CLAUDE.md`).
5. **Nada de "Olá! Seja bem-vindo(a)"**, "solução", "experiência",
   "eleve", "potencialize".
6. **Informal, não errado.** "Tá pronto" na tela do cliente sim; "tá" em
   documento impresso que vai para o Procon, não.
7. **Sem emoji em mensagem que sai do sistema** (regra antiga).

### 15 textos atuais e a versão de balcão

| # | Onde | Hoje | Voz de balcão |
|---|---|---|---|
| 1 | Rastreio, título | Acompanhe seu aparelho | Seu aparelho na bancada |
| 2 | Rastreio, subtítulo | Consulte pelo código da ordem de serviço | Tudo o que rolou com ele, sem precisar ligar |
| 3 | Rastreio, status pronta | Pronta para retirada | Tá pronto, pode buscar |
| 4 | Rastreio, texto pronta | Pode vir buscar dentro do nosso horário de atendimento. | Pode vir buscar no nosso horário. |
| 5 | Rastreio, aguardando aprovação | Podemos executar o serviço? | Pode fazer o conserto? |
| 6 | Rastreio, botões | Aprovar / Não quero | Pode fazer / Não, obrigado |
| 7 | Rastreio, confirmação | Confirma que NÃO deseja realizar o serviço? | Certeza que não quer o conserto? O aparelho fica esperando você buscar. |
| 8 | Rastreio, erro | Não foi possível consultar agora. Tente novamente em instantes. | Não deu para abrir agora. Tenta de novo daqui a pouco. |
| 9 | Rastreio, sem OS | Não encontramos esta ordem de serviço. | Não achamos essa OS. Pede o link de novo pra loja. |
| 10 | Rastreio, rodapé | Esta página mostra apenas o andamento do seu serviço | Este link é só seu. A página não mostra senha nem dado pessoal. |
| 11 | Status em reparo (cliente) | Estamos trabalhando no seu aparelho. | Tá na bancada, com o técnico. |
| 12 | Status aguardando peça (cliente) | Aguardando a chegada de uma peça para continuar. | Esperando a peça chegar. A gente avisa quando ela chegar. |
| 13 | OS, lista vazia | Nenhuma ordem de serviço / Clique em 'Nova OS' para começar. | Bancada vazia. Chegou aparelho? Toque em Nova OS. |
| 14 | Painel, card | Prontas p/ entrega | Pronto, esperando o dono |
| 15 | PDV, venda fechada | Venda registrada. | Venda feita. Próximo! |

Os de número 11 e 12 moram em `OS_STATUS_META` (`lib/types.ts`) e saem
também no WhatsApp: trocar lá muda os dois lugares de uma vez, que é o
certo.

## Tokens no código

- Variáveis CSS em `app/src/index.css` (`:root` e `:root.dark`), no formato
  `R G B` para o Tailwind aplicar opacidade (`bg-sinal/10`).
- Nomes no `app/tailwind.config.js` em `theme.extend`: `papel`, `cartao`,
  `concreto`, `linha`, `tinta`, `tinta-suave`, `sinal`, `sinal-tinta`,
  `etiqueta`, `etiqueta-tinta`, `menu-*`, `status-*`, `font-codigo`.
- Classes prontas: `.valor` (condensada + tabular) e `.carimbo`.

Use só os tokens. `bg-slate-100`, `text-indigo-600` e hex solto em tela nova
é descuido.

**A ponte.** As telas antigas foram escritas com `bg-white` e os cinzas
`slate`. Dentro de `.ponte` (a moldura do sistema, em `Layout.tsx`), o
`index.css` faz esses neutros apontarem para os tokens — branco vira
`cartao`, `slate-50` vira `papel`, letra cinza vira `tinta`/`tinta-suave` —
e `.card`, `.btn-*`, `.input` e `.label` já seguem o visual. A janela (`Modal`)
abre fora da moldura e leva a sua própria `.ponte`. A tela de entrada é verde
de propósito e fica fora da ponte.
