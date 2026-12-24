import { brl, codigoOS, formatDateTime, negrito, txt } from "./format";
import { subtotalItem, totalVenda } from "./pdv";
import { nomeDaForma } from "./pagamento";
import { textoDoPin } from "./retirada";
import { avaliacaoRecente } from "./avaliacao";
import { avisoDeFotoNaMensagem } from "./fotos-laudo";
import { totalOS, totalPecas, totalComOpcao } from "./calc";
import {
  nomesDasOpcoes,
  temOpcoes,
  opcaoAtual,
  itensInclusos,
  pecasDaOpcao,
  subtotalPeca,
} from "./orcamento";
import {
  OS_STATUS_META,
  type OrdemServico,
  type Cliente,
  type Config,
  type PecaOS,
  type Venda,
} from "./types";

/**
 * Texto que o cliente recebe no WhatsApp.
 *
 * Duas coisas moldaram este arquivo, as duas vindas do balcão:
 *
 * 1. A versão original mandava "Aparelho:" vazio e "Valor do serviço:
 *    R$ 0,00" quando o orçamento nem existia. Por isso cada bloco só aparece
 *    quando tem conteúdo de verdade.
 *
 * 2. Quando a OS oferecia caminhos diferentes para o mesmo conserto — fonte
 *    de 500W mais SSD, ou só a fonte de 200W — a mensagem listava tudo em
 *    sequência e somava. O cliente lia um orçamento cobrando as duas fontes,
 *    e o texto virava um bloco só, sem onde descansar o olho. Agora cada
 *    orçamento é um bloco, com o TOTAL DO SERVIÇO — que é o número em cima
 *    do qual ele decide, não o preço da peça solta.
 *
 * Sem emoji: em alguns aparelhos elas chegam como "?" e sujam justamente a
 * mensagem que deveria causar boa impressão.
 */

const primeiroNome = (nome: string | undefined): string =>
  txt(nome).trim().split(/\s+/)[0] || "";

const aparelhoDe = (o: OrdemServico): string =>
  [txt(o.tipoAparelho), txt(o.marca), txt(o.modelo), txt(o.cor)]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");

const temDescricao = (p: PecaOS): boolean => !!txt(p.descricao).trim();

/** Uma linha de item: "- Fonte 500W (2x) — R$ 798,00" */
const linhaItem = (p: PecaOS): string => {
  const qtd = Number(p.quantidade) || 1;
  return `- ${txt(p.descricao).trim()}${qtd > 1 ? ` (${qtd}x)` : ""} — ${brl(subtotalPeca(p))}`;
};

/**
 * Cabeçalho de um orçamento alternativo.
 *
 * O nome é livre — a loja pode chamar de "Opção 1" ou de "Completo". Quando
 * já vem numerado, numerar de novo daria "OPÇÃO 1 - OPÇÃO 1".
 */
const tituloOpcao = (nome: string, posicao: number): string =>
  /^op[çc][ãa]o\b/i.test(nome.trim())
    ? negrito(nome)
    : negrito(`Opção ${posicao} - ${txt(nome).trim()}`);

/**
 * O cliente ainda tem uma escolha para fazer nesta etapa?
 *
 * Listar os caminhos alternativos só é informação em "aguardando aprovação":
 * ali a lista É a pergunta. Depois que ele escolheu, a mensagem continuava
 * mandando os dois caminhos, com o total de cada um e "Nossa sugestão" no fim
 * — devolvendo uma decisão já tomada. Numa OS PRONTA isso fica pior: o valor
 * que a pessoa vai pagar no balcão aparece no meio de dois totais que não
 * valem mais, e um recado de uma linha ("está pronto") ocupa a tela inteira
 * do celular.
 */
const escolhendo = (o: OrdemServico): boolean =>
  o.status === "aguardando_aprovacao" && temOpcoes(o);

/** Na retirada o total deixa de ser informação e vira o que se cobra */
const rotuloTotal = (o: OrdemServico): string =>
  o.status === "pronta" ? "Total a pagar" : "Total";

