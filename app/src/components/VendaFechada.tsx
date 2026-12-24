import React from "react";
import { MessageCircle, Printer, Undo2 } from "lucide-react";
import { brl } from "../lib/format";
import { nomeDaForma } from "../lib/pagamento";
import { totalVenda } from "../lib/pdv";
import type { Venda } from "../lib/types";

/**
 * O que fica na tela depois de fechar a venda.
 *
 * O troco aparecia num aviso que some em segundos, no canto, enquanto a
 * pessoa abria a gaveta. Aqui ele fica grande até o próximo produto entrar,
 * e não é janela: o leitor continua funcionando por cima.
 */
export const VendaFechada: React.FC<{
  venda: Venda;
  troco: number;
  onImprimir: () => void;
  onWhatsapp: () => void;
  onCorrigir: () => void;
  children?: React.ReactNode;
}> = ({ venda, troco, onImprimir, onWhatsapp, onCorrigir, children }) => (
  <div className="card" role="status">
    <p className="text-sm text-tinta-suave">Venda {venda.numero} {(venda.devolucoes || []).length > 0 ? "corrigida" : "registrada"}</p>
    {troco > 0 ? (
      <>
        <p className="mt-3 text-lg font-semibold text-tinta">Troco</p>
        <p className="valor text-5xl font-bold text-tinta">{brl(troco)}</p>
      </>
    ) : (
      <p className="valor mt-3 text-4xl font-bold text-tinta">{brl(totalVenda(venda))}</p>
    )}
    <p className="mt-2 text-sm text-tinta">
      {troco > 0 && `Total ${brl(totalVenda(venda))}, `}
      {(venda.pagamentos || []).length > 1
        ? (venda.pagamentos || []).map((p) => nomeDaForma(p.forma)).join(" e ")
        : nomeDaForma(venda.formaPagamento)}
    </p>
    <div className="mt-4 flex flex-wrap gap-2">
      <button className="btn-secondary flex-1" onClick={onImprimir}>
        <Printer size={18} /> Cupom
      </button>
      <button className="btn-secondary flex-1" onClick={onWhatsapp}>
        <MessageCircle size={18} /> WhatsApp
      </button>
      {children}
    </div>
    <button className="btn-ghost mt-2 w-full" onClick={onCorrigir}>
      <Undo2 size={18} /> Lancei um item errado
    </button>
    <p className="mt-3 text-sm text-tinta-suave">Para a próxima venda, é só passar o produto.</p>
  </div>
);
