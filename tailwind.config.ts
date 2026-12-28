import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: 'var(--bg-primary)',
        secondaryBg: 'var(--bg-secondary)',
        card: 'var(--bg-card)',
        cardHover: 'var(--bg-card-hover)',
        border: 'var(--border-color)',
        accent: {
          DEFAULT: '#7C5CFC',
          hover: '#6A47F5',
          secondary: '#4389FF',
        },
        textPrimary: 'var(--text-primary)',
        textSecondary: 'var(--text-secondary)',
        success: '#35C98A',
        danger: '#EF5555',
        warning: '#F59E0B',
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace'],
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
      },
      boxShadow: {
        glow: '0 0 24px rgba(124, 92, 252, 0.18)',
        card: '0 8px 30px rgba(0, 0, 0, 0.24)',
      },
    },
  },
  plugins: [],
};

export default config;
