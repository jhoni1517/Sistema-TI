import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { agruparPorArea, areaAberta, AREAS, type Area } from "./menu";

/** O menu de verdade, lido do disco: cópia aqui envelheceria calada. */
const fonte = readFileSync(resolve(__dirname, "../components/Layout.tsx"), "utf8");
const itens = [...fonte.matchAll(/\{ to: "([^"]+)", area: "(\w+)"/g)].map((m) => ({ to: m[1], area: m[2] as Area }));

describe("as cinco áreas do menu", () => {
  it("toda tela do menu tem uma área que existe", () => {
    const total = [...fonte.matchAll(/\{ to: "\//g)].length;
    expect(itens.length).toBe(total);
    expect(itens.length).toBeGreaterThan(15);
    for (const i of itens) expect(AREAS.map((a) => a.k)).toContain(i.area);
  });

  it("a primeira tela de cada área é a do dia a dia", () => {
    const principal = Object.fromEntries(agruparPorArea(itens).map((a) => [a.k, a.itens[0].to]));
    expect(principal).toEqual({ balcao: "/pdv", bancada: "/ordens", estoque: "/estoque", dinheiro: "/caixa", loja: "/" });
  });

  it("sem permissão para vender, o Balcão abre nos clientes", () => {
    const areas = agruparPorArea(itens.filter((i) => i.to === "/clientes" || i.area === "bancada"));
    expect(areas.map((a) => a.k)).toEqual(["balcao", "bancada"]);
    expect(areas[0].itens[0].to).toBe("/clientes");
  });

  it("sabe a área do endereço aberto, com ou sem complemento", () => {
    const areas = agruparPorArea(itens);
    expect(areaAberta(areas, "/")?.k).toBe("loja");
    expect(areaAberta(areas, "/contas")?.k).toBe("dinheiro");
    expect(areaAberta(areas, "/ordens/123")?.k).toBe("bancada");
    expect(areaAberta(areas, "/nada")).toBeUndefined();
  });
});

describe("a barra das áreas não cobre o dinheiro", () => {
  it("o botão de receber fica acima dela em todo visual, inclusive no padrão", () => {
    const css = readFileSync(resolve(__dirname, "../index.css"), "utf8");
    // A regra vale sem modelo escolhido: presa a [data-modelo], o visual
    // padrão ficava com o botão embaixo da barra e não dava para receber.
    expect(css).toMatch(/@media \(max-width: 1023px\) \{ \.barra-receber \{ bottom: calc\(88px/);
  });
});
