/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Warm architectural stone ramp aligned with Homexa's hospitality direction
        gray: {
          50: '#f7f4ee',
          100: '#efe9df',
          200: '#e2dad0',
          300: '#cec4b8',
          400: '#9c9285',
          500: '#7b7266',
          600: '#5e554a',
          700: '#35312b',
          800: '#262421',
          850: '#1c1a18',
          900: '#161513',
          950: '#12110f',
        },
        primary: {
          50: '#fff1f3',
          100: '#ffe1e6',
          200: '#fec7d0',
          300: '#fc9eae',
          400: '#f86882',
          500: '#e02e4f',
          600: '#c82342',
          700: '#a81935',
          800: '#8d1730',
          900: '#78172c',
          950: '#450a18',
        },
      },
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Poppins"', '"DM Sans"', 'system-ui', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
        'slide-up': 'slideUp 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
        'toast-in': 'toastIn 0.24s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'toast-out': 'toastOut 0.18s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'scale-in': 'scaleIn 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
        'progress': 'progress linear forwards',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(8px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        toastIn: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        toastOut: {
          '0%': { transform: 'translateX(0)', opacity: '1' },
          '100%': { transform: 'translateX(105%)', opacity: '0' },
        },
        scaleIn: {
          '0%': { transform: 'scale(0.98)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        progress: {
          '0%': { width: '100%' },
          '100%': { width: '0%' },
        },
      },
      boxShadow: {
        'soft': '0 1px 2px rgba(31, 27, 22, 0.05)',
        'medium': '0 4px 16px rgba(31, 27, 22, 0.06)',
        'large': '0 8px 24px rgba(31, 27, 22, 0.08)',
      }
    },
  },
  plugins: [],
}
