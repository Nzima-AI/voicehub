import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        teal: { 900: '#0b3b3c', 700: '#155e5f' },
        orange: { 500: '#f2924a' },
      },
    },
  },
  plugins: [],
};

export default config;
