import { describe, it, expect } from "vitest";
import { historicoDoProduto, perdaDoAcerto, produtoDoCodigo, situacaoDoProduto } from "./prateleira";
import type { MovimentoCaixa, OrdemServico, Produto, RegistroAuditoria, Venda } from "./types";

const prod = (p: Partial<Produto> = {}): Produto => ({
  id: "p1", nome: "Cabo USB-C", quantidade: 5, estoqueMinimo: 2, custo: 10, preco: 29, criadoEm: "2026-01-01T12:00:00Z", ...p,
});

describe("situação na prateleira", () => {
  it("separa o que acabou, o que acaba e o que não vende", () => {
    expect(situacaoDoProduto(prod({ quantidade: 0 }))).toBe("acabou");
    expect(situacaoDoProduto(prod({ quantidade: -2 }))).toBe("acabou");
    expect(situacaoDoProduto(prod({ quantidade: 2 }))).toBe("acabando");
    expect(situacaoDoProduto(prod({ quantidade: 5 }), { diasAteAcabar: 3 })).toBe("acabando");
    expect(situacaoDoProduto(prod({ quantidade: 5 }), { diasAteAcabar: Infinity })).toBe("ok");
    expect(situacaoDoProduto(prod({ quantidade: 5 }))).toBe("ok");
  });

  it("encalhe com saldo baixo não vira pedido de compra", () => {
    expect(situacaoDoProduto(prod({ quantidade: 1 }), { parado: true })).toBe("parado");
    expect(situacaoDoProduto(prod({ quantidade: 0 }), { parado: true })).toBe("acabou");
  });

  it("serviço nunca acaba", () => {
    expect(situacaoDoProduto(prod({ servico: true, quantidade: 0 }))).toBe("ok");
  });
});

describe("código lido", () => {
  const lista = [prod({ codigoBarras: "7891234567895" }), prod({ id: "p2", sku: "CB-01" }), prod({ id: "p3", sku: "X" }), prod({ id: "p4", sku: "x" })];
  it("acha pelo código de barras e pelo SKU inteiros", () => {
    expect(produtoDoCodigo("7891234567895", lista)?.id).toBe("p1");
    expect(produtoDoCodigo("cb-01", lista)?.id).toBe("p2");
  });
  it("pedaço, vazio e código repetido não abrem produto nenhum", () => {
    expect(produtoDoCodigo("789", lista)).toBeUndefined();
    expect(produtoDoCodigo("  ", lista)).toBeUndefined();
    expect(produtoDoCodigo("x", lista)).toBeUndefined();
  });
});

describe("perda do acerto", () => {
  it("o que falta entra a preço de custo", () => {
    expect(perdaDoAcerto(prod(), 3, "Quebrou ou estragou")).toBe(20);
    expect(perdaDoAcerto(prod(), 3, "Contei a prateleira")).toBe(20);
  });
  it("sobra, cadastro errado e serviço não são perda", () => {
    expect(perdaDoAcerto(prod(), 8, "Contei a prateleira")).toBe(0);
    expect(perdaDoAcerto(prod(), 3, "Estava cadastrado errado")).toBe(0);
    expect(perdaDoAcerto(prod({ servico: true }), 0, "Contei a prateleira")).toBe(0);
  });
  it("saldo negativo não vira prejuízo", () => {
    expect(perdaDoAcerto(prod({ quantidade: -3 }), 0, "Contei a prateleira")).toBe(0);
  });
});

describe("histórico do produto", () => {
  const venda = {
    id: "v1", numero: 7, desconto: 0, formaPagamento: "pix", criadoEm: "2026-03-10T15:00:00Z",
    itens: [
      { produtoId: "p1", descricao: "Cabo USB-C", quantidade: 2, precoUnit: 29 },
      { produtoId: "zz", descricao: "Cabo USB-C", quantidade: 9, precoUnit: 29 },
      { descricao: "cabo usb-c", quantidade: 1, precoUnit: 29 },
    ],
    devolucoes: [{ id: "d1", data: "2026-03-12T15:00:00Z", itens: { 0: 1 }, valor: 29 }],
  } as unknown as Venda;
  const os = (status: string) =>
    ({ id: "o1", numero: 33, status, entregueEm: "2026-03-11T15:00:00Z", criadoEm: "2026-03-01T15:00:00Z",
      pecas: [{ id: "a", produtoId: "p1", descricao: "Cabo", quantidade: 1, precoUnit: 29, custoUnit: 10 }] }) as unknown as OrdemServico;
  const entrada = { id: "m1", data: "2026-03-01T15:00:00Z", fornecedor: "Distribuidora", numeroNota: "55",
    itensEntrada: [{ produtoId: "p1", quantidade: 10, custoUnit: 10 }] } as unknown as MovimentoCaixa;
  const acerto = { id: "r1", acao: "estoque", alvo: "Cabo USB-C", antes: "7", depois: "5", motivo: "Quebrou ou estragou", criadoEm: "2026-03-13T15:00:00Z" } as unknown as RegistroAuditoria;

  it("junta entrada, venda, OS, devolução e acerto, do mais novo ao mais antigo", () => {
    const h = historicoDoProduto(prod(), { vendas: [venda], ordens: [os("entregue")], movimentos: [entrada], auditoria: [acerto] });
    expect(h.map((x) => [x.texto, x.quantidade])).toEqual([
      ["Acerto: Quebrou ou estragou", -2],
      ["Devolução da venda 7", 1],
      ["OS00033", -1],
      ["Venda 7", -3],
      ["Entrada de Distribuidora, nota 55", 10],
    ]);
  });

  it("OS na bancada ainda não tirou peça da prateleira", () => {
    expect(historicoDoProduto(prod(), { vendas: [], ordens: [os("em_reparo")], movimentos: [] })).toEqual([]);
  });
});
