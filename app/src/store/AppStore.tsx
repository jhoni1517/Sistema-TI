import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { db, sincronizarPendentes, leituraAtual, emDemo, moverEstoqueNaNuvem, maiorNumeroNaNuvem } from "../lib/db";
import { sessaoAberta } from "../lib/caixa";
import { proximoNumero } from "../lib/numeracao";
import { podeRecarregar } from "../lib/recarga";
import { grama } from "../lib/estoque";
import { aplicarGarantiaDoNivel } from "../lib/niveis";
import { novoRegistro, descontoAcima, type AcaoAuditoria } from "../lib/auditoria";
import { totalOS } from "../lib/calc";
import { precisaDePin, gerarPin } from "../lib/retirada";
import { uid, nowISO } from "../lib/format";
import { supabase } from "../lib/supabase";
import { tamanhoDaFila } from "../lib/fila";
import { paraNuvem, precisaGravarNaNuvem } from "../lib/config";
import { aviso } from "../components/Aviso";
import { aplicarTema } from "../lib/themes";
import {
  ramoDe,
  lerRamoAparelho,
  definirRamoAparelho,
  lembrarRamoDaConta,
  type Ramo,
} from "../lib/ramos";
import type {
  Cliente,
  OrdemServico,
  Produto,
  MovimentoCaixa,
  SessaoCaixa,
  Fiado,
  Categoria,
  Fornecedor,
  Cotacao,
  PrecoFornecedor,
  ContaPagar,
  Meta,
  Evento,
  TarefaDiaria,
  Comanda,
  Venda,
  Config,
} from "../lib/types";
import type { Nota } from "../lib/nota";

const DEFAULT_CONFIG: Config = {
  nomeLoja: "Minha Assistência TI",
  telefoneLoja: "",
  enderecoLoja: "",
  cnpj: "",
  senhaAcesso: "",
  tema: "claro",
  corDestaque: "azul",
  comissaoPadrao: 0,
  taxaArmazenamentoDia: 0,
  diasAbandono: 90,
  limparSenhaNaEntrega: true,
};

interface AppState {
  loading: boolean;
  /** A configuração da nuvem já chegou (antes disso, a tela mostra o padrão) */
  configCarregada: boolean;
  online: boolean;
  /** Quantos registros estão presos esperando internet */
  pendentes: number;
  /** Tenta gravar agora o que está preso */
  sincronizar: () => Promise<void>;
  clientes: Cliente[];
  ordens: OrdemServico[];
  produtos: Produto[];
  movimentos: MovimentoCaixa[];
  sessoes: SessaoCaixa[];
  fiados: Fiado[];
  categorias: Categoria[];
  fornecedores: Fornecedor[];
  cotacoes: Cotacao[];
  precos: PrecoFornecedor[];
  contas: ContaPagar[];
  metas: Meta[];
  eventos: Evento[];
  vendas: Venda[];
  tarefas: TarefaDiaria[];
  comandas: Comanda[];
  notas: Nota[];
  config: Config;
  /**
   * O que falhou na última carga.
   *
   * Existe para a tela conseguir separar "está vazio" de "não carregou".
   * Sem essa distinção, uma falha de leitura tem exatamente a mesma cara de
   * um sistema que apagou tudo — e o susto é o mesmo.
   */
  erroCarga: string;
  /**
   * Nomes das tabelas que NÃO carregaram nesta última leitura.
   *
   * A mensagem de erro serve para a pessoa; esta lista serve para o código.
   * Numerar uma venda em cima de uma lista que falhou faz o próximo número
   * nascer 1 e colidir com a primeira venda da loja — e na OS o rastreio
   * público procura pelo número, então o cliente vê o conserto de outra
   * pessoa.
   */
  fontesComFalha: string[];
  /**
   * Ramo que vale na tela agora.
   *
   * Pode vir da loja (Configurações) ou da escolha feita na tela de entrada,
   * que só vale neste aparelho. Toda tela usa ESTE campo, nunca config.ramo
   * direto — senão a escolha local não teria efeito em metade do sistema.
   */
  ramo: Ramo;
  /** Escolha local, quando existe. Só o administrador do sistema tem. */
  ramoAparelho: Ramo | null;
  /** O que a loja contratou. É o que vale para ela, sem exceção. */
  ramoContratado: Ramo;
  trocarRamoAparelho: (r: Ramo | null) => void;
  // ações
  reload: () => Promise<void>;
  saveCliente: (c: Cliente) => Promise<void>;
  removeCliente: (id: string) => Promise<void>;
  saveOrdem: (o: OrdemServico) => Promise<void>;
  /** `motivo` é obrigatório na tela (lib/auditoria.ts) e vai para a auditoria */
  removeOrdem: (id: string, motivo?: string) => Promise<void>;
  saveProduto: (p: Produto) => Promise<void>;
  /** Mexe no estoque pelo banco, de forma atômica. Delta: baixa é negativo. */
  moverEstoque: (p: Produto, delta: number) => Promise<void>;
  removeProduto: (id: string) => Promise<void>;
  saveMovimento: (m: MovimentoCaixa) => Promise<void>;
  removeMovimento: (id: string, motivo?: string) => Promise<void>;
  /** Registra na auditoria. Não derruba a ação se falhar: avisa. */
  auditar: (acao: AcaoAuditoria, dados: { alvo: string; antes?: unknown; depois?: unknown; valor?: number | null; motivo?: string | null }) => Promise<void>;
  saveSessao: (s: SessaoCaixa) => Promise<void>;
  /** Abre o caixa, ou devolve o que outro aparelho já abriu */
  abrirCaixa: (valorAbertura: number) => Promise<SessaoCaixa>;
  /** O próximo número, conferido no banco na hora */
  numerar: (tabela: "vendas" | "ordens") => Promise<number>;
  saveFiado: (f: Fiado) => Promise<void>;
  removeFiado: (id: string) => Promise<void>;
  saveCategoria: (c: Categoria) => Promise<void>;
  removeCategoria: (id: string) => Promise<void>;
  saveFornecedor: (f: Fornecedor) => Promise<void>;
  saveConta: (c: ContaPagar) => Promise<void>;
  removeConta: (id: string) => Promise<void>;
  saveEvento: (e: Evento) => Promise<void>;
  removeEvento: (id: string) => Promise<void>;
  saveComanda: (c: Comanda) => Promise<void>;
  saveNota: (x: Nota) => Promise<void>;
  removeComanda: (id: string) => Promise<void>;
  saveTarefa: (t: TarefaDiaria) => Promise<void>;
  removeTarefa: (id: string) => Promise<void>;
  /** Devolve a venda como ficou no banco: o número pode ter mudado */
  saveVenda: (v: Venda) => Promise<Venda>;
  saveMeta: (m: Meta) => Promise<void>;
  removeMeta: (id: string) => Promise<void>;
  saveCotacao: (c: Cotacao) => Promise<void>;
  removeCotacao: (id: string) => Promise<void>;
  savePreco: (p: PrecoFornecedor) => Promise<void>;
  removeFornecedor: (id: string) => Promise<void>;
  /**
   * Devolve `true` só quando a configuração chegou à NUVEM.
   *
   * Void, a tela não tinha como saber: ela mostrava "Salvo!" e liberava o
   * formulário para voltar a seguir a nuvem, mesmo quando a gravação tinha
   * sido recusada. O que a pessoa digitou era descartado na sincronização
   * seguinte — depois de o sistema ter dito que salvou.
   */
  saveConfig: (c: Config) => Promise<boolean>;
}

