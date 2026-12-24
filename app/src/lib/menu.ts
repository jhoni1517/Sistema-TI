/**
 * As cinco áreas do menu.
 *
 * O menu era uma lista corrida de vinte telas, na ordem em que foram sendo
 * criadas. No celular, achar "Contas a Pagar" era rolar e ler tudo, e cada
 * tela nova piorava as outras dezenove.
 *
 * A área leva direto para a primeira tela dela, então Vender, OS, Estoque e
 * Caixa continuam a um toque. A ordem das telas dentro da área é a do `nav`
 * em Layout.tsx: a primeira que a pessoa pode ver é a principal.
 */
export type Area = "balcao" | "bancada" | "estoque" | "dinheiro" | "loja";

export const AREAS: { k: Area; nome: string }[] = [
  { k: "balcao", nome: "Balcão" },
  { k: "bancada", nome: "Bancada" },
  { k: "estoque", nome: "Estoque" },
  { k: "dinheiro", nome: "Dinheiro" },
  { k: "loja", nome: "Loja" },
];

export interface AreaDoMenu<T> {
  k: Area;
  nome: string;
  itens: T[];
}

/** Área sem nenhuma tela para esta pessoa, ou neste ramo, não aparece. */
export const agruparPorArea = <T extends { area: Area }>(itens: T[]): AreaDoMenu<T>[] =>
  AREAS.map((a) => ({ ...a, itens: itens.filter((i) => i.area === a.k) })).filter((a) => a.itens.length > 0);

/** Em que área está o endereço aberto */
export const areaAberta = <T extends { to: string }>(
  areas: AreaDoMenu<T>[],
  caminho: string
): AreaDoMenu<T> | undefined => {
  const raiz = "/" + (caminho.split("/")[1] || "");
  return areas.find((a) => a.itens.some((i) => i.to === raiz));
};
