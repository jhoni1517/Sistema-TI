/**
 * O mesmo recebimento, tentado duas vezes, é UM lançamento.
 *
 * Toda gravação de dinheiro acontece em etapas: primeiro o caixa, depois a
 * dívida, a venda ou o estoque. Se a segunda falha, a pessoa lê o erro e
 * aperta de novo — e cada tentativa sorteava um id novo. O dinheiro da
 * primeira já estava no caixa, e a segunda lançava outra vez.
 *
 * Com o id saindo do próprio recebimento, tentar de novo grava POR CIMA da
 * mesma linha. Vale inclusive depois de recarregar a página.
 */

const CHAVE_APARELHO = "sistema-ti:aparelho";
let naMemoria = "";

/** Uma marca curta deste navegador. Sobrevive a recarregar a página. */
export function esteAparelho(): string {
  try {
    const guardada = localStorage.getItem(CHAVE_APARELHO);
    if (guardada) return guardada;
    naMemoria = naMemoria || Math.random().toString(36).slice(2, 8);
    localStorage.setItem(CHAVE_APARELHO, naMemoria);
  } catch {
    // Sem armazenamento a marca vale só até recarregar, e já basta para a
    // nova tentativa, que é logo em seguida.
    naMemoria = naMemoria || Math.random().toString(36).slice(2, 8);
  }
  return naMemoria;
}

/**
 * Id do lançamento de uma parcela de fiado, conta ou renda.
 *
 * `jaFeitos` é quantos pagamentos a dívida já tem gravados: enquanto a baixa
 * não entra, ele não muda, e é isso que faz a nova tentativa cair no mesmo
 * id. O valor entra para que uma segunda parcela de outro valor não apague a
 * primeira.
 *
 * O aparelho também entra: dois balcões com a lista atrasada recebem R$ 50
 * cada um da mesma dívida, e são duas notas na gaveta. Com o id igual, a
 * segunda gravava por cima e R$ 50 sumiam do caixa.
 */
export const idDoPagamento = (dividaId: string, jaFeitos: number, valor: number): string =>
  `pg-${dividaId}-${jaFeitos}-${Math.round((Number(valor) || 0) * 100)}-${esteAparelho()}`;

/** Id do lançamento de uma devolução, um por forma de pagamento */
export const idDaDevolucao = (vendaId: string, jaFeitas: number, forma: number): string =>
  `${vendaId}-dev-${jaFeitas}-${forma}-${esteAparelho()}`;

/** Id do lançamento de uma venda, um por forma de pagamento */
export const idDoMovimentoDaVenda = (vendaId: string, forma: number): string =>
  `${vendaId}-mov-${forma}`;

/**
 * Lançamentos desta venda que sobraram de uma tentativa anterior.
 *
 * A primeira tentativa dividiu em cartão e dinheiro e falhou; na segunda a
 * pessoa pôs tudo no cartão. O pedaço em dinheiro ficaria no caixa sozinho.
 */
export const sobrasDaTentativa = <T extends { id: string }>(
  movimentos: T[],
  vendaId: string,
  formas: number
): T[] => {
  const valem = new Set(Array.from({ length: formas }, (_, i) => idDoMovimentoDaVenda(vendaId, i)));
  return movimentos.filter((m) => m.id.startsWith(`${vendaId}-mov-`) && !valem.has(m.id));
};
