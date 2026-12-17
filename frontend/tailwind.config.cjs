module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        background: 'rgb(var(--background) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        raised: 'rgb(var(--surface-raised) / <alpha-value>)',
        line: 'rgb(var(--border) / <alpha-value>)',
        fg: 'rgb(var(--text) / <alpha-value>)',
        muted: 'rgb(var(--text-muted) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        ok: 'rgb(var(--status-ok) / <alpha-value>)',
        warning: 'rgb(var(--status-warning) / <alpha-value>)',
        critical: 'rgb(var(--status-critical) / <alpha-value>)',
        paused: 'rgb(var(--status-paused) / <alpha-value>)',
        status: {
          ok: 'rgb(var(--status-ok) / <alpha-value>)',
          warning: 'rgb(var(--status-warning) / <alpha-value>)',
          critical: 'rgb(var(--status-critical) / <alpha-value>)',
          paused: 'rgb(var(--status-paused) / <alpha-value>)',
        },
      },
      borderRadius: {
        panel: '0.75rem',
        control: '0.5rem',
      },
      fontFamily: {
        sans: ['IBM Plex Sans', 'ui-sans-serif', 'system-ui'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        md: '0.9375rem',
      },
    },
  },
  plugins: [],
}
