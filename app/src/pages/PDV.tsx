import React, { useEffect, useMemo, useRef, useState } from "react";
import { conflitoComReserva, reservas } from "../lib/pedido-peca";
import { BotaoSimularParcelas } from "../components/SimuladorParcelas";
import {
  ShoppingCart,
  Barcode,
  Trash2,
  Plus,
  Minus,
  Scale,
  Printer,
  FileText,
  Undo2,
  PauseCircle,
  CheckCircle2,
  AlertTriangle,
  X,
  Pizza,
} from "lucide-react";
import { caixaPara } from "../components/CaixaFechado";
import { idDoMovimentoDaVenda, sobrasDaTentativa } from "../lib/tentativa";
import { aviso } from "../components/Aviso";
import { useApp } from "../store/AppStore";
import { BotaoCamera } from "../components/Camera";
import { SectionTitle, EmptyState, InputNumero } from "../components/ui";
import { uid, nowISO, brl, txt, abrirWhatsapp } from "../lib/format";
import { deltasApos, moverTodos, avisoDeEstoqueParado, faltaNoEstoque, avisoDeFalta } from "../lib/estoque";
import { problemaParaNumerar } from "../lib/numeracao";
import { printHTML } from "../lib/print";
import { reciboPDV } from "../lib/recibo";
import { lerVenda, type VendaEscrita } from "../lib/frase";
import { maisVendidos, entregasProvaveis } from "../lib/balcao";
import { mensagemDaVenda } from "../lib/mensagens";
import { PixDaVenda } from "../components/PixDaVenda";
import { VendaFechada } from "../components/VendaFechada";
import { sessaoAberta as achaSessaoAberta } from "../lib/caixa";
import {
  lerEtiqueta,
  produtoDaEtiqueta,
  quantidadeDaEtiqueta,
  ehLeituraDeBalanca,
  apenasDigitos,
} from "../lib/balanca";
import {
  subtotalItem,
  subtotalVenda,
  totalVenda,
  custoVenda,
  trocoDe,
  faltaPara,
  itemDoProduto,
  adicionar,
  buscarProduto,
  sugerirProdutos,
  situacaoValidade,
  problemaNoCarrinho,
  VALIDADE_META,
} from "../lib/pdv";
import { precoEfetivo, promocaoValendo } from "../lib/promocao";
import {
  FORMAS_META,
  nomeDaForma,
  trocoDoPagamento,
  faltaNoPagamento,
  problemaNoPagamento,
  consolidar,
  formaPrincipal,
  type Parcela,
} from "../lib/pagamento";
import { Devolucao } from "../components/Devolucao";
import { vendaRestante } from "../lib/devolucao";
import { MontarPizza } from "../components/MontarPizza";
import { temRecurso } from "../lib/ramos";
import { vencidasDaVenda } from "../lib/lotes";
import { hojeISO } from "../lib/contas";
import { cascosDaVenda, problemaNoCasco, lancamentosDaVenda, saldoDoCliente } from "../lib/casco";
import { useCascos, CascosNaVenda } from "../components/Cascos";
import {
  pedidoDaNota,
  problemaParaEmitir,
  notaPendente,
  empurrarFilaDeNotas,
  notaDaVenda,
  precisaDeAtencao,
  type Nota,
} from "../lib/nota";
import { SITUACAO_NOTA_META } from "../lib/fiscal";
import { supabase } from "../lib/supabase";
import { obterLoja } from "../lib/db";
import type {
  FormaPagamento,
  ItemVenda,
  MovimentoCaixa,
  Produto,
  Venda,
} from "../lib/types";

/** A lista mora em lib/pagamento.ts: copiada aqui, ela divergia. */
const FORMAS = FORMAS_META;

/**
 * Frente de caixa da mercearia.
 *
 * A regra de ouro desta tela é que tem gente na fila: nada de janela entre
 * o produto e o troco. O foco vive na busca, o leitor de código de barras
 * digita e dá Enter sozinho, e o item cai no carrinho sem confirmação.
 *
 * Cliente é opcional de propósito. Parar a fila para cadastrar quem só quer
 * um pão é o caminho mais curto para o sistema não ser usado.
 */
/**
 * O botão da nota da última venda.
 *
 * Três estados e não dois, porque "pedida" não é "pronta": a nota entra numa
 * fila e sai em alguns minutos. Dizer "emitida" na hora do clique seria
 * mentir, e o cliente que confia nisso vai embora sem a nota.
 */
const BotaoNota: React.FC<{
  venda: Venda;
  nota?: Nota;
  onPedir: (v: Venda) => void;
}> = ({ venda, nota, onPedir }) => {
  if (!nota) {
    return (
      <button className="btn-secondary" onClick={() => onPedir(venda)}>
        <FileText size={18} /> Emitir nota
      </button>
    );
  }
  const meta = SITUACAO_NOTA_META[nota.situacao];
  return (
    <span
      className={`badge ${precisaDeAtencao(nota) ? "bg-red-100 text-red-700" : meta.cor}`}
      title={nota.erro || meta.explicacao}
    >
      Nota: {meta.label}
    </span>
  );
};


/** A venda do carrinho desde a primeira tentativa de gravar */
interface Tentativa {
  id: string;
  numero: number;
  /** Já tem dinheiro dela no caixa */
  entrou?: boolean;
}

