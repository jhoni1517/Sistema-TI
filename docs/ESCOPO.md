# Escopo por prioridade

Aberto em 24/12/2026. A ordem é a de execução: uma prioridade só começa com a
anterior no ar. Marque aqui quando terminar.

## 1. Dinheiro certo

- [x] Ler mais de mil lançamentos sem perder nenhum
- [x] Fiado desconta o sinal já pago
- [x] Tentar de novo depois de um erro não lança duas vezes
- [x] Recebimento com o caixa fechado: abre ali mesmo
- [x] Custo das peças do conserto fiado entra no lucro
- [x] Venda depois das 21h conta no dia certo
- [x] Contagem "1.234" e "1.234,50"
- [x] Lançamento de dia passado fora da gaveta de hoje
- [x] Preço de promoção na busca do Caixa
- [x] Dois aparelhos: número e caixa únicos (`supabase-migracao-numero-unico.sql`)
- [x] Estoque somado no banco em entrega, comanda, devolução e venda avulsa
- [x] Venda sem internet: a baixa do estoque também vai para a fila
- [x] Apagar lançamento avisa o que não volta
- [x] Botão "Abrindo..." preso, venda em espera, quantidade quebrada, formas repetidas

Ficou para a prioridade 3, junto do histórico do produto: se a internet cair
exatamente entre o banco gravar a baixa e a resposta chegar, a fila repete
essa baixa.

## 2. Visual novo e caixa novo

- [ ] Cor, letra, botões e linhas (atualizar `DESIGN.md` junto)
- [ ] Menu de 5 itens: Balcão, Bancada, Estoque, Dinheiro, Loja
- [x] Cinco modelos de tela, escolhidos em Configurações
- [x] Caixa: mais vendidos em botão, notas prováveis, QR do Pix, troco grande, contagem por notas
- [ ] Resumo do dia ao fechar

## 3. Estoque

- [x] Busca e leitor no topo, lista logo abaixo
- [x] Três botões (Novo item, Entrada, Contagem) e "Mais"
- [x] Uma linha de resumo no lugar dos quatro cartões
- [x] Separar acabou, acabando e parado
- [x] Corrigir quantidade e preço na própria linha
- [x] Histórico do produto
- [ ] Trava de baixa repetida quando a internet cai no meio (precisa de SQL)

## 4. Ordem de serviço

- [ ] Abrir em 3 passos
- [ ] Um botão principal por situação
- [ ] Lista por urgência

## Parado de propósito

WhatsApp automático (tem custo por mensagem) e NFC-e própria (depende do
contador).