/**
 * Orçamento discriminado: o cliente vê no que o dinheiro dele vai.
 *
 * Volta em blocos separados para o WhatsApp respirar. Cada bloco vira um
 * parágrafo lá na conversa.
 */
export function blocosOrcamento(o: OrdemServico): string[] {
  const blocos: string[] = [];
  const nomes = nomesDasOpcoes(o);
  const decidir = escolhendo(o);
  const comuns = itensInclusos(o).filter(temDescricao);

  // Com mais de um orçamento na mesa, o cabeçalho precisa deixar claro que o
  // que vem antes vale em qualquer caso. Sem isso o cliente acha que soma.
  const linhas: string[] = [
    negrito(decidir ? "Já incluso em qualquer opção" : "Orçamento"),
  ];
  for (const p of comuns) linhas.push(linhaItem(p));

  // Sem escolha em aberto vale uma lista só, na ordem em que se lê uma nota:
  // as peças do caminho que ficou de pé, depois mão de obra e desconto. É
  // exatamente o que vai ser cobrado, e nada além disso.
  const atual = nomes.length > 0 ? opcaoAtual(o) : "";
  if (!decidir && atual) {
    for (const p of pecasDaOpcao(o, atual).filter(temDescricao)) linhas.push(linhaItem(p));
  }

  const mao = Number(o.maoDeObra) || 0;
  if (mao > 0) linhas.push(`- Mão de obra — ${brl(mao)}`);

  const desconto = Number(o.desconto) || 0;
  if (desconto > 0) linhas.push(`- Desconto — menos ${brl(desconto)}`);

  if (!decidir) {
    // O total colado na lista que ele soma, não num parágrafo à parte: solto,
    // o número perdia a ligação com os itens e ganhava um espaço em branco
    // que o WhatsApp cobra em altura de tela.
    const total = totalOS(o);
    if (total > 0) linhas.push(negrito(`${rotuloTotal(o)}: ${brl(total)}`));
    if (linhas.length > 1) blocos.push(linhas.join("\n"));
    return blocos;
  }

  if (linhas.length > 1) blocos.push(linhas.join("\n"));

  const escolhida = opcaoAtual(o);
  nomes.forEach((nome, i) => {
    const itens = pecasDaOpcao(o, nome).filter(temDescricao);
    const partes = [tituloOpcao(nome, i + 1)];
    for (const p of itens) partes.push(linhaItem(p));
    // O total do serviço INTEIRO, não a soma das peças da opção: é sobre este
    // número que o cliente decide, e ele não tem como somar de cabeça a mão
    // de obra e o que é comum às duas.
    partes.push(`Total do serviço: *${brl(totalComOpcao(o, nome))}*`);
    if (nome === escolhida) partes.push("Nossa sugestão.");
    blocos.push(partes.join("\n"));
  });

  return blocos;
}

/**
 * Frase de fechamento de acordo com a etapa em que a OS está.
 *
 * Ela não repete o destaque do topo: com a situação já em caixa alta lá em
 * cima, "Seu aparelho está pronto para retirada" no fim era a terceira vez
 * que a mesma mensagem dizia a mesma coisa. Aqui fica só o que o destaque
 * não cabe dizer — o horário, o prazo, o que fazer em seguida.
 */
const chamada = (o: OrdemServico, temLink: boolean): string => {
  switch (o.status) {
    case "aguardando_aprovacao":
      if (temOpcoes(o)) {
        // Aprovar sem dizer qual opção é o mesmo problema de antes, só que
        // por escrito: alguém teria que adivinhar quais peças comprar.
        const como = "Responda com o número da opção que prefere";
        return temLink
          ? `${como}, ou escolha e aprove direto pelo link acima.`
          : `${como} e já autorizamos o serviço.`;
      }
      return totalOS(o) > 0
        ? temLink
          ? "Para autorizar o serviço, aprove pelo link acima ou responda *SIM* por aqui."
          : "Para autorizar o serviço, responda *SIM* por aqui. Se preferir não fazer, responda *NÃO*."
        : "Assim que fecharmos o orçamento, enviamos os valores para sua aprovação.";
    case "pronta":
      return "Pode retirar dentro do nosso horário de atendimento.";
    case "em_reparo":
      return "Avisamos assim que ficar pronto.";
    case "em_analise":
      return "Em breve enviamos o diagnóstico com os valores.";
    case "entregue":
      return "Obrigado pela confiança! Qualquer coisa sobre este serviço, é só chamar.";
    case "cancelada":
      return "O aparelho está disponível para retirada.";
    default:
      return "Qualquer dúvida, estamos à disposição.";
  }
};

