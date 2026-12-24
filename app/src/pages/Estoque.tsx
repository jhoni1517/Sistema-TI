import React, { useMemo, useState } from "react";
import { pedirMotivo } from "../components/motivo";
import { aviso } from "../components/Aviso";
import { ImagemUpload } from "../components/ImagemUpload";
import { Etiquetas } from "../components/Etiquetas";
import { EntradaNota } from "../components/EntradaNota";
import { Inventario } from "../components/Inventario";
import { Reposicao } from "../components/Reposicao";
import { minimoSugerido, sugestaoDeCompra, textoDeQuantoDura } from "../lib/reposicao";
import { AcertoRapido } from "../components/AcertoRapido";
import { HistoricoProduto } from "../components/HistoricoProduto";
import { produtoDoCodigo, situacaoDoProduto, type SituacaoEstoque } from "../lib/prateleira";
import { giroDosProdutos, produtosParados, capitalParado } from "../lib/giro";
import { hojeISO } from "../lib/contas";
import { avisoDeEstoqueQueSubiu } from "../lib/estoque";
import { aoApagarProduto, textoDaConfirmacao } from "../lib/exclusao";
import { Plus, Search, History, Package, Pencil, Trash2, FolderTree, FolderPlus, CornerDownRight, Truck, Tag } from "lucide-react";
import { useApp } from "../store/AppStore";
import { ImportarPorFoto } from "../components/ImportarPorFoto";
import { Modal, Field, EmptyState, SectionTitle, InputNumero } from "../components/ui";
import { CatalogoPublico } from "../components/CatalogoPublico";
import { tiposDeCasco } from "../lib/casco";
import { validadeEfetiva, lotesRestantes } from "../lib/lotes";
import { temRecurso } from "../lib/ramos";
import { BotaoCamera } from "../components/Camera";
import { BotaoAvaliarUsado, FichaDoSeminovo, IconeFicha } from "../components/Seminovos";
import { normalizar } from "../lib/busca";
import { pendenciasDoProduto, produtosSemFiscal, pendenciasDaLoja } from "../lib/fiscal";
import { situacaoValidade, produtosVencendo } from "../lib/pdv";
import {
  precoEfetivo,
  promocaoValendo,
  percentualDaPromocao,
  problemaNaPromocao,
} from "../lib/promocao";
import { Cotacoes } from "../components/Cotacoes";
import { uid, nowISO, brl, txt, formatDate } from "../lib/format";
import type { Produto, Categoria, Fornecedor } from "../lib/types";

const vazio = (): Produto => ({
  id: uid(),
  nome: "",
  categoria: "",
  categoriaId: "",
  subcategoriaId: "",
  sku: "",
  quantidade: 0,
  estoqueMinimo: 2,
  custo: 0,
  preco: 0,
  fornecedor: "",
  fornecedorId: "",
  criadoEm: nowISO(),
});

type Filtro = "tudo" | Exclude<SituacaoEstoque, "ok"> | "vencendo" | "fiscal";

