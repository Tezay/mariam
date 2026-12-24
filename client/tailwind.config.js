/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        // Read from index.css, where the reading settings swap the font.
        sans: ['var(--font-family)'],
      },
      colors: {
        // The names shadcn/ui components expect, mapped to the CSS variables in index.css.
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        // The public pages' own colours (--site-* in index.css).
        site: Object.fromEntries(
          [
            'page',
            'surface',
            'raised',
            'text',
            'subtle',
            'line',
            'brand',
            'brand-solid',
            'brand-soft',
            'ok',
            'ok-soft',
            'soon',
            'danger',
            'danger-soft',
            'danger-line',
            'note',
            'note-line',
            'note-text',
            'placeholder',
          ].map((name) => [name, `rgb(var(--site-${name}) / <alpha-value>)`])
        ),
      },
      // A border or a focus-ring offset written without a colour follows the theme,
      // not Tailwind's light grey and white.
      borderColor: {
        DEFAULT: 'hsl(var(--border))',
      },
      ringOffsetColor: {
        DEFAULT: 'hsl(var(--background))',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      maxWidth: {
        reading: '52rem',
      },
      screens: {
        sidebar: '1024px',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
