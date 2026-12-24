import { describe, expect, it } from "vitest";
import { entregasProvaveis, maisVendidos, somarGaveta } from "./balcao";
import { lerVenda } from "./frase";
import { mensagemDaVenda } from "./mensagens";
import type { Config, ItemVenda, Produto, Venda } from "./types";

const prod = (id: string, nome = id): Produto => ({ id, nome, preco: 10, custo: 5, quantidade: 9 }) as Produto;
const item = (produtoId: string, quantidade = 1): ItemVenda => ({ produtoId, descricao: produtoId, quantidade, precoUnit: 10, custoUnit: 5 });
const venda = (dia: string, ...itens: ItemVenda[]): Venda =>
  ({ id: dia + itens.length, numero: 1, itens, desconto: 0, formaPagamento: "pix", criadoEm: `${dia}T15:00:00.000Z` }) as Venda;

describe("mais vendidos", () => {
  const produtos = [prod("cabo"), prod("capa"), prod("parafuso"), prod("nunca")];
  it("conta vendas, e não unidades", () => {
    const v = [venda("2026-12-20", item("cabo")), venda("2026-12-21", item("cabo"), item("capa")), venda("2026-12-22", item("parafuso", 40))];
    expect(maisVendidos(v, produtos, "2026-12-24").map((p) => p.id)).toEqual(["cabo", "capa", "parafuso"]);
  });
  it("o mesmo produto em duas linhas da venda conta uma vez", () => {
    const v = [venda("2026-12-20", item("capa"), item("capa")), venda("2026-12-21", item("cabo")), venda("2026-12-22", item("cabo"))];
    expect(maisVendidos(v, produtos, "2026-12-24")[0].id).toBe("cabo");
  });
  it("venda antiga e produto apagado ficam de fora", () => {
    const v = [venda("2026-01-02", item("capa")), venda("2026-12-22", item("apagado"))];
    expect(maisVendidos(v, produtos, "2026-12-24")).toEqual([]);
  });
});

describe("dinheiro na mão", () => {
  it("sugere as notas que o cliente costuma entregar", () => {
    expect(entregasProvaveis(29)).toEqual([30, 40, 50, 100]);
    expect(entregasProvaveis(37.9)).toEqual([40, 50, 100, 200]);
  });
  it("não repete o valor exato e não inventa para venda zerada", () => {
    expect(entregasProvaveis(50)).toEqual([60, 100, 200]);
    expect(entregasProvaveis(0)).toEqual([]);
  });
  it("soma a gaveta por nota, sem erro de centavo", () => {
    expect(somarGaveta({ 100: 2, 20: 3, 2: 5 }, 7.35)).toBe(277.35);
    expect(somarGaveta({ 50: -1, 10: 1 }, -3)).toBe(10);
    expect(somarGaveta({})).toBe(0);
  });
});

describe("frase com pagamento", () => {
  const produtos = [prod("1", "Cabo USB"), prod("2", "Capa A13")];
  it("lê a forma no fim", () => {
    const r = lerVenda("2 cabo 1 capa pix", produtos);
    expect(r.itens.map((x) => [x.produto.id, x.quantidade])).toEqual([["1", 2], ["2", 1]]);
    expect(r.forma).toBe("pix");
    expect(lerVenda("1 capa no débito", produtos).forma).toBe("debito");
  });
  it("lê quanto o cliente entregou", () => {
    expect(lerVenda("2 cabo dinheiro 50", produtos)).toMatchObject({ forma: "dinheiro", recebido: 50 });
    expect(lerVenda("2 cabo dinheiro", produtos).recebido).toBeUndefined();
  });
  it("produto com o nome da forma continua sendo o produto", () => {
    const r = lerVenda("1 placa pix", [...produtos, prod("3", "Placa Pix de mesa")]);
    expect(r.itens[0].produto.id).toBe("3");
    expect(r.forma).toBeUndefined();
  });
  it("cartão sem dizer qual não vira venda", () => {
    expect(lerVenda("2 cabo cartao", produtos).itens).toEqual([]);
  });
});

describe("comprovante por mensagem", () => {
  it("tem itens, total, forma e diz que não é nota", () => {
    const t = mensagemDaVenda({ ...venda("2026-12-20", item("Cabo", 2)), desconto: 5 }, { nomeLoja: "Loja" } as Config, { nome: "Ana Souza" });
    expect(t).toContain("2 x Cabo");
    expect(t).toMatch(/Total: \*R\$\s15,00\*/);
    expect(t).toContain("Pagamento: Pix");
    expect(t).toContain("Olá, Ana!");
    expect(t).toContain("não é nota fiscal");
  });
});
