import { conferencia, movimentosDaSessao, resumoCaixa } from "./caixa";
import { lucroLiquido } from "./calc";
import { brl, formatDate, txt } from "./format";
import { nomeDaForma } from "./pagamento";
import type { Fiado, MovimentoCaixa, OrdemServico, SessaoCaixa, Venda } from "./types";

/**
 * O resumo do dia, para quem fechou o caixa e quer saber como foi.
 *
 * O fechamento respondia "a gaveta bateu?" e parava aí. Quanto vendeu, quanto
 * sobrou e quanto saiu fiado estava em três telas diferentes, e ninguém passa
 * em três telas às sete da noite.
 *
 * O período é o da SESSÃO, e não o dia do calendário: é o que a pessoa acabou
 * de contar, e o caixa que fecha depois da meia-noite continua inteiro.
 */
export interface ResumoDoDia {
  entrou: number;
  /** Já sem o custo do que foi vendido e sem as despesas pagas */
  sobrou: number;
  /** Compra de mercadoria não entra: vira custo quando a peça é vendida */
  saiu: number;
  vendas: number;
  osAbertas: number;
  osEntregues: number;
  /** Quanto saiu fiado. Não entrou no caixa, e é bom lembrar disso hoje */
  fiado: number;
  maisVendidos: { nome: string; quantidade: number }[];
  porForma: { forma: string; valor: number }[];
}

export function resumoDoDia(
  sessao: SessaoCaixa,
  dados: { movimentos: MovimentoCaixa[]; vendas: Venda[]; ordens: OrdemServico[]; fiados: Fiado[] }
): ResumoDoDia {
  const movs = movimentosDaSessao(sessao, dados.movimentos);
  const r = resumoCaixa(sessao, movs);
  const de = Date.parse(sessao.abertoEm);
  const ate = sessao.fechadoEm ? Date.parse(sessao.fechadoEm) : Infinity;
  const noPeriodo = (iso?: string) => {
    const t = Date.parse(txt(iso));
    return t >= de && t <= ate;
  };

  const vendas = dados.vendas.filter((v) => v.sessaoId === sessao.id);
  const saidas = new Map<string, { nome: string; quantidade: number }>();
  for (const v of vendas)
    (v.itens || []).forEach((item, i) => {
      if (!item.produtoId) return; // taxa de serviço e item avulso não são mercadoria
      const voltou = (v.devolucoes || []).reduce((s, d) => s + (Number(d.itens?.[i]) || 0), 0);
      const atual = saidas.get(item.produtoId) || { nome: item.descricao, quantidade: 0 };
      atual.quantidade += (Number(item.quantidade) || 0) - voltou;
      saidas.set(item.produtoId, atual);
    });

  return {
    entrou: r.entradas,
    sobrou: Math.round(lucroLiquido(movs) * 100) / 100 + 0,
    saiu: r.saidas,
    vendas: vendas.length,
    osAbertas: dados.ordens.filter((o) => noPeriodo(o.criadoEm)).length,
    osEntregues: dados.ordens.filter((o) => o.status === "entregue" && noPeriodo(o.entregueEm)).length,
    fiado: dados.fiados.filter((f) => noPeriodo(f.criadoEm)).reduce((s, f) => s + (Number(f.valor) || 0), 0),
    maisVendidos: [...saidas.values()]
      .filter((x) => x.quantidade > 0)
      .sort((a, b) => b.quantidade - a.quantidade || a.nome.localeCompare(b.nome))
      .slice(0, 3)
      .map((x) => ({ ...x, quantidade: Math.round(x.quantidade * 1000) / 1000 })),
    porForma: Object.entries(r.porForma)
      .filter(([, valor]) => valor > 0)
      .map(([forma, valor]) => ({ forma, valor }))
      .sort((a, b) => b.valor - a.valor),
  };
}

/** A gaveta em uma frase */
export function fraseDaGaveta(sessao: SessaoCaixa, movimentos: MovimentoCaixa[]): string {
  const r = resumoCaixa(sessao, movimentosDaSessao(sessao, movimentos));
  const c = conferencia(r);
  if (c === "nao_conferido") return "A gaveta não foi contada";
  if (c === "certo") return "A gaveta bateu";
  return `${c === "sobra" ? "Sobrou" : "Faltou"} ${brl(Math.abs(r.diferenca || 0))} na gaveta`;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O que aconteceu, em frases curtas. A tela e o WhatsApp usam as mesmas. */
export const linhasDoResumo = (r: ResumoDoDia): string[] =>
  [
    r.vendas > 0 && plural(r.vendas, "venda no balcão", "vendas no balcão"),
    r.osAbertas > 0 && plural(r.osAbertas, "OS aberta", "OS abertas"),
    r.osEntregues > 0 && plural(r.osEntregues, "OS entregue", "OS entregues"),
    r.fiado > 0 && `${brl(r.fiado)} ficou fiado`,
    r.saiu > 0 && `${brl(r.saiu)} saiu do caixa`,
  ].filter((x): x is string => !!x);

/**
 * O recado para o dono, quando não é ele quem fecha.
 *
 * No fechamento cego o "sobrou" fica de fora: quem fecha às cegas é
 * funcionário, e a margem da loja não é assunto dele.
 */
export const textoDoResumo = (loja: string, sessao: SessaoCaixa, r: ResumoDoDia, gaveta: string): string =>
  [
    `*${loja || "Loja"}: caixa de ${formatDate(sessao.abertoEm)}*`,
    `Entrou: ${brl(r.entrou)}`,
    ...(sessao.cego ? [] : [`Lucro do dia: ${brl(r.sobrou)}`]),
    ...r.porForma.map((f) => `- ${nomeDaForma(f.forma)}: ${brl(f.valor)}`),
    ...linhasDoResumo(r),
    gaveta + (sessao.fechadoPor ? ` (fechou: ${sessao.fechadoPor})` : ""),
  ].join("\n");
