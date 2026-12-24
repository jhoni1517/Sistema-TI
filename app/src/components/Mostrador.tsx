import React, { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../store/AppStore";
import { brl } from "../lib/format";
import { modeloValido } from "../lib/modelos";
import { mostrado, semCifrao, type Mostrado } from "../lib/mostrador";
import type { MovimentoCaixa } from "../lib/types";

/**
 * A peça que cada modelo tem no Painel e no Caixa.
 *
 * É o que separa modelo de "a mesma tela com outra cor": o Ateliê mostra o
 * dia num relógio, o Raio-X num painel de LED, a Bancada num visor com a
 * gaveta aberta, o Cartaz numa oferta e o Talão num cupom saindo da
 * máquina. Os cinco leem a mesma conta, de lib/mostrador.ts.
 *
 * No Balcão não aparece nada: a tela de quem não escolheu modelo não muda.
 */
interface Props {
  movs: MovimentoCaixa[];
  /** O que o número é: "Entrou hoje", "Entrou neste caixa" */
  rotulo: string;
  /** Recado curto ao lado do número: "3 prontos" */
  selo?: { numero: number; texto: string; onClick: () => void };
  /** Situação do caixa, para o carimbo do Talão */
  carimbo?: string;
}

type Peca = Props & { d: Mostrado; loja: string };

export const Mostrador: React.FC<Props> = (p) => {
  const { config } = useApp();
  const modelo = modeloValido(config.modelo);
  const d = useMemo(() => mostrado(p.movs), [p.movs]);
  if (modelo === "balcao") return null;
  const Desenho = PECAS[modelo];
  return (
    <section className="mostrador no-print">
      <Desenho {...p} d={d} loja={config.nomeLoja} />
    </section>
  );
};

/** O recado ao lado do número, quando o modelo não tem uma peça só para ele */
const Selo: React.FC<{ selo?: Props["selo"] }> = ({ selo }) =>
  selo && selo.numero > 0 ? (
    <button className="mostrador-selo" onClick={selo.onClick}>
      <b>{selo.numero}</b> {selo.texto}
    </button>
  ) : null;

const falado = (rotulo: string, d: Mostrado): string =>
  `${rotulo}: ${brl(d.total)}. ${d.formas.map((f) => `${f.nome} ${brl(f.valor)}`).join(", ")}`;

/* ================= ATELIÊ: o relógio ================= */

const ponto = (r: number, graus: number): string => {
  const a = ((graus - 90) * Math.PI) / 180;
  return `${(200 + r * Math.cos(a)).toFixed(2)} ${(200 + r * Math.sin(a)).toFixed(2)}`;
};
/* O metal muda de tom conforme o ângulo, como no bisel canelado de verdade */
const metal = (g: number, k: number): string =>
  `hsl(${31 + k * 3} ${44 - k * 8}% ${(56 + 27 * Math.cos(((g - 40) * Math.PI) / 90) + (k ? -20 : 7)).toFixed(1)}%)`;

const BISEL = Array.from({ length: 144 }, (_, i) => {
  const g = i * 2.5;
  return (
    <path
      key={i}
      d={`M${ponto(171, g)}L${ponto(197, g + 0.15)}L${ponto(197, g + 2.65)}L${ponto(171, g + 2.5)}z`}
      fill={metal(g, i % 2)}
    />
  );
});
const GUILHOCHE = Array.from({ length: 36 }, (_, i) => (
  <ellipse key={i} cx="200" cy="200" rx="148" ry="58" transform={`rotate(${i * 5} 200 200)`} />
));
const TRILHO = Array.from({ length: 60 }, (_, i) => (
  <path key={i} d={`M${ponto(i % 5 ? 160 : 152, i * 6)}L${ponto(166, i * 6)}`} strokeWidth={i % 5 ? 1.1 : 3.4} />
));
const MOSTRADORES = [[108, 224], [292, 224], [200, 294]];

const Relogio: React.FC<Peca> = ({ d, rotulo, selo }) => {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 20000);
    return () => clearInterval(t);
  }, []);
  const min = agora.getMinutes() + agora.getSeconds() / 60;
  const hora = (agora.getHours() % 12) + min / 60;
  const texto = semCifrao(d.total);
  const outros = d.formas[3];
  return (
    <div className="relogio">
      <div className="relogio-caixa">
        <span className="relogio-coroa" />
        <svg viewBox="0 0 400 400" role="img" aria-label={falado(rotulo, d)}>
          <defs>
            <linearGradient id="rl-metal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff0d6" /><stop offset=".35" stopColor="#c8996a" />
              <stop offset=".55" stopColor="#8c5a38" /><stop offset=".75" stopColor="#e9c79c" />
              <stop offset="1" stopColor="#7a4a2c" />
            </linearGradient>
            <radialGradient id="rl-esmalte" cx=".36" cy=".28" r=".85">
              <stop offset="0" stopColor="#fffdf8" /><stop offset=".7" stopColor="#f1e6d6" />
              <stop offset="1" stopColor="#cfbba6" />
            </radialGradient>
            <linearGradient id="rl-vidro" x1="0" y1="0" x2="1" y2="1">
              <stop offset=".08" stopColor="#fff" stopOpacity=".55" />
              <stop offset=".4" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <clipPath id="rl-corte"><circle cx="200" cy="200" r="148" /></clipPath>
          </defs>
          <circle cx="200" cy="200" r="199" fill="#4b2a19" />
          {BISEL}
          <circle cx="200" cy="200" r="171" fill="url(#rl-metal)" />
          <circle cx="200" cy="200" r="168" fill="url(#rl-esmalte)" />
          <g clipPath="url(#rl-corte)" fill="none" stroke="#a8876a" strokeWidth=".55" opacity=".5">{GUILHOCHE}</g>
          <g stroke="#3a1520">{TRILHO}</g>
          <circle cx="200" cy="200" r="148" fill="none" stroke="#3a1520" strokeWidth=".8" />
          <rect x="82" y="74" width="236" height="88" rx="44" fill="#f8f0e4" />
          <g textAnchor="middle" fill="#2b0c16">
            <text x="200" y="98" fontSize="17">{rotulo}</text>
            <text
              x="200" y="146" fontSize="50" className="relogio-numero"
              {...(texto.length > 6 ? { textLength: 196, lengthAdjust: "spacingAndGlyphs" as const } : {})}
            >
              {texto}
            </text>
          </g>
          {d.formas.slice(0, 3).map((f, i) => (
            <g key={f.nome} transform={`translate(${MOSTRADORES[i].join(" ")})`}>
              <circle r="54" fill="url(#rl-metal)" /><circle r="51.5" fill="#efe2d0" />
              {[45, 38, 31, 24, 17].map((r) => (
                <circle key={r} r={r} fill="none" stroke="#b79a7f" strokeWidth=".45" />
              ))}
              <g stroke="#3a1520">
                {Array.from({ length: 11 }, (_, k) => (
                  <path key={k} d={`M0 -49V${k % 5 ? -45 : -42}`} strokeWidth={k % 5 ? 0.9 : 2} transform={`rotate(${-125 + k * 25})`} />
                ))}
              </g>
              <g className="relogio-agulha" style={{ transform: `rotate(${-125 + 250 * Math.min(1, f.valor / (d.total || 1))}deg)` }}>
                <path d="M-2 7L0 -41L2 7z" fill="#17317f" />
              </g>
              <circle r="4.5" fill="url(#rl-metal)" />
              <rect x="-38" y="9" width="76" height="35" rx="8" fill="#f8f0e4" />
              <g textAnchor="middle" fill="#2b0c16">
                <text y="23" fontSize="14.5">{f.nome}</text>
                <text y="40" fontSize={f.valor >= 10000 ? 15 : 18} className="relogio-numero">{semCifrao(f.valor)}</text>
              </g>
            </g>
          ))}
          <path d="M200 38l-9-19h18z" fill="#b3122f" stroke="#fff6e8" transform={`rotate(${hora * 30} 200 200)`} />
          <path d="M200 42l-4-23h8z" fill="#17317f" stroke="#fff6e8" strokeWidth=".8" transform={`rotate(${min * 6} 200 200)`} />
          <circle cx="200" cy="200" r="168" fill="url(#rl-vidro)" pointerEvents="none" />
        </svg>
      </div>
      <div className="relogio-lado">
        <ul>
          {d.formas.map((f) => (
            <li key={f.nome}>{f.nome}<b>{brl(f.valor)}</b></li>
          ))}
        </ul>
        {outros && <p>Outras formas: {brl(outros.valor)}</p>}
        <Selo selo={selo} />
      </div>
    </div>
  );
};

