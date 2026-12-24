import { normalizar } from "./busca";
import { soData } from "./contas";
import { codigoOS, txt } from "./format";
import { grama } from "./estoque";
import { pecasEfetivas } from "./orcamento";
import type { RegistroAuditoria } from "./auditoria";
import type { MovimentoCaixa, OrdemServico, Produto, Venda } from "./types";

/**
 * O que fazer com cada item da prateleira.
 *
 * "Estoque baixo" juntava três coisas que pedem atitudes opostas: o que
 * acabou (comprar já), o que está acabando (pôr no pedido) e o que não vende
 * há meses (parar de comprar). O parado com saldo baixo entrava na lista de
 * compra, e a loja repunha justamente o encalhe.
 */
export type SituacaoEstoque = "acabou" | "acabando" | "parado" | "ok";

/** Dias de folga: menos que isso, o pedido não chega antes de faltar */
export const DIAS_ACABANDO = 7;

const n = (v?: number | null): number => Number(v) || 0;

export function situacaoDoProduto(
  p: Produto,
  dados: { diasAteAcabar?: number; parado?: boolean } = {}
): SituacaoEstoque {
  if (p.servico) return "ok";
  if (n(p.quantidade) <= 0) return "acabou";
  // Parado vem antes de acabando: saldo baixo do que ninguém leva não é falta.
  if (dados.parado) return "parado";
  if (n(p.quantidade) <= n(p.estoqueMinimo)) return "acabando";
  const d = dados.diasAteAcabar;
  return d !== undefined && Number.isFinite(d) && d <= DIAS_ACABANDO ? "acabando" : "ok";
}

/** O produto do código lido. Só código inteiro: pedaço de código é busca. */
export function produtoDoCodigo(codigo: string, produtos: Produto[]): Produto | undefined {
  const c = normalizar(codigo).trim();
  if (!c) return undefined;
  const achados = produtos.filter((p) => [p.codigoBarras, p.sku].some((x) => normalizar(txt(x)).trim() === c));
  // Dois produtos com o mesmo código: a lista mostra os dois e a pessoa escolhe.
  return achados.length === 1 ? achados[0] : undefined;
}

/** Por que o saldo mudou. Só o erro de cadastro não é mercadoria perdida. */
export const MOTIVOS_DO_ACERTO = [
  { texto: "Contei a prateleira", perda: true },
  { texto: "Quebrou ou estragou", perda: true },
  { texto: "Sumiu da prateleira", perda: true },
  { texto: "Usei na própria loja", perda: true },
  { texto: "Estava cadastrado errado", perda: false },
] as const;

/**
 * Quanto a loja perdeu neste acerto, a preço de custo.
 *
 * A mesma regra da Contagem: o que falta vira perda no resultado. Sem isto,
 * corrigir na linha sumiria com mercadoria sem ninguém pagar por ela, e o
 * lucro do mês sairia maior do que foi.
 */
export function perdaDoAcerto(p: Produto, contado: number, motivo: string): number {
  if (p.servico || MOTIVOS_DO_ACERTO.some((m) => m.texto === motivo && !m.perda)) return 0;
  const falta = n(p.quantidade) - n(contado);
  // Saldo negativo é entrada que faltou lançar, não mercadoria perdida.
  const tinha = Math.max(0, n(p.quantidade));
  return falta > 0 ? Math.round(Math.min(falta, tinha) * n(p.custo) * 100) / 100 : 0;
}

export interface PassoDoProduto {
  chave: string;
  /** AAAA-MM-DD, no dia da loja */
  dia: string;
  /** Data e hora, só para ordenar dentro do dia */
  instante: string;
  texto: string;
  /** Positivo entrou, negativo saiu */
  quantidade: number;
}

/**
 * Por onde o produto passou: entrou, vendeu, voltou, foi na OS, foi corrigido.
 *
 * Responde "por que tem 3 se eu comprei 10?" sem abrir quatro telas. Não
 * guarda nada novo: lê o que cada lançamento já registrou.
 */
export function historicoDoProduto(
  p: Produto,
  dados: { vendas: Venda[]; ordens: OrdemServico[]; movimentos: MovimentoCaixa[]; auditoria?: RegistroAuditoria[] }
): PassoDoProduto[] {
  const nome = normalizar(p.nome).trim();
  const eEste = (i: { produtoId?: string; descricao?: string }) =>
    i.produtoId ? i.produtoId === p.id : normalizar(txt(i.descricao)).trim() === nome;
  const out: PassoDoProduto[] = [];
  const por = (chave: string, instante: string | undefined, texto: string, quantidade: number) => {
    if (quantidade !== 0) out.push({ chave, dia: soData(instante), instante: txt(instante), texto, quantidade: grama(quantidade) });
  };

  for (const v of dados.vendas) {
    const itens = v.itens || [];
    por(`v-${v.id}`, v.criadoEm, `Venda ${v.numero}`, -itens.reduce((s, i) => s + (eEste(i) ? n(i.quantidade) : 0), 0));
    for (const d of v.devolucoes || []) {
      const voltou = itens.reduce((s, i, k) => s + (eEste(i) ? n(d.itens?.[k]) : 0), 0);
      por(`d-${v.id}-${d.id}`, d.data, `Devolução da venda ${v.numero}`, voltou);
    }
  }
  for (const o of dados.ordens) {
    if (o.status !== "entregue") continue;
    const q = pecasEfetivas(o).reduce((s, i) => s + (eEste(i) ? n(i.quantidade) : 0), 0);
    por(`o-${o.id}`, o.entregueEm || o.atualizadoEm || o.criadoEm, codigoOS(o.numero), -q);
  }
  for (const m of dados.movimentos) {
    const q = (m.itensEntrada || []).reduce((s, i) => s + (i.produtoId === p.id ? n(i.quantidade) : 0), 0);
    const nota = m.numeroNota ? `, nota ${m.numeroNota}` : "";
    por(`e-${m.id}`, m.data, `Entrada${m.fornecedor ? ` de ${m.fornecedor}` : ""}${nota}`, q);
  }
  for (const a of dados.auditoria || []) {
    if (a.acao !== "estoque" || normalizar(txt(a.alvo)).trim() !== nome) continue;
    por(`a-${a.id}`, a.criadoEm, `Acerto: ${txt(a.motivo) || "sem motivo"}`, n(Number(a.depois)) - n(Number(a.antes)));
  }
  return out.sort((a, b) => b.instante.localeCompare(a.instante));
}
