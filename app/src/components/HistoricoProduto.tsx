import React, { useEffect, useMemo, useState } from "react";
import { Modal } from "./ui";
import { useApp } from "../store/AppStore";
import { db } from "../lib/db";
import { formatDate } from "../lib/format";
import { hojeISO } from "../lib/contas";
import { somarDiasISO } from "../lib/orcamento-online";
import { historicoDoProduto } from "../lib/prateleira";
import type { Produto, RegistroAuditoria } from "../lib/types";

/** Por onde o produto passou, do mais novo para o mais antigo. */
export const HistoricoProduto: React.FC<{ produto: Produto; onClose: () => void }> = ({ produto, onClose }) => {
  const { vendas, ordens, movimentos } = useApp();
  const [auditoria, setAuditoria] = useState<RegistroAuditoria[]>([]);
  const [erro, setErro] = useState("");
  const [quantos, setQuantos] = useState(40);

  useEffect(() => {
    db.auditoria
      .all(somarDiasISO(hojeISO(), -180))
      .then(setAuditoria)
      .catch((e) => setErro(e instanceof Error ? e.message : String(e)));
  }, []);

  const passos = useMemo(
    () => historicoDoProduto(produto, { vendas, ordens, movimentos, auditoria }),
    [produto, vendas, ordens, movimentos, auditoria]
  );

  return (
    <Modal open onClose={onClose} title={produto.nome} maxWidth="max-w-lg">
      <p className="mb-3 text-tinta">
        Agora: <span className="valor text-xl font-bold">{produto.quantidade}{produto.porPeso ? " kg" : ""}</span>
      </p>
      {erro && <p className="mb-3 text-sm font-semibold text-tinta">Os acertos de contagem não carregaram: {erro}</p>}
      {passos.length === 0 ? (
        <p className="text-tinta-suave">Nada passou por aqui ainda: nem entrada, nem venda, nem conserto.</p>
      ) : (
        <ul className="divide-y divide-linha border-y border-linha">
          {passos.slice(0, quantos).map((x) => (
            <li key={x.chave} className="flex items-baseline justify-between gap-3 py-2">
              <span className="min-w-0 text-tinta">
                {x.texto}
                <span className="block text-sm text-tinta-suave">{formatDate(x.dia)}</span>
              </span>
              <span className="valor shrink-0 text-lg font-semibold text-tinta">{x.quantidade > 0 ? `+${x.quantidade}` : x.quantidade}</span>
            </li>
          ))}
        </ul>
      )}
      {passos.length > quantos && (
        <button className="btn-secondary mt-3 w-full" onClick={() => setQuantos(quantos + 100)}>Ver mais antigos</button>
      )}
      <p className="mt-3 text-sm text-tinta-suave">
        A quantidade posta no cadastro do produto não aparece aqui. Os acertos são dos últimos seis meses, e só o dono os vê.
      </p>
    </Modal>
  );
};
