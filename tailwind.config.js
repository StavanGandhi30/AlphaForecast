/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./public/**/*.html', './public/js/**/*.js'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: '#0B1220',
        panel: '#111A2C',
        border: '#1E2A44',
        ink: '#E6EDF7',
        muted: '#8FA1BF',
        cyan: '#38C8DE',
        success: '#3ECF8E',
        warning: '#F5A524',
        critical: '#F0554D'
      },
      fontFamily: {
        head: ['"Space Grotesk"', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'monospace']
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(56,200,222,0.4), 0 0 16px rgba(56,200,222,0.25)',
        'glow-critical': '0 0 0 1px rgba(240,85,77,0.5), 0 0 16px rgba(240,85,77,0.35)',
        'glow-success': '0 0 0 1px rgba(62,207,142,0.5), 0 0 16px rgba(62,207,142,0.35)'
      },
      keyframes: {
        dash: { to: { strokeDashoffset: '-40' } },
        pulseRing: {
          '0%': { transform: 'scale(0.6)', opacity: '0.9' },
          '100%': { transform: 'scale(3.2)', opacity: '0' }
        },
        countIn: { '0%': { opacity: '0', transform: 'translateY(4px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } }
      },
      animation: {
        dash: 'dash 1.2s linear infinite',
        pulseRing: 'pulseRing 1.6s ease-out infinite',
        countIn: 'countIn 0.25s ease-out'
      }
    }
  },
  plugins: []
};
