import React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { paraNumero, paraDinheiro, paraTexto, textoDigitado } from "../lib/format";

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
  footer?: React.ReactNode;
}> = ({ open, onClose, title, children, maxWidth = "max-w-2xl", footer }) => {
  if (!open) return null;
  /*
   * O modal cabe na tela, sempre.
   *
   * Antes o corpo tinha altura máxima de 70vh e o resto era margem, cabeçalho
   * e rodapé por fora dessa conta. Num celular de 740px isso dava um modal de
   * 788px: o rodapé com "Cancelar" e "Salvar" nascia 48px ABAIXO da borda,
   * escondido atrás da barra de navegação do Android. Medido, não achismo.
   *
   * Duas correções, e as duas são necessárias:
   *
   * 1. `dvh` no lugar de `vh`. No celular, `vh` é a tela COM a barra do
   *    navegador escondida — uma altura que nem sempre existe. `dvh` é a que
   *    está valendo agora.
   * 2. Coluna flexível: cabeçalho e rodapé fixos, e só o miolo rola. Com a
   *    altura total travada na tela, o rodapé não tem para onde escapar.
   *
   * O `env(safe-area-inset-bottom)` afasta o rodapé da barrinha do iPhone.
   *
   * E vai para o <body> por portal, não para onde o React o renderizaria:
   * `position: fixed` deixa de valer para a TELA assim que qualquer pai tem
   * transform, filter ou contain — e um pai desses aparece sozinho, vindo de
   * uma animação de entrada. Era exatamente isso que prendia o modal dentro
   * do <main>, 64px abaixo do topo. Consertar a animação resolveu hoje; o
   * portal resolve também a próxima animação que alguém acrescentar sem
   * saber disto.
   */
  return createPortal(
    <div className="ponte fixed inset-0 z-50 flex items-start justify-center bg-stone-950/60 p-3 sm:p-4">
      <div
        className={`janela flex max-h-[calc(100dvh-1.5rem)] w-full ${maxWidth} flex-col rounded-md border border-linha bg-cartao shadow-2xl sm:max-h-[calc(100dvh-2rem)]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
          {/* Trunca em vez de quebrar em duas linhas: "Ordem de Serviço
              OS00013" comia uma linha inteira do modal no celular. */}
          <h3 className="truncate text-base font-bold text-tinta sm:text-lg">{title}</h3>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="alvo-toque shrink-0 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">{children}</div>
        {footer && (
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-3 sm:px-6 sm:py-4">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export const Field: React.FC<{
  label: string;
  children: React.ReactNode;
  className?: string;
}> = ({ label, children, className = "" }) => (
  <div className={className}>
    <label className="label">{label}</label>
    {children}
  </div>
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  hint?: string;
}> = ({ icon, title, hint }) => (
  <div className="flex flex-col items-center justify-center rounded-md border-2 border-dashed border-linha py-16 text-center">
    <div className="mb-3 text-linha">{icon}</div>
    <p className="font-semibold text-slate-600">{title}</p>
    {hint && <p className="mt-1 text-sm text-slate-400">{hint}</p>}
  </div>
);

export const SectionTitle: React.FC<{
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="titulo-tela mb-5 flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 className="text-2xl font-bold text-tinta">{title}</h1>
      {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
    </div>
    {action}
  </div>
);

/**
 * Campo numérico que deixa apagar o zero.
 *
 * Com `<input type="number">` controlado por `value={n}` e
 * `onChange={e => set(+e.target.value)}`, apagar o conteúdo virava zero na
 * mesma tecla — `+""` é 0 — e o campo reescrevia "0" na tela. Para trocar um
 * valor era preciso digitar outro número ANTES de apagar o antigo.
 *
 * Aqui o texto digitado é guardado como texto enquanto o campo está em uso,
 * e só vira número para quem chama. Campo vazio devolve `undefined`, e a
 * tela decide se isso é zero ou "não informado" — as duas coisas existem.
 *
 * É `type="text"` com `inputMode="decimal"` de propósito: o teclado do
 * celular é o mesmo, e some o comportamento do `type="number"` de mudar o
 * valor quando a roda do mouse passa por cima do campo.
 */
export const InputNumero: React.FC<{
  value?: number | null;
  onChange: (v: number | undefined) => void;
  className?: string;
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  min?: number;
  max?: number;
  onBlur?: () => void;
  /** Campo de dinheiro: "1.234" é mil duzentos e trinta e quatro */
  dinheiro?: boolean;
}> = ({ value, onChange, className, placeholder, autoFocus, disabled, min, max, onBlur, dinheiro }) => {
  const ler = dinheiro ? paraDinheiro : paraNumero;
  const [texto, setTexto] = React.useState(() => paraTexto(value ?? undefined));

  // Só reescreve o campo quando o valor de fora REALMENTE mudou. Sem esta
  // guarda, digitar "1," seria substituído por "1" a cada tecla.
  React.useEffect(() => {
    const atual = ler(texto);
    const vindo = value === null ? undefined : value;
    if (atual !== vindo) setTexto(paraTexto(vindo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const digitou = (bruto: string) => {
    // Tira a letra e o zero à esquerda. Ver textoDigitado em lib/format.ts:
    // "05" ficava na tela porque o campo só se reescreve quando o NÚMERO
    // muda, e 05 e 5 são o mesmo número.
    const limpo = textoDigitado(bruto, texto);
    setTexto(limpo);
    const n = ler(limpo);
    if (n === undefined) return onChange(undefined);
    if (min !== undefined && n < min) return onChange(min);
    if (max !== undefined && n > max) return onChange(max);
    onChange(n);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      className={className || "input"}
      placeholder={placeholder}
      autoFocus={autoFocus}
      disabled={disabled}
      value={texto}
      onChange={(e) => digitou(e.target.value)}
      /*
       * Campo zerado abre com o conteúdo selecionado.
       *
       * Tirar o zero à esquerda resolve quem digita no FIM do campo. Quem
       * toca no começo digitaria "50" quando quis 5 — e no celular o dedo
       * cai onde cai. Com o "0" selecionado, a primeira tecla substitui e
       * os dois casos acabam no mesmo lugar.
       *
       * Só quando está zerado: selecionar um valor já digitado faria a
       * pessoa perdê-lo inteiro ao tocar para corrigir um dígito.
       */
      onFocus={(e) => {
        if (paraNumero(texto) === 0) e.currentTarget.select();
      }}
      onBlur={() => {
        // Ao sair do campo, normaliza a exibição: "5," vira "5", e o que
        // ficou fora do limite aparece já corrigido.
        const n = paraNumero(texto);
        setTexto(paraTexto(n === undefined ? undefined : (value ?? n)));
        onBlur?.();
      }}
    />
  );
};
