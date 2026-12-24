import { Mostrador } from "../components/Mostrador";
import React, { useEffect, useMemo, useState } from "react";
import { emDemo } from "../lib/db";
import { FechamentoCego } from "../components/FechamentoCego";
import { ContarGaveta } from "../components/ContarGaveta";
import { Devolucao } from "../components/Devolucao";
import { indiceDeVendas, podeDevolver } from "../lib/devolucao";
import { carregarSessao } from "../lib/auth";
import { pedirMotivo } from "../components/motivo";
import { caixaPara } from "../components/CaixaFechado";
import { aviso } from "../components/Aviso";
import {
  Plus,
  ArrowDownCircle,
  ArrowUpCircle,
  Scissors,
  Wallet,
  Lock,
  Unlock,
  Trash2,
  Printer,
  Search,
  MessageCircle,
  Receipt,
  History,
  ListOrdered,
  ChevronDown,
  ChevronUp,
  Undo2,
} from "lucide-react";
import { useApp } from "../store/AppStore";
import { Modal, Field, SectionTitle, EmptyState, InputNumero } from "../components/ui";
import { lerDetalhes, gravarDetalhes } from "../lib/preferencias";
import { sangriaSugerida } from "../lib/desempenho";
import { precoEfetivo } from "../lib/promocao";
import { fraseDaGaveta, linhasDoResumo, resumoDoDia, textoDoResumo } from "../lib/resumo-dia";
import { abrirWhatsapp, uid, nowISO, brl, formatDate, formatDateTime, txt, diaLocal, paraDinheiro } from "../lib/format";
import { hojeISO } from "../lib/contas";
import { produtosParaOS } from "../lib/busca";
import { comandasAbertas } from "../lib/comanda";
import { TODAS_AS_FORMAS, nomeDaForma } from "../lib/pagamento";
import { deltasApos, moverTodos, avisoDeEstoqueParado } from "../lib/estoque";
import { temModulo } from "../lib/ramos";
import { lucroDoMovimento } from "../lib/calc";
import { printHTML } from "../lib/print";
import { reciboFechamento, reciboVenda, reciboMovimento } from "../lib/recibo";
import {
  resumoCaixa,
  movimentosDaSessao,
  sessoesFechadas,
  sessaoAberta as achaSessaoAberta,
  conferencia,
  CONFERENCIA_META,
  filtrarMovimentos,
  agruparPorDia,
  movimentosPorSessao,
  baseDaLista,
  rotuloDaLista,
  carimboDoLancamento,
  sessaoDoLancamento,
  totaisParaCongelar,
  problemaNaDataDoLancamento,
  esperadoPorForma,
  diferencasPorForma,
  type EscopoCaixa,
} from "../lib/caixa";
import type { MovimentoCaixa, TipoMovimento, FormaPagamento, SessaoCaixa, Produto, Cliente, Venda } from "../lib/types";

/**
 * Categorias de entrada.
 *
 * "OS" só faz sentido onde existe ordem de serviço: numa pizzaria ela ficava
 * na lista sem nunca ser escolhida, e categoria que ninguém usa suja o
 * relatório por categoria do mês inteiro.
 */
const catsEntrada = (temOS: boolean): string[] =>
  temOS
    ? ["Venda", "Serviço", "OS", "Sinal / Entrada", "Outro"]
    : ["Venda", "Serviço", "Sinal / Entrada", "Outro"];
const CATS_SAIDA = ["Despesa", "Compra de peça", "Fornecedor", "Aluguel", "Energia", "Água", "Internet", "Salário", "Marketing", "Outro"];

interface Extra {
  produtoId?: string;
  quantidade?: number;
  baixa?: boolean;
  custo?: number;
}

