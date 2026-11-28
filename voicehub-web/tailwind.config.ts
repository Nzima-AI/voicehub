import type { Config } from 'tailwindcss';

// Brand tokens shared with the marketing page (public/landing): the deep
// VoiceHub teal as ink and sidebar ground, its orange as the one accent.
const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        teal: { 950: '#061a1b', 900: '#0b3b3c', 800: '#0f4a4b', 700: '#155e5f', 100: '#dfeceb', 50: '#eef5f4' },
        orange: { 600: '#d9762f', 500: '#f2924a', 100: '#fde9d9', 50: '#fef5ec' },
        ink: { DEFAULT: '#0c1d1e', soft: '#3c4c4d', muted: '#6b7978' },
        canvas: '#f4f3ef',
        line: 'rgba(12, 29, 30, 0.10)',
      },
      fontFamily: {
        sans: ['var(--font-text)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      borderRadius: { xl: '14px', '2xl': '20px' },
      boxShadow: {
        card: '0 1px 0 rgba(12,29,30,0.04), 0 1px 2px rgba(12,29,30,0.04)',
        lift: '0 12px 32px -12px rgba(12,29,30,0.18)',
        pop: '0 24px 64px -16px rgba(6,26,27,0.35)',
      },
    },
  },
  plugins: [],
};

export default config;
