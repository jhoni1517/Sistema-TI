// O fuso precisa valer antes de qualquer Date deste arquivo.
process.env.TZ = "America/Sao_Paulo";

import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { dayKey, diaLocal, isToday, monthKey } from "./format";
import { soData } from "./contas";
import { agruparPorDia, carimboDoLancamento, movimentosDaSessao, problemaNaDataDoLancamento } from "./caixa";
// @ts-expect-error: função da Vercel, em JavaScript puro
import { inicioDoDiaDaLoja } from "../../api/_caixa.js";
import type { MovimentoCaixa } from "./types";

/**
 * O dia da venda é o dia do balcão.
 *
 * `hoje.test.ts` consertou o "hoje". O outro lado da comparação, a data do
 * lançamento, continuou cortada em UTC: das 21h em diante a venda de hoje
 * não era de hoje.
 */

const DEZ_DA_NOITE = "2026-08-01T01:00:00.000Z"; // 22h de 31 de julho
const RAIZ = new URL("../..", import.meta.url).pathname;

afterEach(() => vi.useRealTimers());

describe("a venda das 22h é de hoje", () => {
  it("dia e mês saem do relógio da loja", () => {
    expect(dayKey(DEZ_DA_NOITE)).toBe("2026-07-31");
    expect(monthKey(DEZ_DA_NOITE)).toBe("2026-07");
    expect(soData(DEZ_DA_NOITE)).toBe("2026-07-31");
  });

  it("vencimento é data pura e não anda", () => {
    expect(diaLocal("2026-08-10")).toBe("2026-08-10");
    // Data que ganhou meia-noite no caminho continua sendo aquele dia.
    expect(diaLocal("2026-08-10T00:00:00.000Z")).toBe("2026-08-10");
    expect(diaLocal("2026-08-10T00:00:00+00:00")).toBe("2026-08-10");
  });

  it("vazio e texto estranho não quebram a tela", () => {
    expect(diaLocal(undefined)).toBe("");
    expect(diaLocal("sem data nenhuma")).toBe("sem data n");
  });

  it("venda das 20h e das 22h ficam no mesmo dia", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(DEZ_DA_NOITE));
    const m = (id: string, data: string) =>
      ({ id, tipo: "entrada", valor: 10, data, categoria: "Venda", descricao: "" }) as MovimentoCaixa;
    const movs = [m("a", "2026-07-31T23:00:00.000Z"), m("b", "2026-08-01T00:50:00.000Z")];
    expect(isToday(movs[0].data)).toBe(true);
    expect(movimentosDaSessao(null, movs)).toHaveLength(2);
    expect(agruparPorDia(movs).map((d) => [d.dia, d.entradas])).toEqual([["2026-07-31", 20]]);
  });

  it("lançar às 22h com a data de hoje fica em hoje, e amanhã é recusado", () => {
    const agora = new Date(DEZ_DA_NOITE);
    expect(diaLocal(carimboDoLancamento("2026-07-31", agora))).toBe("2026-07-31");
    expect(diaLocal(carimboDoLancamento("2026-07-20", agora))).toBe("2026-07-20");
    expect(problemaNaDataDoLancamento("2026-08-01", agora)).toMatch(/futuro/);
  });

  it("o /saldo do robô começa à meia-noite da loja", () => {
    expect(inicioDoDiaDaLoja(new Date(DEZ_DA_NOITE))).toBe("2026-07-31T03:00:00.000Z");
  });
});

/** "Hoje" em UTC: `new Date().toISOString().slice(...)` e `nowISO().slice(...)` */
const HOJE_EM_UTC = /(new Date\(\)\.toISOString\(\)|nowISO\(\))\.slice\(0, ?(7|10)\)/;

function telas(dir: string, achados: string[] = []): string[] {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) telas(caminho, achados);
    else if (/\.tsx?$/.test(nome) && !nome.includes(".test.")) achados.push(caminho);
  }
  return achados;
}

describe("ninguém volta a perguntar o dia para Greenwich", () => {
  it("o detector acha", () => {
    expect(HOJE_EM_UTC.test("new Date().toISOString().slice(0, 10)")).toBe(true);
    expect(HOJE_EM_UTC.test("hojeISO().slice(0, 7)")).toBe(false);
  });
  it("nenhum arquivo usa o dia em UTC", () => {
    const achados = telas(join(RAIZ, "src")).filter((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        // Nome de arquivo de backup pode ser em UTC: ninguém faz conta com ele.
        .some((l) => HOJE_EM_UTC.test(l) && !l.includes("download ="))
    );
    expect(achados.map((f) => f.replace(RAIZ, ""))).toEqual([]);
  });
});
