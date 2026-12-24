import React from "react";
import { NavLink } from "react-router-dom";
import type { LucideIcon } from "lucide-react";

/**
 * Barra de baixo, no celular, para quem escolheu um modelo.
 *
 * O dedo de quem segura o aparelho com uma mão alcança embaixo, não no canto
 * de cima. O menu completo continua no botão do topo: aqui ficam só os
 * lugares do dia a dia, os mesmos do menu, já filtrados por ramo e papel.
 */
const CURTO: Record<string, string> = {
  "/": "Painel",
  "/pdv": "Vender",
  "/ordens": "OS",
  "/estoque": "Estoque",
  "/caixa": "Caixa",
};

export const BarraDoModelo: React.FC<{
  itens: Array<{ to: string; label: string; icon: LucideIcon; end?: boolean }>;
}> = ({ itens }) => {
  const lugares = Object.keys(CURTO).flatMap((r) => itens.filter((i) => i.to === r));
  if (lugares.length < 2) return null;
  return (
    <nav className="barra-modelo no-print lg:hidden" aria-label="Atalhos">
      {lugares.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.end} aria-label={i.label}>
          <i.icon size={21} aria-hidden="true" />
          <span>{CURTO[i.to]}</span>
        </NavLink>
      ))}
    </nav>
  );
};
