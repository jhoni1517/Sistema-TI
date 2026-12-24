import { resumoCaixa } from "./caixa";
import { txt } from "./format";
import type { MovimentoCaixa } from "./types";

/**
 * O que o mostrador do modelo desenha: total que entrou, por onde entrou e
 * em que hora. A conta por forma é a MESMA do fechamento (`resumoCaixa`):
 * um relógio bonito dizendo um valor e o caixa dizendo outro seria pior do
 * que não ter relógio.
 */
export interface Mostrado {
  total: number;
  /** Sempre as três primeiras; "Outros" só quando existe */
  formas: Array<{ nome: string; valor: number }>;
  /** 24 posições, no horário da loja */
  porHora: number[];
}

const arredonda = (v: number): number => Math.round(v * 100) / 100;

export function mostrado(movs: MovimentoCaixa[]): Mostrado {
  const r = resumoCaixa(null, movs);
  const f = (k: string) => r.porForma[k] || 0;
  const dinheiro = f("dinheiro");
  const cartao = f("debito") + f("credito") + f("vale_refeicao") + f("vale_alimentacao");
  const pix = f("pix");
  const outros = arredonda(r.entradas - dinheiro - cartao - pix);

  const porHora = Array<number>(24).fill(0);
  for (const m of movs) {
    if (m.tipo !== "entrada") continue;
    const d = new Date(txt(m.data));
    // Lançamento só com a data não tem hora: contar como meia-noite
    // desenharia movimento de madrugada numa loja fechada.
    if (Number.isNaN(d.getTime()) || txt(m.data).length <= 10) continue;
    porHora[d.getHours()] = arredonda(porHora[d.getHours()] + (Number(m.valor) || 0));
  }

  return {
    total: arredonda(r.entradas),
    formas: [
      { nome: "Dinheiro", valor: arredonda(dinheiro) },
      { nome: "Cartão", valor: arredonda(cartao) },
      { nome: "Pix", valor: arredonda(pix) },
      ...(outros > 0 ? [{ nome: "Outros", valor: outros }] : []),
    ],
    porHora,
  };
}

/** "1.234,56": o valor sem o R$, para as peças que desenham o cifrão à parte */
export const semCifrao = (v: number): string =>
  (v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
