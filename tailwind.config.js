/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        teal: {
          DEFAULT: '#0D7377',
          deep: '#0A5C5F',
          soft: '#7FC4C6',
        },
        mint: '#E6F4F1',
        offwhite: '#F8FAFC',
        slate: {
          ink: '#0F292A',
          soft: '#3E5E5F',
        },
        coral: '#D9383A',
        coralsoft: '#FBE9EA',
      },
      fontFamily: {
        sans: ['Manrope', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 41, 42, 0.06), 0 4px 16px rgba(15, 41, 42, 0.06)',
        lifted: '0 2px 6px rgba(15, 41, 42, 0.08), 0 10px 32px rgba(15, 41, 42, 0.10)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
    },
  },
  plugins: [],
};
