/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        hud: {
          bg: 'rgba(13, 15, 22, 0.88)',
          surface: 'rgba(24, 27, 38, 0.85)',
          border: 'rgba(255, 255, 255, 0.1)',
          accent: '#6366f1',
          accentHover: '#818cf8',
        },
      },
    },
  },
  plugins: [],
};
