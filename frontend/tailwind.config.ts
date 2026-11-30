import type { Config } from 'tailwindcss';

/**
 * Ported verbatim from the Tailwind Play CDN config that used to live inline in
 * index.html. Staying on v3 keeps class semantics identical to what shipped; a
 * v4 move would mean rewriting this palette as CSS @theme (not planned).
 */
export default {
  // The article's markup lives in the shared package (Plan DL 1): Tailwind must read it too.
  content: ['./index.html', './src/**/*.{ts,tsx}', '../shared/article/src/**/*.{ts,tsx}'],
  darkMode: 'class',
  // hover: only where a real pointer hovers (Plan CF): on a touch screen a tapped button kept its hover
  // colour until the next tap. Tailwind v4 does this by default.
  future: { hoverOnlyWhenSupported: true },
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
        // HBAAC's own look (Plan AN), from the competition's key visual: a deep
        // indigo night and a neon pink. Only the /hbaac page uses it; `hot` is the
        // pink dark enough for white text on a button (4.6:1).
        hbaac: {
          ink: '#0d0630', deep: '#140a45', card: '#1d1060', line: '#3a2499', violet: '#7c5cff',
          pink: '#ff3ea5', hot: '#d6197a', soft: '#ff7ac6', pale: '#ffb3dd', lilac: '#c4b8f5', mist: '#d9d1ff', dim: '#a597e6',
        },
      },
      fontFamily: {
        // HBAAC headings (Plan AN). Michroma has no Vietnamese letters: English only.
        tech: ['Michroma', '"Plus Jakarta Sans Variable"', 'sans-serif'],
        script: ['"Great Vibes"', 'cursive'],
        // The club's public pages (Plan AO, as in the Claude Design mock): Be Vietnam Pro for
        // text, drawn for Vietnamese; Plus Jakarta Sans stays for headings and figures.
        body: ['"Be Vietnam Pro"', '"Plus Jakarta Sans Variable"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        display: ['"Plus Jakarta Sans Variable"', '"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
