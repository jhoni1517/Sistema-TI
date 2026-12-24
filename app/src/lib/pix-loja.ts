import { cpfValido, cnpjValido, txt } from "./format";

/**
 * O QR do Pix com o valor da venda, montado aqui mesmo.
 *
 * É o Pix "estático": sai da chave da loja, sem banco nem taxa no meio. Por
 * isso ele NÃO avisa que o dinheiro caiu. Quem confirma é a pessoa, olhando
 * o celular, e a tela diz isso com todas as letras. O Pix da OS (lib/pix.ts)
 * é outro: passa pelo Mercado Pago e confirma sozinho.
 *
 * O formato é o do manual do Banco Central (BR Code): pedaços "código,
 * tamanho, valor" e uma conta de conferência no fim. Um caractere fora do
 * lugar e o aplicativo do cliente recusa o código.
 */
export type TipoChave = "celular" | "cpf" | "cnpj" | "email" | "aleatoria";

export interface ChaveLida {
  chave: string;
  tipo: TipoChave;
}

export const NOME_DO_TIPO: Record<TipoChave, string> = {
  celular: "celular",
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "e-mail",
  aleatoria: "chave aleatória",
};

/**
 * A chave como o banco guarda: celular com +55, documento só com números.
 *
 * Onze dígitos tanto podem ser CPF quanto celular. Só é CPF quando o dígito
 * verificador fecha; quem tiver o caso raro escreve o celular com +55. A
 * tela mostra como entendeu, porque Pix para a chave errada não volta.
 */
export function lerChavePix(bruta?: string | null): ChaveLida | null {
  const t = txt(bruta).trim();
  if (!t) return null;
  if (t.includes("@")) {
    // texto-cru-proposital: o banco guarda a chave em minúscula, com acento ela nem existe
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) && t.length <= 77 ? { chave: t.toLowerCase(), tipo: "email" } : null;
  }
  // texto-cru-proposital: chave aleatória é código, não nome
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(t)) return { chave: t.toLowerCase(), tipo: "aleatoria" };
  if (/[^\d\s()+./-]/.test(t)) return null;
  const n = t.replace(/\D/g, "");
  if (t.startsWith("+")) return /^55\d{11}$/.test(n) && DDDS.includes(n.slice(2, 4)) ? { chave: `+${n}`, tipo: "celular" } : null;
  if (n.length === 14 && cnpjValido(n)) return { chave: n, tipo: "cnpj" };
  if (n.length === 11 && !t.includes("(") && cpfValido(n)) return { chave: n, tipo: "cpf" };
  // Ponto é de documento: CPF digitado errado não pode virar o celular de
  // um desconhecido.
  if (t.includes(".")) return null;
  const local = n.length === 13 && n.startsWith("55") ? n.slice(2) : n;
  return /^\d{2}9\d{8}$/.test(local) && DDDS.includes(local.slice(0, 2)) ? { chave: `+55${local}`, tipo: "celular" } : null;
}

/** Os DDDs que existem. CPF com um número trocado costuma cair fora deles. */
const DDDS =
  "11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99".split(" ");

const pedaco = (id: string, valor: string): string => id + String(valor.length).padStart(2, "0") + valor;

/** CRC16-CCITT: a conta de conferência que fecha o código */
export function crc16(t: string): string {
  let crc = 0xffff;
  for (let i = 0; i < t.length; i++) {
    crc ^= t.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Só letra sem acento e número: aplicativo de banco recusa o resto */
const limpo = (v: string, max: number): string =>
  v.normalize("NFD").replace(/[^A-Za-z0-9 ]/g, "").replace(/\s+/g, " ").trim().slice(0, max).trim();

/** O "copia e cola" da venda. Vazio quando não dá para cobrar. */
export function codigoPix(chaveBruta: string | null | undefined, valor: number, nomeLoja: string): string {
  const lida = lerChavePix(chaveBruta);
  const v = Math.round((Number(valor) || 0) * 100) / 100;
  if (!lida || v <= 0) return "";
  const corpo =
    pedaco("00", "01") +
    pedaco("26", pedaco("00", "br.gov.bcb.pix") + pedaco("01", lida.chave)) +
    pedaco("52", "0000") +
    pedaco("53", "986") +
    pedaco("54", v.toFixed(2)) +
    pedaco("58", "BR") +
    pedaco("59", limpo(nomeLoja, 25) || "LOJA") +
    pedaco("60", "BRASIL") +
    pedaco("62", pedaco("05", "***")) +
    "6304";
  return corpo + crc16(corpo);
}