export const PDV: React.FC = () => {
  const { produtos, clientes, vendas, sessoes, notas, ordens, config, ramo, fontesComFalha, movimentos, saveVenda, saveMovimento, removeMovimento, moverEstoque, saveNota, numerar } =
    useApp();

  /* Recursos do ramo: numa mercearia não existe pizza nem "sem cebola" */
  const usaMeioAMeio = temRecurso(ramo, "meioAMeio");
  const usaObservacao = temRecurso(ramo, "observacaoItem");
  const [montandoPizza, setMontandoPizza] = useState(false);

  const [itens, setItens] = useState<ItemVenda[]>([]);
  const [termo, setTermo] = useState("");
  const [desconto, setDesconto] = useState(0);
  const [forma, setForma] = useState<FormaPagamento>("dinheiro");
  const [recebido, setRecebido] = useState<number | undefined>(undefined);
  /**
   * Venda dividida ("50 no cartão e o resto em dinheiro").
   *
   * Vazio = uma forma só, que é a esmagadora maioria e não pode ficar mais
   * lenta por causa da exceção. Quando alguém divide, cada forma vira um
   * lançamento próprio no caixa — senão o fechamento acusa sobra no cartão e
   * falta na gaveta, todo dia, sem origem rastreável.
   */
  const [parcelas, setParcelas] = useState<Parcela[]>([]);
  const dividido = parcelas.length > 0;
  const [clienteId, setClienteId] = useState("");
  // Casco retornável (lib/casco.ts): só na loja que tem o recurso.
  const usaCasco = temRecurso(ramo, "casco");
  const cascos = useCascos(usaCasco);
  const [trouxe, setTrouxe] = useState<Record<string, number>>({});
  const levou = useMemo(() => (usaCasco ? cascosDaVenda(itens, produtos) : {}), [usaCasco, itens, produtos]);
  const saldoCasco = useMemo(
    () => (clienteId && cascos.lista ? saldoDoCliente(cascos.lista, clienteId) : {}),
    [clienteId, cascos.lista]
  );
  const [gravando, setGravando] = useState(false);
  const [ultima, setUltima] = useState<Venda | null>(null);
  const [trocoDaUltima, setTrocoDaUltima] = useState(0);
  /** Venda aberta para tirar item lançado errado */
  const [corrigindo, setCorrigindo] = useState<Venda | null>(null);
  const [pedindoNota, setPedindoNota] = useState(false);
  const [devolvendo, setDevolvendo] = useState(false);

  const buscaRef = useRef<HTMLInputElement>(null);
  const sessao = useMemo(() => achaSessaoAberta(sessoes), [sessoes]);
  /** O id e o número da venda que está no carrinho, desde a primeira tentativa */
  const tentativa = useRef<Tentativa | null>(null);

  // O foco volta para a busca depois de qualquer ação: é onde ele precisa
  // estar quando o próximo produto passar pelo leitor.
  const focarBusca = () => setTimeout(() => buscaRef.current?.focus(), 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    focarBusca();
  }, []);

  /**
   * O atalho precisa sempre chamar a versão ATUAL da função.
   *
   * Prender a função de fechar venda no efeito uma vez só congelaria o
   * carrinho daquele instante: F2 fecharia a venda anterior, com os itens e
   * o valor antigos.
   */
  const finalizarRef = useRef<() => void>(undefined);
  const limparRef = useRef<() => void>(undefined);
  const consultaRef = useRef<() => void>(undefined);
  /**
   * Com a janela de devolução aberta, os atalhos são do balcão de trás.
   *
   * O listener é da janela inteira e não sabia da janela por cima: apertar
   * F2 ali fechava a VENDA que estava no carrinho, por trás do modal, e F4
   * apagava o carrinho. Quem aperta F2 aperta por hábito, e o hábito não
   * espera a janela fechar.
   */
  const devolvendoRef = useRef(false);

  /**
   * Atalhos de balcão.
   *
   * Com fila, tirar a mão do teclado para achar o botão de pagar custa mais
   * do que parece — e o leitor de código de barras já mantém o foco no campo
   * de busca o tempo todo. F2 fecha a venda, F4 limpa o carrinho, Esc apaga
   * o que está digitado sem mexer no carrinho.
   *
   * Não usa Ctrl+letra de propósito: quase toda combinação dessas já é do
   * navegador, e o que o operador ganharia num atalho perderia numa aba
   * fechada sem querer no meio da venda.
   */
  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      // A janela de devolução tem os atalhos dela; o carrinho atrás dela não
      // pode ser fechado nem apagado por um F2 de hábito.
      if (devolvendoRef.current) return;
      if (e.key === "F2") {
        e.preventDefault();
        finalizarRef.current?.();
      } else if (e.key === "F4") {
        e.preventDefault();
        limparRef.current?.();
      } else if (e.key === "F3") {
        e.preventDefault();
        consultaRef.current?.();
      } else if (e.key === "Escape") {
        setTermo("");
        focarBusca();
      }
    };
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, []);

  const total = totalVenda({ itens, desconto });
  const bruto = subtotalVenda(itens);
  const troco = dividido ? trocoDoPagamento(total, parcelas) : trocoDe(total, recebido);
  const falta = dividido ? faltaNoPagamento(total, parcelas) : faltaPara(total, recebido);
  const sugestoes = useMemo(() => sugerirProdutos(produtos, termo), [produtos, termo]);
  /**
   * "2 cabo 1 capa" escrito de uma vez. Só entra quando a busca comum não
   * achou nada: um produto que se chama "3 em 1" continua sendo o produto.
   */
  const frase = useMemo(
    (): VendaEscrita => (sugestoes.length ? { itens: [], duvida: "" } : lerVenda(termo, produtos)),
    [sugestoes, termo, produtos]
  );
  const favoritos = useMemo(() => maisVendidos(vendas, produtos), [vendas, produtos]);
  /** Quanto desta venda vai no Pix: na dividida, só a parte dele */
  const noPix = dividido
    ? parcelas.filter((x) => x.forma === "pix").reduce((s, x) => s + (Number(x.valor) || 0), 0)
    : forma === "pix"
      ? total
      : 0;

  /*
   * No celular o fechamento fica abaixo do carrinho, e com cinco itens some
   * da tela. A barra leva até ele e sai da frente quando ele aparece.
   */
  const contaRef = useRef<HTMLDivElement>(null);
  const [contaNaTela, setContaNaTela] = useState(false);
  useEffect(() => {
    const alvo = contaRef.current;
    if (!alvo || typeof IntersectionObserver === "undefined") return;
    const olho = new IntersectionObserver(([e]) => setContaNaTela(e.isIntersecting), {
      rootMargin: "0px 0px -170px 0px",
    });
    olho.observe(alvo);
    return () => olho.disconnect();
  }, []);

  /** A primeira forma que ainda não está na venda dividida */
  const formaLivre = FORMAS.map((f) => f.k).find((k) => !parcelas.some((p) => p.forma === k));

  const addProduto = (p: Produto, quantidade = 1) => {
    // Sem etiqueta de balança, peso entra com 1 kg e o campo fica editável
    // na linha — digitar ali é mais rápido do que abrir uma janela por
    // pesagem. Com etiqueta, a quantidade já vem certa e ninguém digita.
    setItens((prev) => adicionar(prev, itemDoProduto(p, quantidade)));
    setTermo("");
    focarBusca();

    const val = situacaoValidade(p);
    if (val === "vencido") {
      aviso.alerta(`${p.nome} está com a validade vencida. Confira antes de vender.`);
    } else if (val === "vence_perto") {
      aviso.info(`${p.nome} vence em breve.`);
    }
    if (!p.servico && Number(p.quantidade) <= 0) {
      aviso.alerta(`${p.nome} está sem estoque. A venda passa, mas o saldo fica negativo.`);
    }
  };

  const lancarFrase = () => {
    frase.itens.forEach((x) => addProduto(x.produto, x.quantidade));
    if (frase.forma) {
      setParcelas([]);
      setForma(frase.forma);
      setRecebido(frase.recebido);
    }
  };

  /** `bruto` vem da câmera; sem ele, lê o que está digitado no campo */
  const lerCodigo = (bruto?: string) => {
    const t = (bruto ?? termo).trim();
    if (!t) return;

    // Etiqueta de balança vem primeiro: ela é única por pacote, então nunca
    // vai casar com um código de barras cadastrado. Se caísse na busca
    // comum, o operador levaria "nada encontrado" a cada pesagem.
    //
    // Mas quem decide é o CADASTRO, não a forma do código: o código interno
    // que o próprio sistema imprime tem a mesma forma da etiqueta de balança
    // e era lido como peso. Ver ehLeituraDeBalanca.
    if (ehLeituraDeBalanca(t, produtos)) {
      const etiqueta = lerEtiqueta(t, config.formatoBalanca || "peso");
      if (!etiqueta) {
        setTermo("");
        focarBusca();
        return aviso.alerta(
          "Etiqueta de balança ilegível — o dígito verificador não fecha. Passe o produto de novo."
        );
      }
      const p = produtoDaEtiqueta(produtos, etiqueta);
      if (!p) {
        setTermo("");
        focarBusca();
        return aviso.alerta(
          `Nenhum produto com o código de balança ${etiqueta.codigo}. Cadastre esse código em Estoque.`
        );
      }
      // Preço efetivo: com promoção valendo, a etiqueta da balança
      // precisa render o mesmo valor que a gôndola anuncia.
      const qtd = quantidadeDaEtiqueta(etiqueta, precoEfetivo(p));
      if (qtd <= 0) {
        setTermo("");
        focarBusca();
        // Duas causas diferentes, duas saídas diferentes. O texto único
        // mandava conferir o cadastro do preço quando o problema estava na
        // balança, e a pessoa procurava no lugar errado.
        return aviso.alerta(
          typeof etiqueta.peso === "number"
            ? `A etiqueta de ${p.nome} veio com peso zero. Pese o produto de novo na balança.`
            : `${p.nome} está sem preço por quilo cadastrado — não dá para tirar o peso do valor impresso.`
        );
      }
      return addProduto({ ...p, porPeso: true }, qtd);
    }

    // O leitor às vezes manda espaço ou hífen junto; no cadastro o código
    // está só com os dígitos.
    const p = buscarProduto(produtos, t) || buscarProduto(produtos, apenasDigitos(t));
    if (p) return addProduto(p);
    if (sugestoes.length === 1) return addProduto(sugestoes[0]);
    // A câmera entrega um código, nunca uma frase.
    if (bruto === undefined && frase.itens.length) return lancarFrase();
    // "Nada encontrado, cadastre" seria mentira: o produto existe, são dois.
    if (frase.duvida) return aviso.alerta(`"${frase.duvida}" serve para mais de um produto. Escreva o modelo também.`);
    if (frase.falta) return aviso.alerta(`Não achei "${frase.falta}". O resto da frase existe: confira esse nome no Estoque.`);
    aviso.alerta(`Nada encontrado para "${t}". Cadastre em Estoque ou use item avulso.`);
  };

  /** Item digitado na mão, para o que não está cadastrado */
  const addAvulso = () => {
    const nome = termo.trim() || "Item avulso";
    setItens((prev) => [...prev, { descricao: nome, quantidade: 1, precoUnit: 0, custoUnit: 0 }]);
    setTermo("");
    focarBusca();
  };

  const mudarItem = (i: number, patch: Partial<ItemVenda>) =>
    setItens((prev) => prev.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));

  const removerItem = (i: number) =>
    itens.length === 1 ? void esvaziar() : setItens((prev) => prev.filter((_, idx) => idx !== i));

  /**
   * Vendas em espera.
   *
   * O cliente esqueceu a carteira no carro, ou volta para pegar mais uma
   * coisa — e a fila para junto. Antes disso a saída era anotar no papel ou
   * pedir para todo mundo esperar. Fica no aparelho porque é uma pausa de
   * minutos, e sobrevive ao F5 porque o navegador do balcão trava.
   */
  const CHAVE_ANTIGA = "sistema-ti:vendas-em-espera";
  // Por loja: no computador em que duas lojas entram, a venda guardada de uma
  // aparecia no balcão da outra.
  const CHAVE_ESPERA = `${CHAVE_ANTIGA}:${obterLoja() || ""}`;

  interface VendaEmEspera {
    id: string;
    itens: ItemVenda[];
    desconto: number;
    em: string;
    /** Sem estes três, retomar devolvia só os itens: a venda voltava sem cliente */
    clienteId?: string;
    parcelas?: Parcela[];
    trouxe?: Record<string, number>;
    /** Venda que já tinha dinheiro no caixa quando foi guardada */
    tentativa?: Tentativa;
  }

  const lerEspera = (): VendaEmEspera[] => {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_ESPERA) || localStorage.getItem(CHAVE_ANTIGA) || "[]");
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };
  const [espera, setEspera] = useState(lerEspera);
  const gravarEspera = (lista: typeof espera) => {
    setEspera(lista);
    try {
      localStorage.setItem(CHAVE_ESPERA, JSON.stringify(lista));
      localStorage.removeItem(CHAVE_ANTIGA);
    } catch {
      /* aparelho sem armazenamento: a espera só não sobrevive ao F5 */
    }
  };

  const segurarVenda = () => {
    if (itens.length === 0) return aviso.alerta("Carrinho vazio.");
    gravarEspera([...espera, { id: uid(), itens, desconto, em: nowISO(), clienteId, parcelas, trouxe, tentativa: tentativa.current || undefined }]);
    limpar();
    aviso.sucesso("Venda guardada. Chame o próximo.");
  };

  const retomarVenda = (id: string) => {
    const alvo = espera.find((e) => e.id === id);
    if (!alvo) return;
    // Carrinho aberto não pode ser sobrescrito em silêncio: são duas vendas
    // diferentes, e a atual sumiria sem aviso.
    if (itens.length > 0) {
      if (!confirm("O carrinho atual será guardado para você retomar depois. Continuar?")) {
        return;
      }
      gravarEspera([
        ...espera.filter((e) => e.id !== id),
        { id: uid(), itens, desconto, em: nowISO(), clienteId, parcelas, trouxe, tentativa: tentativa.current || undefined },
      ]);
    } else {
      gravarEspera(espera.filter((e) => e.id !== id));
    }
    tentativa.current = alvo.tentativa || null;
    setItens(alvo.itens);
    setDesconto(alvo.desconto);
    setClienteId(alvo.clienteId || "");
    setParcelas(alvo.parcelas || []);
    setTrouxe(alvo.trouxe || {});
    setRecebido(undefined);
    focarBusca();
  };

  /**
   * Consulta de preço, sem lançar no carrinho.
   *
   * "Quanto é esse aqui?" no meio de outra venda obrigava a lançar o item,
   * ler o preço e tirar de novo — com risco real de esquecer de tirar e o
   * cliente pagar por algo que nem viu.
   */
  const consultarPreco = () => {
    const t = termo.trim();
    if (!t) return aviso.info("Passe o produto no leitor ou digite o nome, e aperte F3.");
    const p = buscarProduto(produtos, t) || sugestoes[0];
    if (!p) return aviso.alerta(`Nada encontrado para "${t}".`);
    const promo = promocaoValendo(p);
    aviso.info(
      `${p.nome}\n\n${brl(precoEfetivo(p))}${p.porPeso ? " por quilo" : ""}` +
        (promo ? `\nPromoção — de ${brl(p.preco)}` : "") +
        (p.servico ? "" : `\n${p.quantidade}${p.porPeso ? " kg" : " un"} em estoque`)
    );
    setTermo("");
    focarBusca();
  };

  /**
   * O dinheiro entrou, a venda não gravou e a pessoa desistiu dela.
   *
   * Esvaziar calado deixava o valor no caixa sem venda nenhuma e, pior, a
   * venda do próximo cliente herdava o mesmo id e gravava por cima. Aqui o
   * lançamento sai junto, com motivo. Devolve se pode seguir.
   */
  const estornarTentativa = async (t: Tentativa | null | undefined): Promise<boolean> => {
    if (!t?.entrou) return true;
    if (
      !confirm(
        `O dinheiro da venda ${t.numero} JÁ está no caixa, mas a venda não foi gravada.\n\n` +
          "OK = desistir da venda e tirar o dinheiro do caixa.\n" +
          "Cancelar = manter o carrinho para finalizar de novo."
      )
    ) {
      return false;
    }
    try {
      for (const m of sobrasDaTentativa(movimentos, t.id, 0)) {
        await removeMovimento(m.id, "Venda desistida depois de um erro ao gravar");
      }
      return true;
    } catch (e) {
      aviso.erro("Não foi possível tirar o lançamento do caixa:\n\n" + (e instanceof Error ? e.message : String(e)));
      return false;
    }
  };

  const esvaziar = async () => {
    if (gravando) return;
    if (await estornarTentativa(tentativa.current)) limpar();
  };

  const limpar = () => {
    tentativa.current = null;
    setItens([]);
    setDesconto(0);
    setRecebido(undefined);
    setParcelas([]);
    // A forma da venda anterior ficava marcada, e o próximo cliente pagava em
    // papel numa venda registrada como Pix: falta no banco, sobra na gaveta.
    setForma("dinheiro");
    setClienteId("");
    setTrouxe({});
    setTermo("");
    focarBusca();
  };

  const finalizar = async () => {
    // Quantidade zero ou negativa também é recusa aqui: negativa desconta do
    // total e CREDITA o estoque, e não deixa rastro nenhum para a
    // conferência achar depois. Ver problemaNoCarrinho.
    const problema = problemaNoCarrinho(itens);
    if (problema) return aviso.alerta(problema);
    // Peça que chegou para uma OS tem dono: o balcão não vende (lib/pedido-peca.ts).
    const reservada = conflitoComReserva(itens, produtos, reservas(ordens));
    if (reservada) return aviso.alerta(reservada);
    const casco = problemaNoCasco(levou, trouxe, clienteId || undefined, saldoCasco);
    if (casco) return aviso.alerta(casco);
    if (dividido) {
      const erro = problemaNoPagamento(total, parcelas);
      if (erro) return aviso.alerta(erro);
    } else if (forma === "dinheiro" && falta > 0 && recebido !== undefined) {
      return aviso.alerta(`Faltam ${brl(falta)} para fechar a venda.`);
    }
    // Última chance de ver o estoque estourando. O aviso na hora de
    // adicionar se perde quando o balcão joga dez coisas no carrinho — e
    // duas linhas do mesmo produto só estouram somadas, caso que nenhum
    // aviso item a item pega. Não bloqueia: a mercadoria já está na mão.
    const semEstoque = faltaNoEstoque(itens, produtos);
    if (semEstoque.length > 0 && !confirm(avisoDeFalta(semEstoque) + "\n\nFechar a venda assim?")) {
      return;
    }
    // O que vence antes sai primeiro (lib/lotes.ts). Se a próxima unidade é
    // de um lote vencido, ou ela está na prateleira ou foi jogada fora sem
    // ajuste: alguém precisa olhar. Não bloqueia: quem vê a mercadoria é o
    // balcão, e a conta do sistema pode estar atrasada.
    if (temRecurso(ramo, "validade")) {
      const vencidas = vencidasDaVenda(itens, produtos, hojeISO());
      if (vencidas && !confirm(vencidas + "\n\nConfira a validade na mão do cliente. Fechar a venda assim?")) return;
    }

    /*
     * Com a lista de vendas quebrada, o próximo número nasce 1 e colide com
     * a primeira venda da loja. O cupom do cliente sai com número repetido e
     * a conferência passa a casar a venda com o movimento errado.
     */
    const semNumero = problemaParaNumerar(fontesComFalha, "vendas", "uma venda");
    if (semNumero) return aviso.erro(semNumero);

    if (gravando) return; // clique duplo no balcão acontece o tempo todo
    const caixa = await caixaPara("entrada");
    if (!caixa.ok) return;
    setGravando(true);

    // O id nasce uma vez por carrinho. Falhou no meio e a pessoa apertou de
    // novo: é a mesma venda, e grava por cima (lib/tentativa.ts).
    if (!tentativa.current) tentativa.current = { id: uid(), numero: await numerar("vendas") };
    // Guardada depois de um erro, ela não tinha número gravado, e a venda
    // seguinte pode ter ficado com ele.
    const minha = tentativa.current;
    if (vendas.some((v) => v.numero === minha.numero && v.id !== minha.id)) {
      minha.numero = await numerar("vendas");
    }
    let dinheiroEntrou = false;
    const venda: Venda = {
      id: tentativa.current.id,
      numero: tentativa.current.numero,
      itens,
      desconto,
      formaPagamento: dividido ? formaPrincipal(parcelas) : forma,
      // Na venda dividida quem guarda o entregue é `pagamentos`. Levar junto
      // o campo da venda de uma forma só fazia o cupom imprimir "Recebido" e
      // um troco que ninguém deu: o valor tinha sido digitado ANTES de
      // dividir e ficava lá, sem relação com o que foi combinado depois.
      valorRecebido: dividido ? undefined : forma === "dinheiro" ? recebido : undefined,
      pagamentos: dividido ? consolidar(parcelas) : undefined,
      clienteId: clienteId || undefined,
      sessaoId: caixa.sessaoId,
      criadoEm: nowISO(),
    };

    try {
      // A ordem importa: dinheiro primeiro. Se algo falhar depois, sobra
      // lançamento sem baixa — que se conserta olhando o estoque. O
      // contrário some com a venda e ninguém percebe.
      // Um lançamento POR FORMA. O fechamento do caixa separa o dinheiro da
      // gaveta do que caiu na maquininha; um lançamento só, com a forma
      // "principal", jogaria os R$ 10 em espécie dentro do cartão.
      const formas = dividido
        ? consolidar(parcelas)
        : [{ forma, valor: total, recebido }];
      const custo = custoVenda(itens);
      let movimentoId = "";
      for (const [i, f] of formas.entries()) {
        const movimento: MovimentoCaixa = {
          id: idDoMovimentoDaVenda(venda.id, i),
          tipo: "entrada",
          categoria: "Venda",
          descricao:
            `Venda ${venda.numero} (${itens.length} item(ns))` +
            (formas.length > 1 ? ` - ${f.forma}` : ""),
          valor: f.valor,
          formaPagamento: f.forma,
          clienteId: clienteId || undefined,
          // O custo vai INTEIRO no primeiro lançamento. Dividir o CMV entre
          // as formas de pagamento não significa nada e só dificultaria
          // conferir de onde saiu cada número.
          custoRelacionado: i === 0 ? custo : 0,
          data: nowISO(),
          sessaoId: caixa.sessaoId,
        };
        await saveMovimento(movimento);
        dinheiroEntrou = true;
        if (tentativa.current) tentativa.current.entrou = true;
        if (i === 0) movimentoId = movimento.id;
      }
      for (const m of sobrasDaTentativa(movimentos, venda.id, formas.length)) {
        await removeMovimento(m.id, "Venda refeita com outra forma de pagamento");
      }
      const gravada = await saveVenda({ ...venda, movimentoId });

      /*
       * Uma gravação por produto, e quem SOMA é o banco.
       *
       * `deltasApos` junta as linhas do mesmo produto numa só — descontar
       * linha a linha lia sempre o saldo velho da tela, e o mesmo produto em
       * duas linhas descia uma vez só.
       *
       * E o que vai para o banco é o DELTA, não o saldo final. Mandar o
       * saldo é ler-modificar-gravar no navegador: dois caixas vendendo a
       * mesma peça ao mesmo tempo leem 5, gravam 4, e uma das baixas some. É
       * o "dois aparelhos vendendo ao mesmo tempo" que o CLAUDE.md listava
       * como pendente. Agora o banco resolve, num UPDATE que trava a linha.
       */
      const paradas = await moverTodos(moverEstoque, deltasApos(itens, produtos));
      if (paradas.length > 0) aviso.erro(`Venda ${gravada.numero} registrada. ${avisoDeEstoqueParado(paradas)}`);

      // Casco depois do dinheiro e do estoque, e com erro próprio: a venda
      // já está feita, e dizer "não foi possível fechar a venda" aqui faria
      // a pessoa vender de novo.
      const idaEVolta = lancamentosDaVenda(uid, gravada, levou, trouxe);
      if (idaEVolta.length > 0) {
        try {
          await cascos.salvar(idaEVolta);
        } catch (e) {
          aviso.erro(
            `Venda ${gravada.numero} registrada, mas os cascos NÃO foram anotados. Anote na ficha do cliente (Clientes > Cascos):\n\n` +
              (e instanceof Error ? e.message : String(e))
          );
        }
      }

      setUltima(gravada);
      setTrocoDaUltima(troco);
      limpar();
      // No celular quem fechou está lá embaixo, e o troco aparece em cima.
      window.scrollTo(0, 0);
    } catch (e) {
      aviso.erro(
        "Não foi possível fechar a venda:\n\n" +
          (e instanceof Error ? e.message : String(e)) +
          (dinheiroEntrou
            ? "\n\nO dinheiro JÁ está no caixa. Aperte finalizar de novo com o mesmo carrinho: não lança duas vezes."
            : "")
      );
    } finally {
      setGravando(false);
    }
  };

  /**
   * Põe a nota na fila e MANDA EMITIR na hora.
   *
   * A gravação vem primeiro e o empurrão depois, nessa ordem e nunca ao
   * contrário: quem emite é o robô da Vercel, o único lugar do sistema que
   * enxerga o token do emissor, e ele lê a fila do banco. Empurrar antes de
   * gravar seria mandar o robô procurar uma nota que ainda não existe.
   *
   * O pedido vai gravado pronto, com os preços que o cliente ACABOU de
   * pagar — não os do cadastro, que podem mudar antes de o robô rodar.
   *
   * Falha do empurrão NÃO é falha da nota: ela está na fila, e a rede
   * diária recolhe. Por isso o aviso é diferente, e não é erro vermelho —
   * dizer "não foi possível pedir a nota" para uma nota que está pedida faz
   * a pessoa pedir de novo, e nota em duplicidade se cancela com o contador.
   */
  /*
   * A última venda como ela está AGORA. Cupom, WhatsApp e nota liam a cópia
   * guardada ao fechar, e depois de uma devolução cobravam o que já voltou.
   */
  const ultimaGravada = ultima && (vendas.find((v) => v.id === ultima.id) || ultima);
  const ultimaAtual = ultimaGravada && vendaRestante(ultimaGravada);
  const temUltima = !!ultimaAtual && ultimaAtual.itens.length > 0;

  const pedirNota = async (venda: Venda) => {
    const problema = problemaParaEmitir(venda, produtos, config);
    if (problema) return aviso.alerta(problema);
    if (pedindoNota) return;
    setPedindoNota(true);
    try {
      const cliente = clientes.find((c) => c.id === venda.clienteId);
      await saveNota({
        ...notaPendente(uid(), venda),
        pedido: pedidoDaNota(venda, produtos, config, cliente),
      } as never);

      const { data } = (await supabase?.auth.getSession()) || { data: undefined };
      const empurrao = await empurrarFilaDeNotas(data?.session?.access_token);
      aviso.sucesso(
        empurrao.ok
          ? "Nota pedida e enviada. Acompanhe em Notas — a SEFAZ costuma " +
              "responder em segundos."
          : "Nota pedida e na fila. O envio imediato não respondeu (" +
              empurrao.motivo +
              "), mas ela sai sozinha. Não peça de novo."
      );
    } catch (e) {
      aviso.erro(
        "Não foi possível pedir a nota:\n\n" + (e instanceof Error ? e.message : String(e))
      );
    } finally {
      setPedindoNota(false);
    }
  };

  finalizarRef.current = finalizar;
  limparRef.current = () => void esvaziar();
  consultaRef.current = consultarPreco;
  devolvendoRef.current = devolvendo || !!corrigindo;

  const imprimir = (v: Venda) => {
    printHTML(
      reciboPDV(v, config, clientes.find((c) => c.id === v.clienteId)),
      `Venda ${v.numero}`,
      config.papelImpressao || "a4"
    );
  };

  return (
    <div>
      <SectionTitle
        title="Vender"
        subtitle={
          sessao
            ? /* Celular não tem F2: ali a linha só empurrava o carrinho para baixo */
              <span className="hidden lg:inline">Leia o código ou digite o nome — F2 fecha, F3 consulta preço, F4 limpa</span>
            : "Caixa fechado — abra o caixa para a venda entrar no fechamento do dia"
        }
        action={
          <div className="flex flex-wrap gap-2">
            {temUltima && itens.length > 0 && (
              <button className="btn-secondary" onClick={() => imprimir(ultimaAtual)}>
                <Printer size={18} /> Cupom da venda {ultimaAtual.numero}
              </button>
            )}
            {/*
              A nota da ÚLTIMA venda, e só dela.
              O cliente que pede nota pede na hora, com o cupom na mão. Uma
              lista de vendas antigas com botão de emitir seria o caminho
              mais curto para emitir a nota errada.
            */}
            {temUltima && itens.length > 0 && (
              <BotaoNota venda={ultimaAtual} nota={notaDaVenda(notas, ultimaAtual.id)} onPedir={pedirNota} />
            )}
            <button className="btn-secondary" onClick={segurarVenda}>
              <PauseCircle size={18} /> Guardar venda
            </button>
            <button className="btn-secondary" onClick={() => setDevolvendo(true)}>
              <Undo2 size={18} /> Devolução
            </button>
          </div>
        }
      />

      {montandoPizza && (
        <MontarPizza
          produtos={produtos}
          regra={config.regraMeioAMeio}
          onFechar={() => setMontandoPizza(false)}
          onMontou={(item) => {
            /* Vai como linha nova, nunca somada a outra igual: duas pizzas de
               dois sabores podem ter recados diferentes, e juntá-las faria a
               cozinha ver uma só. */
            setItens((prev) => [...prev, item]);
            setMontandoPizza(false);
            focarBusca();
          }}
        />
      )}

      {devolvendo && <Devolucao onClose={() => setDevolvendo(false)} />}
      {corrigindo && <Devolucao corrigir={corrigindo} onClose={() => setCorrigindo(null)} />}

      {/* Vendas guardadas ficam à vista: guardada e esquecida é mercadoria
          separada que nunca foi vendida. */}
      {espera.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 p-3">
          <span className="text-sm font-semibold text-brand-800">
            {espera.length} venda(s) guardada(s):
          </span>
          {espera.map((e) => (
            <span key={e.id} className="flex items-center gap-1">
              <button
                className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-200"
                onClick={() => retomarVenda(e.id)}
              >
                {e.itens.length} item(ns) · {brl(totalVenda({ itens: e.itens, desconto: e.desconto }))}
              </button>
              <button
                className="text-xs text-slate-400 hover:text-red-500"
                title="Descartar esta venda guardada"
                onClick={async () => {
                  if (confirm("Descartar esta venda guardada?") && (await estornarTentativa(e.tentativa))) {
                    gravarEspera(espera.filter((x) => x.id !== e.id));
                  }
                }}
              >
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}

      {!sessao && (
        <p className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          Nenhum caixa aberto. Monte a venda normalmente: na hora de finalizar, o
          sistema pergunta o troco e abre o caixa ali mesmo.
        </p>
      )}

      <div className="grid gap-4 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ---------- Carrinho ---------- */}
        <div>
          <div className="card mb-3">
            <div className="relative">
              <Barcode size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                ref={buscaRef}
                className="input !py-3 pl-11 pr-12 text-base"
                placeholder="Código, nome ou: 2 cabo 1 capa"
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                onKeyDown={(e) => {
                  // O leitor termina a leitura com Enter, igual a um teclado.
                  if (e.key === "Enter") {
                    e.preventDefault();
                    lerCodigo();
                  }
                  if (e.key === "Escape") setTermo("");
                }}
              />
              <BotaoCamera className="absolute right-1 top-1/2 -translate-y-1/2" onLer={(c) => lerCodigo(c)} />
            </div>

            {termo.trim() !== "" && (
              <div className="mt-2 space-y-1">
                {frase.itens.length > 0 && (
                  <div className="border border-linha p-3">
                    {frase.itens.map((x, i) => (
                      <p key={i} className="flex justify-between gap-3 py-1 text-sm text-tinta">
                        <span className="min-w-0">
                          {x.quantidade} {x.produto.porPeso ? "kg de" : "x"} {x.produto.nome}
                        </span>
                        <span className="valor shrink-0">
                          {brl(subtotalItem(itemDoProduto(x.produto, x.quantidade)))}
                        </span>
                      </p>
                    ))}
                    {frase.forma && (
                      <p className="border-t border-linha pt-2 text-sm text-tinta">
                        Pagamento: {nomeDaForma(frase.forma)}
                        {frase.recebido !== undefined && `, recebido ${brl(frase.recebido)}`}
                      </p>
                    )}
                    <button className="btn-primary mt-2 w-full" onClick={lancarFrase}>
                      <Plus size={16} /> Lançar tudo
                    </button>
                  </div>
                )}
                {frase.falta && (
                  <p className="px-3 py-2 text-sm text-tinta">
                    Não achei &quot;{frase.falta}&quot;. O resto da frase existe: confira esse nome no Estoque.
                  </p>
                )}
                {frase.duvida && (
                  <p className="px-3 py-2 text-sm text-tinta">
                    &quot;{frase.duvida}&quot; serve para mais de um produto. Escreva o modelo também.
                  </p>
                )}
                {sugestoes.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => addProduto(p)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left hover:bg-slate-50"
                  >
                    {/* Com o balcão cheio, reconhecer pela foto é mais rápido
                        do que ler o nome de dez itens parecidos. */}
                    {p.imagemUrl && (
                      <img
                        src={p.imagemUrl}
                        alt=""
                        loading="lazy"
                        className="h-8 w-8 shrink-0 rounded border border-slate-200 object-cover"
                      />
                    )}
                    <span className="min-w-0 flex-1 truncate">
                      <span className="text-sm font-medium text-slate-700">{p.nome}</span>
                      <span className="ml-2 text-xs text-slate-400">
                        {p.porPeso ? "por kg" : `${p.quantidade} un`}
                        {p.codigoBarras && ` · ${p.codigoBarras}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      {promocaoValendo(p) ? (
                        <>
                          <span className="block text-xs text-slate-400 line-through">
                            {brl(p.preco)}
                          </span>
                          <span className="block font-semibold text-emerald-600">
                            {brl(precoEfetivo(p))}
                          </span>
                        </>
                      ) : (
                        <span className="font-semibold text-slate-800">{brl(p.preco)}</span>
                      )}
                    </span>
                  </button>
                ))}
                <button
                  onClick={addAvulso}
                  className="w-full rounded-lg px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-50"
                >
                  <Plus size={14} className="mr-1 inline" />
                  Lançar &quot;{termo.trim()}&quot; como item avulso
                </button>
              </div>
            )}
          </div>

          {usaMeioAMeio && (
            <button className="btn-secondary mb-3 w-full" onClick={() => setMontandoPizza(true)}>
              <Pizza size={16} /> Montar pizza de mais de um sabor
            </button>
          )}

          {/* Os que mais saem, a um toque. Ficam sempre no mesmo lugar, acima
              do carrinho: botão que desce a cada item lançado é toque errado
              com a fila andando. */}
          {termo.trim() === "" && favoritos.length > 0 && (
            <div className="mais-vendidos mb-3" role="group" aria-label="Mais vendidos">
              {favoritos.map((p) => {
                const noCarrinho = itens
                  .filter((x) => x.produtoId === p.id)
                  .reduce((s, x) => s + (Number(x.quantidade) || 0), 0);
                return (
                  <button key={p.id} className="card" onClick={() => addProduto(p)}>
                    <span className="nome">{p.nome}</span>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="valor font-semibold">
                        {brl(precoEfetivo(p))}
                        {p.porPeso && "/kg"}
                      </span>
                      {noCarrinho > 0 && <b className="quantos">{noCarrinho.toLocaleString("pt-BR")}</b>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {itens.length === 0 && temUltima ? (
            <VendaFechada
              venda={ultimaAtual}
              troco={(ultimaAtual.devolucoes || []).length > 0 ? 0 : trocoDaUltima}
              onImprimir={() => imprimir(ultimaAtual)}
              onCorrigir={() => setCorrigindo(ultimaGravada)}
              onWhatsapp={() => {
                const c = clientes.find((x) => x.id === ultimaAtual.clienteId);
                abrirWhatsapp(txt(c?.telefone), mensagemDaVenda(ultimaAtual, config, c));
              }}
            >
              <BotaoNota venda={ultimaAtual} nota={notaDaVenda(notas, ultimaAtual.id)} onPedir={pedirNota} />
            </VendaFechada>
          ) : itens.length === 0 ? (
            <EmptyState
              icon={<ShoppingCart size={48} />}
              title="Carrinho vazio"
              hint="Passe o produto no leitor ou digite o nome para começar."
            />
          ) : (
            <div className="space-y-2">
              {itens.map((item, i) => {
                const prod = produtos.find((p) => p.id === item.produtoId);
                const val = prod ? situacaoValidade(prod) : "sem_validade";
                return (
                  <div key={i} className="card linha-card !gap-x-2 !p-3">
                    <div className="linha-card-info">
                      <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <span className="truncate">{item.descricao}</span>
                        {item.porPeso && (
                          <span className="badge bg-blue-100 text-blue-700">
                            <Scale size={11} /> kg
                          </span>
                        )}
                        {(val === "vencido" || val === "vence_perto") && (
                          <span className={`badge ${VALIDADE_META[val].cor}`}>
                            {VALIDADE_META[val].label}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-400">
                        {brl(item.precoUnit)} {item.porPeso ? "por kg" : "cada"}
                      </p>
                      {/*
                        O recado é POR ITEM, não por pedido: numa mesa de
                        quatro, o "sem cebola" é de uma pessoa só, e um
                        recado no pedido inteiro faz a cozinha errar as
                        outras três. Fica na linha, aberto, porque escondido
                        atrás de um botão ninguém usa com a fila andando.
                      */}
                      {usaObservacao && (
                        <input
                          className="input mt-1 !py-1 text-xs"
                          placeholder="Sem cebola, bem passado, ponto da carne..."
                          value={item.observacao || ""}
                          onChange={(e) => mudarItem(i, { observacao: e.target.value })}
                        />
                      )}
                    </div>

                    {/* Quantidade: no peso, campo livre; no resto, mais e menos */}
                    {item.porPeso ? (
                      <div className="linha-card-fim flex items-center gap-1">
                        {/* min=0: o campo é livre porque o peso precisa ser
                            digitado com a fila andando, mas o "-" ao lado do
                            teclado numérico não pode virar uma linha que
                            desconta do total e credita o estoque. */}
                        <InputNumero
                          className="input !w-24 !py-1.5 text-sm"
                          min={0}
                          value={item.quantidade}
                          onChange={(v) => mudarItem(i, { quantidade: v ?? 0 })}
                        />
                        <span className="text-xs text-slate-400">kg</span>
                      </div>
                    ) : (
                      <div className="linha-card-fim flex items-center gap-1">
                        <button
                          className="btn-ghost !p-1.5"
                          onClick={() =>
                            mudarItem(i, { quantidade: Math.max(1, item.quantidade - 1) })
                          }
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-8 text-center text-sm font-semibold">
                          {item.quantidade}
                        </span>
                        <button
                          className="btn-ghost !p-1.5"
                          onClick={() => mudarItem(i, { quantidade: item.quantidade + 1 })}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    )}

                    {/* Preço editável: item avulso nasce sem valor */}
                    <InputNumero dinheiro
                      className="input linha-card-fim !w-24 !py-1.5 text-sm"
                      min={0}
                      value={item.precoUnit}
                      onChange={(v) => mudarItem(i, { precoUnit: v ?? 0 })}
                    />

                    <span className="linha-card-fim ml-auto w-24 text-right font-bold text-slate-800">
                      {brl(subtotalItem(item))}
                    </span>

                    <button
                      className="btn-ghost linha-card-fim !p-1.5 text-red-500"
                      title="Tirar do carrinho"
                      onClick={() => removerItem(i)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ---------- Fechamento ---------- */}
        <div ref={contaRef} className="card conta scroll-mt-24 lg:sticky lg:top-4 lg:self-start">
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-sm text-slate-500">
              {itens.length} item(ns)
            </span>
            {itens.length > 0 && (
              <button className="text-xs text-slate-400 hover:text-red-500" onClick={() => void esvaziar()}>
                <X size={12} className="mr-0.5 inline" /> Limpar
              </button>
            )}
          </div>

          <div className="mb-3 border-b border-slate-200 pb-3">
            <div className="flex justify-between py-0.5 text-sm">
              <span className="text-slate-600">Subtotal</span>
              <span className="font-semibold">{brl(bruto)}</span>
            </div>
            <div className="flex items-center justify-between py-0.5 text-sm">
              <span className="text-slate-600">Desconto</span>
              <InputNumero dinheiro
                className="input !w-24 !py-1 text-right text-sm"
                value={desconto}
                onChange={(v) => setDesconto(v ?? 0)}
              />
            </div>
          </div>

          <p className="text-xs uppercase tracking-wide text-slate-400">Total</p>
          <p className="conta-total mb-2 text-4xl font-bold text-slate-800">{brl(total)}</p>
          <div className="mb-4">
            <BotaoSimularParcelas valor={total} />
          </div>

          {!dividido ? (
            <>
              <div className="mb-3 grid grid-cols-2 gap-2">
                {FORMAS.map((f) => (
                  <button
                    key={f.k}
                    onClick={() => setForma(f.k)}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${
                      forma === f.k
                        ? "border-brand-500 bg-brand-50 text-brand-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {f.nome}
                  </button>
                ))}
              </div>

              {/* Troco só no dinheiro: no cartão não existe troco */}
              {forma === "dinheiro" && (
                <div className="mb-3">
                  <label className="label">Valor recebido</label>
                  <InputNumero dinheiro
                    className="input"
                    placeholder={brl(total)}
                    value={recebido}
                    onChange={setRecebido}
                  />
                  {total > 0 && (
                    <div className="cedulas mt-2 grid gap-2">
                      {[total, ...entregasProvaveis(total)].map((v, i) => (
                        <button
                          key={v}
                          type="button"
                          aria-pressed={recebido === v}
                          className={`valor rounded-lg border px-1 py-2.5 text-sm font-semibold ${
                            recebido === v ? "border-tinta bg-tinta text-cartao" : "border-linha text-tinta"
                          }`}
                          onClick={() => setRecebido(v)}
                        >
                          {i === 0 ? "Exato" : v}
                        </button>
                      ))}
                    </div>
                  )}
                  {recebido !== undefined && (
                    <p
                      className={`mt-1 text-lg font-bold ${
                        falta > 0 ? "text-red-600" : "text-emerald-600"
                      }`}
                    >
                      {falta > 0 ? `Falta ${brl(falta)}` : `Troco ${brl(troco)}`}
                    </p>
                  )}
                </div>
              )}

              {/* Dividir é exceção: fica atrás de um clique para não deixar
                  a venda normal mais lenta por causa dela. */}
              <button
                className="mb-3 text-xs text-brand-600 underline"
                onClick={() =>
                  setParcelas([
                    { forma, valor: total },
                    { forma: forma === "dinheiro" ? "pix" : "dinheiro", valor: 0 },
                  ])
                }
              >
                Dividir em mais de uma forma
              </button>
            </>
          ) : (
            <div className="mb-3 space-y-2">
              <div className="flex items-center justify-between">
                <label className="label !mb-0">Formas de pagamento</label>
                <button
                  className="text-xs text-slate-500 underline"
                  onClick={() => setParcelas([])}
                >
                  Voltar para uma forma
                </button>
              </div>

              {parcelas.map((pc, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <select
                    className="input !w-auto !py-1.5 flex-1 text-sm"
                    value={pc.forma}
                    onChange={(e) =>
                      setParcelas((v) =>
                        v.map((x, n) =>
                          n === i ? { ...x, forma: e.target.value as FormaPagamento } : x
                        )
                      )
                    }
                  >
                    {/* Cada forma aparece uma vez só. Com duas linhas de
                        dinheiro, o campo "Recebido em dinheiro" — que é um
                        só e vale pelo total em espécie — grava numa delas e
                        o troco sai maior do que o cliente tem a receber. */}
                    {FORMAS.filter(
                      (f) =>
                        f.k === pc.forma ||
                        !parcelas.some((x, n) => n !== i && x.forma === f.k)
                    ).map((f) => (
                      <option key={f.k} value={f.k}>
                        {f.nome}
                      </option>
                    ))}
                  </select>
                  <div className="w-28">
                    <InputNumero dinheiro
                      className="input !py-1.5 text-sm"
                      value={pc.valor}
                      onChange={(v) =>
                        setParcelas((x) =>
                          x.map((y, n) => (n === i ? { ...y, valor: v ?? 0 } : y))
                        )
                      }
                    />
                  </div>
                  {parcelas.length > 2 && (
                    <button
                      className="text-slate-400 hover:text-red-500"
                      onClick={() => setParcelas((v) => v.filter((_, n) => n !== i))}
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              ))}

              <div className="flex flex-wrap items-center gap-2">
                {/* Só enquanto sobrar forma sem usar: repetir uma delas é o
                    que quebra o campo do recebido em espécie. */}
                {formaLivre && (
                  <button
                    className="btn-secondary !py-1 text-xs"
                    onClick={() => setParcelas((v) => [...v, { forma: formaLivre, valor: falta }])}
                  >
                    <Plus size={13} /> Outra forma
                  </button>
                )}
                {falta > 0 && (
                  <button
                    className="btn-secondary !py-1 text-xs"
                    onClick={() =>
                      setParcelas((v) =>
                        v.map((x, n) =>
                          n === v.length - 1 ? { ...x, valor: (Number(x.valor) || 0) + falta } : x
                        )
                      )
                    }
                  >
                    Completar {brl(falta)} na última
                  </button>
                )}
              </div>

              {/* Recebido em espécie: é o único lugar de onde sai troco */}
              {parcelas.some((x) => x.forma === "dinheiro") && (
                <div>
                  <label className="label">Recebido em dinheiro</label>
                  <InputNumero dinheiro
                    className="input !py-1.5 text-sm"
                    placeholder={brl(
                      parcelas
                        .filter((x) => x.forma === "dinheiro")
                        .reduce((s, x) => s + (Number(x.valor) || 0), 0)
                    )}
                    value={parcelas.find((x) => x.forma === "dinheiro")?.recebido}
                    onChange={(v) =>
                      setParcelas((lista) => {
                        const i = lista.findIndex((x) => x.forma === "dinheiro");
                        return lista.map((x, n) => (n === i ? { ...x, recebido: v } : x));
                      })
                    }
                  />
                </div>
              )}

              <p
                className={`text-lg font-bold ${
                  falta > 0 ? "text-red-600" : troco > 0 ? "text-emerald-600" : "text-slate-600"
                }`}
              >
                {falta > 0
                  ? `Falta ${brl(falta)}`
                  : troco > 0
                    ? `Troco ${brl(troco)}`
                    : "Pagamento fechado"}
              </p>

              {problemaNoPagamento(total, parcelas) && falta === 0 && (
                <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
                  {problemaNoPagamento(total, parcelas)}
                </p>
              )}
            </div>
          )}

          {itens.length > 0 && noPix > 0 && (
            <PixDaVenda chave={config.chavePix} valor={noPix} loja={config.nomeLoja} />
          )}

          {clientes.length > 0 && (
            <div className="mb-3">
              <label className="label">Cliente (opcional)</label>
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
            </div>
          )}

          {usaCasco && (
            <div className="mb-3">
              <CascosNaVenda levou={levou} trouxe={trouxe} onTrouxe={setTrouxe} saldo={saldoCasco} erroCarga={cascos.erro} />
            </div>
          )}

          <button
            className="btn-success w-full !py-3 text-base"
            disabled={itens.length === 0 || gravando}
            onClick={finalizar}
          >
            <CheckCircle2 size={20} /> {gravando ? "Registrando..." : "Fechar venda"}
          </button>
        </div>
      </div>

      {itens.length > 0 && !contaNaTela && (
        <button
          className="barra-receber no-print lg:hidden"
          onClick={() => contaRef.current?.scrollIntoView({ block: "start" })}
        >
          <span className="valor">{brl(total)}</span>
          <span>Receber</span>
        </button>
      )}
    </div>
  );
};
