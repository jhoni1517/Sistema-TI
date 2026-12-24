import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * O que o sistema pergunta e manda para a nuvem, contra um Supabase de
 * mentira que corta em mil linhas como o de verdade.
 */
const { banco, memoria } = vi.hoisted(() => {
  const memoria = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => memoria.get(k) ?? null,
    setItem: (k: string, v: string) => void memoria.set(k, v),
    removeItem: (k: string) => void memoria.delete(k),
  };
  return {
    memoria,
    banco: { linhas: [] as { id: string; numero: number }[], rpc: [] as unknown[], erro: "", travado: false, respostaPerdida: false, semBaixaUnica: false },
  };
});

vi.mock("./supabase", () => {
  const consulta = () => {
    let de = 0, ate = 999, desc = false, limite = 1000;
    const q = {
      select: () => q,
      order: (_c: string, o?: { ascending: boolean }) => ((desc = o?.ascending === false), q),
      range: (a: number, b: number) => ((de = a), (ate = b), q),
      limit: (n: number) => ((limite = n), q),
      then: (ok: (v: unknown) => unknown, ruim?: (e: unknown) => unknown) => {
        if (banco.travado) return new Promise(() => undefined);
        const l = desc ? [...banco.linhas].sort((a, b) => b.numero - a.numero) : banco.linhas;
        return Promise.resolve({ data: l.slice(de, Math.min(ate + 1, de + 1000)).slice(0, limite), error: null }).then(ok, ruim);
      },
    };
    return q;
  };
  return {
    supabaseEnabled: true,
    supabase: {
      from: consulta,
      rpc: async (nome: string, args: unknown) => {
        if (banco.erro) return { data: null, error: { message: banco.erro } };
        banco.rpc.push([nome, args]);
        if (banco.semBaixaUnica && nome === "mover_estoque_uma_vez")
          return { data: null, error: { message: "Could not find the function public.mover_estoque_uma_vez in the schema cache" } };
        // O pior caso: o banco gravou, e a internet caiu na volta.
        if (banco.respostaPerdida) return { data: null, error: { message: "TypeError: Failed to fetch" } };
        return { data: 4, error: null };
      },
    },
  };
});

import { db, maiorNumeroNaNuvem, moverEstoqueNaNuvem, sincronizarPendentes } from "./db";
import { fila } from "./fila";

beforeEach(() => {
  memoria.clear();
  Object.assign(banco, { linhas: [], rpc: [], erro: "", travado: false, respostaPerdida: false, semBaixaUnica: false });
});
const linhas = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i), numero: i + 1 }));

describe("a loja com mais de mil lançamentos", () => {
  it.each([0, 1, 999, 1000, 1001, 2500])("lê as %d linhas, sem perder nem repetir", async (n) => {
    banco.linhas = linhas(n);
    const lidas = await db.movimentos.all();
    expect(lidas).toHaveLength(n);
    expect(new Set(lidas.map((m) => m.id)).size).toBe(n);
  });
});

describe("numerar", () => {
  it("pergunta o maior número ao banco", async () => {
    banco.linhas = linhas(1500);
    expect(await maiorNumeroNaNuvem("ordens")).toBe(1500);
  });
  it("internet travada não segura a fila do balcão", async () => {
    vi.useFakeTimers();
    banco.travado = true;
    const r = maiorNumeroNaNuvem("vendas");
    await vi.advanceTimersByTimeAsync(2600);
    expect(await r).toBe(0);
    vi.useRealTimers();
  });
});

const ids = () => (banco.rpc as [string, { p_id: string }][]).map((c) => c[1].p_id);

describe("estoque sem internet", () => {
  it("duas vendas do mesmo produto viram duas baixas na fila, e sobem", async () => {
    banco.erro = "TypeError: Failed to fetch";
    expect(await moverEstoqueNaNuvem("p1", -1)).toBeNull();
    expect(await moverEstoqueNaNuvem("p1", -2)).toBeNull();
    expect(fila()).toHaveLength(2);
    banco.erro = "";
    expect((await sincronizarPendentes()).gravados).toBe(2);
    expect(banco.rpc).toEqual([
      ["mover_estoque_uma_vez", { p_id: expect.any(String), p_produto: "p1", p_qtd: -1 }],
      ["mover_estoque_uma_vez", { p_id: expect.any(String), p_produto: "p1", p_qtd: -2 }],
    ]);
    expect(new Set(ids()).size).toBe(2);
    expect(fila()).toHaveLength(0);
  });
  it("gravou e a resposta se perdeu: a fila repete com o MESMO id", async () => {
    banco.respostaPerdida = true;
    expect(await moverEstoqueNaNuvem("p1", -1)).toBeNull();
    banco.respostaPerdida = false;
    await sincronizarPendentes();
    expect(ids()).toHaveLength(2);
    expect(new Set(ids()).size).toBe(1);
  });
  it("recusa do banco aparece, não vai para a fila", async () => {
    banco.erro = "Produto não encontrado ou inacessível (p1)";
    await expect(moverEstoqueNaNuvem("p1", -1)).rejects.toThrow(/não encontrado/);
    expect(fila()).toHaveLength(0);
  });
  it("banco sem a função cai no caminho antigo", async () => {
    banco.erro = "Could not find the function public.mover_estoque in the schema cache";
    expect(await moverEstoqueNaNuvem("p1", -1)).toBeUndefined();
  });
  // Fica por último: o aparelho guarda que este banco não tem a trava.
  it("banco sem a trava nova continua baixando, e pergunta uma vez só", async () => {
    banco.semBaixaUnica = true;
    expect(await moverEstoqueNaNuvem("p1", -1)).toBe(4);
    expect(await moverEstoqueNaNuvem("p1", -1)).toBe(4);
    expect((banco.rpc as [string][]).map((c) => c[0])).toEqual(["mover_estoque_uma_vez", "mover_estoque", "mover_estoque"]);
  });
});
