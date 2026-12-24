export const uid = (): string =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/**
 * Texto seguro para buscas e ordenações.
 * As colunas da nuvem aceitam nulo; sem isso, um registro incompleto
 * quebra a tela inteira ao chamar .toLowerCase()/.includes().
 */
export const txt = (v?: string | null): string => (v ?? "").toString();

/**
 * Minúsculo, sem acento: é assim que os dois lados são comparados.
 *
 * Mora aqui, no arquivo que não importa ninguém, porque quase todo lugar do
 * sistema precisa dela — inclusive `calc.ts`, que a busca já importa. Se
 * ficasse em `busca.ts`, o caminho de volta viraria import circular.
 *
 * Quem atende digita "acucar", "pao", "agua", "feijao"; o cadastro tem
 * "Açúcar", "Pão", "Água", "Feijão". Comparar com `.toLowerCase()` resolve a
 * maiúscula e deixa o acento — e o operador conclui que o produto não está
 * cadastrado. Ver `busca-sem-acento.test.ts`.
 */
export const normalizar = (v?: string | null): string =>
  txt(v)
    .toLowerCase() // texto-cru-proposital: é ESTA a função que normaliza
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

/**
 * Negrito do WhatsApp.
 *
 * Espaço encostado no asterisco CANCELA a formatação: "*NOVA GERAÇÃO *" chega
 * no celular do cliente com os asteriscos à mostra e sem negrito nenhum. Um
 * espaço sobrando no fim do nome da loja — que ninguém enxerga no campo de
 * cadastro, porque espaço não se vê — estragava assim a primeira linha de
 * toda mensagem que a loja mandava, na cobrança e na cotação também.
 *
 * Todo negrito que embrulha texto digitado por gente passa por aqui.
 */
export const negrito = (v?: string | null): string => `*${txt(v).trim()}*`;

/** Número seguro (a nuvem pode devolver nulo ou texto) */
export const num = (v?: number | string | null): number => {
  const n = typeof v === "string" ? parseFloat(v) : v;
  return Number.isFinite(n as number) ? (n as number) : 0;
};

