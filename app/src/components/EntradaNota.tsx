import { hojeISO } from "../lib/contas";
import React, { useRef, useMemo, useState } from "react";
import { chegadaDaEntrada, mensagemPecaChegou } from "../lib/pedido-peca";
import type { OrdemServico, PedidoPeca } from "../lib/types";
import { ImpactoMargem } from "./ImpactoMargem";
import { impactoDoCusto, MARGEM_ALVO_PADRAO } from "../lib/margem";
import { tabelaSegura } from "../lib/tabela-precos";
import { Truck, Search, Plus, Trash2 } from "lucide-react";
import { caixaPara } from "./CaixaFechado";
import { aviso } from "./Aviso";
import { Modal, Field, InputNumero } from "./ui";
import { useApp } from "../store/AppStore";
import { temRecurso } from "../lib/ramos";
import { comLoteNovo, problemaNoLote } from "../lib/lotes";
import { uid, nowISO, brl, txt, whatsappLink } from "../lib/format";
import { normalizar } from "../lib/busca";
import {
  totalMercadoria,
  totalDaEntrada,
  custoRateado,
  aplicarEntrada,
  problemaNaEntrada,
  custoMedio,
  type ItemEntrada,
} from "../lib/entrada";
import { FORMAS_DE_COMPRA } from "../lib/pagamento";
import type { FormaPagamento, MovimentoCaixa, Produto } from "../lib/types";
import { LeituraDeNota } from "./LeituraDeNota";
import { paraEntrada } from "../lib/leitura-nota";

/**
 * Nota do fornecedor virando estoque.
 *
 * Repor era abrir produto por produto, somar a quantidade na mão e ajustar o
 * custo de cabeça. Com trinta itens é meia hora e pelo menos um erro — e o
 * erro mais comum é o pior: esquecer de atualizar o custo. O produto fica
 * com o custo de seis meses atrás e o relatório mostra uma margem que não
 * existe.
 *
 * A conta mora em lib/entrada.ts, com teste.
 */
