import { describe, expect, it } from "vitest";
import { lerFrase } from "./frase";
import type { Produto } from "./types";

const p = (id: string, nome: string): Produto => ({
  id,
  nome,
  quantidade: 5,
  estoqueMinimo: 1,
  custo: 1,
  preco: 2,
  criadoEm: "2026-01-01T00:00:00.000Z",
});
const loja = [
  p("cabo", "Cabo USB-C"),
  p("capa", "Capa silicone"),
  p("pel13", "Película Galaxy A13"),
  p("pel54", "Película Moto G54"),
  p("bat", "Bateria iPhone 11"),
  p("mem8", "Memória 8GB"),
  p("mem80", "Memória 80GB"),
];
const lido = (t: string, l = loja) => lerFrase(t, l).itens.map((i) => `${i.quantidade} ${i.produto.id}`);

describe("lerFrase", () => {
  it("lê vários produtos, sem acento e no plural", () => {
    expect(lido("2 cabo 1 capa")).toEqual(["2 cabo", "1 capa"]);
    expect(lido("2 Cabos, 3 CAPAS")).toEqual(["2 cabo", "3 capa"]);
    expect(lido("1 pelicula a13")).toEqual(["1 pel13"]);
  });

  it("número do nome não vira quantidade", () => {
    expect(lido("1 bateria iphone 11 2 cabo")).toEqual(["1 bat", "2 cabo"]);
    expect(lido("1 bateria 11")).toEqual(["1 bat"]);
  });

  it("8 não é 80", () => {
    expect(lido("2 memoria 8")).toEqual(["2 mem8"]);
    expect(lido("2 memoria 80")).toEqual(["2 mem80"]);
  });

  it("nome que serve para dois produtos não escolhe nenhum, e diz qual foi", () => {
    expect(lerFrase("1 cabo 1 pelicula", loja)).toEqual({ itens: [], duvida: "pelicula" });
  });

  it("nome escrito inteiro ganha do parecido", () => {
    const l = [p("a", "Cabo USB"), p("b", "Cabo USB C")];
    expect(lido("1 cabo usb", l)).toEqual(["1 a"]);
    expect(lido("1 cabo usb c", l)).toEqual(["1 b"]);
  });

  it("frase com duas leituras possíveis não vira venda", () => {
    // "1 bateria iphone" + "11 capa", ou um produto só com o 11 no nome?
    const l = [p("bat", "Bateria iPhone 11 com capa"), p("capa", "Capa lisa")];
    const r = lerFrase("1 bateria iphone 11 capa", l);
    expect(r.itens).toEqual([]);
    expect(r.duvida).not.toBe("");
  });

  it("um pedaço que não existe derruba a frase inteira, sem vender o resto calado", () => {
    expect(lerFrase("2 cabo 1 geladeira", loja)).toEqual({ itens: [], duvida: "", falta: "geladeira" });
    // Nada achado: não há "resto" para separar, e o aviso comum já serve.
    expect(lerFrase("2 fogao 1 geladeira", loja).falta).toBeUndefined();
  });

  it("código de barras e busca comum passam direto", () => {
    for (const t of ["", "cabo", "7891234567890", "11", "2 8", "0 cabo", "100 cabo"]) {
      expect(lerFrase(t, loja), t).toEqual({ itens: [], duvida: "" });
    }
  });

  it("frase comprida em loja grande não trava o balcão", () => {
    const grande = Array.from({ length: 3000 }, (_, i) => p(String(i), `Item ${i} modelo 1 2 3`));
    const t0 = performance.now();
    lerFrase("1 " + Array.from({ length: 11 }, () => "item 1").join(" "), grande);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