/**
 * Onde, quando e para quem ligar — só quando a pessoa precisa vir buscar.
 *
 * "Pode retirar dentro do nosso horário de atendimento" não diz nada a quem
 * vai atravessar a cidade: não diz a rua, não diz que horas a loja abre e não
 * diz para qual número ligar se chegar e estiver fechado. A loja tem os três
 * cadastrados, e nenhum deles saía justamente na mensagem que existe para
 * trazer o cliente até o balcão.
 *
 * Cada linha só aparece se estiver preenchida — bloco com "Endereço: " vazio
 * é pior do que bloco nenhum.
 */
export function ondeRetirar(o: OrdemServico, config: Config): string {
  if (o.status !== "pronta" && o.status !== "cancelada") return "";
  const linhas = [
    txt(config.enderecoLoja).trim(),
    txt(config.horarioAtendimento).trim(),
    txt(config.telefoneLoja).trim(),
  ].filter(Boolean);
  if (linhas.length === 0) return "";
  return [negrito("Onde retirar"), ...linhas].join("\n");
}

/**
 * Convite para avaliar a loja.
 *
 * Sem emoji: em alguns aparelhos elas chegam como "?" e sujam justamente a
 * mensagem que deveria causar boa impressão.
 */
export function pedidoDeAvaliacao(o: OrdemServico, config: Config, cliente?: Cliente): string {
  const link = txt(config.linkAvaliacao).trim();
  if (!link || o.status !== "entregue") return "";
  // Já pedimos a esta pessoa há pouco: o convite repetido na mensagem de
  // entrega cansa do mesmo jeito que o botão. Ver lib/avaliacao.ts.
  if (avaliacaoRecente(cliente)) return "";
  const loja = txt(config.nomeLoja).trim() || "nossa loja";
  return (
    `Seu feedback é importante para a ${loja}. ` +
    `Poste uma avaliação no nosso perfil.\n${link}`
  );
}

