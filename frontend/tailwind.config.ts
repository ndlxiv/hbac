import type { Config } from 'tailwindcss';

/**
 * Ported verbatim from the Tailwind Play CDN config that used to live inline in
 * index.html. Staying on v3 keeps class semantics identical to what shipped; a
 * v4 move would mean rewriting this palette as CSS @theme and is tracked
 * separately in docs/ROADMAP.md.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Primary accent — the sky-blue from the HBAC dolphin gradient
        brand: {
          50: '#f0f9ff', 100: '#e0f2fe', 200: '#bae6fd', 300: '#7dd3fc', 400: '#38bdf8',
          500: '#0ea5e9', 600: '#0284c7', 700: '#0369a1', 800: '#075985', 900: '#0c4a6e',
        },
        // HBAC deep navy — sidebar, dark surfaces, hero backgrounds
        navy: {
          50: '#f0f4f9', 100: '#dbe4f0', 200: '#b9cbe0', 300: '#8aa8c9', 400: '#5680ab',
          500: '#34608f', 600: '#244b73', 700: '#1b3a5c', 800: '#102a43', 900: '#0a2540', 950: '#06182b',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans Variable"', '"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