/* ================= RAIO-X: a parede de LED ================= */

const PainelLed: React.FC<Peca> = ({ d, rotulo, selo }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const brilho = useRef<Float32Array | null>(null);
  const chave = `${d.total}|${d.porHora.join(",")}`;

  useEffect(() => {
    const c = ref.current;
    const x = c?.getContext("2d");
    if (!c || !x) return;
    let quadro = 0;
    let ondas: Array<{ x: number; y: number; t: number }> = [];
    let ultimoToque = 0;
    const parado = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const montar = () => {
      cancelAnimationFrame(quadro);
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const passo = w < 600 ? 4.6 : 7;
      const col = Math.floor(w / passo);
      const lin = Math.floor(h / passo);
      c.width = w * dpr;
      c.height = h * dpr;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);

      // O número é escrito numa tela do tamanho da grade; cada ponto dela
      // acende uma lâmpada.
      const o = document.createElement("canvas");
      o.width = col;
      o.height = lin;
      const k = o.getContext("2d", { willReadFrequently: true });
      if (!k) return;
      const texto = semCifrao(d.total);
      const alto = lin * 0.62;
      const letra = (t: number) => `800 ${t}px Geist, "Helvetica Neue", Arial, sans-serif`;
      k.font = letra(alto);
      const larg = k.measureText(texto).width;
      k.font = letra(larg > col * 0.9 ? (alto * col * 0.9) / larg : alto);
      k.fillStyle = "#fff";
      k.textAlign = "center";
      k.fillText(texto, col / 2, alto / 2 + k.measureText(texto).actualBoundingBoxAscent / 2 + 1);
      const px = k.getImageData(0, 0, col, lin).data;
      const alvo = new Float32Array(col * lin);
      const quente = new Uint8Array(col * lin);
      for (let i = 0; i < alvo.length; i++) alvo[i] = px[i * 4 + 3] / 255;

      // Barras do horário: só o trecho do dia que tem movimento, no mínimo
      // das 8 às 18.
      const usadas = d.porHora.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
      const de = Math.min(8, ...usadas);
      const ate = Math.max(18, ...usadas);
      const horas = d.porHora.slice(de, ate + 1);
      const maior = Math.max(...horas, 1);
      const lb = Math.floor((col * 0.9) / horas.length);
      const x0 = Math.floor((col - lb * horas.length) / 2);
      horas.forEach((v, i) => {
        const n = Math.max(1, Math.round((v / maior) * lin * 0.26));
        for (let a = 0; a < n; a++)
          for (let b = 0; b < lb - 1; b++) {
            const q = (lin - 2 - a) * col + x0 + i * lb + b;
            alvo[q] = v ? 0.95 : 0.4;
            quente[q] = v === maior && v > 0 ? 1 : 0;
          }
      });

      if (brilho.current?.length !== col * lin) brilho.current = new Float32Array(col * lin);
      const luz = brilho.current;
      const comeco = performance.now();
      let antes = 0;

      /*
       * O painel anima e PARA. A tela do balcão fica aberta o dia inteiro, e
       * desenhar três mil lâmpadas trinta vezes por segundo até a noite
       * esquenta o aparelho e come a bateria por um enfeite.
       */
      const desenhar = (t: number) => {
        if (t - antes < 30) { quadro = requestAnimationFrame(desenhar); return; }
        antes = t;
        x.fillStyle = "#0a0a0a";
        x.fillRect(0, 0, w, h);
        ondas = ondas.filter((q) => t - q.t < 1500);
        for (let j = 0; j < lin; j++)
          for (let i = 0; i < col; i++) {
            const q = j * col + i;
            luz[q] += (alvo[q] - luz[q]) * (parado ? 1 : 0.16);
            const cx = i * passo + passo / 2;
            const cy = j * passo + passo / 2;
            let b = Math.max(luz[q], parado ? 0.13 : 0.1 + 0.06 * Math.sin(i * 0.22 + t * 0.0011) * Math.cos(j * 0.3 - t * 0.0008));
            let v = quente[q] === 1;
            let onda = 0;
            for (const r of ondas) {
              const dist = Math.hypot(cx - r.x, cy - r.y) - (t - r.t) * 0.42;
              if (dist > -34 && dist < 6) onda = Math.max(onda, (1 - (t - r.t) / 1500) * (1 + dist / 40));
            }
            if (onda > 0.05) { v = b < 0.5 || v; b = Math.max(b, onda * 0.95); }
            x.fillStyle = v ? `rgba(255,56,28,${Math.min(1, b + 0.1)})` : `rgba(255,255,255,${b})`;
            x.beginPath();
            x.arc(cx, cy, passo * (0.2 + 0.24 * b), 0, 7);
            x.fill();
          }
        if (!parado && (t - comeco < 2500 || ondas.length)) quadro = requestAnimationFrame(desenhar);
      };
      c.onpointerdown = c.onpointermove = (e) => {
        if (parado || (e.type === "pointermove" && e.timeStamp - ultimoToque < 160)) return;
        ultimoToque = e.timeStamp;
        const r = c.getBoundingClientRect();
        const dormindo = ondas.length === 0;
        ondas.push({ x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() });
        if (dormindo) { cancelAnimationFrame(quadro); quadro = requestAnimationFrame(desenhar); }
      };
      quadro = requestAnimationFrame(desenhar);
    };

    montar();
    // A letra chega depois da primeira pintura: sem refazer, o número fica
    // na letra reserva até a próxima venda.
    let vivo = true;
    void document.fonts?.load('800 40px "Geist"').then(() => vivo && montar()).catch(() => undefined);
    const olho = new ResizeObserver(montar);
    olho.observe(c);
    return () => { vivo = false; cancelAnimationFrame(quadro); olho.disconnect(); };
    // `chave` resume o que é desenhado; `d` muda de identidade à toa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  return (
    <div className="led">
      <div className="led-topo"><span>{rotulo}</span><Selo selo={selo} /></div>
      <canvas ref={ref} role="img" aria-label={falado(rotulo, d)} />
      <div className="led-formas">
        {d.formas.map((f) => (
          <div key={f.nome}>{f.nome}<b>{semCifrao(f.valor)}</b></div>
        ))}
      </div>
    </div>
  );
};

