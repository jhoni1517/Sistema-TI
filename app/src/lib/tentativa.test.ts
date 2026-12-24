import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { idDaDevolucao, idDoMovimentoDaVenda, idDoPagamento, sobrasDaTentativa } from "./tentativa";
import { avisoDeEstoqueParado, moverTodos } from "./estoque";
import { custoDoFiado } from "./fiado";
import { paraDinheiro, paraNumero } from "./format";
import { precisaDeCaixaAberto, sessaoDoLancamento } from "./caixa";
import { faltaNaOS, lancamentoParaOCusto } from "./os-pagamento";
import { lucroLiquido } from "./calc";
import { custoRateado } from "./entrada";
import { conferirTudo } from "./integridade";
import type { MovimentoCaixa, OrdemServico, Produto, SessaoCaixa } from "./types";

/** Os erros de dinheiro da revisão de dezembro de 2026, um por um. */

const RAIZ = new URL("..", import.meta.url).pathname;
const mov = (m: Partial<MovimentoCaixa>): MovimentoCaixa =>
  ({ id: "m", tipo: "entrada", categoria: "OS", descricao: "", valor: 0, formaPagamento: "dinheiro", data: "2026-08-01T15:00:00.000Z", ...m }) as MovimentoCaixa;
const os = {
  id: "os1", numero: 33, clienteId: "c1", status: "entregue", maoDeObra: 300, desconto: 0, historico: [],
  pecas: [{ id: "p", descricao: "Tela", quantidade: 1, precoUnit: 500, custoUnit: 500 }],
} as unknown as OrdemServico;

describe("tentar de novo não lança duas vezes", () => {
  it("a mesma parcela cai no mesmo id até a baixa entrar", () => {
    expect(idDoPagamento("f1", 0, 50)).toBe(idDoPagamento("f1", 0, 50));
    expect(idDoPagamento("f1", 0, 50)).not.toBe(idDoPagamento("f1", 1, 50));
    expect(idDoPagamento("f1", 0, 50)).not.toBe(idDoPagamento("f1", 0, 60));
  });

  it("dois aparelhos com a lista atrasada não gravam um por cima do outro", () => {
    const guarda = (globalThis as { localStorage?: unknown }).localStorage;
    const em = (aparelho: string) => {
      (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => aparelho, setItem: () => undefined };
      return [idDoPagamento("f1", 0, 50), idDaDevolucao("v1", 0, 0)];
    };
    const [a, b] = [em("balcao"), em("celular")];
    (globalThis as { localStorage?: unknown }).localStorage = guarda;
    expect(a[0]).not.toBe(b[0]);
    expect(a[1]).not.toBe(b[1]);
  });

  it("acha o pedaço que sobrou quando a venda deixa de ser dividida", () => {
    const movs = [0, 1].map((i) => mov({ id: idDoMovimentoDaVenda("v1", i) }));
    expect(sobrasDaTentativa([...movs, mov({ id: "outro" })], "v1", 1).map((m) => m.id)).toEqual(["v1-mov-1"]);
    expect(sobrasDaTentativa(movs, "v1", 2)).toEqual([]);
  });

  it("um produto recusado não impede os outros, e o aviso diz qual", async () => {
    const p = (nome: string) => ({ id: nome, nome }) as Produto;
    const foram: string[] = [];
    const falhas = await moverTodos(async (x) => {
      if (x.nome === "Fonte") throw new Error("recusado");
      foram.push(x.nome);
    }, [{ produto: p("Fonte"), delta: -2 }, { produto: p("Cabo"), delta: -1 }]);
    expect(foram).toEqual(["Cabo"]);
    expect(avisoDeEstoqueParado(falhas)).toMatch(/Fonte: tirar 2/);
    expect(avisoDeEstoqueParado([])).toBe("");
  });
});

describe("fiado de OS", () => {
  it("sinal de 300 num conserto de 800 deixa 500 no fiado", () => {
    expect(faltaNaOS(800, [mov({ osId: "os1", valor: 300 })], "os1")).toBe(500);
  });

  it("o custo da peça entra no primeiro recebimento, uma vez só", () => {
    const f = { osId: "os1" };
    const primeiro = mov({ id: "a", osId: "os1", valor: 400, categoria: "Fiado", custoRelacionado: custoDoFiado(f, [os], []) });
    expect(primeiro.custoRelacionado).toBe(500);
    const segundo = mov({ id: "b", osId: "os1", valor: 400, categoria: "Fiado", custoRelacionado: custoDoFiado(f, [os], [primeiro]) });
    expect(lucroLiquido([primeiro, segundo])).toBe(300);
  });

  it("receber de novo depois de um erro não zera o custo já lançado", () => {
    const meu = mov({ id: "pg", osId: "os1", valor: 800, categoria: "Fiado", custoRelacionado: 500 });
    expect(custoDoFiado({ osId: "os1" }, [os], [meu], "pg")).toBe(500);
    expect(custoDoFiado({ osId: "os1" }, [os], [meu], "outro")).toBe(0);
  });

  it("com sinal, o custo vai no sinal e o fiado não repete", () => {
    const sinal = mov({ id: "s", osId: "os1", valor: 300 });
    expect(lancamentoParaOCusto([sinal], "os1")?.id).toBe("s");
    expect(custoDoFiado({ osId: "os1" }, [os], [{ ...sinal, custoRelacionado: 500 }])).toBe(0);
  });

  it("fiado sem OS não inventa custo", () => {
    expect(custoDoFiado({}, [os], [])).toBe(0);
  });

  it("OS fiada e paga não é acusada de cobrança em dobro", () => {
    const achados = conferirTudo({
      vendas: [], ordens: [os], produtos: [], clientes: [], sessoes: [],
      movimentos: [mov({ id: "a", osId: "os1", valor: 800, categoria: "Fiado", custoRelacionado: 500 })],
      fiados: [{ id: "f", clienteId: "c1", descricao: "", osId: "os1", valor: 800, quitado: true, criadoEm: "2026-08-01", pagamentos: [{ data: "2026-08-01", valor: 800, formaPagamento: "pix" }] }],
    } as never);
    expect(achados.filter((a) => a.valor && a.ref?.tela === "/ordens")).toEqual([]);
  });
});

