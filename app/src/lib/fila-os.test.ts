import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  cabeNoFiltro, diasNaSituacao, faltaNoPasso, mudarSituacao, porUrgencia, proximoPasso, urgenciaDaOS, vezDaOS,
  FILTRO_OS_META, type FiltroOS,
} from "./fila-os";
import { OS_STATUS_META, type OrdemServico, type OSStatus } from "./types";

const HOJE = "2026-12-24";
const meioDia = (dia: string) => `${dia}T15:00:00.000Z`;
const os = (x: Partial<OrdemServico> = {}): OrdemServico =>
  ({ id: "1", numero: 1, status: "aberta", criadoEm: meioDia(HOJE), historico: [], pecas: [], ...x }) as unknown as OrdemServico;
const TODOS = Object.keys(OS_STATUS_META) as OSStatus[];

describe("de quem é a vez", () => {
  it("toda situação cai em exatamente um filtro de vez", () => {
    const vezes: FiltroOS[] = ["loja", "cliente", "peca", "entregar", "fim"];
    for (const status of TODOS) {
      expect(vezes.filter((f) => cabeNoFiltro(os({ status }), f, () => false)), status).toEqual([vezDaOS(os({ status }))]);
    }
  });
  it("na loja é tudo menos entregue e cancelada", () => {
    expect(TODOS.filter((s) => !cabeNoFiltro(os({ status: s }), "abertas", () => false))).toEqual(["entregue", "cancelada"]);
  });
  it("sem pagamento pergunta a quem conhece o caixa", () => {
    expect(cabeNoFiltro(os({ status: "entregue" }), "sem_pagamento", () => true)).toBe(true);
    expect(cabeNoFiltro(os({ status: "entregue" }), "sem_pagamento", () => false)).toBe(false);
    expect(FILTRO_OS_META.sem_pagamento).toBeTruthy();
  });
});

describe("urgência", () => {
  it("conta da última vez que entrou na situação, não da primeira", () => {
    const o = os({ status: "em_reparo", historico: [
      { data: meioDia("2026-12-01"), status: "em_reparo" },
      { data: meioDia("2026-12-10"), status: "aguardando_peca" },
      { data: meioDia("2026-12-21"), status: "em_reparo" },
    ] });
    expect(diasNaSituacao(o, HOJE)).toBe(3);
  });
  it("sem histórico, conta da abertura", () => {
    expect(diasNaSituacao(os({ criadoEm: meioDia("2026-12-20") }), HOJE)).toBe(4);
    expect(diasNaSituacao(os({ criadoEm: "" }), HOJE)).toBe(0);
  });
  it("promessa: atrasada, hoje, amanhã e no prazo", () => {
    const t = (previsaoEntrega: string) => urgenciaDaOS(os({ previsaoEntrega }), HOJE);
    expect(t("2026-12-23")).toMatchObject({ nivel: "urgente", texto: "Atrasada 1 dia" });
    expect(t("2026-12-24")).toMatchObject({ nivel: "atencao", texto: "Prometida para hoje" });
    expect(t("2026-12-25")).toMatchObject({ nivel: "atencao", texto: "Prometida para amanhã" });
    expect(t("2027-01-02")).toMatchObject({ nivel: "calma", texto: "Prometida para 02/01" });
  });
  it("pronta não atrasa: a promessa foi cumprida", () => {
    const u = urgenciaDaOS(os({ status: "pronta", previsaoEntrega: "2026-12-01", prontaEm: meioDia("2026-12-22") }), HOJE);
    expect(u).toMatchObject({ nivel: "calma", texto: "Pronta há 2 dias" });
  });
  it("cliente calado e bancada parada têm textos diferentes", () => {
    const criadoEm = meioDia("2026-12-20");
    expect(urgenciaDaOS(os({ status: "aguardando_aprovacao", criadoEm }), HOJE).texto).toBe("Cliente sem responder há 4 dias");
    expect(urgenciaDaOS(os({ status: "aprovada", criadoEm }), HOJE).texto).toBe("Parada há 4 dias");
  });
  it("peça que não chegou no dia aparece", () => {
    const pedidosPeca = [{ id: "p", descricao: "Tela", quantidade: 1, status: "pedido", pedidoEm: meioDia("2026-12-10"), previsao: "2026-12-21" }];
    expect(urgenciaDaOS(os({ status: "aguardando_peca", pedidosPeca } as unknown as Partial<OrdemServico>), HOJE).texto).toBe("Peça atrasada 3 dias");
  });
  it("encerrada não tem urgência", () => {
    for (const status of ["entregue", "cancelada"] as OSStatus[])
      expect(urgenciaDaOS(os({ status, previsaoEntrega: "2026-01-01" }), HOJE).peso).toBe(0);
  });
  it("a lei vem antes da promessa, a promessa antes da parada, e o resto por chegada", () => {
    const lista = [
      os({ id: "nova2", numero: 9 }),
      os({ id: "nova1", numero: 8 }),
      os({ id: "pronta", numero: 7, status: "pronta", prontaEm: meioDia(HOJE) }),
      os({ id: "parada", numero: 6, criadoEm: meioDia("2026-12-18") }),
      os({ id: "hoje", numero: 5, previsaoEntrega: HOJE }),
      os({ id: "atrasada1", numero: 4, previsaoEntrega: "2026-12-23" }),
      os({ id: "atrasada9", numero: 3, previsaoEntrega: "2026-12-15" }),
      os({ id: "lei", numero: 2, retornoGarantia: true, criadoEm: meioDia("2026-11-01") }),
    ];
    expect(porUrgencia(lista, HOJE).map((o) => o.id)).toEqual(
      ["lei", "atrasada9", "atrasada1", "hoje", "parada", "nova1", "nova2", "pronta"]);
  });
});

