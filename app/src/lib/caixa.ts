import { diaLocal, isToday, txt } from "./format";
import { normalizar } from "./busca";
import { receitaBruta, totalDespesas, totalSangrias } from "./calc";
import type {
  MovimentoCaixa,
  SessaoCaixa,
  TipoMovimento,
  TotaisFechamento,
} from "./types";

/**
 * Sessões de caixa: o que entrou, o que saiu e se bate com a gaveta.
 *
 * A conta do fechamento vive aqui, e não na tela, porque é dinheiro. E
 * porque agora ela é usada em três lugares — o resumo do dia, o histórico
 * de fechamentos e o recibo impresso — e três cópias divergem.
 */

export interface ResumoCaixa {
  abertura: number;
  entradas: number;
  saidas: number;
  sangrias: number;
  /**
   * Abertura + tudo que entrou - tudo que saiu. NÃO é o que está na gaveta.
   *
   * Este comentário já disse "quanto deveria haver na gaveta", que é
   * exatamente a crença que custou a conferência inteira: o saldo soma
   * cartão e Pix, que nunca passaram por lá. Quem conferir contra ele acusa
   * falta todo santo dia numa loja que vende na maquininha.
   *
   * Para gaveta existe `emEspecie`, logo abaixo, e é ele que vale na
   * conferência, no fechamento impresso e no aviso de sangria.
   */
  saldo: number;
  /**
   * Só o que está em papel na gaveta: abertura + entradas em dinheiro, menos
   * saídas e sangrias. O saldo soma cartão e Pix, que nunca passam por lá.
   */
  emEspecie: number;
  /** Quanto foi contado de fato (undefined = ninguém contou) */
  contado?: number;
  /**
   * contado - saldo. Positivo sobrou, negativo faltou.
   * undefined quando não houve contagem: zero aqui seria mentira, porque
   * "não conferido" não é a mesma coisa que "conferido e bateu".
   */
  /** Contado menos o que devia estar EM ESPÉCIE. Nunca contra o saldo. */
  diferenca?: number;
  quantidade: number;
  /** Entradas separadas por forma de pagamento */
  porForma: Record<string, number>;
}

/** Movimentos que pertencem a esta sessão */
export const movimentosDaSessao = (
  sessao: SessaoCaixa | null,
  movimentos: MovimentoCaixa[]
): MovimentoCaixa[] =>
  sessao
    ? movimentos.filter((m) => m.sessaoId === sessao.id)
    : // Sem sessão aberta a tela mostra o dia, para o caixa não parecer vazio
      movimentos.filter((m) => isToday(m.data));

/**
 * O resumo de uma sessão FECHADA sai dos números congelados, quando existem.
 *
 * Recalcular a partir dos movimentos fazia mexer num lançamento antigo mudar
 * RETROATIVAMENTE uma conferência que o operador já tinha contado e
 * assinado: a diferença de ontem passava a mostrar um valor que não existia
 * ontem. Quem fosse procurar o erro procuraria dinheiro que nunca faltou.
 *
 * Ficou mais grave quando o lançamento manual ganhou campo de data — hoje dá
 * para lançar uma saída de semana passada, e ela cairia dentro de uma sessão
 * já fechada.
 *
 * Sessão fechada ANTES deste campo existir não tem os totais e continua
 * sendo recalculada. É o melhor que dá para fazer com o histórico que já
 * existe, e é por isso que a checagem é pelo campo e não pela data.
 */