export const Estoque: React.FC = () => {
  const { produtos, categorias, fornecedores, cotacoes, vendas, ordens, ramo, config, saveProduto, removeProduto, saveCategoria, removeCategoria, saveFornecedor, removeFornecedor, auditar } = useApp();
  const [ficha, setFicha] = useState<Produto | null>(null);
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<Produto | null>(null);
  const [filtro, setFiltroCru] = useState<Filtro>("tudo");
  const [quantos, setQuantos] = useState(100);
  const setFiltro = (f: Filtro) => {
    setFiltroCru(f);
    setQuantos(100);
  };
  const [mais, setMais] = useState(false);
  /** Por id, e não o objeto: a janela mostra o saldo de agora, não o do toque */
  const [acertando, setAcertando] = useState("");
  const [historico, setHistorico] = useState("");
  const [catalogo, setCatalogo] = useState(false);
  const [gerCategorias, setGerCategorias] = useState(false);
  const [gerFornecedores, setGerFornecedores] = useState(false);
  const [verCotacoes, setVerCotacoes] = useState(false);
  const [etiquetas, setEtiquetas] = useState(false);
  const [entrada, setEntrada] = useState(false);
  const [inventario, setInventario] = useState(false);
  const [reposicao, setReposicao] = useState(false);

  const classes = useMemo(
    () => categorias.filter((c) => !c.paiId).sort((a, b) => txt(a.nome).localeCompare(txt(b.nome))),
    [categorias]
  );
  const subde = (paiId?: string) =>
    categorias.filter((c) => c.paiId === paiId).sort((a, b) => txt(a.nome).localeCompare(txt(b.nome)));

  const nomeCat = (p: Produto): string => {
    const cls = categorias.find((c) => c.id === p.categoriaId);
    const sub = categorias.find((c) => c.id === p.subcategoriaId);
    if (cls) return sub ? `${cls.nome} · ${sub.nome}` : cls.nome;
    return p.categoria || "sem categoria";
  };
  const nomeForn = (p: Produto): string =>
    fornecedores.find((f) => f.id === p.fornecedorId)?.nome || p.fornecedor || "";

  /** Quem acaba logo, pelo que saiu de verdade e não pelo mínimo do cadastro */
  const reposicoes = useMemo(() => sugestaoDeCompra(produtos, vendas, { ordens }), [produtos, vendas, ordens]);
  const dura = useMemo(() => new Map(reposicoes.map((x) => [x.produtoId, textoDeQuantoDura(x)])), [reposicoes]);
  const parados = useMemo(
    () => produtosParados(giroDosProdutos(produtos, vendas, hojeISO(), ordens), produtos),
    [produtos, vendas, ordens]
  );
  const parado = useMemo(() => new Map(parados.map((g) => [g.produtoId, g.diasParado])), [parados]);
  const situacao = useMemo(() => {
    const dias = new Map(reposicoes.map((x) => [x.produtoId, x.diasAteAcabar]));
    return new Map(produtos.map((p) => [p.id, situacaoDoProduto(p, { diasAteAcabar: dias.get(p.id), parado: parado.has(p.id) })]));
  }, [produtos, reposicoes, parado]);

  const cotacoesAbertas = useMemo(
    () => cotacoes.filter((c) => c.status === "aberta" || c.status === "respondida").length,
    [cotacoes]
  );

  /** Itens já em falta viram sugestão de cotação, sem redigitar nada */
  const emFalta = useMemo(
    () =>
      produtos
        .filter((p) => ["acabou", "acabando"].includes(situacao.get(p.id) || ""))
        .slice(0, 10)
        .map((p) => ({
          produtoId: p.id,
          descricao: p.nome,
          quantidade: Math.max(1, (p.estoqueMinimo || 1) - p.quantidade + 1),
        })),
    [produtos, situacao]
  );

  const resumo = useMemo(() => {
    // Serviço não é mercadoria: não vale nada em prateleira e nunca acaba.
    const fisicos = produtos.filter((p) => !p.servico);
    const valorCusto = fisicos.reduce((s, p) => s + (Number(p.custo) || 0) * (Number(p.quantidade) || 0), 0);
    const valorVenda = fisicos.reduce((s, p) => s + (Number(p.preco) || 0) * (Number(p.quantidade) || 0), 0);
    const conta = (x: SituacaoEstoque) => fisicos.filter((p) => situacao.get(p.id) === x).length;
    return {
      valorCusto,
      valorVenda,
      valorParado: capitalParado(parados),
      acabou: conta("acabou"),
      acabando: conta("acabando"),
      parado: conta("parado"),
    };
  }, [produtos, situacao, parados]);

  const vencendo = useMemo(() => produtosVencendo(produtos), [produtos]);

  /*
   * Produtos que ainda não entram em nota.
   *
   * Só conta depois que a loja começou a preencher os dados fiscais dela:
   * numa loja que nem emite nota, esta lista seria o catálogo inteiro
   * piscando para sempre.
   */
  const semFiscal = useMemo(
    () => (pendenciasDaLoja(config).length > 0 ? [] : produtosSemFiscal(produtos, config)),
    [produtos, config]
  );

  const lista = useMemo(() => {
    // Sem acento: "acucar" tem que achar "Açúcar". Ver lib/busca.ts.
    const b = normalizar(busca).trim();
    const deFora = new Set((filtro === "vencendo" ? vencendo : filtro === "fiscal" ? semFiscal : []).map((p) => p.id));
    return produtos
      .filter((p) =>
        filtro === "tudo" ? true : filtro === "vencendo" || filtro === "fiscal" ? deFora.has(p.id) : situacao.get(p.id) === filtro
      )
      // O código de barras faltava aqui: o leitor lia, e a tela dizia que não tinha.
      .filter((p) => normalizar([p.nome, p.sku, p.codigoBarras, nomeCat(p), nomeForn(p)].map(txt).join(" ")).includes(b))
      .sort((a, b) =>
        filtro === "parado" ? (parado.get(b.id) || 0) - (parado.get(a.id) || 0)
        : filtro === "vencendo" ? validadeEfetiva(a).localeCompare(validadeEfetiva(b))
        : txt(a.nome).localeCompare(txt(b.nome))
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produtos, busca, filtro, situacao, parado, vencendo, semFiscal, categorias, fornecedores]);

  const salvar = async () => {
    if (!editando) return;
    if (!editando.nome.trim()) return aviso.alerta("Informe o nome do produto.");
    // Promoção mais cara que o preço normal só aparece quando o cliente
    // reclama no balcão. Abaixo do custo passa com confirmação: queima de
    // estoque vencendo às vezes vale a pena.
    const aviProm = problemaNaPromocao(editando);
    if (aviProm.startsWith("O preço promocional") || aviProm.startsWith("A promoção termina")) {
      return aviso.alerta(aviProm);
    }
    if (aviProm && !confirm(`${aviProm}\n\nSalvar assim mesmo?`)) return;

    /*
     * O aviso de estoque que sobe NÃO mora mais aqui.
     *
     * Era um `confirm()` nesta linha, e ele aparecia em todo cadastro com
     * quantidade. Duas coisas quebradas: pergunta que aparece sempre vira
     * clique automático e para de proteger, e `confirm()` é diálogo nativo
     * — congela a aba inteira do navegador, não só o sistema.
     *
     * Agora o recado fica ao lado do campo de quantidade, enquanto a pessoa
     * digita, com um botão que leva direto à Entrada de nota. Salvar não
     * interrompe mais nada. Ver `avisoDeEstoqueQueSubiu` em lib/estoque.ts.
     */

    // grava os textos de categoria/fornecedor para exibição/compatibilidade
    const p = {
      ...editando,
      categoria: editando.categoriaId ? nomeCat(editando) : editando.categoria,
      fornecedor: editando.fornecedorId ? nomeForn(editando) : editando.fornecedor,
    };
    // Mexer na quantidade de um produto que já existe é ajuste manual:
    // entra na auditoria, com motivo. Entrada de mercadoria tem caminho
    // próprio (Entrada de nota), que registra de onde veio.
    const anterior = produtos.find((x) => x.id === p.id);
    const ajuste = anterior && !p.servico && (anterior.quantidade || 0) !== (p.quantidade || 0);
    let motivo: string | null = null;
    if (ajuste) {
      motivo = pedirMotivo("estoque", `Estoque de "${p.nome}": ${anterior.quantidade || 0} → ${p.quantidade || 0}`);
      if (motivo === null) return;
    }
    try {
      await saveProduto(p);
      if (ajuste) {
        await auditar("estoque", { alvo: p.nome, antes: anterior.quantidade || 0, depois: p.quantidade || 0, motivo });
      }
      setEditando(null);
    } catch (e) {
      aviso.erro("Não foi possível salvar o produto.\n\n" + (e instanceof Error ? e.message : String(e)) + "\n\nSe você usa a nuvem, confira se rodou o comando SQL de atualização das tabelas.");
    }
  };

  /** Leitor de mão digita o código e dá Enter: abre direto no acerto */
  const aoLerCodigo = (codigo: string) => {
    setBusca(codigo);
    const p = produtoDoCodigo(codigo, produtos);
    if (p) setAcertando(p.id);
  };

  const excluir = async (p: Produto) => {
    // Produto já vendido não se apaga: o cupom do cliente cita o nome, e o
    // relatório passaria a mostrar venda de item que não existe.
    const r = aoApagarProduto(p, { vendas, ordens });
    if (!r.pode) return aviso.alerta(`${r.titulo}\n\n${r.saida}`);
    if (!confirm(textoDaConfirmacao(r))) return;
    try {
      await removeProduto(p.id);
      setEditando(null);
    } catch (e) {
      aviso.erro("Não foi possível excluir o produto:\n\n" + (e instanceof Error ? e.message : String(e)));
    }
  };

  const acertado = produtos.find((p) => p.id === acertando);
  const historiado = produtos.find((p) => p.id === historico);
  const filtros: { id: Filtro; nome: string; quantos: number }[] = [
    { id: "tudo", nome: "Tudo", quantos: produtos.length },
    { id: "acabou", nome: "Acabou", quantos: resumo.acabou },
    { id: "acabando", nome: "Acabando", quantos: resumo.acabando },
    { id: "parado", nome: "Parado", quantos: resumo.parado },
    ...(temRecurso(ramo, "validade") ? [{ id: "vencendo" as const, nome: "Vencendo", quantos: vencendo.length }] : []),
    /*
     * O que falta para sair em nota. Só conta depois que a loja começou a
     * preencher os dados fiscais: antes seria o catálogo inteiro, para sempre.
     */
    ...(semFiscal.length > 0 ? [{ id: "fiscal" as const, nome: "Sem dados da nota", quantos: semFiscal.length }] : []),
  ];

  return (
    <div>
      <SectionTitle
        title="Estoque"
        action={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <button className="btn-primary" onClick={() => setEditando(vazio())}>
              <Plus size={18} /> Novo item
            </button>
            <button className="btn-secondary" onClick={() => setEntrada(true)}>Entrada</button>
            <button className="btn-secondary" onClick={() => setInventario(true)}>Contagem</button>
            <button className="btn-secondary" aria-expanded={mais} onClick={() => setMais((v) => !v)}>
              {mais ? "Menos" : "Mais"}
              {!mais && cotacoesAbertas > 0 && <span className="valor">({cotacoesAbertas})</span>}
            </button>
          </div>
        }
      />

      {/* Onze botões do mesmo tamanho escondiam os três de todo dia. */}
      {mais && (
        <div className="mb-4 flex flex-wrap gap-2 border-y border-linha py-3">
          <button className="btn-secondary" onClick={() => setReposicao(true)}>O que comprar</button>
          <button className="btn-secondary" onClick={() => setVerCotacoes(true)}>
            Cotações{cotacoesAbertas > 0 && <span className="valor">({cotacoesAbertas})</span>}
          </button>
          <button className="btn-secondary" onClick={() => setGerFornecedores(true)}>Fornecedores</button>
          <button className="btn-secondary" onClick={() => setEtiquetas(true)}>Etiquetas</button>
          {/* O catálogo é a lista de produtos publicada. É aqui, olhando os
              produtos, que alguém pensa "queria mandar isso para o cliente". */}
          <button className="btn-secondary" onClick={() => setCatalogo(true)}>Catálogo</button>
          <button className="btn-secondary" onClick={() => setGerCategorias(true)}>Categorias</button>
          <ImportarPorFoto oque="produtos" />
          {temRecurso(ramo, "seminovos") && <BotaoAvaliarUsado />}
        </div>
      )}

      {etiquetas && <Etiquetas onClose={() => setEtiquetas(false)} />}
      {entrada && <EntradaNota onClose={() => setEntrada(false)} />}
      {inventario && <Inventario onClose={() => setInventario(false)} />}
      {reposicao && <Reposicao onClose={() => setReposicao(false)} />}
      {ficha && <FichaDoSeminovo produto={ficha} onFechar={() => setFicha(null)} />}
      {acertado && (
        <AcertoRapido
          key={acertado.id}
          produto={acertado}
          onClose={() => setAcertando("")}
          onEntrada={() => {
            setAcertando("");
            setEntrada(true);
          }}
        />
      )}
      {historiado && <HistoricoProduto key={historiado.id} produto={historiado} onClose={() => setHistorico("")} />}

      <form
        className="relative mb-3"
        onSubmit={(e) => {
          e.preventDefault();
          aoLerCodigo(busca);
        }}
      >
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-tinta-suave" />
        <input
          className="input !py-3 pl-10 pr-11"
          placeholder="Nome, código ou categoria"
          aria-label="Buscar no estoque"
          enterKeyHint="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <BotaoCamera className="absolute right-1 top-1/2 -translate-y-1/2" onLer={aoLerCodigo} />
      </form>

      <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Mostrar">
        {filtros.map((f) => (
          <button
            key={f.id}
            aria-pressed={filtro === f.id}
            className={`filtro-estoque ${filtro === f.id ? "ligado" : ""}`}
            onClick={() => setFiltro(f.id)}
          >
            {f.nome} <span className="valor">{f.quantos}</span>
          </button>
        ))}
      </div>

      <p className="mb-3 text-sm text-tinta-suave">
        {filtro === "parado" ? (
          <><span className="valor font-semibold text-tinta">{brl(resumo.valorParado)}</span> presos em mercadoria sem saída há 60 dias ou mais. Promoção ou troca antes de comprar outra igual.</>
        ) : filtro === "acabando" ? (
          <>No mínimo do cadastro, ou com menos de uma semana de estoque pelo ritmo de saída.</>
        ) : filtro === "acabou" ? (
          <>Sem nenhum na prateleira. Saldo negativo é entrada que faltou lançar.</>
        ) : filtro === "vencendo" ? (
          <>Vencido ou a uma semana de vencer: ainda dá tempo de promover.</>
        ) : filtro === "fiscal" && semFiscal[0] ? (
          <>{pendenciasDoProduto(semFiscal[0], config)[0]}{semFiscal.length > 1 ? ", entre outros." : "."} A venda acontece normalmente; só a nota espera.</>
        ) : (
          <>Na prateleira: <span className="valor font-semibold text-tinta">{brl(resumo.valorCusto)}</span> a preço de custo, <span className="valor font-semibold text-tinta">{brl(resumo.valorVenda)}</span> a preço de venda.</>
        )}
      </p>

      {lista.length === 0 ? (
        busca.trim() ? (
          <div className="border border-linha bg-cartao p-5 text-tinta">
            <p className="font-semibold">Nada com "{busca.trim()}"{filtro !== "tudo" ? " neste filtro" : ""}.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {filtro !== "tudo" && <button className="btn-secondary" onClick={() => setFiltro("tudo")}>Procurar em tudo</button>}
              <button
                className="btn-primary"
                onClick={() => {
                  const t = busca.trim();
                  setEditando({ ...vazio(), ...(/^\d{6,}$/.test(t) ? { codigoBarras: t } : { nome: t }) });
                }}
              >
                <Plus size={18} /> Cadastrar este item
              </button>
            </div>
          </div>
        ) : filtro !== "tudo" ? (
          <p className="border border-linha bg-cartao p-5 text-tinta">Nenhum item aqui.</p>
        ) : (
          <EmptyState icon={<Package size={48} />} title="Nenhum produto no estoque" hint="Cadastre peças, telas, baterias, acessórios..." />
        )
      ) : (
        <ul className="lista-estoque">
          {lista.slice(0, quantos).map((p) => {
            const sit = situacao.get(p.id) || "ok";
            const v = situacaoValidade(p);
            const recado =
              sit === "acabou" ? "acabou" : sit === "parado" ? `parado há ${parado.get(p.id)} dias` : dura.get(p.id) || (sit === "acabando" ? "acabando" : "");
            return (
              <li key={p.id} data-situacao={sit}>
                <button className="produto" onClick={() => setEditando(p)} title="Abrir o cadastro">
                  {/* Miniatura só quando existe: um quadro vazio em cada
                      linha só faz a lista ficar mais alta. */}
                  {p.imagemUrl && <img src={p.imagemUrl} alt="" loading="lazy" className="h-10 w-10 shrink-0 border border-linha object-cover" />}
                  <span className="min-w-0">
                    <span className="nome">{p.nome}</span>
                    <span className="detalhe">
                      {nomeCat(p)}
                      {p.sku ? ` · ${p.sku}` : ""}
                      {validadeEfetiva(p) ? ` · ${v === "vencido" ? "VENCEU" : "vence"} ${formatDate(validadeEfetiva(p))}` : ""}
                    </span>
                    <span className="detalhe">
                      custo <span className="valor">{brl(p.custo)}</span>, sobra <span className="valor">{brl(precoEfetivo(p) - p.custo)}</span>
                    </span>
                  </span>
                </button>
                <button className="saldo" onClick={() => setAcertando(p.id)} aria-label={p.servico ? `Corrigir o preço de ${p.nome}` : `Corrigir a quantidade de ${p.nome}`}>
                  {p.servico ? <span className="detalhe">serviço</span> : <span className="valor numero">{p.quantidade}{p.porPeso ? " kg" : ""}</span>}
                  {recado && <span className="recado">{recado}</span>}
                </button>
                <button className="saldo" onClick={() => setAcertando(p.id)} aria-label={`Corrigir o preço de ${p.nome}`}>
                  <span className="valor preco">{brl(precoEfetivo(p))}</span>
                  {promocaoValendo(p) && <span className="recado">promoção, -{percentualDaPromocao(p)}%</span>}
                </button>
                <span className="acoes">
                  {p.seminovo?.ficha && (
                    <button className="btn-ghost !p-2" title="Ficha do seminovo" aria-label={`Ficha de ${p.nome}`} onClick={() => setFicha(p)}><IconeFicha size={18} /></button>
                  )}
                  {!p.servico && (
                    <button className="btn-ghost !p-2" title="Por onde passou" aria-label={`Histórico de ${p.nome}`} onClick={() => setHistorico(p.id)}><History size={18} /></button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {lista.length > quantos && (
        <button className="btn-secondary mt-3 w-full" onClick={() => setQuantos(quantos + 200)}>
          Mostrar mais (faltam {lista.length - quantos})
        </button>
      )}

      {/* Modal produto */}
      <Modal
        open={!!editando}
        onClose={() => setEditando(null)}
        title={editando && produtos.find((x) => x.id === editando.id) ? "Editar produto" : "Novo produto"}
        footer={
          <>
            {editando && produtos.some((x) => x.id === editando.id) && (
              <button className="btn-ghost mr-auto text-red-500" onClick={() => excluir(editando)}><Trash2 size={16} /> Excluir</button>
            )}
            <button className="btn-secondary" onClick={() => setEditando(null)}>Cancelar</button>
            <button className="btn-primary" onClick={salvar}>Salvar</button>
          </>
        }
      >
        {editando && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome do produto *" className="sm:col-span-2">
              <input className="input" value={editando.nome} onChange={(e) => setEditando({ ...editando, nome: e.target.value })} />
            </Field>
            <Field label="Categoria (classe)">
              <select
                className="input"
                value={editando.categoriaId || ""}
                onChange={(e) => setEditando({ ...editando, categoriaId: e.target.value, subcategoriaId: "" })}
              >
                <option value="">— selecione —</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </Field>
            <Field label="Subcategoria">
              <select
                className="input"
                value={editando.subcategoriaId || ""}
                onChange={(e) => setEditando({ ...editando, subcategoriaId: e.target.value })}
                disabled={!editando.categoriaId}
              >
                <option value="">{editando.categoriaId ? "— nenhuma —" : "escolha a classe primeiro"}</option>
                {subde(editando.categoriaId).map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </Field>
            {classes.length === 0 && (
              <p className="sm:col-span-2 -mt-2 text-xs text-amber-600">
                Nenhuma categoria cadastrada. Clique em <b>“Categorias”</b> (no topo) para criar classes e subclasses.
              </p>
            )}
            <Field label="Código / SKU">
              <input className="input" value={editando.sku} onChange={(e) => setEditando({ ...editando, sku: e.target.value })} />
            </Field>

            {/* Foto do produto: no balcão cheio, achar pela imagem é mais
                rápido do que ler o nome de dez itens parecidos. */}
            <div className="sm:col-span-2">
              <ImagemUpload
                label="Foto do produto"
                url={editando.imagemUrl}
                onChange={(imagemUrl) => setEditando({ ...editando, imagemUrl })}
                pasta="produtos"
                lado={600}
                dica="Aparece na lista do estoque e na frente de caixa. Enviada na hora."
              />
            </div>

            {/* Recursos do ramo: só aparecem para quem realmente usa */}
            {/* Código de barras é de todo ramo: a assistência também vende cabo
                e capa pelo leitor, e o campo não aparecia para ela. */}
            {!editando.servico && (
              <Field label="Código de barras">
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder="Passe o leitor aqui"
                  value={editando.codigoBarras || ""}
                  onChange={(e) => setEditando({ ...editando, codigoBarras: e.target.value })}
                />
                <p className="mt-1 text-xs text-slate-400">
                  É por ele que a frente de caixa acha o produto no leitor.
                </p>
              </Field>
            )}

            {/*
              Nota fiscal. Só o NCM fica aqui: ele muda de mercadoria para
              mercadoria e não tem padrão possível. CFOP, CSOSN e origem são
              quase sempre iguais na loja inteira e ficam em Configurações —
              obrigar a digitar os quatro em duzentos produtos é o caminho
              para ninguém preencher nenhum. Ver lib/fiscal.ts.
            */}
            {/*
              Serviço e mercadoria são documentos diferentes, e os campos
              não se misturam: mercadoria leva NCM (nota estadual, ICMS),
              serviço leva código da lista de serviços (nota municipal,
              ISS). Mostrar o campo errado manda a pessoa procurar um
              número que não existe para aquele item.
            */}
            {editando.servico ? (
              <Field label="Código do serviço (nota fiscal)">
                <input
                  className="input"
                  placeholder="Ex.: 14.01"
                  value={editando.codigoServico || ""}
                  onChange={(e) => setEditando({ ...editando, codigoServico: e.target.value })}
                />
                <p className="mt-1 text-xs text-slate-400">
                  Serviço sai em nota MUNICIPAL (NFS-e), não na estadual. Não
                  tem NCM. O contador informa o código da lista de serviços.
                </p>
                {/*
                  A alíquota fica JUNTO do código do serviço, e não numa aba
                  de tributos: são as duas coisas que o contador informa na
                  mesma frase, e separar faz a segunda ser esquecida.

                  Vazia não trava a nota. No Simples o ISS costuma ir zerado,
                  porque ele já está dentro da guia única — obrigar um número
                  aqui faria a loja inventar um, e alíquota inventada é
                  imposto pago a mais ou a menos.
                */}
                <div className="mt-3">
                  <label className="label">Alíquota de ISS (%)</label>
                  <InputNumero
                    className="input max-w-[10rem]"
                    min={0}
                    max={100}
                    value={editando.aliquotaIss}
                    onChange={(v) => setEditando({ ...editando, aliquotaIss: v ?? 0 })}
                  />
                  <p className="mt-1 text-xs text-slate-400">
                    Deixe 0 se a loja é do Simples — o ISS já está na guia
                    única. Fora do Simples, o contador informa.
                  </p>
                </div>
              </Field>
            ) : (
              <Field label="NCM (nota fiscal)">
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder="8 dígitos, ex.: 19059090"
                  value={editando.ncm || ""}
                  onChange={(e) => setEditando({ ...editando, ncm: e.target.value })}
                />
                <p className="mt-1 text-xs text-slate-400">
                  {pendenciasDoProduto(editando, config).length > 0
                    ? "Sem ele este produto não entra em nota fiscal. O contador da loja informa o código."
                    : "Pronto para nota fiscal. O resto vem do padrão da loja, em Configurações."}
                </p>
              </Field>
            )}

            {temRecurso(ramo, "peso") && editando.porPeso && (
              <Field label="Código na balança">
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder="Ex.: 123"
                  value={editando.codigoBalanca || ""}
                  onChange={(e) => setEditando({ ...editando, codigoBalanca: e.target.value })}
                />
                <p className="mt-1 text-xs text-slate-400">
                  O número curto que este produto tem na balança do balcão. É por
                  ele que a frente de caixa reconhece a etiqueta e já lança o peso.
                </p>
              </Field>
            )}

            {temRecurso(ramo, "casco") && !editando.servico && !editando.porPeso && (
              <Field label="Casco retornável">
                <input
                  className="input"
                  list="tipos-de-casco"
                  placeholder="Vazio = não tem. Ex.: Garrafa 600ml"
                  value={editando.casco || ""}
                  onChange={(e) => setEditando({ ...editando, casco: e.target.value })}
                />
                <datalist id="tipos-de-casco">
                  {tiposDeCasco(produtos).map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <p className="mt-1 text-xs text-tinta-suave">
                  Mesmo nome em marcas diferentes = mesmo saldo: a garrafa de uma volta no lugar da outra.
                </p>
              </Field>
            )}

            {temRecurso(ramo, "validade") && (
              <Field label={editando.lotes?.length ? "Validade do estoque sem lote" : "Validade"}>
                <input
                  type="date"
                  className="input"
                  value={editando.validade || ""}
                  onChange={(e) => setEditando({ ...editando, validade: e.target.value })}
                />
                <p className="mt-1 text-xs text-tinta-suave">
                  Chegou mercadoria com outra validade? Lance pela Entrada de mercadoria, com a validade do lote: o que vence antes sai primeiro.
                </p>
              </Field>
            )}

            {temRecurso(ramo, "validade") && !!editando.lotes?.length && (
              <div className="sm:col-span-2">
                <p className="label">Lotes na prateleira (o de cima sai primeiro)</p>
                <ul className="divide-y divide-linha rounded-md border border-linha text-sm">
                  {lotesRestantes(editando).map((l, i) => (
                    <li key={i} className="flex justify-between px-3 py-1.5">
                      <span>
                        {l.validade ? `vence ${formatDate(l.validade)}` : "sem validade"}
                        {l.semLote && <span className="text-tinta-suave"> · sem lote</span>}
                      </span>
                      <b className="valor">{l.quantidade}</b>
                    </li>
                  ))}
                  {lotesRestantes(editando).length === 0 && <li className="px-3 py-1.5 text-tinta-suave">Sem estoque.</li>}
                </ul>
              </div>
            )}

            <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-3 sm:col-span-2">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4"
                checked={editando.servico === true}
                onChange={(e) => setEditando({ ...editando, servico: e.target.checked })}
              />
              <span className="text-sm">
                <b className="text-slate-700">É um serviço, não uma peça</b>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Formatação, instalação, limpeza. Não tem quantidade, nunca
                  aparece como estoque baixo e não é descontado ao vender.
                </span>
              </span>
            </label>

            {temRecurso(ramo, "peso") && !editando.servico && (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-3 sm:col-span-2">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4"
                  checked={editando.porPeso === true}
                  onChange={(e) => setEditando({ ...editando, porPeso: e.target.checked })}
                />
                <span className="text-sm">
                  <b className="text-slate-700">Vendido por quilo</b>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    O preço passa a ser o do QUILO, e a quantidade vendida vira
                    fracionária (0,315 kg). Frios, carnes, granel.
                  </span>
                </span>
              </label>
            )}

            {!editando.servico && (
              <>
                <Field label={editando.porPeso ? "Quantidade em estoque (kg)" : "Quantidade"}>
                  <InputNumero
                    className="input"
                    value={editando.quantidade}
                    onChange={(v) => setEditando({ ...editando, quantidade: (v ?? 0) })}
                  />
                  {/*
                    O recado que era um `confirm()` na hora de salvar.
                    Aqui ele aparece enquanto a pessoa digita — que é quando
                    ela ainda lembra se comprou ou se contou — e o botão
                    leva para onde a compra tem caixa, custo médio e frete.
                  */}
                  {(() => {
                    const recado = avisoDeEstoqueQueSubiu(
                      produtos.find((x) => x.id === editando.id),
                      editando
                    );
                    if (!recado) return null;
                    return (
                      <p className="mt-1.5 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
                        {recado}{" "}
                        <button
                          type="button"
                          className="font-bold underline"
                          onClick={() => {
                            setEditando(null);
                            setEntrada(true);
                          }}
                        >
                          Abrir Entrada de nota
                        </button>
                      </p>
                    );
                  })()}
                </Field>

            {/* Estoque mínimo sugerido pelo consumo real. O número do
                cadastro é um chute que ninguém revisita — este diz quanto ele
                deveria ser para o produto não acabar antes da próxima compra. */}
            {(() => {
              const sugerido = minimoSugerido(editando, vendas);
              if (sugerido <= 0 || sugerido === editando.estoqueMinimo) return null;
              return (
                <p className="sm:col-span-2 -mt-2 text-xs text-slate-500">
                  Pelo consumo dos últimos 30 dias, o mínimo deveria ser{" "}
                  <button
                    className="font-bold text-brand-600 underline"
                    onClick={() => setEditando({ ...editando, estoqueMinimo: sugerido })}
                  >
                    {sugerido}
                  </button>{" "}
                  para cobrir uma semana.
                </p>
              );
            })()}
                <Field label="Estoque mínimo (alerta)">
                  <InputNumero
                    className="input"
                    value={editando.estoqueMinimo}
                    onChange={(v) => setEditando({ ...editando, estoqueMinimo: (v ?? 0) })}
                  />
                </Field>
              </>
            )}
            <Field label={editando.porPeso ? "Custo por quilo (R$)" : "Custo (R$)"}>
              <InputNumero
                className="input"
                value={editando.custo}
                onChange={(v) => setEditando({ ...editando, custo: (v ?? 0) })}
              />
            </Field>
            <Field label={editando.porPeso ? "Preço por quilo (R$)" : "Preço de venda (R$)"}>
              <InputNumero
                className="input"
                value={editando.preco}
                onChange={(v) => setEditando({ ...editando, preco: (v ?? 0) })}
              />
            </Field>

            {/* Promoção com prazo. O preço cheio fica de pé e volta sozinho:
                promover editando o preço na mão dava certo até a hora de
                destrocar, que ninguém lembrava. */}
            <div className="sm:col-span-2 rounded-xl border border-slate-200 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-600">
                <Tag size={15} /> Promoção (opcional)
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={editando.porPeso ? "Preço promocional /kg" : "Preço promocional"}>
                  <InputNumero
                    className="input"
                    value={editando.precoPromocional}
                    onChange={(v) => setEditando({ ...editando, precoPromocional: v })}
                  />
                </Field>
                <Field label="Começa em">
                  <input
                    type="date"
                    className="input"
                    value={editando.promocaoInicio || ""}
                    onChange={(e) => setEditando({ ...editando, promocaoInicio: e.target.value })}
                  />
                </Field>
                <Field label="Termina em">
                  <input
                    type="date"
                    className="input"
                    value={editando.promocaoFim || ""}
                    onChange={(e) => setEditando({ ...editando, promocaoFim: e.target.value })}
                  />
                </Field>
              </div>
              {problemaNaPromocao(editando) && (
                <p className="mt-2 text-xs text-amber-700">{problemaNaPromocao(editando)}</p>
              )}
              {promocaoValendo(editando) && (
                <p className="mt-2 text-xs text-emerald-700">
                  Valendo hoje: {percentualDaPromocao(editando)}% de desconto. Sem data de
                  fim, vale até você tirar.
                </p>
              )}
            </div>
            <Field label="Fornecedor" className="sm:col-span-2">
              <select
                className="input"
                value={editando.fornecedorId || ""}
                onChange={(e) => setEditando({ ...editando, fornecedorId: e.target.value })}
              >
                <option value="">— nenhum —</option>
                {fornecedores.map((f) => (
                  <option key={f.id} value={f.id}>{f.nome}</option>
                ))}
              </select>
              {fornecedores.length === 0 && (
                <p className="mt-1 text-xs text-amber-600">Cadastre em <b>“Fornecedores”</b> (no topo) para poder selecionar.</p>
              )}
            </Field>
          </div>
        )}
      </Modal>

      {/* Modal categorias */}
      {catalogo && (
        <Modal open title="Catálogo público" onClose={() => setCatalogo(false)}>
          <CatalogoPublico nomeLoja={config.nomeLoja} />
        </Modal>
      )}

      {gerCategorias && (
        <CategoriasManager
          classes={classes}
          subde={subde}
          onClose={() => setGerCategorias(false)}
          onAdd={saveCategoria}
          onRemove={removeCategoria}
        />
      )}

      {/* Modal fornecedores */}
      {gerFornecedores && (
        <FornecedoresManager
          fornecedores={fornecedores}
          onClose={() => setGerFornecedores(false)}
          onSave={saveFornecedor}
          onRemove={removeFornecedor}
        />
      )}

      {/* Cotações com fornecedores */}
      <Cotacoes
        aberto={verCotacoes}
        onClose={() => setVerCotacoes(false)}
        sugestao={filtro === "acabou" || filtro === "acabando" ? emFalta : undefined}
      />
    </div>
  );
};

// ====== Gerenciador de fornecedores ======
const FornecedoresManager: React.FC<{
  fornecedores: Fornecedor[];
  onClose: () => void;
  onSave: (f: Fornecedor) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}> = ({ fornecedores, onClose, onSave, onRemove }) => {
  const vazioF = (): Fornecedor => ({ id: uid(), nome: "", telefone: "", contato: "", cnpj: "", observacoes: "", criadoEm: nowISO() });
  const [edit, setEdit] = useState<Fornecedor | null>(null);

  const salvar = async () => {
    if (!edit) return;
    if (!edit.nome.trim()) return aviso.alerta("Informe o nome do fornecedor.");
    try {
      await onSave(edit);
      setEdit(null);
    } catch (e) {
      aviso.erro("Erro ao salvar: " + (e instanceof Error ? e.message : String(e)));
    }
  };

  return (
    <Modal open onClose={onClose} title="Fornecedores" maxWidth="max-w-2xl"
      footer={<button className="btn-primary" onClick={onClose}>Concluir</button>}
    >
      {edit ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome / Empresa *" className="sm:col-span-2">
              <input className="input" value={edit.nome} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} />
            </Field>
            <Field label="Telefone / WhatsApp">
              <input className="input" value={edit.telefone} onChange={(e) => setEdit({ ...edit, telefone: e.target.value })} />
            </Field>
            <Field label="Pessoa de contato">
              <input className="input" value={edit.contato} onChange={(e) => setEdit({ ...edit, contato: e.target.value })} />
            </Field>
            <Field label="CNPJ">
              <input className="input" value={edit.cnpj} onChange={(e) => setEdit({ ...edit, cnpj: e.target.value })} />
            </Field>
            <Field label="Observações" className="sm:col-span-2">
              <textarea className="input" rows={2} value={edit.observacoes} onChange={(e) => setEdit({ ...edit, observacoes: e.target.value })} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setEdit(null)}>Voltar</button>
            <button className="btn-primary" onClick={salvar}>Salvar</button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <button className="btn-primary" onClick={() => setEdit(vazioF())}><Plus size={16} /> Novo fornecedor</button>
          {fornecedores.length === 0 ? (
            <EmptyState icon={<Truck size={40} />} title="Nenhum fornecedor" hint="Cadastre seus fornecedores para vincular aos produtos." />
          ) : (
            <div className="divide-y divide-slate-100">
              {[...fornecedores].sort((a, b) => txt(a.nome).localeCompare(txt(b.nome))).map((f) => (
                <div key={f.id} className="flex items-center gap-3 py-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Truck size={16} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-800">{f.nome}</p>
                    <p className="truncate text-xs text-slate-400">{[f.telefone, f.contato, f.cnpj].filter(Boolean).join(" · ") || "—"}</p>
                  </div>
                  <button className="btn-ghost !p-2" onClick={() => setEdit(f)}><Pencil size={15} /></button>
                  <button className="btn-ghost !p-2 text-red-500" onClick={() => { if (confirm(`Excluir ${f.nome}?`)) onRemove(f.id); }}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};

// ====== Gerenciador de categorias (classes e subclasses) ======
const CategoriasManager: React.FC<{
  classes: Categoria[];
  subde: (paiId?: string) => Categoria[];
  onClose: () => void;
  onAdd: (c: Categoria) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}> = ({ classes, subde, onClose, onAdd, onRemove }) => {
  const [novaClasse, setNovaClasse] = useState("");
  const [novaSub, setNovaSub] = useState<Record<string, string>>({});

  const addClasse = async () => {
    const nome = novaClasse.trim();
    if (!nome) return;
    await onAdd({ id: uid(), nome, paiId: null, criadoEm: nowISO() });
    setNovaClasse("");
  };
  const addSub = async (paiId: string) => {
    const nome = (novaSub[paiId] || "").trim();
    if (!nome) return;
    await onAdd({ id: uid(), nome, paiId, criadoEm: nowISO() });
    setNovaSub((s) => ({ ...s, [paiId]: "" }));
  };

  return (
    <Modal open onClose={onClose} title="Categorias do estoque" maxWidth="max-w-2xl"
      footer={<button className="btn-primary" onClick={onClose}>Concluir</button>}
    >
      <div className="space-y-5">
        {/* Nova classe */}
        <div>
          <label className="label">Nova categoria (classe)</label>
          <div className="flex gap-2">
            <input
              className="input"
              placeholder="Ex: Informática, Celular, Acessórios..."
              value={novaClasse}
              onChange={(e) => setNovaClasse(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addClasse()}
            />
            <button className="btn-primary shrink-0" onClick={addClasse}><FolderPlus size={16} /> Criar</button>
          </div>
        </div>

        {classes.length === 0 ? (
          <EmptyState icon={<FolderTree size={40} />} title="Nenhuma categoria ainda" hint="Crie uma classe acima (ex: Informática) e depois adicione subclasses (ex: Mouses)." />
        ) : (
          <div className="space-y-4">
            {classes.map((cls) => (
              <div key={cls.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-2 font-bold text-slate-800">
                    <FolderTree size={16} className="text-brand-600" /> {cls.nome}
                  </p>
                  <button className="btn-ghost !p-1.5 text-red-500" title="Excluir classe e subclasses" onClick={() => { if (confirm(`Excluir a classe "${cls.nome}" e suas subclasses?`)) onRemove(cls.id); }}>
                    <Trash2 size={15} />
                  </button>
                </div>

                {/* subclasses */}
                <div className="mt-2 space-y-1 pl-5">
                  {subde(cls.id).map((sub) => (
                    <div key={sub.id} className="flex items-center justify-between text-sm text-slate-600">
                      <span className="flex items-center gap-1"><CornerDownRight size={13} className="text-slate-400" /> {sub.nome}</span>
                      <button className="btn-ghost !p-1 text-red-400" onClick={() => onRemove(sub.id)}><Trash2 size={13} /></button>
                    </div>
                  ))}
                  <div className="flex gap-2 pt-1">
                    <input
                      className="input !py-1.5 text-sm"
                      placeholder="Nova subclasse (ex: Mouses, Cabos de carregador...)"
                      value={novaSub[cls.id] || ""}
                      onChange={(e) => setNovaSub((s) => ({ ...s, [cls.id]: e.target.value }))}
                      onKeyDown={(e) => e.key === "Enter" && addSub(cls.id)}
                    />
                    <button className="btn-secondary shrink-0 !py-1.5 text-sm" onClick={() => addSub(cls.id)}><Plus size={14} /> Add</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
