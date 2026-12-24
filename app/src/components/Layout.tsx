import React, { useEffect, useRef, useState } from "react";
import { AvisoDePix } from "./AvisoDePix";
import { CaixaFechado } from "./CaixaFechado";
import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { BuscaGlobal } from "./BuscaGlobal";
import { AvisoAssinatura } from "./AvisoAssinatura";
import {
  Store,
  Wrench,
  Package,
  Wallet,
  Settings,
  LogOut,
  Cloud,
  HardDrive,
  Search,
  RefreshCw,
  CloudOff,
  AlertTriangle,
  CircleUser,
} from "lucide-react";
import { useApp } from "../store/AppStore";
import { PrimeiroAcesso } from "./PrimeiroAcesso";
import { Sino } from "./Sino";
import { AplicarIndicacao } from "./IndiqueEGanhe";
import { deveAbrirAssistente } from "../lib/onboarding";
import { emDemo } from "../lib/db";
import { MarcaDaLoja } from "./MarcaDaLoja";
import { NOME_PAPEL, type Sessao } from "../lib/auth";
import { RAMO_META } from "../lib/ramos";
import { menuDaLoja, grupoDaRota, type Lugar } from "../lib/menu";

const ICONE: Record<Lugar, typeof Store> = {
  balcao: Store,
  bancada: Wrench,
  estoque: Package,
  dinheiro: Wallet,
  loja: Settings,
};

