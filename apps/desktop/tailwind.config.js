/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#07090F',
        navy: {
          DEFAULT: '#0E1422',
          light: '#131B2E',
          border: '#1E293B',
        },
        royal: {
          DEFAULT: '#2563EB',
          glow: '#3B82F6',
        },
        gold: {
          DEFAULT: '#D4AF37',
          muted: '#B5942E',
        },
        cloud: '#F8FAFC',
        cool: '#8A96A8',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
