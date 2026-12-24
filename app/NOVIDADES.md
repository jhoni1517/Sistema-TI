# Novidades

O sininho do sistema lê este arquivo. Cada novidade é um bloco:

    ## AAAA-MM-DD · Título curto
    Uma frase, em voz de balcão, dizendo o que a loja ganha.
    Rota: /endereco-no-sistema
    Módulo: os            (opcional: só aparece para quem tem o módulo)
    Recurso: casco        (opcional: só aparece para o ramo que tem o campo)

A mais nova vai em cima. Rota errada ou data inválida reprova o
`novidades.test.ts` — novidade que leva para lugar nenhum é pior que
nenhuma.

## 2026-12-24 · Tirar item errado da venda
Lançou um item a mais? Tire só ele, na tela da venda ou no Caixa. O dinheiro, o estoque e o cupom se acertam juntos.
Rota: /caixa

## 2026-12-24 · Letra maior e cores mais fortes
Prazo, telefone e observação cresceram no sistema inteiro, e os verdes e amarelos ficaram mais escuros para ler de longe.
Rota: /

## 2026-12-24 · Menu em cinco áreas
Balcão, Bancada, Estoque, Dinheiro e Loja. No celular ficam embaixo, perto do dedo, e as outras telas de cada área aparecem no alto.
Rota: /

## 2026-12-24 · Resumo do dia ao fechar o caixa
Fechou, aparece quanto entrou, o lucro, se a gaveta bateu e o que ficou fiado. Dá para mandar pelo WhatsApp.
Rota: /caixa

## 2026-12-24 · Ordem de serviço em três passos
Cliente, aparelho e defeito, um de cada vez. A lista mostra a mais urgente em cima, com um botão que diz o que fazer agora.
Rota: /ordens
Módulo: os

## 2026-12-24 · Estoque separado pelo que fazer
Acabou, acabando e parado em listas próprias. Toque na quantidade ou no preço para corrigir ali mesmo, e veja por onde cada peça passou.
Rota: /estoque

## 2026-12-24 · Caixa mais rápido
Os mais vendidos viram botão, o troco fica grande na tela e o Pix mostra o QR com o valor. Cadastre a chave em Configurações.
Rota: /pdv

## 2026-12-24 · Escolha o modelo da sua tela
Em Configurações, Aparência, há cinco visuais novos: Ateliê, Raio-X, Bancada, Cartaz e Talão. Vale só no aparelho em que você escolher.
Rota: /config

## 2026-12-24 · Tela Vender na assistência técnica
Cabo, capa e película agora saem pela tela Vender: baixa o estoque e entra no caixa sozinho. O conserto continua sendo recebido na OS.
Rota: /pdv
Módulo: pdv

## 2026-12-24 · Venda escrita numa frase
Na tela de vender, escreva "2 cabo 1 capa", confira a linha e lance tudo de uma vez. Se o nome servir para dois produtos, o sistema pergunta.
Rota: /pdv
Módulo: pdv

## 2026-12-24 · O Estoque avisa quando vai acabar
Embaixo da quantidade aparece "acaba em 5 dias", pela conta do que saiu no último mês. Dá tempo de comprar antes de faltar.
Rota: /estoque

## 2026-12-24 · Caixa fechado não perde mais dinheiro
Recebeu com o caixa fechado? O sistema pergunta o troco, abre o caixa ali mesmo e o valor entra no fechamento do dia.
Rota: /caixa

## 2026-12-24 · Fiado desconta o sinal
Quem deu sinal e levou o resto no fiado fica devendo só o que falta. E o lucro do mês já desconta o custo das peças.
Rota: /a-receber
Módulo: os

## 2026-10-13 · Lote com validade
Na entrada de mercadoria, a validade de cada lote. O alerta segue o lote que sai primeiro, e o caixa avisa se a venda sai do lote vencido.
Rota: /estoque
Recurso: validade

## 2026-10-12 · Casco retornável
No PDV, diga quantos cascos o cliente trouxe; o que ficar com ele entra na ficha. Em Clientes, o saldo, o histórico e a devolução.
Rota: /clientes
Recurso: casco

## 2026-10-11 · Dicas do período de teste
Durante o teste, o Painel mostra o próximo passo e quantas ligações o link de acompanhamento já poupou. Também por e-mail, se quiser.
Rota: /

## 2026-10-10 · Modo bancada
Para o técnico: celular na bancada, só as OS dele, botões grandes e cronômetro de bancada. O tempo entra no relatório de produtividade.
Rota: /bancada
Módulo: os

## 2026-10-09 · Backup automático todo dia
O sistema guarda sozinho uma cópia criptografada por dia, dos últimos 30 dias. Em Configurações: baixar, fazer agora e restaurar com prévia.
Rota: /config

## 2026-10-08 · Simulador de parcelas
No PDV e na OS: 1x a 12x com as taxas da sua maquininha, sem juros ou repassando, pronto para o WhatsApp. Taxas em Configurações.
Rota: /config

## 2026-10-07 · Aparelho reserva
Empreste um celular da loja durante o conserto, com estado, fotos, caução e termo assinado. Na entrega o sistema lembra de pegar de volta.
Rota: /config
Módulo: os

## 2026-10-06 · Peça encomendada na OS
Anote na OS a peça pedida e a previsão. Quando a nota chega, a peça fica reservada para a OS e o balcão não vende. Painel de peças a caminho.
Rota: /
Módulo: os

