import React from "react";
import { MODELOS, modeloValido, type Modelo } from "../lib/modelos";

/**
 * Os modelos lado a lado, cada um com uma miniatura da própria tela.
 *
 * Só o nome não ajuda ninguém a escolher, e uma bolinha de cor mentiria:
 * o que muda é o desenho. As miniaturas são CSS puro (modelos.css), sem
 * imagem para baixar.
 */
export const EscolhaDeModelo: React.FC<{
  atual?: string;
  onEscolher: (m: Modelo) => void;
}> = ({ atual, onEscolher }) => (
  <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
    {MODELOS.map((m) => {
      const ativo = modeloValido(atual) === m.k;
      return (
        <button
          key={m.k}
          type="button"
          aria-pressed={ativo}
          onClick={() => onEscolher(m.k)}
          className={`flex flex-col overflow-hidden rounded-lg border-2 bg-cartao text-left ${ativo ? "border-sinal" : "border-linha"}`}
        >
          <span className={`mini mini-${m.k}`} aria-hidden="true"><i /><b>85</b><u /></span>
          <span className="block p-2.5">
            <span className="flex items-center justify-between gap-2 font-bold text-tinta">
              {m.nome}
              {ativo && <span className="text-xs font-semibold">em uso</span>}
            </span>
            <span className="mt-0.5 block text-xs text-tinta-suave">{m.descricao}</span>
          </span>
        </button>
      );
    })}
  </div>
);