export function resumoCaixa(
  sessao: SessaoCaixa | null,
  movimentos: MovimentoCaixa[]
): ResumoCaixa {
  const congelado = sessao?.totaisFechamento;
  if (congelado) {
    const contado =
      typeof sessao?.valorContado === "number" ? sessao.valorContado : undefined;
    return {
      ...congelado,
      contado,
      // A diferença continua sendo calculada, e sempre contra o que estava
      // EM ESPÉCIE — o saldo soma cartão e Pix, que nunca passaram pela
      // gaveta.
      diferenca: contado === undefined ? undefined : arredonda(contado - congelado.emEspecie),
    };
  }
  const entradas = receitaBruta(movimentos);
  const saidas = totalDespesas(movimentos);
  const sangrias = totalSangrias(movimentos);
  const abertura = Number(sessao?.valorAbertura) || 0;
  const saldo = arredonda(abertura + entradas - saidas - sangrias);

  const porForma: Record<string, number> = {};
  for (const m of movimentos) {
    if (m.tipo !== "entrada") continue;
    /*
     * A ENTRADA sem forma de pagamento tem que cair no mesmo balde que a
     * SAÍDA sem forma — e não caía.
     *
     * `ehEspecie` diz, com todas as letras, que vazio é dinheiro: é assim
     * que volta da nuvem o lançamento gravado antes de a coluna existir.
     * A saída seguia essa regra e descontava da gaveta. A entrada não:
     * caía num balde "outro" e NÃO entrava em `emEspecie`.
     *
     * O resultado é a pior espécie de erro de caixa. O sistema esperava
     * MENOS papel do que a gaveta tinha, e o fechamento acusava SOBRA
     * todo santo dia — e sobra que aparece sempre é sobra que a pessoa
     * aprende a ignorar, justamente para o dia em que sobra de verdade
     * porque alguém não lançou uma venda.
     *
     * O `toLowerCase` é da mesma família: "Dinheiro" com maiúscula virava
     * um balde separado de "dinheiro" e sumia da gaveta do mesmo jeito.
     */
    const f = ehEspecie(m.formaPagamento)
      ? "dinheiro"
      : // texto-cru-proposital: forma de pagamento e valor interno, gravado pelo sistema
        txt(m.formaPagamento).trim().toLowerCase();
    porForma[f] = (porForma[f] || 0) + (Number(m.valor) || 0);
  }

  /*
   * Quanto está em ESPÉCIE na gaveta.
   *
   * Diferente do saldo: o saldo soma cartão e Pix, que nunca passam pela
   * gaveta. Um dia com R$ 3.000 no cartão fazia o aviso de sangria disparar
   * sem ter um centavo a mais em papel — e o aviso que dispara sem motivo é
   * o aviso que a pessoa aprende a ignorar.
   *
   * A entrada já respeitava isso; a SAÍDA não. Ela descontava tudo, com a
   * justificativa de que saída fora do dinheiro seria rara. Deixou de ser:
   * a devolução de mercadoria lança na forma da venda original (estorno de
   * cartão), a perda de inventário lança "outro" e a compra por cotação
   * lança "pix". Nenhuma delas tira uma nota da gaveta.
   *
   * E o estrago não fica no aviso de sangria: `diferenca` é contado menos
   * `emEspecie`. Um estorno de R$ 500 no cartão fazia o fechamento acusar
   * sobra de R$ 500 — o mesmo erro de sempre, do outro lado da conta. E
   * diferença que aparece sempre é diferença que a pessoa aprende a
   * ignorar, justamente para o dia em que falta dinheiro de verdade.
   *
   * Sangria fica de fora da checagem de propósito: ela é, por definição,
   * papel saindo da gaveta para o cofre ou para o banco.
   */
  const saidasEmEspecie = movimentos
    .filter((m) => m.tipo === "saida" && ehEspecie(m.formaPagamento))
    .reduce((s, m) => s + (Number(m.valor) || 0), 0);

  const emEspecie = arredonda(
    abertura + (porForma.dinheiro || 0) - saidasEmEspecie - sangrias
  );

  const contado = typeof sessao?.valorContado === "number" ? sessao.valorContado : undefined;

  return {
    abertura,
    entradas,
    saidas,
    sangrias,
    saldo,
    emEspecie,
    contado,
    /*
     * A diferença é contra o que está EM ESPÉCIE, nunca contra o saldo.
     *
     * O saldo soma cartão e Pix, que nunca passaram pela gaveta. Numa loja
     * que vendeu R$ 3.000 na maquininha e tem R$ 200 em papel, o sistema
     * pedia R$ 3.200 contados e acusava falta de R$ 3.000 — todo santo dia.
     *
     * Diferença que aparece sempre é diferença que a pessoa aprende a
     * ignorar, e aí a conferência da gaveta deixa de existir justamente
     * para pegar o dia em que falta dinheiro de verdade.
     */
    diferenca: contado === undefined ? undefined : arredonda(contado - emEspecie),
    quantidade: movimentos.length,
    porForma,
  };
}

/**
 * Centavos não podem virar 0.30000000000000004 na comparação da gaveta.
 * O "+ 0" no fim mata o -0 do JavaScript, que sairia impresso como
 * "- R$ 0,00" e faria a pessoa procurar um erro que não existe.
 */
const arredonda = (v: number): number => Math.round(v * 100) / 100 + 0;