/* ================= BANCADA: visor e gaveta ================= */

/* Segmentos do visor, na ordem a b c d e f g */
const SEGMENTOS = ["M3 1h12l-3 3H6z", "M17 3v11l-2 1-2-2V6z", "M17 18v11l-4-3v-7l2-2z", "M3 31h12l-3-3H6z", "M1 18l2-1 2 2v7l-4 3z", "M1 3l4 3v7l-2 2-2-1z", "M4 16l2-2h6l2 2-2 2H6z"];
const ACESOS: Record<string, string> = {
  "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc",
  "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg",
};

const Visor: React.FC<{ valor: number }> = ({ valor }) => {
  let pos = 0;
  const partes = [...semCifrao(valor)].map((c, i) => {
    const x = pos;
    if (!ACESOS[c]) {
      pos += 8;
      return <path key={i} d={c === "," ? `M${x + 1} 28h4v4l-3 4z` : `M${x + 1} 28h4v4h-4z`} />;
    }
    pos += 22;
    return (
      <g key={i} transform={`translate(${x} 0)`}>
        {SEGMENTOS.map((s, k) => (
          <path key={k} d={s} opacity={ACESOS[c].includes("abcdefg"[k]) ? 1 : 0.07} />
        ))}
      </g>
    );
  });
  return (
    <svg className="visor-numero" viewBox={`-2 0 ${pos + 2} 37`} aria-hidden="true">
      <g transform="skewX(-5) translate(3 0)">{partes}</g>
    </svg>
  );
};