export const brl = (v: number): string =>
  (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const nowISO = (): string => new Date().toISOString();

/**
 * SÓ A DATA, SEM HORA, NUNCA PASSA PELO `new Date`.
 *
 * Relatado do balcão: "lanço uma coisa do dia 12 e ela aparece no dia 11".
 *
 * `new Date("2026-08-12")` é lido pelo JavaScript como MEIA-NOITE EM UTC.
 * Convertido para o horário de Brasília (UTC-3), isso vira 21h do dia 11 —
 * e `toLocaleDateString` mostra 11/08. Todo campo que guarda só a data
 * aparecia um dia mais cedo: vencimento de conta, "cai no dia" da renda,
 * validade do produto, nascimento do cliente.
 *
 * O erro é do lado que dói mais: a conta que vence dia 12 aparece vencendo
 * dia 11, e quem paga no dia 11 acha que está adiantado.
 *
 * A regra da casa já dizia que data é texto AAAA-MM-DD e que a conta é em
 * UTC. Ela valia para o CÁLCULO e ninguém tinha aplicado na EXIBIÇÃO — que
 * é onde a pessoa lê.
 *
 * Texto vira texto: nada de fuso no meio.
 */
const SO_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

export const formatDate = (iso?: string): string => {
  if (!iso) return "-";
  const m = String(iso).match(SO_DATA);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  /*
   * Carimbo COM hora continua indo para o horário local, e isso é o certo:
   * uma venda gravada às 13:00 UTC aconteceu às 10:00 aqui, e é 10:00 que a
   * pessoa lembra. Converter só é errado quando não há hora nenhuma para
   * converter.
   */
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("pt-BR");
};

export const formatDateTime = (iso?: string): string => {
  if (!iso) return "-";
  // Data pura não tem hora para mostrar, e forçá-la inventaria "00:00" —
  // que no fuso do Brasil ainda voltaria um dia.
  const m = String(iso).match(SO_DATA);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/**
 * O dia do CALENDÁRIO DA LOJA em que uma coisa aconteceu.
 *
 * Todo lançamento é gravado em UTC, e cortar os dez primeiros caracteres
 * devolvia o dia de Greenwich: das 21h em diante a venda de hoje já contava
 * como de amanhã. O "hoje" do Painel zerava com a loja aberta, e a venda das
 * 22h do dia 31 caía no mês seguinte. `hojeISO` já tinha sido consertado; o
 * outro lado da comparação, não.
 *
 * Data pura (AAAA-MM-DD) passa intacta: vencimento e aniversário não têm
 * hora, e deslocar o fuso ali devolveria o dia anterior. Meia-noite cravada
 * em UTC também: é data pura que ganhou hora no caminho, não um instante.
 */
export const diaLocal = (iso?: string | null): string => {
  const t = txt(iso);
  if (t.length <= 10 || /T00:00:00(\.0+)?(Z|\+00:00)$/.test(t)) return t.slice(0, 10);
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return t.slice(0, 10);
  const dois = (v: number) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
};

export const monthKey = (iso?: string | null): string => diaLocal(iso).slice(0, 7); // YYYY-MM

export const dayKey = (iso?: string | null): string => diaLocal(iso); // YYYY-MM-DD

export const isToday = (iso?: string): boolean => {
  if (!iso) return false;
  return dayKey(iso) === dayKey(nowISO());
};

/** Limpa telefone e monta link do WhatsApp com mensagem pronta */
export const whatsappLink = (telefone: string, mensagem: string): string => {
  const num = telefone.replace(/\D/g, "");
  // Sem número, o wa.me abre a lista de contatos com o texto pronto. Montar
  // "wa.me/55" nesse caso levaria para um número inexistente.
  if (!num) return `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
  const full = num.startsWith("55") ? num : `55${num}`;
  return `https://wa.me/${full}?text=${encodeURIComponent(mensagem)}`;
};

/**
 * Nome fixo da janela do WhatsApp.
 * Com um alvo nomeado, o navegador REAPROVEITA a mesma aba em vez de abrir
 * uma nova a cada OS enviada — no fim do dia isso é a diferença entre uma
 * aba e quarenta.
 */
const JANELA_WHATSAPP = "sistema-ti-whatsapp";

/** Abre a conversa reusando a aba do WhatsApp que já estiver aberta */
export const abrirWhatsapp = (telefone: string, mensagem: string): void => {
  const janela = window.open(whatsappLink(telefone, mensagem), JANELA_WHATSAPP);
  // Traz a aba existente para a frente; alguns navegadores bloqueiam o focus
  // silenciosamente, e nesse caso a navegação sozinha já resolve.
  try {
    janela?.focus();
  } catch {
    /* sem foco, mas a mensagem já foi carregada na aba certa */
  }
};

/** Código público de acompanhamento a partir do número da OS */
export const codigoOS = (numero: number): string =>
  `OS${numero.toString().padStart(5, "0")}`;


/* ------------------------------------------------------------------ */
/* CPF / CNPJ                                                          */
/* ------------------------------------------------------------------ */

/** Só os dígitos — é assim que o documento é guardado no banco */
export const soDigitos = (v?: string | null): string => txt(v).replace(/\D/g, "");

/** Aplica a máscara conforme o tamanho: 000.000.000-00 ou 00.000.000/0000-00 */
export const mascaraDocumento = (v?: string | null): string => {
  const d = soDigitos(v).slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3-$4");
  }
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3/$4")
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})\/(\d{4})(\d)/, "$1.$2.$3/$4-$5");
};