/**
 * Este lançamento é papel na mão?
 *
 * Vazio conta como dinheiro porque é assim que volta da nuvem o lançamento
 * gravado antes de a coluna existir — e porque o erro seguro é para este
 * lado: mostrar menos papel do que tem faz o aviso de sangria ser
 * conservador, o contrário esconde falta de caixa.
 */
const ehEspecie = (forma?: string): boolean => {
  // texto-cru-proposital: forma de pagamento e valor interno, gravado pelo sistema
  const f = txt(forma).trim().toLowerCase();
  return f === "" || f === "dinheiro";
};

/** Sessões já fechadas, da mais recente para a mais antiga */
export const sessoesFechadas = (sessoes: SessaoCaixa[]): SessaoCaixa[] =>
  sessoes
    .filter((s) => !!s.fechadoEm)
    .sort((a, b) => txt(b.abertoEm).localeCompare(txt(a.abertoEm)));

/** A sessão em aberto, se houver */
export const sessaoAberta = (sessoes: SessaoCaixa[]): SessaoCaixa | null =>
  sessoes.find((s) => !s.fechadoEm) || null;

/**
 * Como classificar a diferença encontrada.
 *
 * A tolerância existe porque troco de moeda gera centavo de diferença todo
 * dia, e um alerta que aparece sempre deixa de ser lido.
 */
export type Conferencia = "nao_conferido" | "certo" | "sobra" | "falta";

export function conferencia(r: ResumoCaixa, tolerancia = 0.5): Conferencia {
  if (r.diferenca === undefined) return "nao_conferido";
  if (Math.abs(r.diferenca) <= Math.abs(tolerancia)) return "certo";
  return r.diferenca > 0 ? "sobra" : "falta";
}

export const CONFERENCIA_META: Record<
  Conferencia,
  { label: string; cor: string }
> = {
  nao_conferido: { label: "Sem conferência", cor: "bg-slate-100 text-slate-600" },
  certo: { label: "Bateu", cor: "bg-emerald-100 text-emerald-700" },
  sobra: { label: "Sobrou", cor: "bg-amber-100 text-amber-700" },
  falta: { label: "Faltou", cor: "bg-red-100 text-red-700" },
};

/**
 * Filtra a lista de movimentações do jeito que se procura no balcão.
 *
 * A tela mostrava as últimas 100 numa lista corrida, sem busca. Achar
 * "aquela saída de uns cinquenta reais de terça" era rolar com o dedo até
 * cansar — e no celular, que é onde o dono lê, isso é desistir.
 */
export interface FiltroMovimento {
  /** Casa com descrição, categoria ou forma de pagamento */
  termo?: string;
  /** Vazio = todos */
  tipo?: TipoMovimento | "";
  /** Só um dia (AAAA-MM-DD). Vazio = todos */
  dia?: string;
}

export function filtrarMovimentos(
  movimentos: MovimentoCaixa[],
  filtro: FiltroMovimento = {}
): MovimentoCaixa[] {
  /*
   * Sem acento dos dois lados, como no resto do sistema.
   *
   * A busca comparava o texto cru: quem digitava "agua" não achava "Água" e
   * quem digitava "salario" não achava "Salário". E não é caso raro — são
   * duas CATEGORIAS que o próprio sistema oferece na tela de saída, junto
   * com "Serviço". Ninguém acentua com a fila andando, e a pessoa concluía
   * que o lançamento tinha sumido.
   */
  const termo = normalizar(filtro.termo);
  const tipo = filtro.tipo || "";
  const dia = txt(filtro.dia).slice(0, 10);

  return movimentos.filter((m) => {
    if (tipo && m.tipo !== tipo) return false;
    if (dia && diaLocal(m.data) !== dia) return false;
    if (!termo) return true;
    // Categoria e forma entram na busca porque é assim que a pessoa lembra:
    // "aquela do cartão", "as de energia".
    const alvo = normalizar(
      `${txt(m.descricao)} ${txt(m.categoria)} ${txt(m.formaPagamento)}`
    );
    return alvo.includes(termo);
  });
}

/* ------------------------------------------------------------------ */
/* O que a lista mostra                                                */
/* ------------------------------------------------------------------ */

export type EscopoCaixa = "sessao" | "tudo";

