import { describe, expect, it } from "vitest";
import { codigoPix, crc16, lerChavePix } from "./pix-loja";

const ALEATORIA = "123e4567-e12b-12d1-a456-426655440000";

describe("chave Pix da loja", () => {
  it("celular vai com +55, com ou sem máscara", () => {
    for (const t of ["(41) 99999-0000", "41999990000", "+55 41 99999-0000", "5541999990000"]) {
      expect(lerChavePix(t)).toEqual({ chave: "+5541999990000", tipo: "celular" });
    }
  });
  it("onze números só são CPF quando o dígito fecha", () => {
    expect(lerChavePix("529.982.247-25")).toEqual({ chave: "52998224725", tipo: "cpf" });
    expect(lerChavePix("529.982.247-26")).toBeNull();
    expect(lerChavePix("52998224726")).toBeNull();
  });
  it("reconhece CNPJ, e-mail e chave aleatória", () => {
    expect(lerChavePix("11.222.333/0001-81")).toEqual({ chave: "11222333000181", tipo: "cnpj" });
    expect(lerChavePix(" Loja@Exemplo.com ")?.chave).toBe("loja@exemplo.com");
    expect(lerChavePix(ALEATORIA.toUpperCase())?.chave).toBe(ALEATORIA);
  });
  it("não chuta chave torta", () => {
    for (const t of ["", "loja", "123", "loja@", null, undefined]) expect(lerChavePix(t)).toBeNull();
  });
});

describe("código do Pix", () => {
  it("a conta de conferência bate com o exemplo do Banco Central", () => {
    const exemplo =
      "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304";
    expect(crc16(exemplo)).toBe("1D3D");
  });
  it("leva o valor com ponto e dois centavos, e o nome sem acento", () => {
    const c = codigoPix(ALEATORIA, 1234.5, "Assistência do João & Cia, a melhor do bairro");
    expect(c).toContain("54071234.50");
    expect(c).toContain("5925Assistencia do Joao Cia a");
    expect(c.slice(-4)).toBe(crc16(c.slice(0, -4)));
  });
  it("todos os tamanhos declarados conferem", () => {
    const c = codigoPix("41999990000", 29, "Loja");
    let i = 0;
    const ids: string[] = [];
    while (i < c.length) {
      ids.push(c.slice(i, i + 2));
      i += 4 + Number(c.slice(i + 2, i + 4));
    }
    expect(i).toBe(c.length);
    expect(ids).toEqual(["00", "26", "52", "53", "54", "58", "59", "60", "62", "63"]);
  });
  it("sem chave ou sem valor não existe código", () => {
    expect(codigoPix("", 10, "Loja")).toBe("");
    expect(codigoPix(ALEATORIA, 0, "Loja")).toBe("");
  });
});