## 2026-10-05 · Alerta de margem caindo
Quando a nota chega com custo maior, o sistema mostra o que apertou (produto e serviço da tabela) e ajusta o preço em um toque. Painel em Relatórios.
Rota: /relatorios

## 2026-10-04 · Trocas com fornecedor
Peça que voltou com defeito vira troca com o fornecedor, com nota, data e custo da compra. Mostra o dinheiro parado e avisa antes da garantia dele acabar.
Rota: /trocas
Módulo: os

## 2026-10-03 · Código de retirada
Quando a OS fica pronta, o cliente recebe um código de 4 números. Na entrega, o sistema pede o código: aparelho não sai com a pessoa errada.
Rota: /ordens
Módulo: os

## 2026-10-02 · Fechamento de caixa cego
Quem fecha conta gaveta, cartão e Pix sem ver o esperado; a sobra ou falta aparece depois, com o nome. Relatório do mês por funcionário. Ligue em Configurações.
Rota: /config

## 2026-10-01 · Auditoria: quem fez o quê
Desconto alto, venda devolvida, OS excluída, lançamento apagado, preço e estoque mexidos: tudo registrado com quem fez e o motivo. Só o dono vê.
Rota: /auditoria

## 2026-09-30 · Avaliação e depoimentos
Depois da entrega, o cliente dá nota no link. Nota boa vai para o Google e vira depoimento no site; nota ruim avisa só você no Painel.
Rota: /relatorios
Módulo: os

## 2026-09-29 · Orçamento pelo site
Uma página para o Instagram e o Google: o cliente escolhe o aparelho e vê o preço, agenda a avaliação ou chama no WhatsApp. Ligue em Configurações.
Rota: /orcamentos-site
Módulo: os

## 2026-09-28 · Tabela de serviços
Preço de cada conserto por modelo. Digite "13 tela" e veja o valor na hora. Importa planilha, reajusta com prévia, e a OS sugere o preço.
Rota: /tabela
Módulo: os

## 2026-09-27 · Celular como leitor de código
Toque no ícone de câmera no PDV, no Estoque, na Contagem ou no IMEI da OS: aponte para o código e o campo se preenche, com bipe.
Rota: /estoque

## 2026-09-27 · Técnicos: produtividade e comissão
Em Relatórios: OS por técnico, dias de bancada, retorno na garantia e comissão do mês (sobre lucro, mão de obra, peça ou fixo), com recibo.
Rota: /relatorios
Módulo: os

## 2026-09-26 · Resumo da semana
No Painel, "Resumo da semana": quanto entrou e sobrou, OS paradas, o que está acabando e quem mais comprou. Com Telegram, chega sozinho toda segunda.
Rota: /

## 2026-09-26 · Quanto sobrou pra você
No Painel: o que entrou, menos peças, contas e maquininha. Compara com o mês passado e mostra quanto falta para a sua meta.
Rota: /

## 2026-09-26 · Clientes para chamar de volta
Trocou bateria há um ano, película há seis meses: o cliente aparece no Painel no dia certo, com o recado pronto no WhatsApp.
Rota: /clientes
Módulo: os

## 2026-09-26 · Seminovos: avaliar, comprar e vender com ficha
Em Estoque, "Avaliar usado": checklist, bateria e o preço sugerido. O aparelho entra no estoque com uma ficha por link e QR para o comprador.
Rota: /estoque
Módulo: os

## 2026-09-25 · Orçamento em 3 níveis
Econômica, Recomendada e Premium lado a lado no link do cliente, cada uma com sua garantia. Em Relatórios, veja qual ele mais escolhe.
Rota: /ordens
Módulo: os

## 2026-09-25 · Ficha do aparelho pelo IMEI
Digitou o IMEI na OS nova, o sistema mostra se o aparelho já passou aqui, as peças trocadas e se ainda está na garantia.
Rota: /ordens
Módulo: os

## 2026-09-25 · Termo assinado com o dedo
Na entrada e na retirada, o cliente assina na tela do celular. O termo fica lacrado na OS e sai em PDF.
Rota: /ordens
Módulo: os

## 2026-09-25 · Etiqueta com QR no aparelho
Imprima na bobina e cole na capinha: o cliente escaneia, vê o conserto e, depois de entregue, aciona a garantia.
Rota: /ordens
Módulo: os

## 2026-09-24 · Indique e ganhe
Mande seu link para outro lojista: ele ganha 30 dias a mais de teste e você ganha 1 mês grátis quando ele assinar.
Rota: /assinatura

## 2026-09-24 · Importar do caderno por foto
Tire foto do caderno de clientes ou da lista de produtos e o sistema cadastra tudo, com você conferindo antes.
Rota: /clientes

## 2026-09-23 · Área do cliente
O cliente entra com CPF e senha e acompanha todos os consertos dele, com as garantias que ainda valem.
Rota: /config
Módulo: os

## 2026-09-23 · Link de cadastro para o cliente
Mande pelo WhatsApp e o cliente preenche o próprio cadastro. Cai direto na sua lista.
Rota: /clientes

## 2026-09-22 · Escolha o fundo do sistema
Balcão, Clássico (o roxinho de antes), Grafite, Oficina ou Lavanda, em Configurações, Aparência.
Rota: /config