/**
 * Quais movimentos entram na lista da tela.
 *
 * O topo do Caixa mostra os números da SESSÃO — saldo, na gaveta, entradas,
 * saídas. A lista embaixo mostrava os últimos 300 lançamentos de toda a
 * história da loja. Quem rola a tela naturalmente supõe que a lista é o que
 * compõe o número de cima, e não é: abrir o caixa para ver o dia trazia
 * meses de histórico junto.
 *
 * Por padrão a lista acompanha o topo. O histórico inteiro continua a um
 * toque, e é o que a aba de Fechamentos já servia.
 *
 * A BUSCA AMPLIA SOZINHA. "Aquela saída de uns cinquenta de terça" não está
 * na sessão de hoje, e uma busca que não acha o que existe é pior do que
 * não ter busca: a pessoa conclui que o lançamento sumiu. Digitou, procura
 * em tudo.
 */
export const baseDaLista = (
  escopo: EscopoCaixa,
  busca: string,
  todos: MovimentoCaixa[],
  daSessao: MovimentoCaixa[]
): MovimentoCaixa[] =>
  escopo === "tudo" || txt(busca).trim() !== "" ? todos : daSessao;

/** O rótulo do que está sendo mostrado, para a tela não mentir sobre o recorte */
export const rotuloDaLista = (
  escopo: EscopoCaixa,
  busca: string,
  temSessao: boolean
): string => {
  if (txt(busca).trim() !== "") return "Procurando em todo o histórico";
  if (escopo === "tudo") return "Todo o histórico";
  return temSessao ? "Este caixa" : "Hoje";
};

export interface DiaDeCaixa {
  /** AAAA-MM-DD */
  dia: string;
  movimentos: MovimentoCaixa[];
  entradas: number;
  saidas: number;
  /** Entradas menos tudo que saiu. É o que o dia rendeu de fato. */
  resultado: number;
}

/**
 * Agrupa por dia, do mais recente para o mais antigo, com o subtotal.
 *
 * Uma lista corrida de cem linhas não responde a única pergunta que se faz
 * olhando o caixa: "quanto entrou ontem?". O subtotal por dia responde sem
 * ninguém somar nada na cabeça.
 */
export function agruparPorDia(movimentos: MovimentoCaixa[]): DiaDeCaixa[] {
  const porDia = new Map<string, MovimentoCaixa[]>();
  for (const m of movimentos) {
    const dia = diaLocal(m.data);
    if (!dia) continue; // sem data não dá para agrupar, e inventar um dia é pior
    if (!porDia.has(dia)) porDia.set(dia, []);
    porDia.get(dia)!.push(m);
  }

  return [...porDia.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([dia, movs]) => {
      const entradas = receitaBruta(movs);
      const saidas = totalDespesas(movs);
      const sangrias = totalSangrias(movs);
      return {
        dia,
        // Dentro do dia, o mais recente primeiro: é o que acabou de acontecer
        // que a pessoa está conferindo.
        movimentos: [...movs].sort((a, b) => txt(b.data).localeCompare(txt(a.data))),
        entradas,
        saidas,
        resultado: arredonda(entradas - saidas - sangrias),
      };
    });
}

/**
 * Índice de movimentos por sessão, montado uma vez.
 *
 * O histórico de fechamentos chamava `movimentosDaSessao` dentro do laço,
 * e cada chamada varre a lista inteira de movimentos. Com um ano de
 * fechamentos diários e dez mil lançamentos, são três milhões e meio de
 * comparações a cada renderização da tela — o mesmo erro que já tinha
 * travado o painel na conferência de integridade.
 */
export function movimentosPorSessao(
  movimentos: MovimentoCaixa[]
): Map<string, MovimentoCaixa[]> {
  const mapa = new Map<string, MovimentoCaixa[]>();
  for (const m of movimentos) {
    const id = txt(m.sessaoId);
    if (!id) continue;
    if (!mapa.has(id)) mapa.set(id, []);
    mapa.get(id)!.push(m);
  }
  return mapa;
}

/**
 * A data EXISTE no calendário?
 *
 * O formato certo não basta, e isto não é preciosismo: "2026-13-01" e
 * "2026-02-30" passam por qualquer regex de AAAA-MM-DD e não existem. O
 * `new Date()` aceita as duas caladinho e escorrega para outro mês — e daí
 * o lançamento vai parar num dia que ninguém procura.
 *
 * A conferência é a ida e volta: se o que sai não é igual ao que entrou, a
 * data foi "consertada" pelo JavaScript, e não era para consertar.
 */
