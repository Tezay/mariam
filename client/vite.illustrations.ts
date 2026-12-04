import svgr from 'vite-plugin-svgr';
import { ILLUSTRATION_PALETTE } from './src/assets/illustrations/palette';

// SVGO shortens a colour where it can, but keeps the case a design tool wrote.
function spellings(color: string): string[] {
  const long = color.length === 4 ? `#${[...color.slice(1)].map((d) => d + d).join('')}` : color;
  return [...new Set([color, long])].flatMap((hex) => [hex, hex.toUpperCase()]);
}

/** An illustration file imported with `?react` is a component that follows the theme. */
export function illustrations() {
  return svgr({
    include: '**/assets/illustrations/*.svg?react',
    svgrOptions: {
      plugins: ['@svgr/plugin-svgo', '@svgr/plugin-jsx'],
      dimensions: false,
      svgoConfig: {
        plugins: [
          { name: 'preset-default', params: { overrides: { removeViewBox: false } } },
          'prefixIds',
        ],
      },
      replaceAttrValues: Object.fromEntries(
        Object.entries(ILLUSTRATION_PALETTE).flatMap(([color, variable]) =>
          spellings(color).map((spelling) => [spelling, `var(${variable}, ${color})`])
        )
      ),
    },
  });
}
