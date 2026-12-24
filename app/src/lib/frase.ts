import { normalizar } from "./format";
import type { Produto } from "./types";

/**
 * Venda escrita numa frase: "2 cabo usb 1 capa a13".
 *
 * Com fila, procurar, tocar, voltar e procurar de novo é o que demora. Aqui a
 * pessoa escreve o pedido como falaria e confere numa linha só.
 *
 * Isto mexe com dinheiro, então a regra é uma: NA DÚVIDA, NÃO ADIVINHA. Nome
 * que serve para dois produtos não escolhe o primeiro da lista, e frase que
 * dá para ler de dois jeitos não vira venda. Palpite errado aqui cobra o
 * produto errado, e o cliente só descobre em casa.
 */
export interface ItemDaFrase {
  produto: Produto;
  quantidade: number;
}

export interface FraseDeVenda {
  itens: ItemDaFrase[];
  /** O pedaço que serve para mais de um produto, para a tela pedir mais detalhe */
  duvida: string;
  /** O pedaço que a loja não tem cadastrado, quando o resto foi achado */
  falta?: string;
}

const NADA: FraseDeVenda = { itens: [], duvida: "" };

const palavras = (v?: string | null): string[] =>
  normalizar(v)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const quantidadeDe = (w: string): number => (/^[1-9]\d?$/.test(w) ? Number(w) : 0);

/** "8" acha "8gb" e não acha "80": número pela metade é outro produto */
const casa = (escrita: string, doNome: string): boolean => {
  if (/^\d+$/.test(escrita)) {
    return doNome.startsWith(escrita) && !/^\d/.test(doNome.slice(escrita.length));
  }
  if (doNome.startsWith(escrita)) return true;
  // "2 cabos" é o jeito natural de pedir dois do "Cabo".
  return escrita.length > 3 && escrita.endsWith("s") && doNome.startsWith(escrita.slice(0, -1));
};

export function lerFrase(texto: string, produtos: Produto[]): FraseDeVenda {
  const ps = palavras(texto);
  // Sem número na frente é busca comum, e a busca comum continua como sempre.
  if (ps.length < 2 || ps.length > 24 || !quantidadeDe(ps[0])) return NADA;

  const nomes = produtos.map((p) => ({ p, nome: palavras(p.nome) }));
  const memoria = new Map<string, Produto[]>();
  const candidatos = (pedaco: string[]): Produto[] => {
    const chave = pedaco.join(" ");
    const ja = memoria.get(chave);
    if (ja) return ja;
    // Só número ou letra solta não descreve produto nenhum.
    const achados = pedaco.some((w) => /[a-z]{2}/.test(w))
      ? nomes.filter((n) => pedaco.every((w) => n.nome.some((x) => casa(w, x))))
      : [];
    // Nome escrito inteiro ganha: "Cabo USB" existe mesmo havendo "Cabo USB C".
    const inteiros = achados.filter((n) => n.nome.join(" ") === chave);
    const r = (inteiros.length ? inteiros : achados).map((n) => n.p);
    memoria.set(chave, r);
    return r;
  };

  /*
   * O número tanto pode ser quantidade ("1 capa") quanto parte do nome
   * ("iphone 11"). Em vez de chutar, tenta todas as leituras: só vale quando
   * sobra uma.
   */
  const leituras: ItemDaFrase[][] = [];
  let duvida = "";
  const ler = (inicio: number, feitos: ItemDaFrase[], incerto: string) => {
    if (leituras.length > 1) return;
    const quantidade = quantidadeDe(ps[inicio]);
    if (!quantidade) return;
    for (let fim = inicio + 2; fim <= ps.length; fim++) {
      if (fim < ps.length && !quantidadeDe(ps[fim])) continue;
      const pedaco = ps.slice(inicio + 1, fim);
      const achados = candidatos(pedaco);
      if (!achados.length) continue;
      const incertoAgora = incerto || (achados.length > 1 ? pedaco.join(" ") : "");
      const lista = [...feitos, { produto: achados[0], quantidade }];
      if (fim < ps.length) ler(fim, lista, incertoAgora);
      else if (incertoAgora) duvida ||= incertoAgora;
      else leituras.push(lista);
    }
  };
  ler(0, [], "");

  if (leituras.length === 1 && !duvida) return { itens: leituras[0], duvida: "" };
  if (leituras.length || duvida) return { itens: [], duvida: duvida || ps.slice(1).join(" ") };

  /*
   * "2 cabo 1 capa" numa loja que cadastrou "Capinha": dizer que a frase
   * inteira não existe faz a pessoa procurar o cabo, que está lá.
   */
  const pedacos: string[][] = [];
  for (const w of ps) {
    if (quantidadeDe(w)) pedacos.push([]);
    else pedacos[pedacos.length - 1].push(w);
  }
  const comNome = pedacos.filter((x) => x.length);
  const sumido = comNome.find((x) => !candidatos(x).length);
  return sumido && comNome.some((x) => candidatos(x).length) ? { ...NADA, falta: sumido.join(" ") } : NADA;
}

export interface VendaEscrita extends FraseDeVenda {
  forma?: "dinheiro" | "pix" | "debito" | "credito";
  /** Quanto o cliente entregou, quando a frase diz: "2 cabo dinheiro 50" */
  recebido?: number;
}

/**
 * A frase com o pagamento no fim: "2 cabo 1 capa pix".
 *
 * Produto ganha do pagamento: numa loja que vende "Adaptador débito", a
 * palavra é do nome dele. "Cartão" sozinho fica de fora porque não diz se é
 * débito ou crédito, e a taxa e o dia de cair são diferentes.
 */
export function lerVenda(texto: string, produtos: Produto[]): VendaEscrita {
  const inteira = lerFrase(texto, produtos);
  if (inteira.itens.length || inteira.duvida) return inteira;
  const m = normalizar(texto)
    .trim()
    .match(/^(.*?\S)\s+(?:(?:no|em)\s+)?(?:(pix|debito|credito)|dinheiro(?:\s+(\d{1,5}(?:[.,]\d{1,2})?))?)$/);
  if (!m) return inteira;
  const lida = lerFrase(m[1], produtos);
  if (!lida.itens.length) return lida;
  const forma = (m[2] || "dinheiro") as VendaEscrita["forma"];
  return { ...lida, forma, recebido: m[3] ? Number(m[3].replace(",", ".")) : undefined };
}