export const Layout: React.FC<{
  onLogout: () => void;
  sessao?: Sessao;
  /** Só na loja de exemplo: mostra a faixa com o convite para criar conta */
  onCriarConta?: () => void;
}> = ({ onLogout, sessao, onCriarConta }) => {
  const { config, online, erroCarga, loading, reload, pendentes, sincronizar, ramo, ramoAparelho, trocarRamoAparelho, configCarregada, clientes, produtos, ordens, vendas } = useApp();
  const [assistenteFechado, setAssistenteFechado] = useState(false);
  const assistente =
    !assistenteFechado &&
    deveAbrirAssistente({
      configCarregada,
      loading,
      demo: emDemo(),
      dono: sessao?.perfil?.papel === "dono",
      estado: config.primeirosPassos,
      quantos: clientes.length + produtos.length + ordens.length + vendas.length,
    });
  const local = useLocation();
  const menu = menuDaLoja(ramo, sessao?.perfil?.papel, sessao?.perfil?.super_admin);
  const aqui = grupoDaRota(menu, local.pathname);
  /** O quadro com nome, papel, atualizar e sair */
  const [conta, setConta] = useState(false);
  const [busca, setBusca] = useState(false);
  const navigate = useNavigate();

  // A tela aberta precisa aparecer na faixa: com seis telas no Balcão, a
  // sexta ficava escondida à direita no celular e parecia que nada mudou.
  const faixa = useRef<HTMLElement>(null);
  useEffect(() => {
    setConta(false);
    faixa.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [local.pathname]);

  // Atalho Ctrl+K / Cmd+K abre a busca global
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // texto-cru-proposital: tecla do teclado, não texto digitado
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBusca(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="ponte flex min-h-screen flex-col bg-papel">
      {/* Pix pelo link que caiu com o sistema aberto. Ver AvisoDePix. */}
      <AvisoDePix />
      <CaixaFechado />
      <AplicarIndicacao dono={sessao?.perfil?.papel === "dono"} />
      {assistente && <PrimeiroAcesso onFechar={() => setAssistenteFechado(true)} />}
      {!onCriarConta && <AvisoAssinatura />}

      {/* Faixa, topo e telas grudam juntos: três "sticky top-0" separados
          subiriam um por cima do outro ao rolar. */}
      <div className="sticky top-0 z-20 no-print">
        {onCriarConta && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-etiqueta px-4 py-2 text-center text-sm font-semibold text-etiqueta-tinta">
            <span>Você está numa loja de exemplo.</span>
            <button onClick={onCriarConta} className="underline underline-offset-2">
              Criar minha conta grátis
            </button>
          </div>
        )}

        <header className="flex items-stretch bg-menu pl-3 pr-1 text-menu-texto pt-[env(safe-area-inset-top)] sm:pr-3 lg:pl-6">
          <button
            onClick={() => navigate("/")}
            title="Ir para o Painel"
            className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 text-left lg:mr-6 lg:flex-none"
          >
            <MarcaDaLoja logoUrl={config.logoUrl} tamanho={34} />
            <span className="truncate text-lg font-bold lg:max-w-[15rem]">{config.nomeLoja}</span>
          </button>

          {/* No computador os cinco lugares ficam em cima; no celular descem
              para onde o dedão alcança. */}
          <nav aria-label="Lugares da loja" className="hidden flex-1 items-stretch lg:flex">
            {menu.map((g) => (
              <NavLink
                key={g.k}
                to={g.telas[0].to}
                aria-current={aqui?.k === g.k ? "true" : undefined}
                className={`flex items-center px-5 text-base font-bold ${
                  aqui?.k === g.k ? "bg-menu-ativo text-menu-ativo-tinta" : "hover:bg-menu-2"
                }`}
              >
                {g.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center">
            <button
              onClick={() => setBusca(true)}
              className="alvo-toque gap-2 rounded hover:bg-menu-2 xl:!w-auto xl:px-3"
              title="Buscar (Ctrl K)"
              aria-label="Buscar"
            >
              <Search size={20} />
              <span className="hidden text-sm font-semibold xl:inline">Buscar</span>
            </button>
            <Sino />
            <button
              onClick={() => setConta((v) => !v)}
              className="alvo-toque rounded hover:bg-menu-2"
              aria-expanded={conta}
              aria-label="Minha conta"
              title="Minha conta"
            >
              <CircleUser size={21} />
            </button>
          </div>
        </header>

        {/* As telas do lugar aberto */}
        {aqui && aqui.telas.length > 1 && (
          <nav
            ref={faixa}
            aria-label={`Telas de ${aqui.label}`}
            className="flex gap-5 overflow-x-auto border-b border-linha bg-papel px-4 [scrollbar-width:none] sm:px-6 lg:gap-7 lg:px-8"
          >
            {aqui.telas.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end
                className={({ isActive }) =>
                  `flex min-h-[2.75rem] shrink-0 items-center border-b-4 pt-1 text-[15px] ${
                    isActive
                      ? "border-menu-ativo font-bold text-tinta"
                      : "border-transparent font-semibold text-tinta-suave hover:text-tinta"
                  }`
                }
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
        )}

        {conta && (
          <>
            <div className="fixed inset-0" onClick={() => setConta(false)} />
            <div className="absolute right-2 z-10 mt-1 w-64 rounded border border-linha bg-cartao p-2 shadow-xl sm:right-4">
              <div className="border-b border-linha px-3 pb-2 pt-1">
                {sessao && (
                  <>
                    <p className="truncate font-bold text-tinta">{sessao.perfil?.nome || sessao.email}</p>
                    <p className="text-sm text-tinta-suave">
                      {sessao.perfil ? NOME_PAPEL[sessao.perfil.papel] : "sem perfil"}
                    </p>
                  </>
                )}
                <p className="flex items-center gap-1 text-sm text-tinta-suave">
                  {online ? <Cloud size={13} /> : <HardDrive size={13} />}
                  {online ? "Dados na nuvem" : "Só neste aparelho"}
                </p>
              </div>
              {/* Buscar dado novo sem recarregar a página: quem fica com a
                  tela aberta no balcão não via o que outro aparelho lançou. */}
              <button
                onClick={() => reload()}
                disabled={loading}
                className="flex min-h-[2.75rem] w-full items-center gap-3 rounded px-3 font-semibold text-tinta hover:bg-concreto disabled:opacity-50"
              >
                <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
                {loading ? "Atualizando..." : "Atualizar dados"}
              </button>
              <button
                onClick={() => {
                  onLogout();
                  navigate("/");
                }}
                className="flex min-h-[2.75rem] w-full items-center gap-3 rounded px-3 font-semibold text-tinta hover:bg-concreto"
              >
                <LogOut size={18} /> Sair
              </button>
            </div>
          </>
        )}
      </div>

      {/* Conteúdo */}
      <div className="mx-auto flex w-full min-w-0 max-w-[1500px] flex-1 flex-col">
        {/* Visão local ligada: precisa ficar evidente, senão a pessoa acha
            que o sistema mudou sozinho e vai procurar o que não existe. */}
        {ramoAparelho && (
          <div className="mx-4 mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 sm:mx-6 lg:mx-8 no-print">
            <span className="flex-1 text-sm text-blue-800">
              Você está vendo o sistema como <b>{RAMO_META[ramoAparelho].label}</b>.
              É só neste aparelho — a configuração da sua loja não mudou.
            </span>
            <button
              className="btn-secondary !py-1.5 text-xs"
              onClick={() => trocarRamoAparelho(null)}
            >
              Voltar ao normal
            </button>
          </div>
        )}

        {/* Carga incompleta precisa aparecer, e ficar aparecendo. Tela zerada
            sem aviso é indistinguível de sistema que apagou os dados — e o
            susto é o mesmo. */}
        {erroCarga && (
          <div className="mx-4 mt-4 rounded-lg border border-red-200 bg-red-50 p-3 sm:mx-6 lg:mx-8 no-print">
            <p className="flex items-center gap-2 text-sm font-bold text-red-800">
              <AlertTriangle size={16} /> Parte dos dados não carregou
            </p>
            <p className="mt-1 whitespace-pre-line text-sm text-red-700">{erroCarga}</p>
            <p className="mt-1 text-xs text-red-600">
              O que está no banco continua lá. A tela é que está incompleta.
            </p>
            <button className="btn-secondary mt-2 !py-1.5 text-xs" onClick={() => reload()}>
              <RefreshCw size={14} /> Tentar de novo
            </button>
          </div>
        )}

        {/* Venda que não gravou por falta de internet PRECISA estar à vista.
            O cliente já levou a mercadoria e o troco já saiu da gaveta: o
            operador tem que saber que aquilo ainda não existe no banco. */}
        {pendentes > 0 && (
          <div className="mx-4 mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:mx-6 lg:mx-8 no-print">
            <p className="flex items-center gap-2 text-sm font-bold text-amber-800">
              <CloudOff size={16} /> {pendentes} registro(s) esperando internet
            </p>
            <p className="mt-1 text-sm text-amber-700">
              Foram salvos neste aparelho e vão para a nuvem sozinhos quando a conexão
              voltar. Não feche o navegador nem limpe os dados do site até o aviso sumir.
            </p>
            <button className="btn-secondary mt-2 !py-1.5 text-xs" onClick={() => sincronizar()}>
              <RefreshCw size={14} /> Tentar enviar agora
            </button>
          </div>
        )}

        {/* A chave é a rota: sem ela o React reaproveita o nó e a animação
            não roda de novo, então só a primeira troca de tela teria
            transição. */}
        <main
          key={local.pathname}
          /* A folga de baixo é a altura da barra dos cinco lugares: sem ela,
             o último botão da lista fica embaixo da barra. */
          className="entra-pagina flex-1 p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:p-8">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label="Lugares da loja"
        className="fixed inset-x-0 bottom-0 z-20 flex bg-menu pb-[env(safe-area-inset-bottom)] text-menu-texto no-print lg:hidden"
      >
        {menu.map((g) => {
          const Icone = ICONE[g.k];
          const ativo = aqui?.k === g.k;
          return (
            <NavLink
              key={g.k}
              to={g.telas[0].to}
              aria-current={ativo ? "true" : undefined}
              className={`flex min-h-[3.75rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[13px] font-bold ${
                ativo ? "bg-menu-ativo text-menu-ativo-tinta" : ""
              }`}
            >
              <Icone size={21} />
              {g.label}
            </NavLink>
          );
        })}
      </nav>

      <BuscaGlobal aberto={busca} onClose={() => setBusca(false)} />
    </div>
  );
};