export const EntradaNota: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { produtos, fornecedores, config, ordens, clientes, ramo, saveProduto, saveMovimento, saveOrdem } = useApp();
  // Loja que controla validade: cada item que chega pode trazer o seu lote.
  const usaLote = temRecurso(ramo, "validade");
  const [chegadas, setChegadas] = useState<{ os: OrdemServico; pedido: PedidoPeca }[] | null>(null);
  const [busca, setBusca] = useState("");
  const [itens, setItens] = useState<ItemEntrada[]>([]);
  const [frete, setFrete] = useState(0);
  const [desconto, setDesconto] = useState(0);
  const [fornecedor, setFornecedor] = useState("");
  const [nota, setNota] = useState("");
  const [forma, setForma] = useState<FormaPagamento>("dinheiro");
  const [gravando, setGravando] = useState(false);
  /**
   * Produtos que a leitura por foto achou e o estoque não tem. Só existem
   * na tela até o "Lançar": são gravados junto da entrada, depois do
   * dinheiro. Fechar a janela antes não deixa cadastro órfão.
   */
  const [novos, setNovos] = useState<Produto[]>([]);
  const todos = useMemo(() => [...produtos, ...novos], [produtos, novos]);

  /**
   * A entrada em andamento. Se der erro no quinto item, apertar de novo não
   * paga a nota outra vez nem soma de novo os quatro que já subiram.
   */
  const tentativa = useRef({ id: uid(), subiram: new Set<string>() });
  // useMemo aqui: "entrada" é recriado a cada render, então o cache nunca
  // valia e as dependências declaradas mentiam sobre o que ele observa.
  const entrada = useMemo(() => ({ itens, frete, desconto }), [itens, frete, desconto]);
  const problema = problemaNaEntrada(entrada, todos);
  // Custo médio depois desta nota, contra o de antes (lib/margem.ts).
  const impacto = useMemo(() => {
    const rateado = custoRateado(entrada);
    const mudancas = itens
      .map((i) => {
        const p = todos.find((x) => x.id === i.produtoId);
        if (!p || Number(i.quantidade) <= 0) return null;
        return {
          produtoId: p.id,
          custoAntes: Number(p.custo) || 0,
          custoDepois: custoMedio(p.quantidade, p.custo, i.quantidade, rateado[i.produtoId] ?? i.custoUnit),
        };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
    const tabela = config.tabelaServicos ? tabelaSegura(config.tabelaServicos) : undefined;
    return impactoDoCusto(mudancas, todos, tabela, config.margemAlvo ?? MARGEM_ALVO_PADRAO).filter((x) => x.emRisco);
  }, [entrada, itens, todos, config.tabelaServicos, config.margemAlvo]);

  const sugestoes = useMemo(() => {
    const t = normalizar(busca);
    if (!t) return [];
    return produtos
      .filter((p) => !p.servico && !itens.some((i) => i.produtoId === p.id))
      .filter(
        (p) => normalizar(p.nome).includes(t) || txt(p.codigoBarras).includes(t)
      )
      .slice(0, 6);
  }, [produtos, busca, itens]);

  const add = (produtoId: string) => {
    const p = produtos.find((x) => x.id === produtoId);
    if (!p) return;
    // O custo atual entra como sugestão: na maioria das notas ele não mudou,
    // e digitar tudo de novo é onde o erro acontece.
    setItens((v) => [
      ...v,
      { produtoId: p.id, descricao: p.nome, quantidade: 1, custoUnit: Number(p.custo) || 0 },
    ]);
    setBusca("");
  };

  const mudar = (i: number, patch: Partial<ItemEntrada>) =>
    setItens((v) => v.map((x, n) => (n === i ? { ...x, ...patch } : x)));

  const gravar = async () => {
    if (problema) return aviso.alerta(problema);
    if (gravando) return;

    const total = totalDaEntrada(entrada);
    if (
      !confirm(
        `Lançar a entrada de ${itens.length} item(ns)?\n\n` +
          `Total: ${brl(total)}\n` +
          `Pago em: ${FORMAS_DE_COMPRA.find((f) => f.k === forma)?.nome}\n\n` +
          "O estoque sobe, o custo vira a média ponderada e a compra sai do caixa."
      )
    ) {
      return;
    }

    let sessaoId: string | undefined;
    if (total > 0) {
      const caixa = await caixaPara("saida", forma);
      if (!caixa.ok) return;
      sessaoId = caixa.sessaoId;
    }
    setGravando(true);
    try {
      /*
       * O DINHEIRO PRIMEIRO, como em toda gravação do sistema.
       *
       * Estava ao contrário: o estoque subia e a compra saía do caixa depois.
       * Falhando no meio, a loja ficava com mercadoria que ninguém pagou — e
       * lucro inflado é invisível, ninguém procura por ele. Uma saída de
       * caixa sem mercadoria, ao contrário, salta aos olhos na conferência e
       * se conserta olhando o estoque.
       *
       * Compra de estoque NÃO é despesa do mês: é troca de dinheiro por
       * mercadoria, e vira custo quando a peça sai. Contar como despesa e
       * como custo mostrava prejuízo em venda lucrativa.
       */
      if (total > 0) {
        const mov: MovimentoCaixa = {
          id: tentativa.current.id,
          tipo: "saida",
          categoria: "Compra de peça",
          descricao:
            `Entrada de mercadoria${fornecedor ? ` - ${fornecedor}` : ""}` +
            `${nota ? ` (nota ${nota})` : ""}`,
          valor: total,
          /*
           * A forma é ESCOLHIDA, não chutada.
           *
           * Aqui era "dinheiro" fixo. Só que quase nenhuma nota de
           * fornecedor se paga em papel: é pix, boleto ou cartão. O
           * fechamento do dia desconta da gaveta tudo que sai em espécie,
           * então cada entrada lançada errada fazia o sistema esperar MENOS
           * papel do que a gaveta tinha e acusar SOBRA — todo dia que
           * chegava mercadoria.
           *
           * E diferença que aparece sempre é diferença que a pessoa aprende
           * a ignorar, justamente para o dia em que falta dinheiro de
           * verdade. Ver `emEspecie` em lib/caixa.ts.
           */
          formaPagamento: forma,
          compraEstoque: true,
          // O que veio, de quem e qual nota: é como se acha, meses depois,
          // de onde veio a peça que voltou com defeito (lib/rma.ts).
          itensEntrada: itens
            .filter((i) => Number(i.quantidade) > 0)
            // Custo já com frete e desconto rateados: é o que a peça custou de fato.
            .map((i) => ({ produtoId: i.produtoId, quantidade: Number(i.quantidade), custoUnit: custoRateado(entrada)[i.produtoId] ?? (Number(i.custoUnit) || 0) })),
          fornecedor: fornecedor.trim() || undefined,
          numeroNota: nota.trim() || undefined,
          sessaoId,
          data: nowISO(),
        };
        await saveMovimento(mov);
      }

      const rateado = custoRateado(entrada);
      // Um produto por vez, com todas as linhas dele: a mesma peça em duas
      // linhas entrava uma vez só, e a nota era paga inteira.
      for (const produtoId of new Set(itens.map((i) => i.produtoId))) {
        // `todos` inclui os produtos novos da leitura por foto: eles nascem
        // aqui, com a quantidade e o custo desta nota.
        const p = todos.find((x) => x.id === produtoId);
        const linhas = itens.filter((i) => i.produtoId === produtoId && Number(i.quantidade) > 0);
        if (!p || linhas.length === 0 || tentativa.current.subiram.has(produtoId)) continue;
        let novo = p;
        for (const i of linhas) {
          const somado = aplicarEntrada(novo, i.quantidade, rateado[produtoId] ?? i.custoUnit);
          // O lote é montado com o produto de ANTES da linha: é o saldo de
          // antes que diz quais lotes ainda estão vivos (lib/lotes.ts).
          novo =
            usaLote && i.validade && !problemaNoLote(i.validade, Number(i.quantidade))
              ? { ...somado, lotes: comLoteNovo(novo, i.validade, Number(i.quantidade), hojeISO()) }
              : somado;
        }
        await saveProduto(novo);
        tentativa.current.subiram.add(produtoId);
      }

      // Peça encomendada para OS: reserva para ela e devolve a OS à bancada
      // (lib/pedido-peca.ts). Falhar aqui não desfaz a entrada, que já está
      // gravada — só avisa qual OS ficou sem a marca.
      const { atualizadas, chegadas: vieram } = chegadaDaEntrada(
        ordens,
        itens.map((i) => ({ produtoId: i.produtoId, quantidade: Number(i.quantidade) || 0 })),
        nowISO()
      );
      for (const o of atualizadas) {
        try {
          await saveOrdem(o);
        } catch (e) {
          aviso.erro(`A peça da OS ${o.numero} entrou no estoque, mas a OS não foi marcada:\n\n` + (e instanceof Error ? e.message : String(e)));
        }
      }

      const cadastrados = novos.filter((p) => itens.some((i) => i.produtoId === p.id)).length;
      aviso.sucesso(
        `Entrada lançada. ${itens.length} item(ns) no estoque.` +
          (cadastrados > 0
            ? ` ${cadastrados} produto(s) novo(s) cadastrado(s) sem preço de venda: defina em Estoque antes de vender.`
            : "")
      );
      if (vieram.length) setChegadas(vieram);
      else onClose();
    } catch (e) {
      aviso.erro(
        "Não foi possível lançar a entrada:\n\n" + (e instanceof Error ? e.message : String(e))
      );
    } finally {
      setGravando(false);
    }
  };

  // A entrada trouxe peça encomendada: mostra quais OS voltam para a bancada
  // e deixa o aviso ao cliente a um toque.
  if (chegadas) {
    return (
      <Modal open onClose={onClose} title="Chegou peça de OS" footer={<button className="btn-primary" onClick={onClose}>Fechar</button>}>
        <p className="mb-3 text-sm">Estas peças ficaram reservadas para as OS abaixo. O balcão não vende peça reservada.</p>
        <div className="divide-y divide-linha">
          {chegadas.map(({ os, pedido }) => {
            const cli = clientes.find((c) => c.id === os.clienteId);
            return (
              <div key={pedido.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <b>OS {os.numero}</b> · {pedido.descricao} · {cli?.nome || "cliente"}
                </span>
                {cli?.telefone && (
                  <a
                    className="btn-secondary !py-1.5 text-xs"
                    href={whatsappLink(cli.telefone, mensagemPecaChegou(cli.nome, config.nomeLoja, os))}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Avisar no WhatsApp
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Entrada de mercadoria"
      maxWidth="max-w-3xl"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn-primary" disabled={!!problema || gravando} onClick={gravar}>
            <Truck size={16} /> Lançar {totalDaEntrada(entrada) > 0 && brl(totalDaEntrada(entrada))}
          </button>
        </>
      }
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        <Field label="Fornecedor">
          <input
            className="input"
            list="fornecedores-entrada"
            value={fornecedor}
            onChange={(e) => setFornecedor(e.target.value)}
          />
          <datalist id="fornecedores-entrada">
            {fornecedores.map((f) => (
              <option key={f.id} value={f.nome} />
            ))}
          </datalist>
        </Field>
        <Field label="Número da nota">
          <input className="input" value={nota} onChange={(e) => setNota(e.target.value)} />
        </Field>
        <Field label="Pago em" className="sm:col-span-2">
          <div className="flex flex-wrap gap-2">
            {FORMAS_DE_COMPRA.map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setForma(f.k)}
                className={`chip text-sm ${
                  forma === f.k
                    ? "bg-brand-600 text-white"
                    : "bg-white text-slate-600 ring-1 ring-slate-200"
                }`}
              >
                {f.nome}
              </button>
            ))}
          </div>
          {/* Só o que sai em espécie desconta da gaveta. Marcar pix como
              dinheiro faz o fechamento acusar sobra todo dia. */}
          <p className="mt-1 text-xs text-slate-400">
            Só "Dinheiro" sai da gaveta. As outras não entram na conferência do
            caixa.
          </p>
        </Field>
      </div>

      <LeituraDeNota
        produtos={produtos}
        onUsar={(casados, nota) => {
          const r = paraEntrada(casados, produtos, uid, nowISO());
          setNovos((v) => [...v, ...r.novos]);
          // Produto que já estava na lista soma a quantidade, em vez de
          // aparecer duas vezes (a lista usa o produto como chave).
          setItens((v) => {
            const lista = [...v];
            for (const i of r.itens) {
              const j = lista.findIndex((x) => x.produtoId === i.produtoId);
              if (j >= 0) lista[j] = { ...lista[j], quantidade: lista[j].quantidade + i.quantidade, custoUnit: i.custoUnit };
              else lista.push(i);
            }
            return lista;
          });
          if (!fornecedor && nota.fornecedor) setFornecedor(nota.fornecedor);
          aviso.sucesso(`${r.itens.length} item(ns) na entrada. Confira e clique em Lançar.`);
        }}
      />

      <div className="relative mb-2">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          className="input pl-10"
          placeholder="Buscar produto para adicionar (nome ou código de barras)"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>
      {sugestoes.length > 0 && (
        <div className="mb-3 space-y-1">
          {sugestoes.map((p) => (
            <button
              key={p.id}
              onClick={() => add(p.id)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50"
            >
              <span className="truncate">{p.nome}</span>
              <span className="shrink-0 text-xs text-slate-400">
                <Plus size={12} className="mr-1 inline" />
                {p.quantidade} em estoque · custo {brl(p.custo)}
              </span>
            </button>
          ))}
        </div>
      )}

      {itens.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">
          Leia a nota por foto ou busque os produtos acima.
        </p>
      ) : (
        <div className="mb-3 space-y-2">
          {itens.map((i, n) => (
            <div key={i.produtoId} className="grid grid-cols-12 items-end gap-2">
              <div className="col-span-12 sm:col-span-6">
                <p className="truncate text-sm font-medium text-slate-700">{i.descricao}</p>
              </div>
              <div className="col-span-5 sm:col-span-2">
                <label className="label">Qtd</label>
                <InputNumero
                  className="input !py-1.5 text-sm"
                  min={0}
                  value={i.quantidade}
                  onChange={(v) => mudar(n, { quantidade: v ?? 0 })}
                />
              </div>
              <div className="col-span-6 sm:col-span-3">
                <label className="label">Custo unitário</label>
                <InputNumero
                  className="input !py-1.5 text-sm"
                  value={i.custoUnit}
                  onChange={(v) => mudar(n, { custoUnit: v ?? 0 })}
                />
              </div>
              <div className="col-span-1">
                <button
                  className="btn-ghost !p-2 text-red-500"
                  onClick={() => setItens((v) => v.filter((_, x) => x !== n))}
                >
                  <Trash2 size={15} />
                </button>
              </div>
              {usaLote && (
                <label className="col-span-12 flex items-center gap-2 text-xs text-tinta-suave">
                  Validade deste lote
                  <input
                    type="date"
                    className="input !w-auto !py-1 text-sm"
                    value={i.validade || ""}
                    onChange={(e) => mudar(n, { validade: e.target.value })}
                  />
                </label>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Frete (R$)">
          <InputNumero className="input" value={frete} onChange={(v) => setFrete(v ?? 0)} />
          <p className="mt-1 text-xs text-slate-400">
            Entra no custo, rateado pelo valor de cada item. Frete fora do custo é margem
            fantasma: ele foi pago do mesmo jeito.
          </p>
        </Field>
        <Field label="Desconto do fornecedor (R$)">
          <InputNumero className="input" value={desconto} onChange={(v) => setDesconto(v ?? 0)} />
        </Field>
      </div>

      {itens.length > 0 && (
        <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">
          <div className="flex justify-between">
            <span>Mercadoria</span>
            <span>{brl(totalMercadoria(entrada))}</span>
          </div>
          {frete > 0 && (
            <div className="flex justify-between">
              <span>Frete</span>
              <span>{brl(frete)}</span>
            </div>
          )}
          {desconto > 0 && (
            <div className="flex justify-between">
              <span>Desconto</span>
              <span>- {brl(desconto)}</span>
            </div>
          )}
          <div className="mt-1 flex justify-between border-t pt-1 font-bold">
            <span>Sai do caixa</span>
            <span className="text-lg">{brl(totalDaEntrada(entrada))}</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Compra de estoque não é despesa do mês: ela vira custo quando a peça for
            vendida. Por isso não derruba o lucro do relatório.
          </p>
        </div>
      )}

      {/* Custo que sobe aperta o produto E os serviços da tabela que usam a peça. */}
      <div className="mt-3">
        <ImpactoMargem
          itens={impacto}
          titulo="A margem apertou"
          subtitulo="O fornecedor subiu o preço. Ajuste antes de vender o lote inteiro apertado."
          comTexto
        />
      </div>

      {problema && itens.length > 0 && (
        <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{problema}</p>
      )}
    </Modal>
  );
};