function diaQueExiste(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(iso + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

/**
 * A data de um lançamento manual lançado fora do dia.
 *
 * Relatado do balcão: uma compra do dia 04 percebida no dia 10. Até aqui
 * todo lançamento manual nascia com `nowISO()` — a data de hoje, sem
 * escolha. Quem esquecia de lançar não tinha como corrigir na data certa, e
 * o conserto caía no dia errado: o fechamento do dia 04 continuava errado
 * e o do dia 10 passava a estar errado também. Dois dias furados no lugar
 * de um.
 *
 * Devolve o carimbo completo a gravar. Duas regras:
 *
 * 1. HOJE fica com a HORA de agora. É o caso de 99% dos lançamentos, e a
 *    hora é o que põe o movimento na ordem certa do dia.
 * 2. Dia passado fica com meio-dia UTC. Não é enfeite: um horário de madrugada somado a fuso negativo
 *    escorrega o lançamento para o dia anterior — o mesmo erro de data que
 *    já custou uma tarde nesta base.
 *
 * Data no futuro é recusada por quem chama, não aqui: lançamento adiantado
 * some do fechamento de hoje e aparece num dia que ainda não existe.
 */
export function carimboDoLancamento(dia: string, agora = new Date()): string {
  const hoje = diaLocal(agora.toISOString());
  const escolhido = String(dia || "").slice(0, 10);
  if (!diaQueExiste(escolhido) || escolhido === hoje) return agora.toISOString();
  return `${escolhido}T12:00:00.000Z`;
}

/**
 * Em qual caixa entra um lançamento com esta data.
 *
 * O lançamento da semana passada entrava na gaveta de HOJE: o papel saiu
 * naquele dia, e o fechamento de hoje acusava uma diferença que não existe.
 * Só pertence ao caixa aberto o que aconteceu depois de ele abrir. Caixa que
 * ficou aberto de um dia para o outro continua recebendo os dois dias.
 */
export const sessaoDoLancamento = (dia: string, aberta: SessaoCaixa | null): string | undefined =>
  aberta && dia >= diaLocal(aberta.abertoEm) ? aberta.id : undefined;

/**
 * Este lançamento precisa de caixa aberto?
 *
 * Com o caixa fechado o dinheiro entrava sem sessão nenhuma: ficava fora de
 * TODO fechamento, e a gaveta do dia seguinte sobrava sem origem. Toda
 * entrada passa pelo caixa, porque o fechamento confere também cartão e Pix.
 * Na saída, só o papel: pagar boleto pelo Pix às dez da noite não mexe na
 * gaveta de ninguém.
 */
export const precisaDeCaixaAberto = (tipo: TipoMovimento, forma?: string): boolean =>
  tipo === "entrada" || tipo === "sangria" || ehEspecie(forma);

/** Vazio = pode lançar. O futuro é o único recusado. */
export function problemaNaDataDoLancamento(dia: string, agora = new Date()): string {
  const escolhido = String(dia || "").slice(0, 10);
  if (!diaQueExiste(escolhido)) return "Escolha uma data válida.";
  if (escolhido > diaLocal(agora.toISOString())) {
    return (
      "A data está no futuro. O lançamento sumiria do fechamento de hoje e " +
      "apareceria num dia que ainda não aconteceu."
    );
  }
  return "";
}


/**
 * Os números a congelar no fechamento.
 *
 * Sai do MESMO `resumoCaixa` que a tela mostra, e não de um recálculo à
 * parte: gravar um número diferente do que o operador acabou de ver na tela
 * seria a pior forma possível de errar aqui.
 */
export function totaisParaCongelar(r: ResumoCaixa): TotaisFechamento {
  return {
    abertura: r.abertura,
    entradas: r.entradas,
    saidas: r.saidas,
    sangrias: r.sangrias,
    saldo: r.saldo,
    emEspecie: r.emEspecie,
    quantidade: r.quantidade,
    porForma: { ...r.porForma },
  };
}

// ---------- Fechamento cego ----------

/**
 * No fechamento cego o operador conta SEM ver o esperado.
 *
 * Mostrando o esperado, a contagem vira cópia: quem contou R$ 187 e vê
 * "esperado R$ 190" reconta até achar 190 — ou escreve 190 direto. A
 * diferença que o sistema registra passa a ser sempre zero, e a gaveta que
 * perde R$ 3 por dia nunca aparece. Cego, o número é o que a mão contou.
 *
 * Confere cada forma separada: gaveta (papel), e o total da maquininha e
 * do Pix no extrato. Cartão que não bate é venda lançada na forma errada —
 * ou venda que não passou pela maquininha.
 */

/** Forma de pagamento normalizada: vazio é dinheiro (ver `ehEspecie`). */
const chaveDaForma = (f?: string | null): string => {
  // texto-cru-proposital: forma de pagamento é valor interno, gravado pelo sistema
  const k = txt(f).trim().toLowerCase();
  return k === "" ? "dinheiro" : k;
};

/**
 * O que devia ter em cada forma. Dinheiro é o que está EM ESPÉCIE na
 * gaveta (com a abertura e menos sangria); as outras são entradas menos
 * saídas daquela forma (estorno no cartão sai do cartão).
 */
export function esperadoPorForma(r: ResumoCaixa, movimentos: MovimentoCaixa[]): Record<string, number> {
  const e: Record<string, number> = { dinheiro: r.emEspecie };
  for (const m of movimentos) {
    const k = chaveDaForma(m.formaPagamento);
    if (k === "dinheiro" || m.tipo === "sangria") continue;
    const v = Number(m.valor) || 0;
    if (m.tipo === "entrada") e[k] = (e[k] || 0) + v;
    else if (m.tipo === "saida") e[k] = (e[k] || 0) - v;
  }
  for (const k of Object.keys(e)) e[k] = arredonda(e[k]);
  return e;
}

export interface DiferencaForma {
  forma: string;
  esperado: number;
  /** undefined = não contou esta forma */
  contado?: number;
  diferenca?: number;
}

/** Forma por forma, dinheiro primeiro. Forma sem esperado e sem contagem não aparece. */
export function diferencasPorForma(esperado: Record<string, number>, contado: Record<string, number | undefined>): DiferencaForma[] {
  const formas = [...new Set([...Object.keys(esperado), ...Object.keys(contado)])].filter(
    (f) => (esperado[f] || 0) !== 0 || typeof contado[f] === "number" || f === "dinheiro"
  );
  formas.sort((a, b) => (a === "dinheiro" ? -1 : b === "dinheiro" ? 1 : a.localeCompare(b)));
  return formas.map((forma) => {
    const esp = esperado[forma] || 0;
    const c = contado[forma];
    return typeof c === "number" && Number.isFinite(c)
      ? { forma, esperado: esp, contado: c, diferenca: arredonda(c - esp) }
      : { forma, esperado: esp };
  });
}

/** Soma das diferenças contadas. undefined se nada foi contado. */
export function diferencaTotal(linhas: DiferencaForma[]): number | undefined {
  const contadas = linhas.filter((l) => typeof l.diferenca === "number");
  return contadas.length ? arredonda(contadas.reduce((s, l) => s + (l.diferenca || 0), 0)) : undefined;
}

export interface DiferencasDoOperador {
  operador: string;
  fechamentos: number;
  conferidos: number;
  sobra: number;
  falta: number;
  liquido: number;
  comDiferenca: number;
}

/**
 * Relatório do mês: diferença de caixa por quem fechou.
 *
 * Sobra e falta separadas: somar tudo esconde quem falta R$ 50 num dia e
 * "sobra" R$ 50 no outro — que é justamente o padrão de quem pega e devolve.
 * Diferença de até 50 centavos é troco, não conta.
 */
export function diferencasPorOperador(sessoes: SessaoCaixa[], movimentos: MovimentoCaixa[], mes: string, tolerancia = 0.5): DiferencasDoOperador[] {
  const porSessao = movimentosPorSessao(movimentos);
  const mapa = new Map<string, DiferencasDoOperador>();
  for (const s of sessoes) {
    if (!s.fechadoEm || diaLocal(s.fechadoEm).slice(0, 7) !== mes) continue;
    const operador = txt(s.fechadoPor).trim() || "Sem nome";
    const d = mapa.get(operador) || { operador, fechamentos: 0, conferidos: 0, sobra: 0, falta: 0, liquido: 0, comDiferenca: 0 };
    d.fechamentos++;
    let dif: number | undefined;
    if (s.contadoPorForma && s.esperadoPorForma) {
      dif = diferencaTotal(diferencasPorForma(s.esperadoPorForma, s.contadoPorForma));
    } else {
      dif = resumoCaixa(s, porSessao.get(s.id) || []).diferenca;
    }
    if (dif !== undefined) {
      d.conferidos++;
      if (Math.abs(dif) > tolerancia) {
        d.comDiferenca++;
        if (dif > 0) d.sobra = arredonda(d.sobra + dif);
        else d.falta = arredonda(d.falta - dif);
      }
      d.liquido = arredonda(d.sobra - d.falta);
    }
    mapa.set(operador, d);
  }
  return [...mapa.values()].sort((a, b) => b.falta - a.falta || a.operador.localeCompare(b.operador));
}
