import { pode, type Papel } from "./auth";
import { temModulo, vocabulario, type Modulo } from "./ramos";

/**
 * O menu: cinco lugares da loja, e as telas dentro de cada um.
 *
 * Eram até 22 itens numa coluna só, e no celular ela abria por cima de tudo.
 * Quem está com cliente na frente não lê lista: vai pelo lugar. "Isso é do
 * balcão ou da bancada?" tem resposta na hora; "é o 14º item" não tem.
 *
 * `modulo` liga a tela ao ramo da loja, e é aqui que uma pizzaria deixa de
 * ver "Ordens de Serviço". A regra mora em lib/ para ter teste: tela que
 * existe e não está no menu é tela que ninguém acha.
 */
export type Lugar = "balcao" | "bancada" | "estoque" | "dinheiro" | "loja";

export interface Tela {
  to: string;
  label: string;
  recurso: string;
  modulo?: Modulo;
  /** Só quem administra o sistema inteiro */
  soAdmin?: boolean;
}

export interface GrupoMenu {
  k: Lugar;
  label: string;
  telas: Tela[];
}

export const MENU: GrupoMenu[] = [
  {
    k: "balcao",
    label: "Balcão",
    telas: [
      /*
       * "Vender", e não "Frente de caixa": com "Caixa" no mesmo menu, os dois
       * viravam "os dois caixas". Aqui se FAZ a venda; lá se cuida da GAVETA.
       */
      { to: "/pdv", label: "Vender", recurso: "caixa", modulo: "pdv" },
      { to: "/", label: "Painel", recurso: "*" },
      { to: "/mesas", label: "Comandas", recurso: "caixa", modulo: "mesas" },
      { to: "/cozinha", label: "Cozinha", recurso: "caixa", modulo: "producao" },
      { to: "/entrega", label: "Entrega", recurso: "caixa", modulo: "delivery" },
      { to: "/clientes", label: "Clientes", recurso: "clientes" },
      { to: "/agenda", label: "Agenda", recurso: "*" },
      { to: "/checklist", label: "Checklist diário", recurso: "*" },
    ],
  },
  {
    k: "bancada",
    label: "Bancada",
    telas: [
      { to: "/ordens", label: "Ordens de Serviço", recurso: "os", modulo: "os" },
      { to: "/bancada", label: "Modo bancada", recurso: "os", modulo: "os" },
      { to: "/tabela", label: "Tabela de serviços", recurso: "os", modulo: "os" },
      { to: "/orcamentos-site", label: "Orçamentos do site", recurso: "os", modulo: "os" },
    ],
  },
  {
    k: "estoque",
    label: "Estoque",
    telas: [
      { to: "/estoque", label: "Estoque", recurso: "estoque" },
      { to: "/trocas", label: "Trocas com fornecedor", recurso: "estoque", modulo: "os" },
    ],
  },
  {
    k: "dinheiro",
    label: "Dinheiro",
    telas: [
      { to: "/caixa", label: "Caixa", recurso: "caixa" },
      { to: "/a-receber", label: "A receber (fiado)", recurso: "fiado" },
      { to: "/contas", label: "Contas a pagar", recurso: "caixa" },
      { to: "/renda", label: "Renda fixa", recurso: "caixa" },
      { to: "/relatorios", label: "Relatórios", recurso: "relatorios" },
    ],
  },
  {
    k: "loja",
    label: "Loja",
    telas: [
      { to: "/config", label: "Configurações", recurso: "config" },
      { to: "/assinatura", label: "Assinatura", recurso: "config" },
      // Só o dono: nenhum outro papel tem o recurso "auditoria".
      { to: "/auditoria", label: "Auditoria", recurso: "auditoria" },
      { to: "/lojas", label: "Lojas assinantes", recurso: "*", soAdmin: true },
    ],
  },
];

/** O menu desta pessoa, nesta loja. Lugar sem nenhuma tela não aparece. */
export function menuDaLoja(
  ramo: string | undefined | null,
  papel: Papel | undefined,
  admin = false
): GrupoMenu[] {
  return MENU.map((g) => ({
    ...g,
    telas: g.telas
      .filter((t) => t.recurso === "*" || pode(papel, t.recurso))
      .filter((t) => !t.modulo || temModulo(ramo, t.modulo))
      .filter((t) => !t.soAdmin || admin)
      // O nome do documento central vem do ramo
      .map((t) => (t.to === "/ordens" ? { ...t, label: vocabulario(ramo).ordemPlural } : t)),
  })).filter((g) => g.telas.length > 0);
}

/** Em que lugar da loja fica este endereço */
export const grupoDaRota = (menu: GrupoMenu[], rota: string): GrupoMenu | undefined =>
  menu.find((g) => g.telas.some((t) => t.to === rota));
