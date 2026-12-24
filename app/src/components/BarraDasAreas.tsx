import React, { useEffect, useRef } from "react";
import { Link, NavLink } from "react-router-dom";
import { Package, ShoppingCart, Store, Wallet, Wrench, type LucideIcon } from "lucide-react";
import type { Area, AreaDoMenu } from "../lib/menu";

export const ICONE_DA_AREA: Record<Area, LucideIcon> = {
  balcao: ShoppingCart,
  bancada: Wrench,
  estoque: Package,
  dinheiro: Wallet,
  loja: Store,
};

type Item = { to: string; label: string; end?: boolean };

/**
 * Barra de baixo, no celular: as áreas do menu.
 *
 * O dedo de quem segura o aparelho com uma mão alcança embaixo, não no canto
 * de cima. O menu completo continua no botão do topo.
 */
export const BarraDasAreas: React.FC<{ areas: AreaDoMenu<Item>[]; aberta?: Area }> = ({ areas, aberta }) => {
  if (areas.length < 2) return null;
  return (
    <nav className="barra-modelo no-print lg:hidden" aria-label="Áreas">
      {areas.map((a) => {
        const Icone = ICONE_DA_AREA[a.k];
        return (
          <Link key={a.k} to={a.itens[0].to} aria-current={a.k === aberta ? "true" : undefined}>
            <Icone size={21} aria-hidden="true" />
            <span>{a.nome}</span>
          </Link>
        );
      })}
    </nav>
  );
};

/** As outras telas da mesma área, no alto, só no celular: no computador elas ficam no menu do lado. */
export const TelasDaArea: React.FC<{ area?: AreaDoMenu<Item>; caminho: string }> = ({ area, caminho }) => {
  const faixa = useRef<HTMLElement>(null);
  // A tela aberta pode ser a sexta da faixa: sem isto ela fica fora da vista.
  useEffect(() => {
    const el = faixa.current;
    const atual = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && atual) el.scrollLeft = atual.offsetLeft - (el.clientWidth - atual.offsetWidth) / 2;
  }, [caminho]);
  if (!area || area.itens.length < 2) return null;
  return (
    <nav ref={faixa} className="telas-area no-print lg:hidden" aria-label={`Telas de ${area.nome}`}>
      {area.itens.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.end}>
          {i.label}
        </NavLink>
      ))}
    </nav>
  );
};