describe("dinheiro digitado", () => {
  it.each([["1.234", 1234], ["1.234,50", 1234.5], ["12.345.678", 12345678], ["1234,5", 1234.5], ["12.50", 12.5], ["R$ 1.234,00", 1234], ["0", 0]])(
    "%s vira %d", (texto, valor) => expect(paraDinheiro(texto)).toBe(valor)
  );
  it("vazio continua vazio, e peso com ponto continua peso", () => {
    expect(paraDinheiro("")).toBeUndefined();
    expect(paraDinheiro("abc")).toBeUndefined();
    expect(paraNumero("1.234")).toBe(1.234);
  });
});

describe("nota com o mesmo produto em duas linhas", () => {
  it("o custo é o das duas juntas", () => {
    const linha = (quantidade: number, custoUnit: number) => ({ produtoId: "x", descricao: "", quantidade, custoUnit });
    expect(custoRateado({ itens: [linha(1, 10), linha(3, 20)] } as never)).toEqual({ x: 17.5 });
  });
});

describe("em qual caixa entra", () => {
  const aberta = { id: "s1", abertoEm: "2026-08-10T12:00:00.000Z", valorAbertura: 0 } as SessaoCaixa;
  it("lançamento de dia passado não mexe na gaveta de hoje", () => {
    expect(sessaoDoLancamento("2026-08-04", aberta)).toBeUndefined();
    expect(sessaoDoLancamento("2026-08-10", aberta)).toBe("s1");
    expect(sessaoDoLancamento("2026-08-11", aberta)).toBe("s1");
    expect(sessaoDoLancamento("2026-08-10", null)).toBeUndefined();
  });
  it("entrada sempre pede caixa; saída, só em papel", () => {
    expect(precisaDeCaixaAberto("entrada", "pix")).toBe(true);
    expect(precisaDeCaixaAberto("sangria")).toBe(true);
    expect(precisaDeCaixaAberto("saida", "dinheiro")).toBe(true);
    expect(precisaDeCaixaAberto("saida", "pix")).toBe(false);
  });
});

/** Regra escrita não segura nada: estas leem o código do disco. */
describe("as telas", () => {
  const telas = ["pages", "components"].flatMap((d) =>
    readdirSync(join(RAIZ, d)).filter((n) => n.endsWith(".tsx")).map((n) => ({ n, s: readFileSync(join(RAIZ, d, n), "utf8") }))
  );
  // A perda de inventário não passa pela gaveta: é prejuízo, sem dinheiro.
  const SEM_CAIXA = ["Inventario.tsx", "AcertoRapido.tsx"];

  it("quem grava dinheiro pergunta antes em qual caixa entra", () => {
    const comDinheiro = telas.filter((t) => t.s.includes("saveMovimento("));
    expect(comDinheiro.length).toBeGreaterThan(8);
    expect(comDinheiro.filter((t) => !t.s.includes("caixaPara(") && !SEM_CAIXA.includes(t.n)).map((t) => t.n)).toEqual([]);
  });

  it("quem fecha comanda ou entrega OS grava isso antes de baixar o estoque", () => {
    // Ao contrário, a gravação recusada deixa a tela aberta e repetir baixa de novo.
    for (const [n, grava] of [["Mesas.tsx", 'status: "fechada"'], ["Delivery.tsx", 'status: "fechada"'], ["OrdensServico.tsx", 'status: "entregue",\n      entregueEm']]) {
      const s = telas.find((t) => t.n === n)!.s;
      expect(s.indexOf(grava), n).toBeGreaterThan(-1);
      expect(s.indexOf(grava), n).toBeLessThan(s.indexOf("await moverTodos(moverEstoque"));
    }
  });

  it("venda, entrega e devolução somam no banco, sem regravar o produto", () => {
    const ruins = telas.filter((t) => /saveProduto\(\{\s*\.\.\.(produto|prod),\s*quantidade/.test(t.s)).map((t) => t.n);
    expect(ruins).toEqual([]);
  });
});
