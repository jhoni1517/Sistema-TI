import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { MENU, menuDaLoja, grupoDaRota } from "./menu";
import { RAMOS } from "./ramos";

const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
const todas = MENU.flatMap((g) => g.telas.map((t) => t.to));

describe("menu de cinco lugares", () => {
  it("toda tela de dentro do sistema está no menu, uma vez só", () => {
    const dentro = app.slice(app.indexOf("<Route element={<Layout"), app.indexOf('path="*"'));
    const rotas = [...dentro.matchAll(/<Route path="([a-z-]+)"/g)].map((m) => `/${m[1]}`);
    expect(rotas.length).toBeGreaterThan(15);
    // O modo bancada abre fora da moldura, em tela cheia
    expect([...todas].sort()).toEqual([...rotas, "/", "/bancada"].sort());
  });

  it("a pizzaria não vê a bancada, e a assistência não vê a cozinha", () => {
    expect(menuDaLoja("pizzaria", "dono").map((g) => g.k)).not.toContain("bancada");
    expect(menuDaLoja("pizzaria", "dono")[0].telas[0].to).toBe("/pdv");
    const ti = menuDaLoja("assistencia", "dono");
    expect(grupoDaRota(ti, "/cozinha")).toBeUndefined();
    expect(grupoDaRota(ti, "/ordens")?.k).toBe("bancada");
  });

  it("ninguém recebe lugar vazio nem a tela de lojas assinantes", () => {
    for (const ramo of RAMOS)
      for (const papel of ["dono", "tecnico", "atendente"] as const) {
        const m = menuDaLoja(ramo, papel);
        expect(m.every((g) => g.telas.length > 0)).toBe(true);
        expect(grupoDaRota(m, "/lojas")).toBeUndefined();
      }
    expect(grupoDaRota(menuDaLoja("assistencia", "dono", true), "/lojas")?.k).toBe("loja");
  });
});
