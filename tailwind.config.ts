import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FAF7F2',
        paper: '#FFFDF9',
        ink: '#1F2937',
        muted: '#6B7280',
        line: '#E5E7EB',
        brand: { DEFAULT: '#2563EB', soft: '#DBEAFE' },
        ok: { DEFAULT: '#16A34A', soft: '#DCFCE7' },
        sos: { DEFAULT: '#DC2626', soft: '#FEE2E2' },
        warn: { DEFAULT: '#B45309', soft: '#FEF3C7' },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 10px 30px -8px rgba(31,41,55,0.12), 0 2px 6px rgba(31,41,55,0.05)',
        glow: '0 18px 50px -10px rgba(37,99,235,0.45)',
      },
      borderRadius: {
        card: '24px',
        modal: '20px',
      },
    },
  },
  plugins: [],
};

export default config;
