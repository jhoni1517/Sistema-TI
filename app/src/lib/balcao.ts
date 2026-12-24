import type { Produto, Venda } from "./types";
import { dayKey } from "./format";
import { hojeISO } from "./contas";
import { somarDiasISO } from "./orcamento-online";

/**
 * O que deixa a venda rápida: os produtos que mais saem e as notas que o
 * cliente provavelmente vai entregar.
 */

/**
 * Os que mais saem, para virar botão.
 *
 * Conta em quantas VENDAS o produto apareceu, não quantas unidades: uma
 * venda de 40 parafusos não faz do parafuso o item que mais se procura.
 * Ninguém precisa montar a lista de favoritos nem lembrar de atualizar.
 */
export function maisVendidos(
  vendas: Venda[],
  produtos: Produto[],
  hoje = hojeISO(),
  dias = 60,
  limite = 8
): Produto[] {
  const desde = somarDiasISO(hoje, -dias);
  const vezes = new Map<string, number>();
  for (const v of vendas) {
    if (dayKey(v.criadoEm) < desde) continue;
    for (const id of new Set((v.itens || []).map((i) => i.produtoId))) {
      if (id) vezes.set(id, (vezes.get(id) || 0) + 1);
    }
  }
  return produtos
    .filter((p) => vezes.has(p.id))
    .sort((a, b) => vezes.get(b.id)! - vezes.get(a.id)! || a.nome.localeCompare(b.nome))
    .slice(0, limite);
}

/** As notas em circulação, da maior para a menor */
export const NOTAS = [200, 100, 50, 20, 10, 5, 2] as const;

/**
 * O que o cliente pode ter entregado para pagar este total em papel.
 *
 * R$ 29,00 → 30, 40, 50, 100. Só o que fecha a conta com notas iguais, que é
 * o caso de quase toda venda; o resto se digita.
 */
export function entregasProvaveis(total: number, quantas = 4): number[] {
  if (!(total > 0)) return [];
  const valores = [5, 10, 20, 50, 100, 200]
    .map((n) => Math.ceil(Math.round(total * 100) / 100 / n) * n)
    .filter((v) => v > total);
  return [...new Set(valores)].sort((a, b) => a - b).slice(0, quantas);
}

/** Soma da contagem da gaveta: quantas de cada nota, mais as moedas em reais */
export function somarGaveta(quantas: Partial<Record<number, number>>, moedas = 0): number {
  const notas = NOTAS.reduce((s, n) => s + n * Math.max(0, Math.trunc(Number(quantas[n]) || 0)), 0);
  return Math.round((notas + Math.max(0, Number(moedas) || 0)) * 100) / 100;
}
