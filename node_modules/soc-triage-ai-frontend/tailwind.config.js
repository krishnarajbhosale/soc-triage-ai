/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        background: '#0a0e1a',
        card: '#0d1220',
        'card-border': '#1e2a45',
        accent: {
          DEFAULT: '#4FC3F7',
          dim: '#3aa8db',
        },
      },
    },
  },
  plugins: [],
}
