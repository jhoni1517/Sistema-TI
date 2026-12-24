import React, { useEffect, useState } from "react";
import { AvisoDePix } from "./AvisoDePix";
import { CaixaFechado } from "./CaixaFechado";
import { BarraDasAreas, ICONE_DA_AREA, TelasDaArea } from "./BarraDasAreas";
import { agruparPorArea, areaAberta, type Area } from "../lib/menu";
import { Link, NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { BuscaGlobal } from "./BuscaGlobal";
import { AvisoAssinatura } from "./AvisoAssinatura";
import {
  LayoutDashboard,
  Wrench,
  Tags,
  Globe,
  ShieldAlert,
  PackageX,
  Timer,
  Users,
  Package,
  Wallet,
  HandCoins,
  BarChart3,
  Settings,
  Menu,
  LogOut,
  Cloud,
  HardDrive,
  Search,
  CreditCard,
  Building2,
  Receipt,
  PiggyBank,
  CalendarDays,
  ShoppingCart,
  RefreshCw,
  CloudOff,
  AlertTriangle,
  ListChecks,
  Utensils,
  ChefHat,
  Bike,
} from "lucide-react";
import { useApp } from "../store/AppStore";
import { PrimeiroAcesso } from "./PrimeiroAcesso";
import { Sino } from "./Sino";
import { AplicarIndicacao } from "./IndiqueEGanhe";
import { deveAbrirAssistente } from "../lib/onboarding";
import { emDemo } from "../lib/db";
import { MarcaDaLoja } from "./MarcaDaLoja";
import { pode, NOME_PAPEL, type Sessao } from "../lib/auth";
import { temModulo, vocabulario, RAMO_META, type Modulo } from "../lib/ramos";

/**
 * Menu. "modulo" liga o item ao ramo da loja: item sem modulo aparece para
 * todo mundo. É aqui que uma pizzaria deixa de ver "Ordens de Serviço".
 */
const nav: Array<{
  to: string;
  /** Em qual das cinco áreas a tela mora (lib/menu.ts) */
  area: Area;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  recurso: string;
  modulo?: Modulo;
}> = [
  { to: "/", area: "loja", label: "Painel", icon: LayoutDashboard, end: true, recurso: "*" },
  { to: "/ordens", area: "bancada", label: "Ordens de Serviço", icon: Wrench, recurso: "os", modulo: "os" },
  { to: "/bancada", area: "bancada", label: "Modo bancada", icon: Timer, recurso: "os", modulo: "os" },
  { to: "/tabela", area: "bancada", label: "Tabela de serviços", icon: Tags, recurso: "os", modulo: "os" },
  { to: "/orcamentos-site", area: "bancada", label: "Orçamentos do site", icon: Globe, recurso: "os", modulo: "os" },
  /*
   * "Vender", e não "Frente de caixa".
   *
   * Com "Caixa" logo abaixo no mesmo menu, os dois viraram "os dois caixas" —
   * a pergunta chegou assim, do balcão. São telas diferentes: aqui se FAZ a
   * venda (produto, estoque, troco); lá se cuida da GAVETA (abre, fecha,
   * confere, sangria). Um verbo e um substantivo separam melhor que dois
   * nomes que dividem a mesma palavra.
   */
  { to: "/pdv", area: "balcao", label: "Vender", icon: ShoppingCart, recurso: "caixa", modulo: "pdv" },
  { to: "/mesas", area: "balcao", label: "Comandas", icon: Utensils, recurso: "caixa", modulo: "mesas" },
  { to: "/cozinha", area: "balcao", label: "Cozinha", icon: ChefHat, recurso: "caixa", modulo: "producao" },
  { to: "/entrega", area: "balcao", label: "Entrega", icon: Bike, recurso: "caixa", modulo: "delivery" },
  { to: "/agenda", area: "loja", label: "Agenda", icon: CalendarDays, recurso: "*" },
  // Sem `modulo`: rotina do dia serve a qualquer loja, e o próprio
  // ramos.ts diz que módulo que todo mundo usa não precisa de interruptor.
  { to: "/checklist", area: "loja", label: "Checklist diário", icon: ListChecks, recurso: "*" },
  { to: "/clientes", area: "balcao", label: "Clientes", icon: Users, recurso: "clientes" },
  { to: "/estoque", area: "estoque", label: "Estoque", icon: Package, recurso: "estoque" },
  { to: "/trocas", area: "estoque", label: "Trocas com fornecedor", icon: PackageX, recurso: "estoque", modulo: "os" },
  { to: "/caixa", area: "dinheiro", label: "Caixa", icon: Wallet, recurso: "caixa" },
  { to: "/a-receber", area: "dinheiro", label: "A Receber (Fiado)", icon: HandCoins, recurso: "fiado" },
  { to: "/contas", area: "dinheiro", label: "Contas a Pagar", icon: Receipt, recurso: "caixa" },
  { to: "/renda", area: "dinheiro", label: "Renda fixa", icon: PiggyBank, recurso: "caixa" },
  { to: "/relatorios", area: "dinheiro", label: "Relatórios", icon: BarChart3, recurso: "relatorios" },
  // Só o dono: nenhum outro papel tem o recurso "auditoria".
  { to: "/auditoria", area: "loja", label: "Auditoria", icon: ShieldAlert, recurso: "auditoria" },
  { to: "/assinatura", area: "loja", label: "Assinatura", icon: CreditCard, recurso: "config" },
  { to: "/config", area: "loja", label: "Configurações", icon: Settings, recurso: "config" },
];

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
  // Trocar de tela começa do alto. Com atalho embaixo, quem estava no fim de
  // uma lista abria a próxima tela pelo meio, sem ver o título nem o total.
  // As chaves são de propósito: no Chrome novo `scrollTo` DEVOLVE uma promessa,
  // e o React trataria o que volta do efeito como função de limpeza e cairia.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [local.pathname]);
  const [open, setOpen] = useState(false);
  const [busca, setBusca] = useState(false);
  const navigate = useNavigate();

  /**
   * Com o menu aberto no celular, a página de trás não pode rolar.
   *
   * Sem isto acontece a "rolagem em cadeia": o dedo rola a lista da esquerda,
   * ela acaba, e o navegador continua rolando o conteúdo de trás. Você fecha
   * o menu e a tela está em outro lugar, sem ter pedido nada.
   *
   * Trava por posição fixa em vez de overflow:hidden porque o Safari do
   * iPhone ignora o segundo. Guardar e devolver o scrollY evita o pulo para
   * o topo ao fechar.
   */
  useEffect(() => {
    if (!open) return;
    const y = window.scrollY;
    const corpo = document.body.style;
    const anterior = { position: corpo.position, top: corpo.top, width: corpo.width };
    corpo.position = "fixed";
    corpo.top = `-${y}px`;
    corpo.width = "100%";
    return () => {
      corpo.position = anterior.position;
      corpo.top = anterior.top;
      corpo.width = anterior.width;
      window.scrollTo(0, y);
    };
  }, [open]);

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

  const itens = nav
    .filter((item) => item.recurso === "*" || pode(sessao?.perfil?.papel, item.recurso))
    // Módulo que não é do ramo desta loja nem aparece no menu
    .filter((item) => !item.modulo || temModulo(ramo, item.modulo))
    .map((item) =>
      // "Ordens de Serviço" numa pizzaria seria ridículo; o nome do
      // documento central vem do ramo.
      item.to === "/ordens"
        ? { ...item, label: vocabulario(ramo).ordemPlural }
        : item
    )
    .concat(
      // Só quem administra o sistema enxerga o painel de lojas
      sessao?.perfil?.super_admin
        ? [{ to: "/lojas", area: "loja", label: "Lojas assinantes", icon: Building2, recurso: "*" }]
        : []
    );

  const areas = agruparPorArea(itens);
  const area = areaAberta(areas, local.pathname);

  return (
    <div
      className="ponte flex min-h-screen bg-papel"
      // O Cartaz e o Talão mudam de cor conforme a tela
      data-rota={local.pathname.split("/")[1] || "painel"}
    >
      {/* Pix pelo link que caiu com o sistema aberto. Ver AvisoDePix. */}
      <AvisoDePix />
      <CaixaFechado />
      <AplicarIndicacao dono={sessao?.perfil?.papel === "dono"} />
      {assistente && <PrimeiroAcesso onFechar={() => setAssistenteFechado(true)} />}
      {/* Overlay mobile */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-stone-950/50 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        // overscroll-contain corta a rolagem em cadeia: chegando ao fim da
        // lista, o gesto morre aqui em vez de arrastar a página de trás.
        /*
         * LETRA MAIOR NO CELULAR — relatado do balcão: "tem gente sofrendo
         * para ver".
         *
         * O tamanho cresce só até o `lg`, que é onde a lateral deixa de ser
         * gaveta e vira coluna fixa: no computador ela divide espaço com o
         * conteúdo e engordar a fonte ali roubaria a tela de trabalho. No
         * celular a gaveta cobre tudo enquanto está aberta, então o espaço é
         * de graça.
         *
         * A largura acompanha a fonte. Só aumentar a letra faria "Ordens de
         * Serviço" e "A Receber (Fiado)" quebrarem em duas linhas ou serem
         * cortados pelo `truncate` — e nome cortado é pior que nome pequeno.
         */
        className={`menu-lado fixed inset-y-0 left-0 z-40 flex w-72 transform flex-col overflow-y-auto overscroll-contain bg-menu text-menu-texto transition-transform lg:w-64 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center gap-2 border-b border-menu-2 px-5">
          <MarcaDaLoja logoUrl={config.logoUrl} tamanho={36} />
          <div className="truncate">
            <p className="truncate text-base font-bold text-white lg:text-sm">
              {config.nomeLoja}
            </p>
            <p className="flex items-center gap-1 text-xs text-menu-suave lg:text-[11px]">
              {online ? (
                <>
                  <Cloud size={11} /> Nuvem
                </>
              ) : (
                <>
                  <HardDrive size={11} /> Local
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 gap-2 px-3 pt-3">
          <button
            onClick={() => setBusca(true)}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-menu-2 px-3 py-2.5 text-base text-menu-suave hover:bg-menu-3 hover:text-menu-texto lg:py-2 lg:text-sm"
          >
            <Search className="h-[18px] w-[18px] shrink-0 lg:h-4 lg:w-4" />
            <span className="flex-1 text-left">Buscar...</span>
            <span className="hidden rounded border border-menu-3 px-1.5 py-0.5 text-[10px] lg:inline">
              Ctrl K
            </span>
          </button>
          <Sino variante="menu" />
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {/* No computador: as áreas, e só a aberta mostra as telas dela.
              No celular a gaveta é o índice inteiro, com a área de título. */}
          {areas.map((a) => {
            const Icone = ICONE_DA_AREA[a.k];
            const aberta = a.k === area?.k;
            const sozinha = a.itens.length === 1;
            return (
              <div key={a.k} className="menu-area">
                <p className="px-3 pb-1 pt-4 text-sm font-semibold text-menu-suave lg:hidden">{a.nome}</p>
                <Link
                  to={a.itens[0].to}
                  aria-current={aberta && sozinha ? "page" : undefined}
                  className={`hidden items-center gap-3 rounded-lg px-3 py-3 text-base font-semibold transition-colors lg:flex ${
                    aberta && sozinha
                      ? "bg-brand-600 text-white"
                      : aberta
                        ? "text-white"
                        : "text-menu-texto hover:bg-menu-2 hover:text-white"
                  }`}
                >
                  <Icone className="h-5 w-5 shrink-0" />
                  {a.nome}
                </Link>
                <div className={aberta && !sozinha ? "lg:mb-2 lg:ml-5 lg:border-l lg:border-menu-3 lg:pl-2" : "lg:hidden"}>
                  {a.itens.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-3 py-3 text-base font-medium transition-colors lg:py-2 lg:text-sm ${
                          isActive
                            ? "bg-brand-600 text-white"
                            : "text-menu-texto hover:bg-menu-2 hover:text-white"
                        }`
                      }
                    >
                      {/* Altura e largura pelo CSS vencem o width/height que o
                          ícone escreve como atributo, então ele cresce junto
                          com a letra. */}
                      <item.icon className="h-5 w-5 shrink-0 lg:hidden" />
                      {item.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        {/* mt-auto em vez de absolute bottom-0: numa tela baixa o bloco
            absoluto cobria os últimos itens do menu, e eles ficavam
            inalcançáveis porque a lista também não rolava. */}
        <div className="mt-auto shrink-0 border-t border-menu-2 p-3">
          {sessao && (
            <div className="mb-2 px-3">
              <p className="truncate text-sm font-semibold text-menu-texto lg:text-xs">
                {sessao.perfil?.nome || sessao.email}
              </p>
              <p className="text-xs text-menu-suave lg:text-[11px]">
                {sessao.perfil ? NOME_PAPEL[sessao.perfil.papel] : "sem perfil"}
              </p>
            </div>
          )}
          {/* Buscar dado novo sem recarregar a página. Antes só acontecia ao
              trocar de aba, e quem fica com a tela aberta no balcão não via
              o que outro aparelho lançou. */}
          <button
            onClick={() => reload()}
            disabled={loading}
            className="mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-3 text-base font-medium text-menu-texto hover:bg-menu-2 hover:text-white disabled:opacity-40 lg:py-2.5 lg:text-sm"
          >
            <RefreshCw className={`h-5 w-5 shrink-0 lg:h-[18px] lg:w-[18px] ${loading ? "animate-spin" : ""}`} />
            {loading ? "Atualizando..." : "Atualizar dados"}
          </button>
          <button
            onClick={() => {
              onLogout();
              navigate("/");
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-base font-medium text-menu-texto hover:bg-menu-2 hover:text-white lg:py-2.5 lg:text-sm"
          >
            <LogOut className="h-5 w-5 shrink-0 lg:h-[18px] lg:w-[18px]" />
            Sair
          </button>
        </div>
      </aside>

      {/* Conteúdo */}
      <div className="flex min-w-0 flex-1 flex-col">
        {!onCriarConta && <AvisoAssinatura />}
        {/* Faixa e cabeçalho grudam juntos: dois "sticky top-0" um em cima
            do outro, o cabeçalho cobria a faixa ao rolar. */}
        <div className="sticky top-0 z-20 no-print">
        {onCriarConta && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-sinal px-4 py-2 text-center text-sm font-semibold text-white">
            <span>Você está numa loja de exemplo.</span>
            <button onClick={onCriarConta} className="rounded bg-white/15 px-2 py-0.5 underline underline-offset-2 hover:bg-white/25">
              Criar minha conta grátis
            </button>
          </div>
        )}
        <header className="topo-celular flex h-16 items-center gap-3 border-b border-linha bg-cartao px-4 lg:hidden no-print">
          <button
            onClick={() => setOpen(true)}
            aria-label="Abrir menu"
            className="alvo-toque -ml-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
          >
            <Menu size={22} />
          </button>
          {/* A loja no topo do celular também: é a tela que fica aberta o
              dia inteiro no balcão. */}
          <MarcaDaLoja logoUrl={config.logoUrl} tamanho={30} />
          <span className="flex-1 truncate font-bold text-slate-800">{config.nomeLoja}</span>
          <button
            onClick={() => reload()}
            className="alvo-toque rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40"
            title="Atualizar dados"
            aria-label="Atualizar dados"
            disabled={loading}
          >
            <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
          </button>
          <Sino variante="topo" />
          <button
            onClick={() => setBusca(true)}
            className="alvo-toque -mr-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            title="Buscar"
            aria-label="Buscar"
          >
            <Search size={20} />
          </button>
        </header>
        </div>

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
        <TelasDaArea area={area} caminho={local.pathname} />
        <main
          key={local.pathname}
          /* A folga de baixo respeita a barra do sistema: sem ela, o último
             botão da lista fica embaixo da barrinha do iPhone. */
          className="entra-pagina flex-1 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 lg:p-8">
          <Outlet />
        </main>
        <BarraDasAreas areas={areas} aberta={area?.k} />
      </div>

      <BuscaGlobal aberto={busca} onClose={() => setBusca(false)} />
    </div>
  );
};