export const Caixa: React.FC = () => {
  const { movimentos, vendas, sessoes, produtos, clientes, comandas, config, ramo, saveMovimento, removeMovimento, saveSessao, abrirCaixa: abrirNoStore, moverEstoque } = useApp();
  /** Venda aberta para tirar item lançado errado */
  const [corrigindo, setCorrigindo] = useState<Venda | null>(null);
  const vendaDe = useMemo(() => indiceDeVendas(vendas), [vendas]);
  /** Lançamento de movimento em andamento: barra o segundo clique */
  const [lancandoMov, setLancandoMov] = useState(false);
  const [modal, setModal] = useState<TipoMovimento | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const [fechando, setFechando] = useState(false);
  const [aba, setAba] = useState<"movimentos" | "fechamentos">("movimentos");
  const [busca, setBusca] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<TipoMovimento | "">("");
  const [verSessao, setVerSessao] = useState<SessaoCaixa | null>(null);

  const sessaoAberta = useMemo(() => achaSessaoAberta(sessoes), [sessoes]);

  const movsSessao = useMemo(
    () => movimentosDaSessao(sessaoAberta, movimentos),
    [movimentos, sessaoAberta]
  );

  const resumo = useMemo(
    () => resumoCaixa(sessaoAberta, movsSessao),
    [sessaoAberta, movsSessao]
  );
  const { entradas, saidas, sangrias, abertura, saldo } = resumo;

  const fechadas = useMemo(() => sessoesFechadas(sessoes), [sessoes]);

  /*
   * A lista corrida de 100 linhas não respondia a pergunta que se faz
   * olhando o caixa: "quanto entrou ontem?". Agora ela é filtrável e vem
   * agrupada por dia, com o subtotal de cada um.
   *
   * O corte em 300 é depois do filtro, de propósito: cortar antes fazia a
   * busca não achar o que estava na posição 101.
   */
  /**
   * A lista acompanha o topo.
   *
   * Os números de cima são da SESSÃO; a lista mostrava os últimos 300
   * lançamentos de toda a história da loja. Quem rola a tela supõe que a
   * lista é o que compõe o número de cima — e abrir o caixa para ver o dia
   * trazia meses de histórico junto. Ver baseDaLista em lib/caixa.ts.
   */
  const [escopo, setEscopo] = useState<EscopoCaixa>("sessao");
  /** Preferência de leitura deste aparelho: celular enxuto, computador aberto */
  const [detalhes, setDetalhes] = useState(lerDetalhes);
  const mudarDetalhes = (v: boolean) => {
    setDetalhes(v);
    gravarDetalhes(v);
  };

  const listaMovs = useMemo(
    () =>
      agruparPorDia(
        filtrarMovimentos(baseDaLista(escopo, busca, movimentos, movsSessao), {
          termo: busca,
          tipo: filtroTipo,
        })
          .sort((a, b) => txt(b.data).localeCompare(txt(a.data)))
          .slice(0, 300)
      ),
    [movimentos, movsSessao, escopo, busca, filtroTipo]
  );
  const quantosNaLista = useMemo(
    () => listaMovs.reduce((n, d) => n + d.movimentos.length, 0),
    [listaMovs]
  );

  const abrirCaixa = async (valor: number) => {
    try {
      await abrirNoStore(valor);
    } catch (e) {
      // Caixa que não abriu de verdade faz todo lançamento do dia ficar sem
      // sessão, e o fechamento não bate com nada.
      return aviso.erro(
        "Não foi possível abrir o caixa:\n\n" + (e instanceof Error ? e.message : String(e))
      );
    }
    setAbrindo(false);
  };

  // Quem fecha: vai para a sessão e separa a diferença por funcionário.
  /** Esperado congelado quando o fechamento cego começou; null = janela fechada */
  const [cego, setCego] = useState<Record<string, number> | null>(null);
  /** No cego, o resumo só abre depois de a pessoa ver a sobra ou a falta */
  const [resumoDepois, setResumoDepois] = useState<SessaoCaixa | null>(null);
  const [quem, setQuem] = useState<{ nome: string; id: string }>({ nome: "", id: "" });
  useEffect(() => {
    carregarSessao()
      .then((x) => x && setQuem({ nome: x.perfil?.nome || x.email, id: x.userId }))
      .catch(() => undefined);
  }, []);

  const confirmarFechamento = async (
    contado?: number,
    cego?: { contadoPorForma: Record<string, number>; esperadoPorForma: Record<string, number> }
  ): Promise<boolean> => {
    if (!sessaoAberta) return false;
    try {
      const fechada: SessaoCaixa = {
        ...sessaoAberta,
        ...(cego ? { ...cego, cego: true } : {}),
        fechadoPor: quem.nome || (emDemo() ? "Você (exemplo)" : undefined),
        fechadoPorId: quem.id || undefined,
        fechadoEm: nowISO(),
        valorFechamento: saldo,
        // Só grava a contagem se a pessoa realmente contou. Gravar o saldo
        // calculado aqui faria o sistema concordar consigo mesmo para sempre
        // e a quebra de caixa nunca apareceria.
        valorContado: typeof contado === "number" ? contado : undefined,
        /*
         * CONGELA OS NÚMEROS QUE ESTÃO NA TELA AGORA.
         *
         * Guarda exatamente o `resumo` que o operador acabou de conferir, e
         * não um recálculo — gravar número diferente do que ele viu seria a
         * pior forma de errar aqui.
         *
         * Sem isto, mexer num lançamento antigo mudava retroativamente esta
         * conferência. E com o campo de data no lançamento manual, dá para
         * lançar hoje uma saída de semana passada, que cairia bem no meio de
         * uma sessão já fechada e assinada.
         */
        totaisFechamento: totaisParaCongelar(resumo),
      };
      await saveSessao(fechada);
      // No cego, a janela continua aberta para mostrar o resultado.
      if (!cego) {
        setFechando(false);
        // O resumo na tela é a confirmação. Um aviso por cima cobria os botões.
        setVerSessao(fechada);
      } else {
        setResumoDepois(fechada);
      }
      return true;
    } catch (e) {
      aviso.erro(
        "Não foi possível fechar o caixa:\n\n" + (e instanceof Error ? e.message : String(e))
      );
      return false;
    }
  };

  const imprimirResumo = () => {
    printHTML(
      reciboFechamento(sessaoAberta, movsSessao, config),
      "Fechamento de caixa",
      config.papelImpressao || "a4"
    );
  };

  /** Recibo da compra, para o cliente levar. Nada de despesa nem sangria. */
  const imprimirVenda = (m: MovimentoCaixa) => {
    const cli = clientes.find((c) => c.id === m.clienteId);
    printHTML(reciboVenda(m, config, cli), "Recibo de venda", config.papelImpressao || "a4");
  };

  /**
   * Apagar uma movimentação.
   *
   * "Excluir movimentação?" não é pergunta, é armadilha: não diz o valor,
   * não diz o que era, e não avisa que apagar a entrada de uma venda deixa
   * a venda existindo sem dinheiro nenhum — que é justamente o que a
   * conferência acusa depois como "venda sem caixa".
   */
  const apagarMovimento = async (m: MovimentoCaixa) => {
    const daVenda = /^Venda \d+/.test(txt(m.descricao));
    const daOS = !!m.osId;
    const aviso1 =
      daVenda || daOS
        ? "\n\nATENÇÃO: este lançamento é de " +
          (daVenda ? "uma venda do PDV" : "uma ordem de serviço") +
          ". Apagando, a " +
          (daVenda ? "venda" : "OS") +
          " continua existindo sem dinheiro nenhum, e a conferência vai acusar isso." +
          (daVenda ? " Para tirar só um item, use a seta ao lado da lixeira." : "")
        : "";

    /*
     * O que apagar NÃO faz, dito antes. O fechamento já feito fica congelado,
     * e a peça vendida não volta sozinha para a prateleira: quem apaga achando
     * que desfez tudo descobre na contagem, meses depois.
     */
    const sessao = sessoes.find((x) => x.id === m.sessaoId);
    const aviso2 =
      (sessao?.fechadoEm
        ? `\n\nEste caixa já foi fechado em ${formatDate(sessao.fechadoEm)}. O fechamento impresso não muda, só o resultado do mês.`
        : "") +
      ((Number(m.custoRelacionado) || 0) > 0 && m.tipo === "entrada"
        ? "\n\nA mercadoria NÃO volta sozinha: some de novo em Estoque."
        : "");

    if (
      !confirm(
        `Apagar ${m.tipo === "entrada" ? "a entrada" : m.tipo === "sangria" ? "a sangria" : "a saída"} de ${brl(m.valor)}?\n\n` +
          `${txt(m.descricao)}\n${txt(m.categoria)} · ${formatDateTime(m.data)}` +
          aviso1 +
          aviso2 +
          "\n\nIsto não pode ser desfeito."
      )
    ) {
      return;
    }

    const motivo = pedirMotivo("estorno", `Apagar ${brl(m.valor)} (${txt(m.descricao)})`);
    if (motivo === null) return;

    try {
      await removeMovimento(m.id, motivo);
      aviso.sucesso("Movimentação apagada.");
    } catch (e) {
      // A janela fechava como se tivesse apagado, e o valor continuava lá.
      aviso.erro(
        "Não foi possível apagar:\n\n" + (e instanceof Error ? e.message : String(e))
      );
    }
  };

  const imprimirFechamentoAntigo = (s: SessaoCaixa) => {
    printHTML(
      reciboFechamento(s, movimentosDaSessao(s, movimentos), config),
      "Fechamento de caixa",
      config.papelImpressao || "a4"
    );
  };

  return (
    <div>
      <SectionTitle
        title="Caixa"
        subtitle={sessaoAberta ? `Caixa aberto em ${formatDateTime(sessaoAberta.abertoEm)}` : "Caixa fechado (mostrando o dia)"}
        action={
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary" onClick={imprimirResumo}><Printer size={16} /> Imprimir resumo</button>
            {sessaoAberta ? (
              <button
                className="btn-danger"
                onClick={() => (config.fechamentoCego ? setCego(esperadoPorForma(resumo, movsSessao)) : setFechando(true))}
              >
                <Lock size={16} /> Fechar caixa
              </button>
            ) : (
              <button className="btn-success" onClick={() => setAbrindo(true)}><Unlock size={16} /> Abrir caixa</button>
            )}
          </div>
        }
      />

      <Mostrador
        movs={movsSessao}
        rotulo={sessaoAberta ? "Entrou neste caixa" : "Entrou hoje"}
        carimbo={sessaoAberta ? "Caixa aberto" : "Caixa fechado"}
      />

      {/*
        O resumo encolhe.
        Antes eram quatro cartões mais até cinco de forma de pagamento mais
        três botões antes de aparecer a primeira movimentação: no celular,
        que é onde o dono lê, dava meia tela de rolagem para chegar no que
        ele veio ver. Os dois números que decidem o dia — saldo e o que está
        na gaveta — ficam sempre; o resto vira detalhe de conferência, que é
        quando ele importa. A escolha fica no aparelho porque é preferência
        de leitura, não dado da loja.
      */}
      <div className={`mb-5 grid gap-3 ${detalhes ? "sm:grid-cols-2 lg:grid-cols-4" : ""}`}>
        <div className="caixa-saldo card !bg-menu text-white !ring-menu">
          <p className="flex items-center gap-2 text-sm text-brand-100"><Wallet size={16} /> Saldo em caixa</p>
          <p className="mt-1 text-3xl font-bold">{brl(saldo)}</p>
          {(() => {
            // Loja de bairro guarda o dia inteiro em espécie sem pensar. O
            // limite não é sobre desconfiar de ninguém: é sobre quanto se
            // perde num assalto.
            // Espécie, não saldo: o saldo soma cartão e Pix, que nunca passam
            // pela gaveta.
            const s = sangriaSugerida(resumo.emEspecie, config.limiteGaveta || 0);
            if (!s.passou) return null;
            return (
              <p className="mt-2 rounded-lg bg-amber-400/20 p-2 text-xs">
                Passou {brl(s.excedente)} do limite da gaveta.
                {s.sugestao > 0 && <> Sugestão: sangrar <b>{brl(s.sugestao)}</b>.</>}
              </p>
            );
          })()}
          {/* Na gaveta, não o saldo: é este número que a mão confere no
              fechamento. O saldo soma cartão e Pix, que nunca passaram por
              ali — e conferir contra ele faz a gaveta nunca bater. */}
          <div className="mt-2 flex items-center justify-between border-t border-white/20 pt-2 text-xs text-brand-100">
            <span>Abertura {brl(abertura)}</span>
            <span className="font-semibold text-white">
              Na gaveta {brl(resumo.emEspecie)}
            </span>
          </div>
        </div>
        {detalhes && (
          <>
            <Resumo label="Entradas" value={entradas} color="text-emerald-600" icon={<ArrowDownCircle size={18} className="text-emerald-600" />} />
            <Resumo label="Saídas" value={saidas} color="text-red-600" icon={<ArrowUpCircle size={18} className="text-red-600" />} />
            <Resumo label="Sangrias" value={sangrias} color="text-amber-600" icon={<Scissors size={18} className="text-amber-600" />} />
          </>
        )}
      </div>

      {/* Entradas por forma de pagamento.
          Era o número que só existia no fechamento impresso, e é o primeiro
          que alguém procura: quanto foi na maquininha, quanto foi no Pix,
          quanto tem que estar em papel. */}
      {detalhes && Object.keys(resumo.porForma).length > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {/*
            Sai do que ENTROU de fato, não de uma lista escrita à mão.
            A lista fixa não tinha vale nenhum: o dia inteiro de
            vale-refeição de um restaurante simplesmente não aparecia nos
            cartões, e quem confere a maquininha não tinha contra o que
            conferir.
          */}
          {Object.keys(resumo.porForma)
            .filter((f) => resumo.porForma[f])
            .sort((a, b) => resumo.porForma[b] - resumo.porForma[a])
            .map((f) => (
              <div key={f} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200">
                <p className="text-xs text-slate-400">{nomeDaForma(f)}</p>
                <p className="mt-0.5 text-lg font-bold text-slate-800">
                  {brl(resumo.porForma[f])}
                </p>
              </div>
            ))}
        </div>
      )}

      {/* Ações */}
      <div className="mb-6 flex flex-wrap gap-3">
        <button className="btn-success" onClick={() => setModal("entrada")}><Plus size={16} /> Entrada / Venda</button>
        <button className="btn-danger" onClick={() => setModal("saida")}><ArrowUpCircle size={16} /> Saída / Despesa</button>
        <button className="btn-secondary" onClick={() => setModal("sangria")}><Scissors size={16} /> Sangria</button>
        <button
          className="btn-ghost ml-auto !px-2 text-sm"
          onClick={() => mudarDetalhes(!detalhes)}
        >
          {detalhes ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          {detalhes ? "Menos detalhes" : "Ver detalhes"}
        </button>
      </div>

      {/*
        As duas telas se confundiam, e a pergunta chegou do balcão: "por que
        tem dois caixas?".

        A venda do balcão já cai aqui sozinha — quem vende em Vender NÃO
        precisa lançar nada nesta tela. Sem esta linha, o caminho natural é
        lançar nos dois lugares, e aí o dia fecha com o dobro do que entrou.
      */}
      {temModulo(ramo, "pdv") && (
        <p className="-mt-3 mb-6 text-xs text-slate-500">
          A venda feita em <b>Vender</b> entra aqui sozinha, com a baixa do
          estoque. <b>Entrada / Venda</b> nesta tela é para o dinheiro que não
          passou por lá — um serviço avulso, um recebimento.
        </p>
      )}

      {/* Abas: o dia a dia e o histórico de conferência */}
      <div className="mb-4 flex gap-2">
        {([
          { k: "movimentos", nome: "Movimentações", icon: <ListOrdered size={15} /> },
          { k: "fechamentos", nome: `Fechamentos (${fechadas.length})`, icon: <History size={15} /> },
        ] as const).map((t) => (
          <button
            key={t.k}
            onClick={() => setAba(t.k)}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
              aba === t.k
                ? "bg-brand-600 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {t.icon} {t.nome}
          </button>
        ))}
      </div>

      {aba === "fechamentos" ? (
        <Fechamentos
          sessoes={fechadas}
          movimentos={movimentos}
          onVer={setVerSessao}
          onImprimir={imprimirFechamentoAntigo}
        />
      ) : (
      <>
      {/* Busca e filtro. Sem isto, achar "aquela saída de uns cinquenta de
          terça" era rolar com o dedo até cansar — e no celular, que é onde o
          dono lê, isso é desistir. */}
      {/* O recorte fica escrito: tela que mostra um pedaço sem dizer qual
          faz a pessoa achar que lançamento sumiu. */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          {rotuloDaLista(escopo, busca, !!sessaoAberta)}
        </p>
        {!busca.trim() && (
          <button
            className="text-xs text-brand-600 underline"
            onClick={() => setEscopo(escopo === "sessao" ? "tudo" : "sessao")}
          >
            {escopo === "sessao" ? "Ver todo o histórico" : "Ver só este caixa"}
          </button>
        )}
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className="input w-full !pl-9"
            placeholder="Procurar por descrição, categoria ou forma..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto">
          {([
            { k: "", nome: "Tudo" },
            { k: "entrada", nome: "Entradas" },
            { k: "saida", nome: "Saídas" },
            { k: "sangria", nome: "Sangrias" },
          ] as const).map((f) => (
            <button
              key={f.k}
              onClick={() => setFiltroTipo(f.k)}
              className={`chip text-sm ${
                filtroTipo === f.k
                  ? "bg-slate-800 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {f.nome}
            </button>
          ))}
        </div>
      </div>

      {quantosNaLista === 0 ? (
        <EmptyState
          icon={<Wallet size={48} />}
          title={busca || filtroTipo ? "Nada encontrado" : "Nenhuma movimentação"}
          hint={
            busca || filtroTipo
              ? "Tente outra palavra, ou toque em Tudo para ver a lista inteira."
              : "Registre entradas e saídas do caixa."
          }
        />
      ) : (
        <div className="space-y-4">
          {listaMovs.map((d, i) => (
            <div
              key={d.dia}
              className="entra-item"
              style={{ "--i": Math.min(i, 6) } as React.CSSProperties}
            >
              {/* O subtotal do dia responde "quanto entrou ontem" sem
                  ninguém somar nada na cabeça. */}
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 px-1">
                <p className="text-sm font-semibold text-slate-700">{formatDate(d.dia)}</p>
                <p className="text-xs text-slate-500">
                  <span className="text-emerald-600">+{brl(d.entradas)}</span>
                  {d.saidas > 0 && <span className="text-red-500"> −{brl(d.saidas)}</span>}
                  <span className="ml-2 font-bold text-slate-700">= {brl(d.resultado)}</span>
                </p>
              </div>

              <div className="divide-y divide-slate-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
                {d.movimentos.map((m) => (
                  /* Linha, não célula de tabela: cinco colunas num celular
                     viram rolagem lateral, e o dono lê no celular. */
                  <div key={m.id} className="toca flex flex-wrap items-center gap-x-3 gap-y-1 p-3 hover:bg-slate-50 sm:flex-nowrap">
                    <span className="shrink-0">
                      {m.tipo === "entrada" ? (
                        <ArrowDownCircle size={20} className="text-emerald-500" />
                      ) : m.tipo === "sangria" ? (
                        <Scissors size={20} className="text-amber-500" />
                      ) : (
                        <ArrowUpCircle size={20} className="text-red-500" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-800">{m.descricao}</p>
                      <p className="truncate text-xs text-slate-400">
                        {m.categoria}
                        <span className="mx-1">·</span>
                        <span>{nomeDaForma(m.formaPagamento)}</span>
                        <span className="mx-1">·</span>
                        {formatDateTime(m.data).slice(-5)}
                      </p>
                      {/*
                        O custo que veio junto com a entrada.

                        "Entrou o valor total ou só o lucro?" chegou do balcão
                        sobre uma OS de R$ 180 com peça de R$ 80. A conta
                        sempre esteve certa — entra o cheio, o custo desconta
                        no lucro — mas a linha mostrava só os R$ 180, e não
                        havia como conferir olhando a tela. Quem tem dúvida
                        sobre o próprio dinheiro não sossega com explicação:
                        sossega vendo o número.
                      */}
                      {(() => {
                        const l = lucroDoMovimento(m);
                        if (!l) return null;
                        return (
                          <p className="truncate text-xs text-slate-500">
                            custo {brl(l.custo)}
                            <span className="mx-1">·</span>
                            sobra <b className="text-emerald-600">{brl(l.lucro)}</b>
                          </p>
                        );
                      })()}
                    </div>

                    <p
                      className={`shrink-0 text-right font-bold tabular-nums ${
                        m.tipo === "entrada" ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {m.tipo === "entrada" ? "+" : "−"} {brl(m.valor)}
                    </p>

                    {/* No celular os botões descem: ao lado do valor eles
                        cortavam o número da venda. */}
                    <div className="flex w-full shrink-0 justify-end gap-3 sm:w-auto sm:gap-0.5">
                      {/* Recibo só de venda: despesa e sangria são conta da
                          loja, não têm o que entregar para cliente nenhum.
                          Mas sangria e saída também ganham papel — com mais
                          de uma pessoa no balcão, a linha do sistema sozinha
                          é o bastante para virar "eu não tirei nada". */}
                      <button
                        className={`btn-ghost !p-1.5 ${
                          m.tipo === "entrada" ? "text-brand-600" : "text-slate-400"
                        }`}
                        title={
                          m.tipo === "entrada"
                            ? "Imprimir recibo para o cliente"
                            : "Comprovante de sangria / saída"
                        }
                        onClick={() =>
                          m.tipo === "entrada"
                            ? imprimirVenda(m)
                            : printHTML(
                                reciboMovimento(m, config),
                                "Comprovante",
                                config.papelImpressao || "a4"
                              )
                        }
                      >
                        <Receipt size={15} />
                      </button>
                      {(() => {
                        const v = m.tipo === "entrada" ? vendaDe(m.id) : undefined;
                        if (!v || !podeDevolver(v)) return null;
                        return (
                          <button
                            className="btn-ghost !p-1.5 text-slate-500"
                            title="Tirar item da venda"
                            aria-label="Tirar item da venda"
                            onClick={() => setCorrigindo(v)}
                          >
                            <Undo2 size={15} />
                          </button>
                        );
                      })()}
                      <button
                        className="btn-ghost !p-1.5 text-red-400"
                        title="Excluir"
                        onClick={() => apagarMovimento(m)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      </>
      )}

      {corrigindo && <Devolucao corrigir={corrigindo} onClose={() => setCorrigindo(null)} />}

      <AbrirCaixaModal open={abrindo} onClose={() => setAbrindo(false)} onConfirm={abrirCaixa} />

      <MovimentoModal
        tipo={modal}
        produtos={produtos}
        clientes={clientes}
        onClose={() => setModal(null)}
        onSave={async (m, extra) => {
          /*
           * A trava do clique duplo tem que morar AQUI, junto do await.
           *
           * A janela levanta a dela e baixa por um `setTimeout` de 1,5s, que
           * é um chute: no 4G do balcão a gravação passa disso, o botão
           * volta a aceitar clique com a primeira ainda no ar, e o
           * lançamento entra duas vezes no caixa.
           */
          if (lancandoMov) return;
          // Lançamento de um dia que já passou não entra na gaveta de hoje:
          // o papel saiu naquele dia. Ver sessaoDoLancamento em lib/caixa.ts.
          const dia = diaLocal(m.data);
          let sessaoId = sessaoDoLancamento(dia, sessaoAberta);
          if (dia === hojeISO()) {
            const caixa = await caixaPara(m.tipo, m.formaPagamento);
            if (!caixa.ok) return;
            sessaoId = caixa.sessaoId;
          }
          setLancandoMov(true);
          try {
            // Lança o dinheiro primeiro e só então mexe no estoque. Se algo
            // falhar, o erro APARECE — antes a falha era engolida e sobrava
            // baixa de estoque sem lançamento correspondente no caixa.
            await saveMovimento({ ...m, sessaoId, custoRelacionado: extra?.custo });
            if (extra?.baixa && extra.produtoId) {
              const paradas = await moverTodos(
                moverEstoque,
                deltasApos([{ produtoId: extra.produtoId, quantidade: extra.quantidade || 1 }], produtos)
              );
              if (paradas.length > 0) aviso.erro(avisoDeEstoqueParado(paradas));
            }
            setModal(null);
            aviso.sucesso(
              `${m.tipo === "entrada" ? "Entrada" : m.tipo === "sangria" ? "Sangria" : "Saída"} de ${brl(m.valor)} registrada.`
            );
          } catch (e) {
            aviso.erro(
              "Não foi possível registrar no caixa:\n\n" +
                (e instanceof Error ? e.message : String(e))
            );
          } finally {
            setLancandoMov(false);
          }
        }}
      />

      {verSessao && (
        <DetalheFechamento
          sessao={verSessao}
          movimentos={movimentos}
          onClose={() => setVerSessao(null)}
          onImprimir={() => imprimirFechamentoAntigo(verSessao)}
        />
      )}

      {/* Fechamento de caixa */}
      {/* Fora do "caixa aberto": depois de confirmar, o caixa fecha e a
          janela precisa continuar para mostrar a sobra ou a falta. */}
      {cego && (
        <FechamentoCego
          esperado={cego}
          mesasAbertas={comandasAbertas(comandas).length}
          onClose={() => {
            setCego(null);
            setVerSessao(resumoDepois);
            setResumoDepois(null);
          }}
          onConfirm={(contadoPorForma) => confirmarFechamento(contadoPorForma.dinheiro, { contadoPorForma, esperadoPorForma: cego })}
        />
      )}
      {fechando && sessaoAberta && (
        <FecharCaixaModal
          abertura={abertura}
          entradas={entradas}
          saidas={saidas}
          sangrias={sangrias}
          saldo={saldo}
          emEspecie={resumo.emEspecie}
          mesasAbertas={comandasAbertas(comandas).length}
          porForma={resumo.porForma}
          onImprimir={imprimirResumo}
          onClose={() => setFechando(false)}
          onConfirm={confirmarFechamento}
        />
      )}
    </div>
  );
};

const Resumo: React.FC<{ label: string; value: number; color: string; icon: React.ReactNode }> = ({ label, value, color, icon }) => (
  <div className="card">
    <p className="flex items-center gap-2 text-sm text-slate-500">{icon} {label}</p>
    <p className={`mt-1 text-2xl font-bold ${color}`}>{brl(value)}</p>
  </div>
);

const AbrirCaixaModal: React.FC<{ open: boolean; onClose: () => void; onConfirm: (v: number) => Promise<void> }> = ({ open, onClose, onConfirm }) => {
  const [valor, setValor] = useState(0);
  const [abrindo, setAbrindo] = useState(false);

  // A janela não é desmontada ao fechar: sem isto, o troco da abertura de
  // ontem continua no campo amanhã, e ninguém confere um campo preenchido.
  React.useEffect(() => {
    if (open) {
      setValor(0);
      setAbrindo(false);
    }
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title="Abrir caixa" maxWidth="max-w-md"
      footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button><button className="btn-success" disabled={abrindo} onClick={async () => {
        if (abrindo) return;
        setAbrindo(true);
        // Volta mesmo quando dá erro: o botão ficava preso em "Abrindo...".
        await onConfirm(valor);
        setAbrindo(false);
      }}>{abrindo ? "Abrindo..." : "Abrir caixa"}</button></>}
    >
      <Field label="Valor de abertura (troco inicial)">
        <InputNumero dinheiro autoFocus value={valor} onChange={(v) => setValor(v ?? 0)} />
      </Field>
    </Modal>
  );
};

// ====== Modal de movimentação (entrada/saída/sangria) ======
const MovimentoModal: React.FC<{
  tipo: TipoMovimento | null;
  produtos: Produto[];
  clientes: Cliente[];
  onClose: () => void;
  onSave: (m: MovimentoCaixa, extra?: Extra) => void;
}> = ({ tipo, produtos, clientes, onClose, onSave }) => {
  const { ramo, sessoes } = useApp();
  const sessaoAberta = achaSessaoAberta(sessoes);
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState(0);
  const [categoria, setCategoria] = useState("");
  const [catCustom, setCatCustom] = useState("");
  const [forma, setForma] = useState<FormaPagamento>("dinheiro");
  // produto
  const [prodId, setProdId] = useState("");
  const [prodCusto, setProdCusto] = useState(0);
  const [quantidade, setQuantidade] = useState(1);
  const [baixa, setBaixa] = useState(true);
  const [buscaProd, setBuscaProd] = useState("");
  const [abertoProd, setAbertoProd] = useState(false);
  const [clienteId, setClienteId] = useState("");
  /* Antes do `if (!tipo) return null` de propósito: hook depois de um return
     condicional muda de ordem entre renderizações e o React quebra. */
  const [gravando, setGravando] = useState(false);
  /* A data do lançamento. Nasce hoje — é o caso de quase todo lançamento —
     e existe para o dia em que se percebe a compra da semana passada. */
  const [dia, setDia] = useState(hojeISO);

  React.useEffect(() => {
    if (tipo) {
      setDescricao("");
      setValor(0);
      setCategoria(tipo === "entrada" ? "Venda" : tipo === "sangria" ? "Sangria" : "Despesa");
      setCatCustom("");
      setForma("dinheiro");
      setProdId("");
      setProdCusto(0);
      setQuantidade(1);
      setBaixa(true);
      setBuscaProd("");
      setClienteId("");
      setDia(hojeISO());
      setGravando(false);
    }
  }, [tipo]);

  if (!tipo) return null;
  const titulo = tipo === "entrada" ? "Nova entrada / venda" : tipo === "sangria" ? "Sangria (retirada)" : "Saída / Despesa";
  const cats = tipo === "entrada" ? catsEntrada(temModulo(ramo, "os")) : CATS_SAIDA;

  const pickProduto = (p: Produto) => {
    setProdId(p.id);
    setDescricao(p.nome);
    setProdCusto(p.custo || 0);
    // precoEfetivo, nunca p.preco: com promoção valendo, a gôndola e a
    // etiqueta anunciam um valor e esta tela cobrava o cheio. Quem aparece
    // como mentiroso é a loja, não o sistema.
    setValor(precoEfetivo(p) * quantidade);
    setCategoria("Venda");
    setBuscaProd(p.nome);
    setAbertoProd(false);
  };
  const setQtd = (q: number) => {
    setQuantidade(q);
    if (prodId) {
      const p = produtos.find((x) => x.id === prodId);
      if (p) setValor(precoEfetivo(p) * q);
    }
  };

  // A mesma busca da OS e do resto do sistema: sem acento ("agua" acha "Água
  // mineral"), por código de barras e em ordem previsível. O filtro daqui era
  // um `includes` cru, que exigia acentuar certo para achar o produto.
  const filtroProd = produtosParaOS(produtos, buscaProd);

  const salvar = () => {
    if (valor <= 0) return aviso.alerta("Informe um valor válido.");
    if (prodId && !(quantidade > 0)) return aviso.alerta("Informe a quantidade vendida.");
    const probData = problemaNaDataDoLancamento(dia);
    if (probData) return aviso.alerta(probData);
    // Clique duplo no balcão acontece o tempo todo, e aqui ele vira dinheiro
    // lançado duas vezes.
    if (gravando) return;
    setGravando(true);
    const catFinal = categoria === "Outro" ? catCustom.trim() || "Outro" : categoria;
    onSave(
      {
        id: uid(),
        tipo,
        categoria: catFinal || (tipo === "entrada" ? "Venda" : "Despesa"),
        descricao: descricao || titulo,
        valor,
        formaPagamento: forma,
        clienteId: tipo === "entrada" && clienteId ? clienteId : undefined,
        // Compra de peça é reposição de estoque, não despesa do mês: o custo
        // entra no resultado quando a peça for vendida.
        compraEstoque:
          tipo === "saida" &&
          ["Compra de peça", "Fornecedor"].includes(categoria),
        data: carimboDoLancamento(dia),
      },
      tipo === "entrada" && prodId ? { produtoId: prodId, quantidade, baixa, custo: prodCusto * quantidade } : undefined
    );
    // A janela fecha sozinha ao terminar; se der erro ela continua aberta e
    // o botão precisa voltar a funcionar.
    setTimeout(() => setGravando(false), 1500);
  };

  return (
    <Modal open={!!tipo} onClose={onClose} title={titulo} maxWidth="max-w-md"
      footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button><button className={tipo === "entrada" ? "btn-success" : "btn-primary"} onClick={salvar} disabled={gravando}>{gravando ? "Registrando..." : "Registrar"}</button></>}
    >
      <div className="space-y-4">
        {/* Busca de produto (só entrada) */}
        {tipo === "entrada" && produtos.length > 0 && (
          <Field label="Buscar produto do estoque (opcional)">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="input pl-9"
                placeholder="Digite o nome do produto..."
                value={buscaProd}
                onChange={(e) => { setBuscaProd(e.target.value); setAbertoProd(true); if (!e.target.value) setProdId(""); }}
                onFocus={() => setAbertoProd(true)}
                onBlur={() => setTimeout(() => setAbertoProd(false), 150)}
              />
              {abertoProd && filtroProd.length > 0 && (
                <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
                  {filtroProd.map((p) => (
                    <button key={p.id} type="button" className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50" onMouseDown={() => pickProduto(p)}>
                      <span className="text-slate-700">{p.nome}</span>
                      <span className="font-semibold text-emerald-600">{brl(precoEfetivo(p))}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Field>
        )}

        {/* Quantidade + baixa quando há produto */}
        {tipo === "entrada" && prodId && (
          <div className="grid grid-cols-2 items-end gap-4">
            <Field label="Quantidade">
              <InputNumero min={0} value={quantidade} onChange={(v) => setQtd(v ?? 0)} />
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm text-slate-600">
              <input type="checkbox" className="h-4 w-4" checked={baixa} onChange={(e) => setBaixa(e.target.checked)} />
              Dar baixa no estoque
            </label>
          </div>
        )}

        <Field label="Descrição">
          <input className="input" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder={tipo === "sangria" ? "Retirada para banco..." : "Ex: Venda de película"} />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Valor (R$)">
            <InputNumero dinheiro value={valor} onChange={(v) => setValor(v ?? 0)} />
          </Field>
          {tipo !== "sangria" && (
            <Field label="Categoria">
              <select className="input" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                {cats.map((c) => (<option key={c} value={c}>{c}</option>))}
              </select>
            </Field>
          )}
        </div>

        {/*
          A DATA, para o lançamento que se percebe depois.
          Nasce hoje. Existe porque "comprei a fonte dia 04 e esqueci de
          lançar" não tinha conserto: o acerto caía no dia de hoje e
          estragava DOIS fechamentos em vez de arrumar um.
        */}
        <Field label="Data do lançamento">
          <input
            type="date"
            className="input"
            value={dia}
            max={hojeISO()}
            onChange={(e) => setDia(e.target.value)}
          />
          {dia !== hojeISO() && (
            <p className="mt-1 text-xs text-amber-600">
              Entra no dia {dia.split("-").reverse().join("/")} do histórico e no mês dele.
              {!sessaoDoLancamento(dia, sessaoAberta) && " O caixa de hoje e o fechamento já feito não mudam."}
            </p>
          )}
        </Field>

        {tipo !== "sangria" && categoria === "Outro" && (
          <Field label="Qual categoria?">
            <input className="input" value={catCustom} onChange={(e) => setCatCustom(e.target.value)} placeholder="Digite a categoria" />
          </Field>
        )}

        {tipo !== "sangria" && (
          <Field label="Forma de pagamento">
            {/* O lançamento manual é entrada OU saída, então oferece as duas
                listas juntas: aqui se registra tanto a venda que ficou de
                fora quanto a conta paga no boleto. */}
            <select className="input" value={forma} onChange={(e) => setForma(e.target.value as FormaPagamento)}>
              {TODAS_AS_FORMAS.map((f) => (
                <option key={f.k} value={f.k}>
                  {f.nome}
                </option>
              ))}
            </select>
          </Field>
        )}

        {/* Cliente é opcional: no balcão, parar a fila para cadastrar
            alguém que só quer um cabo é o caminho para ninguém usar. Quando
            informado, o nome sai no recibo. */}
        {tipo === "entrada" && clientes.length > 0 && (
          <Field label="Cliente (opcional, sai no recibo)">
            <select
              className="input"
              value={clienteId}
              onChange={(e) => setClienteId(e.target.value)}
            >
              <option value="">Sem cliente</option>
              {[...clientes]
                .sort((a, b) => txt(a.nome).localeCompare(txt(b.nome)))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
            </select>
          </Field>
        )}
      </div>
    </Modal>
  );
};

// ====== Modal de fechamento de caixa ======
const FecharCaixaModal: React.FC<{
  abertura: number;
  entradas: number;
  saidas: number;
  sangrias: number;
  saldo: number;
  /** O que devia estar em PAPEL na gaveta. É contra isto que se confere. */
  emEspecie: number;
  /** Mesas ainda abertas. O que elas pagarem NÃO entra neste fechamento. */
  mesasAbertas: number;
  /** Do resumo, e não somado aqui: forma vazia e "Dinheiro" são o mesmo balde */
  porForma: Record<string, number>;
  onImprimir: () => void;
  onClose: () => void;
  onConfirm: (contado?: number) => void;
}> = ({ abertura, entradas, saidas, sangrias, saldo, emEspecie, mesasAbertas, porForma, onImprimir, onClose, onConfirm }) => {
  const formas = Object.entries(porForma);

  // Texto, e não número, porque campo vazio precisa ser diferente de zero:
  // "não contei" e "contei e deu zero" são conclusões bem diferentes.
  const [contadoTxt, setContadoTxt] = useState("");
  /*
   * Mesa aberta na hora de fechar o caixa.
   *
   * O que essas mesas pagarem NÃO entra neste fechamento: o dinheiro entra
   * quando a comanda fecha, e isso vai acontecer depois. Quem conta a
   * gaveta agora precisa saber, senão procura uma diferença que não existe.
   *
   * Avisa e não trava: restaurante fecha o caixa com mesa comendo, e travar
   * o fechamento por isso prenderia o caixa numa fila que não é dele.
   */
  const contado = contadoTxt.trim() === "" ? undefined : paraDinheiro(contadoTxt) ?? NaN;
  const invalido = contado !== undefined && Number.isNaN(contado);
  /*
   * Contra o que está EM ESPÉCIE, nunca contra o saldo. O saldo soma cartão
   * e Pix, que nunca passaram pela gaveta: uma loja com R$ 3.000 na
   * maquininha e R$ 200 em papel via "falta R$ 3.000" todo dia, e diferença
   * que aparece sempre é diferença que ninguém mais lê.
   */
  const diferenca = contado === undefined || invalido ? undefined : Math.round((contado - emEspecie) * 100) / 100 + 0;

  return (
    <Modal open onClose={onClose} title="Fechamento de caixa" maxWidth="max-w-lg"
      footer={
        <>
          <button className="btn-secondary" onClick={onImprimir}><Printer size={16} /> Imprimir</button>
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-danger" disabled={invalido} onClick={() => onConfirm(contado)}><Lock size={16} /> Confirmar fechamento</button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-4">
          <Linha label="Abertura (troco)" value={brl(abertura)} />
          <Linha label="Entradas" value={`+ ${brl(entradas)}`} cls="text-emerald-600" />
          <Linha label="Saídas / despesas" value={`- ${brl(saidas)}`} cls="text-red-600" />
          <Linha label="Sangrias" value={`- ${brl(sangrias)}`} cls="text-amber-600" />
          <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 font-semibold">
            <span className="text-slate-600">Saldo com cartão e Pix</span>
            <span>{brl(saldo)}</span>
          </div>
          {/* Este é o número que a mão confere. Ele vem depois do saldo e em
              destaque de propósito: era o saldo que aparecia grande, e era
              contra ele que a pessoa contava. */}
          <div className="mt-1 flex items-center justify-between text-lg font-bold text-slate-900">
            <span>Esperado em papel na gaveta</span><span>{brl(emEspecie)}</span>
          </div>
        </div>

        {mesasAbertas > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <b>
              {mesasAbertas} mesa{mesasAbertas > 1 ? "s" : ""} ainda aberta
              {mesasAbertas > 1 ? "s" : ""}.
            </b>{" "}
            O que elas pagarem não entra neste fechamento — o dinheiro entra
            quando a comanda fecha, e isso vai acontecer depois. Não procure
            essa diferença na gaveta.
          </div>
        )}

        <div>
          <p className="label">Entradas por forma de pagamento</p>
          {formas.length === 0 ? (
            <p className="text-sm text-slate-400">Sem entradas.</p>
          ) : (
            <div className="rounded-lg border border-slate-200 p-3">
              {formas.map(([f, v]) => (
                <div key={f} className="flex justify-between py-0.5 text-sm">
                  <span className="text-slate-600">{nomeDaForma(f)}</span>
                  <span className="font-semibold text-slate-800">{brl(v)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Contagem da gaveta: é o que transforma o fechamento em conferência
            de verdade. Sem isso o sistema só concorda consigo mesmo. */}
        <div>
          <label className="label">Dinheiro contado na gaveta (opcional)</label>
          <p className="mb-1 text-xs text-slate-500">
            Só o que está em papel. Cartão e Pix não passam pela gaveta.
          </p>
          <input
            className="input"
            inputMode="decimal"
            placeholder={`Esperado em papel: ${brl(emEspecie)}`}
            value={contadoTxt}
            onChange={(e) => setContadoTxt(e.target.value)}
          />
          <ContarGaveta onSoma={(v) => setContadoTxt(v === undefined ? "" : v.toFixed(2).replace(".", ","))} />
          {invalido && (
            <p className="mt-1 text-xs font-medium text-red-600">
              Valor inválido. Use apenas números, com vírgula nos centavos.
            </p>
          )}
          {diferenca !== undefined && (
            <p
              className={`mt-1 text-sm font-semibold ${
                Math.abs(diferenca) <= 0.5
                  ? "text-emerald-600"
                  : diferenca > 0
                    ? "text-amber-600"
                    : "text-red-600"
              }`}
            >
              {Math.abs(diferenca) <= 0.5
                ? "Bateu com o esperado."
                : diferenca > 0
                  ? `Sobrou ${brl(diferenca)} na gaveta.`
                  : `Faltou ${brl(Math.abs(diferenca))} na gaveta.`}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-400">
            Em branco, o caixa fecha sem conferência — e a diferença do dia
            não fica registrada.
          </p>
        </div>
      </div>
    </Modal>
  );
};

/**
 * Histórico de fechamentos.
 *
 * Antes o caixa só abria e fechava: a sessão de ontem sumia da tela e não
 * havia como conferir depois. Quem precisa bater o dinheiro no fim do dia —
 * ou explicar uma diferença três dias atrás — não tinha onde olhar.
 */
const Fechamentos: React.FC<{
  sessoes: SessaoCaixa[];
  movimentos: MovimentoCaixa[];
  onVer: (s: SessaoCaixa) => void;
  onImprimir: (s: SessaoCaixa) => void;
}> = ({ sessoes, movimentos, onVer, onImprimir }) => {
  /*
   * Índice montado uma vez. Chamar movimentosDaSessao dentro do laço varre
   * a lista inteira para CADA sessão: com um ano de fechamentos diários e
   * dez mil lançamentos são milhões de comparações por renderização.
   */
  const porSessao = useMemo(() => movimentosPorSessao(movimentos), [movimentos]);

  /*
   * Um ano de fechamento diário são 365 cartões numa tela só. Ninguém rola
   * até o de março; quem precisa de um antigo vai pelo botão.
   */
  const [quantos, setQuantos] = useState(30);

  if (sessoes.length === 0) {
    return (
      <EmptyState
        icon={<History size={48} />}
        title="Nenhum caixa fechado ainda"
        hint="Ao fechar o caixa, o resumo do dia fica guardado aqui para conferência."
      />
    );
  }
  return (
    <div className="space-y-2">
      {sessoes.slice(0, quantos).map((s) => {
        const r = resumoCaixa(s, porSessao.get(s.id) ?? []);
        const conf = conferencia(r);
        return (
          <div key={s.id} className="card linha-card">
            <div className="linha-card-info">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-800">
                {formatDate(s.abertoEm)}
                <span className={`badge ${CONFERENCIA_META[conf].cor}`}>
                  {CONFERENCIA_META[conf].label}
                  {r.diferenca !== undefined && conf !== "certo" && (
                    <> {r.diferenca > 0 ? "+" : "-"} {brl(Math.abs(r.diferenca))}</>
                  )}
                </span>
              </p>
              <p className="text-xs text-slate-500">
                {formatDateTime(s.abertoEm)} até {s.fechadoEm ? formatDateTime(s.fechadoEm) : "-"}
                {s.fechadoPor ? ` · por ${s.fechadoPor}${s.cego ? " (cego)" : ""}` : ""}
                {" · "}
                {r.quantidade} movimentação(ões)
              </p>
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <span className="text-emerald-600">+ {brl(r.entradas)}</span>
              <span className="text-red-600">- {brl(r.saidas + r.sangrias)}</span>
              <span className="font-bold text-slate-800">{brl(r.saldo)}</span>
            </div>

            <div className="linha-card-fim ml-auto flex gap-1">
              <button className="btn-secondary !py-1.5 text-xs" onClick={() => onVer(s)}>
                Ver
              </button>
              <button className="btn-ghost !p-2" title="Imprimir" onClick={() => onImprimir(s)}>
                <Printer size={15} />
              </button>
            </div>
          </div>
        );
      })}

      {sessoes.length > quantos && (
        <button
          className="btn-secondary w-full"
          onClick={() => setQuantos((n) => n + 30)}
        >
          Ver mais 30 ({sessoes.length - quantos} anteriores)
        </button>
      )}
    </div>
  );
};

/** Detalhe de um fechamento antigo, com a lista completa de movimentos */
const DetalheFechamento: React.FC<{
  sessao: SessaoCaixa;
  movimentos: MovimentoCaixa[];
  onClose: () => void;
  onImprimir: () => void;
}> = ({ sessao, movimentos, onClose, onImprimir }) => {
  const movs = movimentosDaSessao(sessao, movimentos);
  const r = resumoCaixa(sessao, movs);
  const conf = conferencia(r);
  const { vendas, ordens, fiados, config } = useApp();
  const dia = useMemo(
    () => resumoDoDia(sessao, { movimentos, vendas, ordens, fiados }),
    [sessao, movimentos, vendas, ordens, fiados]
  );
  const gaveta = fraseDaGaveta(sessao, movimentos);

  return (
    <Modal
      open
      onClose={onClose}
      title={`Caixa de ${formatDate(sessao.abertoEm)}`}
      maxWidth="max-w-2xl"
      footer={
        <>
          <button className="btn-secondary" onClick={onImprimir}>
            <Printer size={16} /> Imprimir
          </button>
          {/* Sem número: abre a lista de contatos, e a pessoa escolhe o dono. */}
          <button
            className="btn-secondary"
            onClick={() => abrirWhatsapp("", textoDoResumo(txt(config.nomeLoja), sessao, dia, gaveta))}
          >
            <MessageCircle size={16} /> Mandar
          </button>
          <button className="btn-primary" onClick={onClose}>
            Fechar
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-500">
          Aberto em {formatDateTime(sessao.abertoEm)} · fechado em{" "}
          {sessao.fechadoEm ? formatDateTime(sessao.fechadoEm) : "-"}
          {sessao.fechadoPor ? ` por ${sessao.fechadoPor}` : ""}
        </p>

        <div className="resumo-dia">
          <div className="numeros">
            <p>
              <span>Entrou</span>
              <b className="valor">{brl(dia.entrou)}</b>
            </p>
            {/* No cego quem fecha é funcionário: a margem não é assunto dele. */}
            {!sessao.cego && (
              <p>
                <span>Lucro do dia</span>
                <b className="valor">{brl(dia.sobrou)}</b>
              </p>
            )}
          </div>
          <p className="conferiu" data-conf={conf}>{gaveta}</p>
          <ul>
            {linhasDoResumo(dia).map((l) => (
              <li key={l}>{l}</li>
            ))}
            {dia.maisVendidos.length > 0 && (
              <li>
                Mais saiu: {dia.maisVendidos.map((x) => `${x.nome} (${x.quantidade.toLocaleString("pt-BR")})`).join(", ")}
              </li>
            )}
          </ul>
        </div>

        {sessao.contadoPorForma && sessao.esperadoPorForma && (
          <div className="rounded-xl border border-slate-200 p-3 text-sm">
            <p className="label">Contagem às cegas, por forma</p>
            {diferencasPorForma(sessao.esperadoPorForma, sessao.contadoPorForma).map((l) => (
              <div key={l.forma} className="flex justify-between py-0.5">
                <span>{nomeDaForma(l.forma)}</span>
                <span className="valor">
                  {brl(l.esperado)} → {l.contado === undefined ? "não contado" : brl(l.contado)}
                  {l.diferenca !== undefined && Math.abs(l.diferenca) > 0.5 && (
                    <b className={l.diferenca > 0 ? " text-amber-700" : " text-red-700"}> ({l.diferenca > 0 ? "+" : ""}{brl(l.diferenca)})</b>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl bg-slate-50 p-4">
          <Linha label="Abertura (troco)" value={brl(r.abertura)} />
          <Linha label="Entradas" value={`+ ${brl(r.entradas)}`} cls="text-emerald-600" />
          <Linha label="Saídas / despesas" value={`- ${brl(r.saidas)}`} cls="text-red-600" />
          <Linha label="Sangrias" value={`- ${brl(r.sangrias)}`} cls="text-amber-600" />
          <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-lg font-bold">
            <span>Saldo com cartão e Pix</span>
            <span>{brl(r.saldo)}</span>
          </div>
          {r.contado !== undefined && (
            <>
              {/* Sem esta linha a conta não fechava para quem lê: o saldo soma
                  cartão e Pix, e a gaveta se confere contra o papel. */}
              <Linha label="Esperado em papel" value={brl(r.emEspecie)} />
              <Linha label="Contado na gaveta" value={brl(r.contado)} />
              <div className="mt-1 flex items-center justify-between">
                <span className={`badge ${CONFERENCIA_META[conf].cor}`}>
                  {CONFERENCIA_META[conf].label}
                </span>
                <span className="font-bold text-slate-700">
                  {(r.diferenca || 0) > 0 ? "+" : (r.diferenca || 0) < 0 ? "-" : ""}{" "}
                  {brl(Math.abs(r.diferenca || 0))}
                </span>
              </div>
            </>
          )}
        </div>

        {Object.keys(r.porForma).length > 0 && (
          <div>
            <p className="label">Entradas por forma de pagamento</p>
            <div className="rounded-lg border border-slate-200 p-3">
              {Object.entries(r.porForma).map(([f, v]) => (
                <div key={f} className="flex justify-between py-0.5 text-sm">
                  <span className="text-slate-600">{nomeDaForma(f)}</span>
                  <span className="font-semibold text-slate-800">{brl(v)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <p className="label">Movimentações ({movs.length})</p>
          {movs.length === 0 ? (
            <p className="text-sm text-slate-400">Nenhuma movimentação nesta sessão.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto overscroll-contain rounded-lg border border-slate-200">
              {[...movs]
                .sort((a, b) => txt(a.data).localeCompare(txt(b.data)))
                .map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-sm last:border-0"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      <span className="text-slate-700">{m.descricao}</span>
                      <span className="ml-2 text-xs text-slate-400">
                        {formatDateTime(m.data)}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-semibold ${
                        m.tipo === "entrada" ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {m.tipo === "entrada" ? "+" : "-"} {brl(m.valor)}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};

const Linha: React.FC<{ label: string; value: string; cls?: string }> = ({ label, value, cls }) => (
  <div className="flex justify-between py-0.5 text-sm">
    <span className="text-slate-600">{label}</span>
    <span className={`font-semibold ${cls || "text-slate-800"}`}>{value}</span>
  </div>
);