export function mensagemCliente(
  o: OrdemServico,
  cliente: Cliente | undefined,
  config: Config,
  linkRastreio?: string
): string {
  const partes: string[] = [];

  // Cabeçalho: quem está falando e sobre qual serviço, nas duas primeiras
  // linhas. É o que aparece na prévia da notificação do celular.
  partes.push(
    `${negrito((txt(config.nomeLoja).trim() || "Assistência Técnica").toUpperCase())}\n` +
      `Ordem de serviço ${codigoOS(o.numero)}`
  );

  const nome = primeiroNome(cliente?.nome);
  partes.push(nome ? `Olá, ${nome}!` : "Olá!");

  // A situação, e o aparelho logo embaixo sem rótulo: sob um título que diz
  // o estado, "PC Gamer Preto com leds" não precisa de ninguém explicando
  // que aquilo é o aparelho. Um bloco a menos e uma etiqueta a menos.
  const aparelho = aparelhoDe(o);
  partes.push(
    [negrito(OS_STATUS_META[o.status].destaque.toUpperCase()), aparelho]
      .filter(Boolean)
      .join("\n")
  );

  // O que o cliente nos contou — mostra que foi anotado direito.
  //
  // Some depois que o serviço acabou: numa mensagem de "está pronto",
  // devolver ao cliente a frase que ele mesmo falou no balcão é a linha que
  // ele rola sem ler, e que empurra o valor para fora da tela. O que o
  // técnico encontrou fica, porque é ele que explica o preço.
  const servicoFeito = o.status === "pronta" || o.status === "entregue";
  const relatado = txt(o.defeitoRelatado).trim();
  if (relatado && !servicoFeito) partes.push(`${negrito("Problema relatado")}\n${relatado}`);

  // O que o técnico encontrou — é isto que faltava na mensagem antiga
  const constatado = txt(o.defeitoConstatado).trim();
  if (constatado) partes.push(`${negrito("O que encontramos")}\n${constatado}`);

  // A foto do problema vem colada no laudo, que é o que ela comprova. Anunciada
  // aqui e não no fim: sem o aviso o cliente não tem motivo para abrir o link,
  // e a única coisa que explica o preço fica atrás de um clique que ninguém dá.
  const foto = avisoDeFotoNaMensagem(o, !!linkRastreio);
  if (foto) partes.push(foto);

  // Orçamento só nas etapas em que ele existe de fato
  const mostraValores =
    ["aguardando_aprovacao", "aprovada", "em_reparo", "pronta", "entregue"].includes(
      o.status
    ) &&
    (totalOS(o) > 0 || totalPecas(o) > 0 || temOpcoes(o));
  if (mostraValores) partes.push(...blocosOrcamento(o));

  if (o.status === "pronta" && txt(o.observacoes).trim()) {
    partes.push(`${negrito("Observações")}\n${txt(o.observacoes).trim()}`);
  }

  // Onde e quando buscar. Vem antes do link porque é o que a pessoa precisa
  // para sair de casa; o link é para quem quiser conferir depois.
  const retirada = ondeRetirar(o, config);
  if (retirada) partes.push(retirada);

  // O código de retirada só existe para quem recebe esta mensagem.
  if (o.status === "pronta" && o.pinRetirada && config.pinRetirada !== false) partes.push(textoDoPin(o.pinRetirada));

  if (linkRastreio) {
    // Uma linha, sem título gritado. O link já se explica, e o rótulo em
    // caixa alta competia com a situação sem acrescentar nada.
    const rotulo = o.status === "aguardando_aprovacao" ? "Acompanhe e responda" : "Acompanhe";
    partes.push(`${rotulo}: ${linkRastreio}`);
  }

  // Sem endereço cadastrado a frase genérica ainda é o que sobra; com o
  // bloco de retirada na tela, repetir "dentro do horário" é ruído.
  if (!retirada) partes.push(chamada(o, !!linkRastreio));

  // Pedido de avaliação só na entrega. Pedir estrela antes de o serviço
  // terminar é pedir no pior momento, e nota ruim colhida no meio do caminho
  // fica lá para sempre.
  const avaliacao = pedidoDeAvaliacao(o, config, cliente);
  if (avaliacao) partes.push(avaliacao);

  return partes.filter(Boolean).join("\n\n");
}

/**
 * Comprovante da venda de balcão, para quem não quer papel.
 *
 * Diz com todas as letras que não é nota fiscal, igual ao cupom impresso: na
 * tela do celular do cliente ele passaria por uma.
 */
export function mensagemDaVenda(v: Venda, config: Config, cliente?: Pick<Cliente, "nome">): string {
  const nome = primeiroNome(cliente?.nome);
  const itens = (v.itens || []).map((i) => {
    const qtd = i.porPeso ? `${Number(i.quantidade).toFixed(3).replace(".", ",")} kg` : `${i.quantidade} x`;
    return `${qtd} ${txt(i.descricao).trim()} - ${brl(subtotalItem(i))}`;
  });
  const desconto = Math.max(0, Number(v.desconto) || 0);
  const formas = (v.pagamentos || []).length > 1
    ? (v.pagamentos || []).map((p) => `${nomeDaForma(p.forma)} ${brl(Number(p.valor) || 0)}`).join(" + ")
    : nomeDaForma(v.formaPagamento);
  return [
    `${negrito(txt(config.nomeLoja).trim() || "Comprovante")}\nVenda ${v.numero}, ${formatDateTime(v.criadoEm)}`,
    nome ? `Olá, ${nome}! Obrigado pela compra.` : "Obrigado pela compra!",
    itens.join("\n"),
    [desconto > 0 ? `Desconto: ${brl(desconto)}` : "", `Total: ${negrito(brl(totalVenda(v)))}`, `Pagamento: ${formas}`]
      .filter(Boolean)
      .join("\n"),
    "Este comprovante não é nota fiscal. Guarde para troca ou devolução.",
  ].join("\n\n");
}
