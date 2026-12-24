/**
 * Modelo de tela: o visual inteiro, não só a cor.
 *
 * "Fundo" troca o papel e mantém o mesmo desenho. Modelo troca o desenho:
 * letra, forma, menu e uma peça própria no Painel e no Caixa (o mostrador).
 * Quem escolhe é a pessoa, e só naquele aparelho. Loja que não escolheu
 * continua no Balcão, exatamente como estava.
 *
 * As cores e formas moram em src/modelos.css. Aqui fica o que o CSS não
 * resolve sozinho: a fonte a baixar (só a do modelo escolhido, porque no 4G
 * do balcão cinco famílias de letra é espera à toa) e a escala da cor de
 * marca, que o tema grava direto no documento.
 */
export const MODELOS = [
  {
    k: "balcao",
    nome: "Balcão",
    descricao: "O de sempre, com fundo e cor à sua escolha",
    escuro: false,
    marca: "",
    fontes: "",
  },
  {
    k: "atelie",
    nome: "Ateliê",
    descricao: "Relojoaria fina: bordô, metal e mostrador",
    escuro: true,
    marca: "#b0385c",
    fontes: "family=Bodoni+Moda:opsz,wght@6..96,500;6..96,600&family=Jost:wght@400;500;600;700",
  },
  {
    k: "raiox",
    nome: "Raio-X",
    descricao: "Preto no branco com painel de LED",
    escuro: false,
    marca: "#0b0b0b",
    fontes: "family=Geist:wght@400;500;600;700;800&family=Doto:wght@900",
  },
  {
    k: "bancada",
    nome: "Bancada",
    descricao: "Manta azul, gaveta de notas e fita crepe",
    escuro: true,
    marca: "#2b72ba",
    fontes: "family=Barlow+Semi+Condensed:wght@400;500;600;700&family=Kalam:wght@700",
  },
  {
    k: "cartaz",
    nome: "Cartaz",
    descricao: "Letra de oferta, amarelo e vermelho",
    escuro: false,
    marca: "#be0016",
    fontes: "family=Asap:wght@400;500;600;700&family=Passion+One:wght@400;700",
  },
  {
    k: "talao",
    nome: "Talão",
    descricao: "Vias de papel, cupom e carimbo",
    escuro: false,
    marca: "#1c2387",
    fontes: "family=Archivo+Narrow:wght@400;500;600;700&family=Courier+Prime:wght@400;700",
  },
] as const;

export type Modelo = (typeof MODELOS)[number]["k"];

/** Modelo desconhecido vale o Balcão */
export const modeloValido = (v?: string | null): Modelo =>
  (MODELOS.find((m) => m.k === v)?.k ?? "balcao") as Modelo;

export const dadosDoModelo = (v?: string | null) => MODELOS.find((m) => m.k === modeloValido(v))!;

/** A escala 50..900 a partir da cor 600: clara para o branco, escura para o preto */
export function escalaDaMarca(hex: string): Record<string, string> {
  const base = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mistura = (alvo: number, q: number) =>
    base.map((c) => Math.round(c + (alvo - c) * q)).join(" ");
  return {
    "50": mistura(255, 0.92), "100": mistura(255, 0.84), "200": mistura(255, 0.68),
    "300": mistura(255, 0.5), "400": mistura(255, 0.32), "500": mistura(255, 0.14),
    "600": base.join(" "), "700": mistura(0, 0.18), "800": mistura(0, 0.36), "900": mistura(0, 0.52),
  };
}

/** Baixa a letra do modelo uma vez só, e só quando ele é usado */
export function carregarFontes(modelo: Modelo): void {
  const { fontes } = dadosDoModelo(modelo);
  const id = `fonte-${modelo}`;
  if (!fontes || document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?${fontes}&display=swap`;
  document.head.appendChild(link);
}
