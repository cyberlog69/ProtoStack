import type { Config } from "tailwindcss";

/**
 * The console palette. `slate` and `indigo` are remapped rather than replaced
 * so every existing surface and control picks up the graphite/lime theme
 * without losing contrast: indigo-600 stays dark enough for white button text,
 * while indigo-300/400 become the bright signal lime used for icons and labels.
 */
const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        slate: {
          100: "#e8eff4",
          200: "#d6e0e7",
          300: "#b9c7d1",
          400: "#94a6b3",
          500: "#6f8290",
          600: "#43525d",
          700: "#2b3a45",
          800: "#1a262f",
          900: "#0d151c",
          950: "#060a0e",
        },
        indigo: {
          50: "#f7fee7",
          100: "#ecfccb",
          200: "#e3fbb8",
          300: "#bef264",
          400: "#a3e635",
          500: "#4f7a0d",
          600: "#3f6212",
          700: "#365314",
          800: "#22330a",
          900: "#16220a",
          950: "#0b1204",
        },
        console: {
          bg: "#05080b",
          panel: "#0a1117",
          raised: "#0e1720",
          line: "#1c2a34",
          strong: "#2b3d49",
          text: "#e8eff4",
          muted: "#93a5b1",
          dim: "#6d8090",
          lime: "#b8f36b",
          limeDeep: "#3f6212",
          cyan: "#5bd6e8",
          amber: "#ffbd70",
          rose: "#ff7a6b",
        },
        surface: {
          50: "#f8fafc",
          100: "#f1f5f9",
          800: "#1a262f",
          900: "#0d151c",
          950: "#060a0e",
        },
        brand: {
          50: "#f7fee7",
          100: "#ecfccb",
          400: "#a3e635",
          500: "#84cc16",
          600: "#4d7c0f",
          700: "#365314",
        },
        accent: {
          cyan: "#5bd6e8",
          emerald: "#34d399",
          amber: "#ffbd70",
          rose: "#ff7a6b",
          purple: "#c084fc",
        },
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Inter",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: [
          "Cascadia Code",
          "SFMono-Regular",
          "Consolas",
          "Liberation Mono",
          "monospace",
        ],
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "flow-right": "flowRight 2s linear infinite",
      },
      keyframes: {
        flowRight: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(100%)" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