const NOTAS: Record<string, string> = { Dinheiro: "#3f9b5b", Cartão: "#d9803a", Pix: "#2aa39a", Outros: "#8d6fc0" };

const GavetaAberta: React.FC<Peca> = ({ d, rotulo, selo }) => {
  const maior = Math.max(...d.formas.map((f) => f.valor), 1);
  return (
    <div className="gaveta">
      <div className="visor" role="img" aria-label={falado(rotulo, d)}>
        <p>{rotulo}<span>R$</span></p>
        <Visor valor={d.total} />
      </div>
      <div className="gaveta-notas" style={{ gridTemplateColumns: `repeat(${d.formas.length}, 1fr)` }}>
        {d.formas.map((f) => (
          <div key={f.nome}>
            <i style={{ height: `${8 + (f.valor / maior) * 46}%`, background: NOTAS[f.nome] }} />
            <p>{f.nome}<b>{semCifrao(f.valor)}</b></p>
          </div>
        ))}
      </div>
      <span className="gaveta-puxador" />
      <Selo selo={selo} />
    </div>
  );
};

/* ================= CARTAZ: a oferta ================= */

const ESTRELA = (() => {
  let c = "";
  for (let i = 0; i < 36; i++) {
    const r = i % 2 ? 39 : 50;
    const a = (i * Math.PI) / 18;
    c += `${i ? "L" : "M"}${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
  }
  return `${c}z`;
})();
const FAIXAS: Record<string, string> = { Dinheiro: "#0a7a34", Cartão: "#0a35b0", Pix: "#111111", Outros: "#8a1f86" };

/** Preço de cartaz: cifrão e centavos pequenos no alto */
const Preco: React.FC<{ valor: number }> = ({ valor }) => {
  const [inteiro, centavos] = semCifrao(valor).split(",");
  return <span className="preco"><small>R$</small>{inteiro}<sup>{centavos}</sup></span>;
};

const Oferta: React.FC<Peca> = ({ d, rotulo, selo }) => {
  // O ponto do milhar ocupa metade de um algarismo
  const grande = [...semCifrao(d.total).split(",")[0]].reduce((s, c) => s + (c === "." ? 0.5 : 1), 0);
  return (
    <div className="oferta">
      <div className="oferta-topo">
        <h2>{rotulo}</h2>
        {selo && selo.numero > 0 && (
          <button className="oferta-selo" onClick={selo.onClick}>
            <svg viewBox="0 0 100 100" aria-hidden="true"><path d={ESTRELA} fill="#0a35b0" /></svg>
            <span><b>{selo.numero}</b>{selo.texto}</span>
          </button>
        )}
        <div className="oferta-preco" style={{ "--c": grande } as React.CSSProperties} role="img" aria-label={falado(rotulo, d)}>
          <Preco valor={d.total} />
        </div>
      </div>
      <div className="oferta-formas">
        {d.formas.map((f) => (
          <div key={f.nome} style={{ background: FAIXAS[f.nome], flexGrow: 1 + (d.total ? (f.valor / d.total) * 2 : 0) }}>
            {f.nome}<b>{semCifrao(f.valor)}</b>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ================= TALÃO: o cupom ================= */

const Cupom: React.FC<Peca> = ({ d, rotulo, selo, carimbo, loja }) => (
  <div className="cupom">
    <span className="cupom-boca" />
    <div className="cupom-papel" role="img" aria-label={falado(rotulo, d)}>
      <p className="cupom-loja">{loja}</p>
      <p className="cupom-data">{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" })}</p>
      {d.formas.map((f) => (
        <p key={f.nome} className="cupom-linha"><span>{f.nome}</span><i /><span>{semCifrao(f.valor)}</span></p>
      ))}
      <p className="cupom-total"><span>{rotulo}</span><span>{semCifrao(d.total)}</span></p>
      {carimbo && <span className="cupom-carimbo">{carimbo}</span>}
    </div>
    <Selo selo={selo} />
  </div>
);

const PECAS = { atelie: Relogio, raiox: PainelLed, bancada: GavetaAberta, cartaz: Oferta, talao: Cupom };