describe("próximo passo", () => {
  it("toda OS aberta tem um botão, e nenhum entrega direto", () => {
    for (const status of TODOS) {
      const p = proximoPasso(os({ status }), 100);
      expect(!!p, status).toBe(vezDaOS(os({ status })) !== "fim");
      if (p?.acao.tipo === "status") expect(p.acao.status).not.toBe("entregue");
    }
  });
  it("sem valor não manda orçamento em branco", () => {
    expect(proximoPasso(os({ status: "em_analise" }), 0)?.acao.tipo).toBe("montar_orcamento");
    expect(proximoPasso(os({ status: "em_analise" }), 80)?.acao.tipo).toBe("mandar_orcamento");
  });
  it("entregue sem pagamento ainda tem o que fazer", () => {
    expect(proximoPasso(os({ status: "entregue" }), 80, true)?.acao.tipo).toBe("receber");
  });
});

describe("mudar a situação", () => {
  it("para o cronômetro ao sair do reparo e anota quando ficou pronta", () => {
    const o = os({ status: "em_reparo", bancada: { acumulado: 60, inicio: "2026-12-24T10:00:00.000Z" } });
    const r = mudarSituacao(o, "pronta", "2026-12-24T10:01:00.000Z");
    expect(r.bancada).toEqual({ acumulado: 120 });
    expect(r.prontaEm).toBe("2026-12-24T10:01:00.000Z");
    expect(r.historico).toHaveLength(1);
  });
});

describe("abrir a OS", () => {
  it("só cliente e defeito seguram", () => {
    expect(faltaNoPasso(os(), 0)).toMatch(/cliente/);
    expect(faltaNoPasso(os({ clienteId: "c" }), 0)).toBe("");
    expect(faltaNoPasso(os(), 1)).toBe("");
    expect(faltaNoPasso(os({ defeitoRelatado: "  " }), 2)).toMatch(/defeito/);
  });
  it("o formulário não deixa escolher a situação: ali se pulava o caixa", () => {
    const tela = readFileSync(join(__dirname, "../pages/OrdensServico.tsx"), "utf8");
    expect(tela).not.toMatch(/status: e\.target\.value/);
  });
});
