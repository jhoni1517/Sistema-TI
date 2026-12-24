import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { MODELOS, escalaDaMarca, modeloValido } from "./modelos";
import { SO_NO_APARELHO } from "./config";
import { mostrado } from "./mostrador";
import { resumoCaixa } from "./caixa";
import type { MovimentoCaixa } from "./types";

/*
 * Modelo na lista sem CSS é botão que não faz nada; fora do script do
 * index.html, a tela pisca no visual antigo a cada abertura.
 */
const ler = (c: string) => readFileSync(new URL(c, import.meta.url), "utf8");
const css = ler("../modelos.css");
const html = ler("../../index.html");
const mostradorTsx = ler("../components/Mostrador.tsx");

describe("modelos de tela", () => {
  for (const m of MODELOS.filter((x) => x.k !== "balcao")) {
    it(`${m.k} existe no CSS, na abertura e no mostrador`, () => {
      expect(css).toContain(`:root[data-modelo="${m.k}"]`);
      expect(html).toMatch(new RegExp(`[(|]${m.k}[|)]`));
      expect(mostradorTsx).toMatch(new RegExp(`\\b${m.k}: [A-Z]`));
      expect(m.fontes).not.toBe("");
    });
  }

  it("modelo desconhecido ou ausente vale o Balcão", () => {
    expect(modeloValido("xyz")).toBe("balcao");
    expect(modeloValido(undefined)).toBe("balcao");
    expect(modeloValido("talao")).toBe("talao");
  });

  it("é aparência do aparelho, não sobe para a nuvem", () => {
    expect(SO_NO_APARELHO).toContain("modelo");
  });

  it("a escala da marca vai do claro ao escuro passando pela cor", () => {
    const e = escalaDaMarca("#1c2387");
    expect(e["600"]).toBe("28 35 135");
    expect(e["50"]).toBe("237 237 245");
    expect(e["900"]).toBe("13 17 65");
  });
});

const mov = (p: Partial<MovimentoCaixa>): MovimentoCaixa =>
  ({ id: "1", tipo: "entrada", categoria: "Venda", descricao: "", valor: 0, formaPagamento: "dinheiro", data: "2026-12-24T14:30:00", ...p }) as MovimentoCaixa;

describe("mostrador", () => {
  const movs = [
    mov({ valor: 10.1 }),
    mov({ valor: 20.2, formaPagamento: "debito" }),
    mov({ valor: 30, formaPagamento: "vale_refeicao" }),
    mov({ valor: 40, formaPagamento: "pix" }),
    mov({ valor: 99, tipo: "saida" }),
  ];

  it("diz o mesmo total do fechamento, e as formas somam o total", () => {
    const d = mostrado(movs);
    expect(d.total).toBe(100.3);
    expect(d.total).toBeCloseTo(resumoCaixa(null, movs).entradas);
    expect(d.formas.map((f) => f.valor)).toEqual([10.1, 50.2, 40]);
  });

  it("forma que não é dinheiro, cartão nem Pix aparece em Outros", () => {
    const d = mostrado([mov({ valor: 15, formaPagamento: "boleto" as never })]);
    expect(d.formas[3]).toEqual({ nome: "Outros", valor: 15 });
  });

  it("lançamento só com data não vira movimento de meia-noite", () => {
    const d = mostrado([mov({ valor: 50, data: "2026-12-24" }), mov({ valor: 7 })]);
    expect(d.porHora[0]).toBe(0);
    expect(d.porHora[14]).toBe(7);
    expect(d.total).toBe(57);
  });
});