const Ctx = createContext<AppState | null>(null);

export const useApp = (): AppState => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp deve estar dentro de <AppProvider>");
  return v;
};

function loadConfig(): Config {
  try {
    const raw = localStorage.getItem("sistema-ti:config");
    const local = raw ? JSON.parse(raw) : null;
    // Na loja de exemplo, do aparelho só vem a aparência: o nome e o
    // telefone guardados são da loja real que usa este aparelho.
    if (local && emDemo()) {
      return { ...DEFAULT_CONFIG, tema: local.tema, corDestaque: local.corDestaque, fundo: local.fundo, modelo: local.modelo };
    }
    if (local) return { ...DEFAULT_CONFIG, ...local };
  } catch {
    /* ignore */
  }
  return DEFAULT_CONFIG;
}

export const AppProvider: React.FC<{
  children: React.ReactNode;
  /** Só o administrador do sistema pode ver o sistema como outro ramo */
  souSuperAdmin?: boolean;
  /** Para o aparelho lembrar o tipo de loja desta conta na próxima entrada */
  email?: string;
}> = ({ children, souSuperAdmin, email }) => {
  const [loading, setLoading] = useState(true);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [ordens, setOrdens] = useState<OrdemServico[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [movimentos, setMovimentos] = useState<MovimentoCaixa[]>([]);
  const [sessoes, setSessoes] = useState<SessaoCaixa[]>([]);
  const [fiados, setFiados] = useState<Fiado[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [cotacoes, setCotacoes] = useState<Cotacao[]>([]);
  const [precos, setPrecos] = useState<PrecoFornecedor[]>([]);
  const [contas, setContas] = useState<ContaPagar[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [tarefas, setTarefas] = useState<TarefaDiaria[]>([]);
  const [comandas, setComandas] = useState<Comanda[]>([]);
  const [notas, setNotas] = useState<Nota[]>([]);
  /** Mensagem do que não carregou. Vazio = carregou tudo. */
  const [erroCarga, setErroCarga] = useState("");
  const [fontesComFalha, setFontesComFalha] = useState<string[]>([]);
  const [ramoAparelho, setRamoAparelho] = useState<Ramo | null>(() => lerRamoAparelho());
  /** Ramo CONTRATADO, vindo da loja. Nulo = assistência, como o sistema nasceu. */
  const [ramoLoja, setRamoLoja] = useState<string | null>(null);
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [config, setConfig] = useState<Config>(loadConfig());
  /*
   * A configuração da nuvem já chegou?
   *
   * Enquanto não chegou, `config` é só o que este aparelho tinha guardado —
   * e num aparelho novo isso é o PADRÃO. Gravar nesse estado sobe "Minha
   * Assistência TI" e campos em branco por cima do que a loja tinha,
   * apagando para TODOS os aparelhos de uma vez.
   *
   * Aconteceu de verdade: o celular abriu com o formulário em branco, o
   * dono clicou em Salvar e perdeu nome, telefone, CNPJ, endereço, logo e
   * chat do Telegram.
   */
  const [configCarregada, setConfigCarregada] = useState(false);
  /** A última configuração que ESTE aparelho conseguiu mandar para a nuvem */
  const ultimoEnviado = useRef<Config | null>(null);
  /** Quando a última recarga completa começou. Ver lib/recarga.ts. */
  const ultimaRecarga = useRef(0);

  // Aplica o tema (cor + claro/escuro) e reage à mudança do sistema no modo "auto"
  useEffect(() => {
    const modo = config.tema || "claro";
    aplicarTema(config.corDestaque || "azul", modo, config.fundo, config.modelo);
    if (modo !== "auto") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => aplicarTema(config.corDestaque || "azul", "auto", config.fundo, config.modelo);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [config.tema, config.corDestaque, config.fundo, config.modelo]);

  /**
   * Carrega tudo, e uma tabela com problema NÃO derruba as outras.
   *
   * Isto já aconteceu de verdade: uma migração nova ainda não rodada fazia a
   * leitura daquela tabela falhar, o Promise.all rejeitava no primeiro erro
   * e descartava TODOS os outros resultados. A tela abria com o nome padrão
   * da loja e tudo zerado, sem uma linha de aviso — igualzinho a um sistema
   * que apagou os dados. Era só o carregamento que tinha morrido.
   *
   * Duas regras vieram daí:
   *   1. allSettled, não all: cada tabela é independente.
   *   2. Falha aparece na tela. Erro de carga engolido vira "sumiu tudo".
   */
  const reload = useCallback(async () => {
    /*
     * A leitura tira uma foto do banco AGORA e só aplica se ninguém gravar
     * até ela voltar. Ver `leituraAtual` em lib/db.ts: a venda lançada no meio
     * de uma recarga sumia da tela e só voltava com F5, porque a resposta da
     * leitura — tirada antes do insert — chegava depois e substituía a lista.
     */
    const aindaVale = leituraAtual();
    ultimaRecarga.current = Date.now();
    setLoading(true);
    setErroCarga("");
    setFontesComFalha([]);

    const fontes = [
      { nome: "clientes", carregar: db.clientes.all, aplicar: setClientes },
      { nome: "ordens", carregar: db.ordens.all, aplicar: setOrdens },
      { nome: "produtos", carregar: db.produtos.all, aplicar: setProdutos },
      { nome: "movimentos", carregar: db.movimentos.all, aplicar: setMovimentos },
      { nome: "sessões", carregar: db.sessoes.all, aplicar: setSessoes },
      { nome: "fiados", carregar: db.fiados.all, aplicar: setFiados },
      { nome: "categorias", carregar: db.categorias.all, aplicar: setCategorias },
      { nome: "fornecedores", carregar: db.fornecedores.all, aplicar: setFornecedores },
      { nome: "cotações", carregar: db.cotacoes.all, aplicar: setCotacoes },
      { nome: "preços", carregar: db.precos.all, aplicar: setPrecos },
      { nome: "contas", carregar: db.contas.all, aplicar: setContas },
      { nome: "metas", carregar: db.metas.all, aplicar: setMetas },
      { nome: "agenda", carregar: db.eventos.all, aplicar: setEventos },
      { nome: "checklist", carregar: db.tarefas.all, aplicar: setTarefas },
      { nome: "comandas", carregar: db.comandas.all, aplicar: setComandas },
      { nome: "notas", carregar: db.notas.all, aplicar: setNotas },
      { nome: "vendas", carregar: db.vendas.all, aplicar: setVendas },
    ] as const;

    const resultados = await Promise.allSettled(fontes.map((f) => f.carregar()));

    /*
     * Gravou no meio: o que está na tela é mais novo que o que voltou do
     * banco. Aplicar aqui apagaria a venda que o operador acabou de lançar —
     * e quem lança uma venda e não a vê lança de novo, o que transforma um
     * problema de tela num furo de caixa.
     *
     * Descartar é seguro: o estado já tem o registro, e a próxima volta ao
     * app recarrega. O erro de carga também não se mexe — esta leitura
     * simplesmente não aconteceu.
     */
    if (!aindaVale()) {
      setLoading(false);
      return;
    }

    const falhas: string[] = [];
    const quebradas: string[] = [];

    resultados.forEach((r, i) => {
      if (r.status === "fulfilled") {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (fontes[i].aplicar as any)(r.value);
      } else {
        const msg = r.reason instanceof Error ? r.reason.message : String(r.reason);
        console.error(`Falha ao carregar ${fontes[i].nome}:`, r.reason);
        falhas.push(msg);
        quebradas.push(fontes[i].nome);
      }
    });
    setFontesComFalha(quebradas);

    // O ramo contratado vem da loja, não da configuração: é o que foi
    // vendido, e a loja não muda sozinha.
    try {
      const contratado = await db.loja.ramo();
      setRamoLoja(contratado);
      // Guarda para a tela de entrada se apresentar sozinha na próxima vez.
      // É o único jeito honesto de fazer isso: perguntar ao servidor antes do
      // login contaria a qualquer um que aquele e-mail existe.
      if (email) lembrarRamoDaConta(email, ramoDe(contratado));
    } catch (e) {
      // Entra na mesma lista das outras falhas de carga. Sem isso, uma
      // mercearia abria como assistência sem nada na tela explicando —
      // o dono ficava procurando o PDV que o sistema tinha escondido.
      console.error("Falha ao carregar o ramo da loja:", e);
      falhas.push(
        "Tipo de loja: " +
          (e instanceof Error ? e.message : String(e)) +
          "\nEnquanto isso o sistema abre como assistência técnica."
      );
    }

    // Configurações da loja vindas da nuvem (nome, senha, etc.) — mantém aparência local
    try {
      const cloudCfg = await db.config.get();
      // Mesma trava das tabelas: configuração salva no meio da leitura não
      // pode ser desfeita na tela por uma resposta mais velha.
      if (cloudCfg && aindaVale()) setConfig((prev) => ({ ...prev, ...cloudCfg }));
      // Só a partir daqui gravar é seguro. Sem nuvem ligada também libera:
      // aí não existe nada para sobrescrever.
      setConfigCarregada(true);
    } catch (e) {
      // NÃO libera a gravação. Falhou a leitura, o que está na tela pode ser
      // o padrão — e subir o padrão apaga a configuração da loja inteira.
      console.error("Falha ao carregar a configuração da loja:", e);
      falhas.push(
        "Configurações da loja: " +
          (e instanceof Error ? e.message : String(e)) +
          "\nSalvar está bloqueado até a leitura funcionar, para não apagar o que está gravado."
      );
    }

    if (falhas.length > 0) {
      const unicas = [...new Set(falhas)];
      setErroCarga(unicas.join("\n\n"));
      aviso.erro(
        (falhas.length === 1
          ? "Uma parte dos dados não carregou:\n\n"
          : `${falhas.length} partes dos dados não carregaram:\n\n`) + unicas.join("\n\n")
      );
    }

    setLoading(false);
  }, [email]);

  useEffect(() => {
    reload();
  }, [reload]);

  /**
   * O que ficou preso enquanto a internet estava fora.
   *
   * Fica no estado para a tela poder mostrar — descarregar em silêncio seria
   * repetir o erro que a fila veio consertar: o operador precisa saber que
   * existe venda esperando, e precisa saber quando ela entrou.
   */
  const [pendentes, setPendentes] = useState(() => (emDemo() ? 0 : tamanhoDaFila()));

  const sincronizar = useCallback(async () => {
    if (tamanhoDaFila() === 0) return;
    const r = await sincronizarPendentes();
    setPendentes(r.restantes);
    if (r.gravados > 0) {
      aviso.sucesso(
        `${r.gravados} registro(s) que estavam esperando internet foram gravados.`
      );
      await reload();
    }
    // Recusado pelo banco não volta para a fila: ele sai de lá e vira aviso,
    // senão seguraria os outros para sempre tentando o impossível.
    if (r.recusados.length > 0) {
      aviso.erro(
        `${r.recusados.length} registro(s) NÃO foram aceitos pelo banco e saíram da fila:\n\n` +
          r.recusados.map((p) => `${p.tabela}: ${p.ultimoErro}`).join("\n")
      );
    }
  }, [reload]);

  /**
   * Tenta descarregar assim que a internet volta, e também ao abrir a aba.
   *
   * O evento "online" do navegador mente com frequência (rede de celular
   * oscilando diz que voltou antes de voltar), por isso a tentativa também
   * acontece ao focar a janela: é quando alguém está de fato olhando.
   */
  useEffect(() => {
    sincronizar();
    const aoVoltar = () => sincronizar();
    window.addEventListener("online", aoVoltar);
    window.addEventListener("focus", aoVoltar);
    return () => {
      window.removeEventListener("online", aoVoltar);
      window.removeEventListener("focus", aoVoltar);
    };
  }, [sincronizar]);

  /**
   * Recarrega ao voltar para a aba/app — mas não toda hora.
   *
   * A versão anterior recarregava a loja INTEIRA a cada volta do foco, e foco
   * não é evento raro: dispara ao fechar o teclado do celular, ao voltar da
   * câmera, ao tocar na página depois de olhar o WhatsApp, ao trocar de aba.
   * Numa hora de balcão são dezenas de vezes, e cada uma são dezessete
   * consultas mais a configuração e o ramo — segundos de ícone girando no 4G.
   *
   * Pior que a lentidão: cada recarga é uma janela em que uma resposta velha
   * pode chegar depois de uma gravação. A trava de `leituraAtual` impede o
   * estrago; o intervalo faz a janela quase não existir.
   */
  useEffect(() => {
    if (!db.online) return;
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      if (!podeRecarregar(ultimaRecarga.current)) return;
      reload();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("focus", aoVoltar);
    return () => {
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("focus", aoVoltar);
    };
  }, [reload]);

  const saveCliente = async (c: Cliente) => {
    // `gravado` e não `c`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.clientes.save(c);
    setClientes((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };
  const removeCliente = async (id: string) => {
    await db.clientes.remove(id);
    setClientes((prev) => prev.filter((x) => x.id !== id));
  };

  /**
   * Registro de auditoria DEPOIS que a ação deu certo: ação que falhou não
   * aconteceu. Falha aqui não desfaz a venda nem a exclusão — só avisa,
   * uma vez por sessão, para não virar barulho no balcão.
   */
  const auditoriaAvisada = useRef(false);
  const auditar: AppState["auditar"] = async (acao, dados) => {
    try {
      await db.auditoria.registrar(novoRegistro(uid(), acao, dados));
    } catch (e) {
      if (auditoriaAvisada.current) return;
      auditoriaAvisada.current = true;
      aviso.alerta("A ação foi feita, mas não entrou na auditoria:\n\n" + (e instanceof Error ? e.message : String(e)));
    }
  };

  const saveOrdem = async (o: OrdemServico) => {
    const antes = ordens.find((x) => x.id === o.id);
    // `gravado` e não `o`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    // A garantia acompanha o nível que o cliente escolheu (lib/niveis.ts).
    // Ficou pronta: nasce o código de retirada (lib/retirada.ts). Aqui, e não
    // na tela, porque a OS fica pronta por mais de um caminho.
    if (precisaDePin(o, config)) o = { ...o, pinRetirada: gerarPin() };
    const gravado = await db.ordens.save(aplicarGarantiaDoNivel(o));
    setOrdens((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
    const alvo = `OS ${o.numero}`;
    if (antes && ["entregue", "cancelada"].includes(antes.status) && antes.status !== o.status) {
      await auditar("os_reaberta", { alvo, antes: antes.status, depois: o.status, valor: totalOS(o) });
    }
    if ((o.desconto || 0) !== (antes?.desconto || 0)) {
      const pct = descontoAcima(totalOS(o) + (o.desconto || 0), o.desconto || 0, config.descontoAuditado);
      if (pct !== null) await auditar("desconto", { alvo, antes: antes?.desconto || 0, depois: `${o.desconto} (${pct}%)`, valor: o.desconto });
    }
  };
  const removeOrdem = async (id: string, motivo?: string) => {
    const antes = ordens.find((x) => x.id === id);
    await db.ordens.remove(id);
    setOrdens((prev) => prev.filter((x) => x.id !== id));
    await auditar("os_excluida", {
      alvo: antes ? `OS ${antes.numero} · ${antes.marca} ${antes.modelo}` : id,
      antes: antes ? { status: antes.status, total: totalOS(antes) } : undefined,
      valor: antes ? totalOS(antes) : null,
      motivo,
    });
  };

  const saveProduto = async (p: Produto) => {
    const antes = produtos.find((x) => x.id === p.id);
    // `gravado` e não `p`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.produtos.save(p);
    setProdutos((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });    // preco-cru-proposital: auditoria do preço CADASTRADO, não do cobrado
    if (antes && (antes.preco || 0) !== (p.preco || 0)) {
      await auditar("preco", { alvo: p.nome, antes: antes.preco, depois: p.preco, valor: p.preco }); // preco-cru-proposital
    }
  };
  const removeProduto = async (id: string) => {
    await db.produtos.remove(id);
    setProdutos((prev) => prev.filter((x) => x.id !== id));
  };

  /**
   * Mexe no estoque pelo BANCO, num UPDATE único que trava a linha.
   *
   * `saveProduto` com o saldo já calculado é ler-modificar-gravar no
   * navegador: dois caixas vendendo a mesma peça ao mesmo tempo leem 5 e
   * gravam 4, e uma das baixas some. O CLAUDE.md listava isso como
   * pendente há meses.
   *
   * Aqui quem soma é o banco, sobre o valor corrente — não há janela entre
   * ler e gravar porque não se lê. Ver
   * supabase-migracao-estoque-atomico.sql.
   *
   * Cai de volta no caminho antigo se a função ainda não existir no banco.
   * Sem isso, quem não rodou a migração não fecharia mais nenhuma venda — e
   * uma loja parada é pior que uma baixa perdida de vez em quando.
   */
  const moverEstoque = async (produto: Produto, delta: number) => {
    const atual = Number(produto.quantidade) || 0;
    if (produto.servico || delta === 0) return;
    if (emDemo()) {
      // Loja de exemplo: a conta é na memória, sem banco para somar.
      const novo = await db.produtos.save({ ...produto, quantidade: grama(atual + delta) });
      setProdutos((prev) => prev.map((x) => (x.id === novo.id ? novo : x)));
      return;
    }
    if (!supabase) return;
    const saldo = await moverEstoqueNaNuvem(produto.id, delta);

    if (saldo === undefined) {
      /*
       * semFuncao: a migração do estoque ainda não rodou neste banco.
       *
       * Grava direto, e não pela ação `saveProduto`. Ação chamando ação
       * esconde de quem lê quem é o dono do try/catch — e o
       * `salvar-com-erro.test.ts` reprova isso, com razão. Aqui o erro SOBE
       * para quem chamou, que está no meio de uma venda e já trata.
       */
      const recalculado = await db.produtos.save({
        ...produto,
        quantidade: grama(atual + delta),
      });
      setProdutos((prev) => prev.map((x) => (x.id === recalculado.id ? recalculado : x)));
      return;
    }

    // O saldo NOVO vem do banco: é ele que vale, e não a conta da tela. Sem
    // internet ele ainda não existe, e a tela mostra a conta até sincronizar.
    setProdutos((prev) =>
      prev.map((x) =>
        x.id === produto.id
          ? { ...x, quantidade: saldo ?? grama((Number(x.quantidade) || 0) + delta) }
          : x
      )
    );
  };

  const saveMovimento = async (m: MovimentoCaixa) => {
    const nova = !movimentos.some((x) => x.id === m.id);
    // `gravado` e não `m`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.movimentos.save(m);
    setMovimentos((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
    if (nova && m.tipo === "sangria") {
      await auditar("sangria", { alvo: m.descricao || "Sangria", valor: m.valor });
    }
  };
  const removeMovimento = async (id: string, motivo?: string) => {
    const antes = movimentos.find((x) => x.id === id);
    await db.movimentos.remove(id);
    setMovimentos((prev) => prev.filter((x) => x.id !== id));
    await auditar("estorno", {
      alvo: antes ? `${antes.tipo} · ${antes.descricao}` : id,
      antes: antes ? { valor: antes.valor, forma: antes.formaPagamento, data: antes.data } : undefined,
      valor: antes?.valor ?? null,
      motivo,
    });
  };

  const saveSessao = async (s: SessaoCaixa) => {
    // `gravado` e não `s`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.sessoes.save(s);
    setSessoes((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };

  /**
   * Abre o caixa, conferindo antes se alguém já abriu.
   *
   * A tela sabe do que carregou. Balcão e celular abriam cada um o seu, e o
   * dinheiro do dia ficava repartido em dois caixas que não fechavam. Sem
   * internet vale o que a tela sabe.
   */
  const abrirCaixa = async (valorAbertura: number): Promise<SessaoCaixa> => {
    const conhecidas = await db.sessoes.all().catch(() => sessoes);
    const jaAberta = sessaoAberta(conhecidas);
    if (jaAberta) {
      aviso.info("O caixa já tinha sido aberto em outro aparelho. Usando aquele.");
      setSessoes((prev) => [...prev.filter((x) => x.id !== jaAberta.id), jaAberta]);
      return jaAberta;
    }
    const nova = await db.sessoes.save({ id: uid(), abertoEm: nowISO(), valorAbertura });
    setSessoes((prev) => [...prev, nova]);
    return nova;
  };

  const numerar = async (tabela: "vendas" | "ordens"): Promise<number> =>
    Math.max(
      proximoNumero(tabela === "vendas" ? vendas : ordens),
      (await maiorNumeroNaNuvem(tabela)) + 1
    );

  const saveFiado = async (f: Fiado) => {
    // `gravado` e não `f`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.fiados.save(f);
    setFiados((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };
  const removeFiado = async (id: string) => {
    await db.fiados.remove(id);
    setFiados((prev) => prev.filter((x) => x.id !== id));
  };

  const saveCategoria = async (c: Categoria) => {
    // `gravado` e não `c`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.categorias.save(c);
    setCategorias((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };
  const removeCategoria = async (id: string) => {
    await db.categorias.remove(id);
    // remove também as subclasses da classe apagada
    const filhos = categorias.filter((c) => c.paiId === id).map((c) => c.id);
    for (const fid of filhos) await db.categorias.remove(fid);
    setCategorias((prev) => prev.filter((x) => x.id !== id && x.paiId !== id));
  };

  const saveFornecedor = async (f: Fornecedor) => {
    // `gravado` e não `f`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.fornecedores.save(f);
    setFornecedores((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };
  const removeFornecedor = async (id: string) => {
    await db.fornecedores.remove(id);
    setFornecedores((prev) => prev.filter((x) => x.id !== id));
  };

  const saveCotacao = async (c: Cotacao) => {
    // `gravado` e não `c`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.cotacoes.save(c);
    setCotacoes((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };
  const removeCotacao = async (id: string) => {
    await db.cotacoes.remove(id);
    setCotacoes((prev) => prev.filter((x) => x.id !== id));
  };
  const savePreco = async (p: PrecoFornecedor) => {
    const gravado = await db.precos.save(p);
    setPrecos((prev) => [...prev.filter((x) => x.id !== gravado.id), gravado]);
  };

  const saveConta = async (c: ContaPagar) => {
    // `gravado` e não `c`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.contas.save(c);
    setContas((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };
  const removeConta = async (id: string) => {
    await db.contas.remove(id);
    setContas((prev) => prev.filter((x) => x.id !== id));
  };
  const saveEvento = async (e: Evento) => {
    // `gravado` e não `e`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.eventos.save(e);
    setEventos((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };
  const removeEvento = async (id: string) => {
    await db.eventos.remove(id);
    setEventos((prev) => prev.filter((x) => x.id !== id));
  };
  /**
   * Põe a nota na FILA. Não emite.
   *
   * A venda nunca espera a nota: quem manda é o robô da Vercel, depois. A
   * tela só grava o pedido pronto e deixa pendente — SEFAZ fora do ar não
   * pode travar o caixa numa sexta cheia.
   */
  const saveNota = async (x: Nota) => {
    const gravado = await db.notas.save(x);
    setNotas((prev) => {
      const i = prev.findIndex((y) => y.id === gravado.id);
      if (i >= 0) {
        const n2 = [...prev];
        n2[i] = gravado;
        return n2;
      }
      return [...prev, gravado];
    });
  };

  const saveComanda = async (c: Comanda) => {
    const gravado = await db.comandas.save(c);
    setComandas((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };
  const removeComanda = async (id: string) => {
    await db.comandas.remove(id);
    setComandas((prev) => prev.filter((x) => x.id !== id));
  };

  const saveTarefa = async (t: TarefaDiaria) => {
    // `gravado` e não `t`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.tarefas.save(t);
    setTarefas((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };
  const removeTarefa = async (id: string) => {
    await db.tarefas.remove(id);
    setTarefas((prev) => prev.filter((x) => x.id !== id));
  };
  const trocarRamoAparelho = (r: Ramo | null) => {
    definirRamoAparelho(r);
    setRamoAparelho(r);
  };

  const saveVenda = async (v: Venda): Promise<Venda> => {
    const antes = vendas.find((x) => x.id === v.id);
    // `gravado` e não `v`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.vendas.save(v);
    setVendas((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
    const alvo = `Venda ${gravado.numero}`;
    if (!antes && v.desconto > 0) {
      const bruto = v.itens.reduce((t, it) => t + (it.precoUnit || 0) * (it.quantidade || 0), 0);
      const pct = descontoAcima(bruto, v.desconto, config.descontoAuditado);
      if (pct !== null) await auditar("desconto", { alvo, depois: `${v.desconto} (${pct}%)`, valor: v.desconto });
    }
    for (const d of (v.devolucoes || []).slice((antes?.devolucoes || []).length)) {
      await auditar("venda_cancelada", { alvo, depois: d, valor: d.valor, motivo: d.motivo });
    }
    return gravado;
  };
  const saveMeta = async (m: Meta) => {
    // `gravado` e não `m`: o banco preenche colunas que a tela não tem
    // como saber (o segredo do rastreio é uma), e guardar o objeto que
    // subiu deixaria a tela sem elas até o próximo F5.
    const gravado = await db.metas.save(m);
    setMetas((prev) => {
      const i = prev.findIndex((x) => x.id === gravado.id);
      if (i >= 0) {
        const n = [...prev];
        n[i] = gravado;
        return n;
      }
      return [...prev, gravado];
    });
  };
  const removeMeta = async (id: string) => {
    await db.metas.remove(id);
    setMetas((prev) => prev.filter((x) => x.id !== id));
  };

  /**
   * Grava a configuração no aparelho E na nuvem.
   *
   * Duas coisas estavam erradas aqui, e as duas são as que este repositório
   * mais briga para não repetir:
   *
   * 1. A lista do que subia era escrita à mão, e toda configuração criada
   *    depois dela ficou de fora — logo, papel da impressora, limite da
   *    gaveta, chat do Telegram. Salvava no aparelho, dizia "salvo", e na
   *    máquina seguinte estava em branco. Agora sobe tudo menos a aparência
   *    e as credenciais (ver lib/config.ts).
   * 2. O erro caía num `.catch(() => {})`. Assinatura vencida ou coluna
   *    faltando deixavam o dono trocar o nome da loja, ver "salvo", e nada
   *    ir para a nuvem.
   */
  const saveConfig = async (c: Config): Promise<boolean> => {
    // A loja de exemplo não escreve no aparelho: o que está guardado aqui é
    // da loja real, e o nome "exemplo" apareceria na tela de entrada dela.
    if (!emDemo()) localStorage.setItem("sistema-ti:config", JSON.stringify(c));
    setConfig(c);
    if (!configCarregada) {
      // Não é só deixar de subir: é AVISAR. Gravar em silêncio só no
      // aparelho faria a pessoa achar que salvou.
      aviso.erro(
        "As configurações da loja ainda não terminaram de carregar da nuvem.\n\n" +
          "Foram salvas neste aparelho, mas NÃO subiram — subir agora apagaria " +
          "o que está gravado. Atualize a página e salve de novo."
      );
      return false;
    }
    /*
     * Pular a gravação quando só a aparência mudou existe para a paleta de
     * cores não virar uma escrita por clique na pré-visualização ao vivo.
     *
     * Mas a comparação tem que ser contra o que ESTE APARELHO já mandou para
     * a nuvem, não contra o que ele tem na tela. Comparando com a tela, o
     * conserto ficava impossível: o computador tinha logo, limite da gaveta e
     * chat do Telegram guardados só nele, a nuvem não tinha nenhum dos três,
     * e clicar em Salvar "sem mudar nada" era descartado — justamente o
     * clique que ia consertar. O celular continuava abrindo sem eles.
     *
     * Nulo = nada foi enviado nesta sessão ainda, então manda.
     */
    const carga = paraNuvem(c);
    // Nada a enviar é sucesso: a nuvem já está com este conteúdo.
    if (ultimoEnviado.current && !precisaGravarNaNuvem(ultimoEnviado.current, c)) return true;
    try {
      // A configuração não tem coluna com valor gerado pelo banco, e quem
      // manda nela é o aparelho: foi justamente sobrescrever a tela com o
      // que voltou da nuvem que apagou a loja inteira uma vez.
      await db.config.save(carga); // retorno-do-banco-nao-importa
      ultimoEnviado.current = c;
      return true;
    } catch (e) {
      aviso.erro(
        "As configurações foram salvas neste aparelho, mas NÃO subiram para a " +
          "nuvem:\n\n" +
          (e instanceof Error ? e.message : String(e)) +
          "\n\nEm outro aparelho elas ainda estão como antes."
      );
      return false;
    }
  };

  const value: AppState = {
    loading,
    configCarregada,
    online: db.online,
    pendentes,
    sincronizar,
    clientes,
    ordens,
    produtos,
    movimentos,
    sessoes,
    fiados,
    categorias,
    fornecedores,
    cotacoes,
    precos,
    contas,
    metas,
    eventos,
    tarefas,
    comandas,
    notas,
    vendas,
    config,
    erroCarga,
    fontesComFalha,
    // A prévia do aparelho só vale para quem administra o sistema. Para a
    // loja, o que manda é o que ela contratou — senão bastaria escolher
    // outro tipo na tela de entrada para usar o que não pagou.
    ramo: souSuperAdmin ? (ramoAparelho ?? ramoDe(ramoLoja)) : ramoDe(ramoLoja),
    ramoAparelho: souSuperAdmin ? ramoAparelho : null,
    ramoContratado: ramoDe(ramoLoja),
    trocarRamoAparelho,
    reload,
    saveCliente,
    removeCliente,
    saveOrdem,
    removeOrdem,
    saveProduto,
    moverEstoque,
    removeProduto,
    saveMovimento,
    removeMovimento,
    auditar,
    saveSessao,
    abrirCaixa,
    numerar,
    saveFiado,
    removeFiado,
    saveCategoria,
    removeCategoria,
    saveFornecedor,
    removeFornecedor,
    saveConta,
    removeConta,
    saveEvento,
    removeEvento,
    saveComanda,
    saveNota,
    removeComanda,
    saveTarefa,
    removeTarefa,
    saveVenda,
    saveMeta,
    removeMeta,
    saveCotacao,
    removeCotacao,
    savePreco,
    saveConfig,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};