/** Dígitos verificadores do CPF */
export const cpfValido = (v?: string | null): boolean => {
  const d = soDigitos(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (base: string, pesoInicial: number): number => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += +base[i] * (pesoInicial - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(d.slice(0, 9), 10) === +d[9] && dv(d.slice(0, 10), 11) === +d[10];
};

/** Dígitos verificadores do CNPJ */
export const cnpjValido = (v?: string | null): boolean => {
  const d = soDigitos(v);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const dv = (base: string): number => {
    let peso = base.length - 7;
    let soma = 0;
    for (let i = 0; i < base.length; i++) {
      soma += +base[i] * peso--;
      if (peso < 2) peso = 9;
    }
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(d.slice(0, 12)) === +d[12] && dv(d.slice(0, 13)) === +d[13];
};

/**
 * Documento válido para o tipo informado.
 * Campo vazio passa: nem todo cliente de balcão deixa o documento, e travar
 * o cadastro por isso só faz o atendente inventar número.
 */
export const documentoValido = (v?: string | null): boolean => {
  const d = soDigitos(v);
  if (!d) return true;
  if (d.length === 11) return cpfValido(d);
  if (d.length === 14) return cnpjValido(d);
  return false;
};

/**
 * Texto digitado -> número.
 *
 * Existe porque `+e.target.value` transforma campo vazio em zero, e aí o
 * input controlado devolve "0" na tela no mesmo instante: apagar o zero
 * ficava impossível, e a pessoa tinha que digitar outro número antes de
 * conseguir tirar ele. Aqui o vazio continua vazio, e quem decide o que
 * fazer com isso é quem chama.
 *
 * Aceita vírgula porque o teclado do celular brasileiro oferece vírgula, e
 * "12,50" virava NaN.
 */
export const paraNumero = (texto: string): number | undefined => {
  const cru = txt(texto).replace(/\s/g, "");
  // Com vírgula, ela é a casa decimal e o ponto é milhar: "1.234,50". Sem
  // vírgula o ponto continua decimal, porque é assim que o peso volta da
  // tela ("1.234" kg). Em dinheiro, use paraDinheiro.
  const limpo = cru.includes(",") ? cru.replace(/\./g, "").replace(",", ".") : cru;
  if (limpo === "" || limpo === "-" || limpo === "." || limpo === "-.") return undefined;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : undefined;
};

/**
 * Dinheiro digitado -> número.
 *
 * Quem conta a gaveta escreve "1.234", e isso virava 1,234: o fechamento
 * acusava falta de mais de mil reais com o dinheiro na mão. Em dinheiro não
 * existe terceira casa, então ponto seguido de três dígitos é milhar.
 */
export const paraDinheiro = (texto: string): number | undefined => {
  const cru = txt(texto).replace(/\s|R\$/gi, "");
  return paraNumero(/^-?\d{1,3}(\.\d{3})+$/.test(cru) ? cru.replace(/\./g, "") : cru);
};

/** Número -> texto do campo. Undefined e NaN viram campo vazio, não "0". */
export const paraTexto = (v?: number | null): string =>
  v === undefined || v === null || Number.isNaN(v) ? "" : String(v);

/**
 * O que fica no campo depois de a pessoa digitar.
 *
 * O campo de quantidade nasce mostrando "0". Digitar 5 no fim dele deixa
 * "05" — e o "05" FICAVA na tela, porque o campo só se reescreve quando o
 * NÚMERO muda, e 05 e 5 são o mesmo número. A pessoa tinha que digitar o
 * valor e voltar para apagar o zero, item por item, com a fila andando.
 *
 * O zero só cai quando vem outro dígito atrás dele. "0" sozinho continua
 * "0" — é um valor legítimo — e "0," continua, senão seria impossível
 * digitar "0,50".
 */
export const textoDigitado = (bruto: string, anterior = ""): string => {
  // Só o que pode fazer parte de um número: letra some antes de aparecer
  const limpo = txt(bruto).replace(/[^\d.,-]/g, "");

  /*
   * Campo que valia exatamente "0": a PRIMEIRA tecla substitui o zero,
   * esteja o cursor antes ou depois dele.
   *
   * Tirar zero à esquerda resolve quem digita no fim ("05" -> "5"), mas não
   * quem toca no começo: ali "7" virava "70", que é setenta. No celular o
   * dedo cai onde cai, e os dois casos têm que dar no mesmo lugar.
   *
   * Vale só quando o campo valia "0" — ou seja, na primeira tecla. Quem
   * quer setenta digita 7 e depois 0: na segunda tecla o campo já vale "7"
   * e esta regra não se aplica.
   */
  if (anterior === "0" && /^(0\d|\d0)$/.test(limpo)) return limpo.replace("0", "");

  return limpo.replace(/^(-?)0+(\d)/, "$1$2");
};
