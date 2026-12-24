import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * "Tem gente sofrendo para ver", relatado do balcão.
 *
 * A letra miúda e o verde claro voltam sozinhos: são os padrões do Tailwind,
 * e cada tela nova nasce com eles. O conserto mora no index.css e este teste
 * confere que ele continua lá, com a conta de contraste feita de verdade.
 */
const css = readFileSync(resolve(__dirname, "../index.css"), "utf8");

const luz = (hex: string) => {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contraste = (a: string, b: string) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe("dá para ler do outro lado do balcão", () => {
  it("nenhuma letra da moldura fica abaixo de 13px", () => {
    const tamanhos = [...css.matchAll(/^\.ponte \.text-(?:xs|\\\[1\dpx).*?font-size: ([\d.]+)rem/gm)].map((m) => Number(m[1]) * 16);
    expect(tamanhos.length).toBe(2);
    for (const t of tamanhos) expect(t).toBeGreaterThanOrEqual(13);
  });

  it("verde, âmbar e laranja passam de 4,5:1 no fundo mais escuro do papel", () => {
    const cores = [...css.matchAll(/^:root:not\(\.dark\) \.ponte \.text-(?:emerald|amber|orange)-600.*?color: (#\w{6})/gm)].map((m) => m[1]);
    expect(cores.length).toBe(3);
    for (const cor of cores) expect(contraste(cor, "#f4efe4")).toBeGreaterThanOrEqual(4.5);
  });
});
