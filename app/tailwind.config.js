/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // A cor de destaque vem de variáveis CSS (trocáveis em tempo real)
        brand: {
          50: "rgb(var(--brand-50) / <alpha-value>)",
          100: "rgb(var(--brand-100) / <alpha-value>)",
          200: "rgb(var(--brand-200) / <alpha-value>)",
          300: "rgb(var(--brand-300) / <alpha-value>)",
          400: "rgb(var(--brand-400) / <alpha-value>)",
          500: "rgb(var(--brand-500) / <alpha-value>)",
          600: "rgb(var(--brand-600) / <alpha-value>)",
          700: "rgb(var(--brand-700) / <alpha-value>)",
          800: "rgb(var(--brand-800) / <alpha-value>)",
          900: "rgb(var(--brand-900) / <alpha-value>)",
        },
        // Tokens do balcão — docs/DESIGN.md. Variáveis em index.css.
        papel: "rgb(var(--papel) / <alpha-value>)",
        cartao: "rgb(var(--cartao) / <alpha-value>)",
        concreto: "rgb(var(--concreto) / <alpha-value>)",
        linha: "rgb(var(--linha) / <alpha-value>)",
        tinta: {
          DEFAULT: "rgb(var(--tinta) / <alpha-value>)",
          suave: "rgb(var(--tinta-suave) / <alpha-value>)",
        },
        sinal: {
          DEFAULT: "rgb(var(--sinal) / <alpha-value>)",
          tinta: "rgb(var(--sinal-tinta) / <alpha-value>)",
        },
        etiqueta: {
          DEFAULT: "rgb(var(--etiqueta) / <alpha-value>)",
          tinta: "rgb(var(--etiqueta-tinta, 23 32 30) / <alpha-value>)",
        },
        // Menu lateral: acompanha o fundo escolhido em Configurações
        menu: {
          DEFAULT: "rgb(var(--menu) / <alpha-value>)",
          2: "rgb(var(--menu-2) / <alpha-value>)",
          3: "rgb(var(--menu-3) / <alpha-value>)",
          texto: "rgb(var(--menu-texto) / <alpha-value>)",
          suave: "rgb(var(--menu-suave) / <alpha-value>)",
          ativo: "rgb(var(--menu-ativo) / <alpha-value>)",
          "ativo-tinta": "rgb(var(--menu-ativo-tinta) / <alpha-value>)",
        },
        status: {
          aberta: "rgb(var(--status-aberta) / <alpha-value>)",
          analise: "rgb(var(--status-analise) / <alpha-value>)",
          aprovacao: "rgb(var(--status-aprovacao) / <alpha-value>)",
          aprovada: "rgb(var(--status-aprovada) / <alpha-value>)",
          reparo: "rgb(var(--status-reparo) / <alpha-value>)",
          peca: "rgb(var(--status-peca) / <alpha-value>)",
          pronta: "rgb(var(--status-pronta) / <alpha-value>)",
          entregue: "rgb(var(--status-entregue) / <alpha-value>)",
          cancelada: "rgb(var(--status-cancelada) / <alpha-value>)",
        },
      },
      // O canto é do fundo escolhido: 2px na Loja, o arredondado de sempre
      // nos outros. `rounded-full` fica de fora (foto, bolinha de status).
      borderRadius: {
        DEFAULT: "min(0.25rem, var(--raio))",
        md: "min(0.375rem, var(--raio))",
        lg: "min(0.5rem, var(--raio))",
        xl: "min(0.75rem, var(--raio))",
        "2xl": "min(1rem, var(--raio))",
      },
      fontFamily: {
        sans: ["var(--fonte)", "system-ui", "sans-serif"],
        // docs/DESIGN.md: a letra também acompanha o fundo escolhido
        grotesca: ["var(--fonte)", "system-ui", "sans-serif"],
        codigo: ["IBM Plex Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
