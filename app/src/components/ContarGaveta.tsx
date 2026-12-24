import React, { useState } from "react";
import { brl } from "../lib/format";
import { NOTAS, somarGaveta } from "../lib/balcao";
import { InputNumero } from "./ui";

/**
 * Contar a gaveta por nota: quantas de 100, quantas de 50, e a soma sai
 * pronta. Somar de cabeça no fim do dia é de onde vem boa parte da "falta"
 * que nunca faltou.
 */
export const ContarGaveta: React.FC<{ onSoma: (v: number | undefined) => void }> = ({ onSoma }) => {
  const [aberto, setAberto] = useState(false);
  const [quantas, setQuantas] = useState<Partial<Record<number, number>>>({});
  const [moedas, setMoedas] = useState<number | undefined>(undefined);

  const mudar = (q: typeof quantas, m: number | undefined) => {
    setQuantas(q);
    setMoedas(m);
    // Tudo apagado é "não contei", que é diferente de "contei e deu zero".
    const contou = m !== undefined || Object.values(q).some((x) => x !== undefined);
    onSoma(contou ? somarGaveta(q, m) : undefined);
  };

  if (!aberto) {
    return (
      <button type="button" className="btn-secondary mt-2 w-full" onClick={() => setAberto(true)}>
        Contar por notas
      </button>
    );
  }
  return (
    <div className="mt-2 border border-linha p-3">
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        {NOTAS.map((n) => (
          <label key={n} className="flex items-center justify-between gap-2 text-sm text-tinta">
            <span className="valor">R$ {n}</span>
            <InputNumero
              className="input valor !w-20 text-right"
              min={0}
              placeholder="0"
              value={quantas[n]}
              onChange={(v) => mudar({ ...quantas, [n]: v === undefined ? undefined : Math.trunc(v) }, moedas)}
            />
          </label>
        ))}
        <label className="flex items-center justify-between gap-2 text-sm text-tinta">
          <span>Moedas</span>
          <InputNumero
            dinheiro
            className="input valor !w-20 text-right"
            min={0}
            placeholder="0,00"
            value={moedas}
            onChange={(v) => mudar(quantas, v)}
          />
        </label>
      </div>
      <p className="mt-3 flex justify-between border-t border-linha pt-2 font-semibold text-tinta">
        <span>Soma</span>
        <span className="valor">{brl(somarGaveta(quantas, moedas))}</span>
      </p>
    </div>
  );
};
