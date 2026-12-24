import { describe, expect, it } from "vitest";
import { fraseDaGaveta, linhasDoResumo, resumoDoDia, textoDoResumo } from "./resumo-dia";
import type { Fiado, MovimentoCaixa, OrdemServico, SessaoCaixa, Venda } from "./types";

const sessao = { id: "s1", abertoEm: "2026-12-24T11:00:00.000Z", fechadoEm: "2026-12-25T01:30:00.000Z", valorAbertura: 100 } as SessaoCaixa;
const mov = (x: Partial<MovimentoCaixa>) =>
  ({ id: Math.random().toString(), tipo: "entrada", categoria: "Venda", descricao: "x", valor: 0, formaPagamento: "dinheiro", data: "2026-12-24T12:00:00.000Z", sessaoId: "s1", ...x }) as MovimentoCaixa;
const dados = {
  movimentos: [
    mov({ valor: 200, custoRelacionado: 80 }),
    mov({ valor: 50, formaPagamento: "pix" }),
    mov({ tipo: "saida", categoria: "Energia", valor: 30 }),
    mov({ tipo: "saida", categoria: "Compra de peça", valor: 40, compraEstoque: true }),
    mov({ valor: 999, sessaoId: "ontem" }),
  ],
  vendas: [
    { id: "v1", sessaoId: "s1", itens: [{ produtoId: "p1", descricao: "Cabo", quantidade: 3 }, { descricao: "Taxa", quantidade: 9 }], devolucoes: [{ itens: { 0: 1 } }] },
    { id: "v2", sessaoId: "s1", itens: [{ produtoId: "p2", descricao: "Capa", quantidade: 5 }] },
    { id: "v3", sessaoId: "ontem", itens: [{ produtoId: "p1", descricao: "Cabo", quantidade: 50 }] },
  ] as unknown as Venda[],
  ordens: [
    { id: "o1", status: "aberta", criadoEm: "2026-12-24T15:00:00.000Z" },
    // Entregue às 22h de Brasília: já é dia 25 em UTC, e é do caixa de hoje.
    { id: "o2", status: "entregue", criadoEm: "2026-12-20T15:00:00.000Z", entregueEm: "2026-12-25T01:00:00.000Z" },
    { id: "o3", status: "entregue", criadoEm: "2026-12-20T15:00:00.000Z", entregueEm: "2026-12-23T01:00:00.000Z" },
  ] as unknown as OrdemServico[],
  fiados: [
    { id: "f1", valor: 70, criadoEm: "2026-12-24T18:00:00.000Z" },
    { id: "f2", valor: 500, criadoEm: "2026-12-01T18:00:00.000Z" },
  ] as unknown as Fiado[],
};

describe("resumo do dia", () => {
  const r = resumoDoDia(sessao, dados);
  it("só conta o que é desta sessão", () => {
    expect(r).toMatchObject({ entrou: 250, saiu: 70, vendas: 2, osAbertas: 1, osEntregues: 1, fiado: 70 });
  });
  it("compra de mercadoria não vira prejuízo do dia", () => {
    expect(r.sobrou).toBe(250 - 80 - 30);
  });
  it("mais vendidos descontam o que voltou e ignoram taxa", () => {
    expect(r.maisVendidos).toEqual([{ nome: "Capa", quantidade: 5 }, { nome: "Cabo", quantidade: 2 }]);
  });
  it("dia parado não inventa linha", () => {
    expect(linhasDoResumo(resumoDoDia(sessao, { movimentos: [], vendas: [], ordens: [], fiados: [] }))).toEqual([]);
  });
});

describe("a gaveta em uma frase", () => {
  const com = (valorContado?: number) => fraseDaGaveta({ ...sessao, valorContado }, dados.movimentos);
  it("não contada, certa, sobrando e faltando", () => {
    // 100 de troco + 200 em dinheiro - 70 de saída
    expect(com()).toMatch(/não foi contada/);
    expect(com(230)).toBe("A gaveta bateu");
    expect(com(240)).toMatch(/^Sobrou R\$\s10,00/);
    expect(com(200)).toMatch(/^Faltou R\$\s30,00/);
  });
});

describe("o recado para o dono", () => {
  it("no fechamento cego não mostra a margem da loja", () => {
    const r = resumoDoDia(sessao, dados);
    expect(textoDoResumo("Loja", sessao, r, "A gaveta bateu")).toMatch(/Lucro do dia/);
    expect(textoDoResumo("Loja", { ...sessao, cego: true }, r, "A gaveta bateu")).not.toMatch(/Lucro/);
  });
});
