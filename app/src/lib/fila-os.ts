import { alertaDeAbandono, diaLocal, prazoDoConserto } from "./prazos";
import { diasAteVencer, hojeISO } from "./contas";
import { pecasACaminho } from "./pedido-peca";
import { pausar } from "./bancada";
import { problemaNaFonte } from "./entrada-os";
import type { OrdemServico, OSStatus } from "./types";

/**
 * A fila da assistência: de quem é a vez, o que está atrasado e qual é o
 * próximo passo de cada OS.
 *
 * A lista vinha do número maior para o menor, com nove filtros de situação.
 * O aparelho prometido para ontem ficava lá embaixo, e saber o que fazer com
 * cada um era trabalho de quem lia. Aqui a ordem é a da urgência e cada OS
 * diz uma coisa só.
 */

/* ---------------------------- De quem é a vez ---------------------------- */

export type VezDaOS = "loja" | "cliente" | "peca" | "entregar" | "fim";

export function vezDaOS(o: Pick<OrdemServico, "status">): VezDaOS {
  switch (o.status) {
    case "aguardando_aprovacao":
      return "cliente";
    case "aguardando_peca":
      return "peca";
    case "pronta":
      return "entregar";
    case "entregue":
    case "cancelada":
      return "fim";
    default:
      return "loja";
  }
}

export type FiltroOS = "abertas" | "loja" | "cliente" | "peca" | "entregar" | "sem_pagamento" | "fim";

export const FILTRO_OS_META: Record<FiltroOS, string> = {
  abertas: "Na loja",
  loja: "Fazer agora",
  cliente: "Falta o cliente aprovar",
  peca: "Falta peça",
  entregar: "Para entregar",
  sem_pagamento: "Sem pagamento",
  fim: "Encerradas",
};

/** `semPagamento` vem de quem conhece o caixa: aqui só há OS. */
export function cabeNoFiltro(
  o: OrdemServico,
  filtro: FiltroOS,
  semPagamento: (o: OrdemServico) => boolean
): boolean {
  if (filtro === "sem_pagamento") return semPagamento(o);
  const vez = vezDaOS(o);
  return filtro === "abertas" ? vez !== "fim" : vez === filtro;
}

/* ------------------------------- Urgência ------------------------------- */

/** Dias sem andar a partir dos quais a OS pede atenção */
export const DIAS_PARADA = 2;

/** Desde que dia a OS está na situação de agora */
export function diasNaSituacao(o: OrdemServico, hoje = hojeISO()): number {
  // Só a última entrada serve: a OS que voltou para reparo conta da volta.
  const passos = (o.historico || []).filter((h) => h.status === o.status);
  const desde = passos.length ? passos[passos.length - 1].data : o.criadoEm;
  const dia = diaLocal(desde);
  return dia ? Math.max(0, diasAteVencer(hoje, dia)) : 0;
}

export interface UrgenciaOS {
  /** Maior = mais em cima na lista */
  peso: number;
  /** `urgente` já passou da hora; `atencao` é de hoje; `calma` está no prazo */
  nivel: "urgente" | "atencao" | "calma";
  /** Uma frase curta, ou vazio quando não há o que dizer */
  texto: string;
}

const dias = (n: number): string => (n === 1 ? "1 dia" : `${n} dias`);

/**
 * O que mais aperta nesta OS.
 *
 * Uma razão só, a mais grave: três avisos na mesma linha e nenhum é lido.
 * A ordem é: prazo da lei, promessa ao cliente, OS que parou de andar.
 */
export function urgenciaDaOS(o: OrdemServico, hoje = hojeISO()): UrgenciaOS {
  const vez = vezDaOS(o);
  if (vez === "fim") return { peso: 0, nivel: "calma", texto: "" };

  const lei = prazoDoConserto(o, hoje);
  if (lei && lei.situacao !== "no_prazo") {
    return {
      peso: 5000 - lei.diasRestantes,
      nivel: lei.situacao === "vencido" ? "urgente" : "atencao",
      texto:
        lei.situacao === "vencido"
          ? `Garantia: prazo da lei venceu há ${dias(-lei.diasRestantes)}`
          : lei.diasRestantes === 0
            ? "Garantia: prazo da lei vence hoje"
            : `Garantia: prazo da lei vence em ${dias(lei.diasRestantes)}`,
    };
  }

  const parada = diasNaSituacao(o, hoje);

  if (vez === "entregar") {
    const abandono = alertaDeAbandono(o, hoje);
    const pronta = o.prontaEm ? Math.max(0, diasAteVencer(hoje, diaLocal(o.prontaEm))) : parada;
    // Pronta não atrasa: a promessa foi cumprida. Só sobe quando encalha.
    return {
      peso: abandono ? 1500 + pronta : 100 + pronta,
      nivel: abandono ? "atencao" : "calma",
      texto: pronta === 0 ? "Ficou pronta hoje" : `Pronta há ${dias(pronta)}`,
    };
  }

  const prometida = diaLocal(o.previsaoEntrega);
  if (prometida) {
    const falta = diasAteVencer(prometida, hoje);
    if (falta < 0) return { peso: 3000 - falta, nivel: "urgente", texto: `Atrasada ${dias(-falta)}` };
    if (falta === 0) return { peso: 2900, nivel: "atencao", texto: "Prometida para hoje" };
    if (falta === 1) return { peso: 2800, nivel: "atencao", texto: "Prometida para amanhã" };
  }

  if (vez === "peca") {
    const atraso = pecasACaminho([o], hoje)[0]?.atraso || 0;
    if (atraso > 0) return { peso: 2500 + atraso, nivel: "atencao", texto: `Peça atrasada ${dias(atraso)}` };
    return { peso: 200 + parada, nivel: "calma", texto: parada ? `Esperando peça há ${dias(parada)}` : "Peça pedida hoje" };
  }

  if (parada >= DIAS_PARADA) {
    if (vez === "cliente")
      return { peso: 2000 + parada, nivel: "atencao", texto: `Cliente sem responder há ${dias(parada)}` };
    return { peso: 2000 + parada, nivel: "atencao", texto: `Parada há ${dias(parada)}` };
  }

  return {
    // No prazo: a vez da loja vem antes de quem espera os outros.
    peso: (vez === "loja" ? 500 : 300) + parada,
    nivel: "calma",
    texto: prometida ? `Prometida para ${prometida.slice(8, 10)}/${prometida.slice(5, 7)}` : "",
  };
}

/** Mais urgente primeiro; empatou, a que chegou antes. */
export function porUrgencia(ordens: OrdemServico[], hoje = hojeISO()): OrdemServico[] {
  return ordens
    .map((o) => ({ o, peso: urgenciaDaOS(o, hoje).peso }))
    .sort((a, b) => b.peso - a.peso || (a.o.numero || 0) - (b.o.numero || 0))
    .map((x) => x.o);
}

/* ----------------------------- Próximo passo ----------------------------- */

export type AcaoDaOS =
  | { tipo: "status"; status: OSStatus }
  /** Abre o WhatsApp com o orçamento e passa a esperar a resposta */
  | { tipo: "mandar_orcamento" }
  /** Sem valor não há o que mandar: abre o formulário no orçamento */
  | { tipo: "montar_orcamento" }
  /** Dinheiro e entrega acontecem no detalhe da OS, com caixa e estoque */
  | { tipo: "receber" };

export interface PassoDaOS {
  rotulo: string;
  acao: AcaoDaOS;
}

/**
 * O botão principal da OS: um só por situação.
 *
 * Nunca marca "entregue" direto. A entrega passa por Receber ou Fiado, que é
 * onde o dinheiro entra e a peça sai da prateleira.
 */
export function proximoPasso(o: Pick<OrdemServico, "status">, total: number, semPagamento = false): PassoDaOS | null {
  const para = (rotulo: string, status: OSStatus): PassoDaOS => ({ rotulo, acao: { tipo: "status", status } });
  switch (o.status) {
    case "aberta":
      return para("Começar análise", "em_analise");
    case "em_analise":
      return total > 0
        ? { rotulo: "Mandar orçamento", acao: { tipo: "mandar_orcamento" } }
        : { rotulo: "Montar orçamento", acao: { tipo: "montar_orcamento" } };
    case "aguardando_aprovacao":
      return para("Cliente aprovou", "aprovada");
    case "aprovada":
      return para("Começar conserto", "em_reparo");
    case "aguardando_peca":
      return para("Peça chegou", "em_reparo");
    case "em_reparo":
      return para("Ficou pronta", "pronta");
    case "pronta":
      return { rotulo: "Receber e entregar", acao: { tipo: "receber" } };
    case "entregue":
      return semPagamento ? { rotulo: "Acertar pagamento", acao: { tipo: "receber" } } : null;
    default:
      return null;
  }
}

/**
 * Muda a situação e anota no histórico.
 *
 * Saindo do reparo o cronômetro da bancada para junto: pela tela da OS ele
 * continuava ligado, e o conserto de uma hora terminava a semana com
 * quarenta.
 */
export function mudarSituacao(o: OrdemServico, status: OSStatus, agora: string): OrdemServico {
  const base = status === "em_reparo" ? o : pausar(o, agora);
  return {
    ...base,
    status,
    // marca quando ficou pronta: é a base da taxa de armazenamento
    prontaEm: status === "pronta" ? o.prontaEm || agora : o.prontaEm,
    atualizadoEm: agora,
    historico: [...(o.historico || []), { data: agora, status }],
  };
}

/* ------------------------------ Abrir a OS ------------------------------ */

export const PASSOS_DA_OS = ["Cliente", "Aparelho", "Defeito", "Orçamento"] as const;

/** O que falta para sair deste passo. Vazio = pode seguir. */
export function faltaNoPasso(o: OrdemServico, passo: number): string {
  if (passo === 0 && !o.clienteId) return "Selecione o cliente.";
  if (passo === 1) return problemaNaFonte(o) || "";
  if (passo === 2 && !(o.defeitoRelatado || "").trim()) return "Descreva o defeito relatado.";
  return "";
}
