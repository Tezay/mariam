import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';

const css = fs.readFileSync(path.resolve(import.meta.dirname, '../../index.css'), 'utf8');

/** `:root` and `.dark` open other blocks too: this reads the one declaring `--site-*`. */
function colours(selector: string): Record<string, number[]> {
  const block = css
    .split(`${selector} {`)
    .slice(1)
    .map((rest) => rest.slice(0, rest.indexOf('}')))
    .find((body) => body.includes('--site-'));
  if (!block) throw new Error(`No block of index.css declares --site-* under ${selector}`);
  return Object.fromEntries(
    [...block.matchAll(/--site-([a-z-]+):\s*(\d+) (\d+) (\d+);/g)].map(([, name, ...rgb]) => [
      name,
      rgb.map(Number),
    ])
  );
}

function luminance([r, g, b]: number[]): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function ratio(a: number[], b: number[]): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const TEXTS = ['text', 'subtle', 'brand', 'ok', 'soon', 'danger'];
const GROUNDS = ['page', 'surface', 'raised'];

function worst(palette: Record<string, number[]>, names: string[]): number {
  return Math.min(...names.flatMap((fg) => GROUNDS.map((bg) => ratio(palette[fg], palette[bg]))));
}

describe("the public pages' colours", () => {
  const light = colours(':root');
  const dark = { ...light, ...colours('.dark') };

  it.each([
    ['light', light],
    ['dark', dark],
  ])('reach AA for text in the %s theme', (_, palette) => {
    expect(worst(palette, TEXTS)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['light', { ...light, ...colours("html[data-contrast='more']") }],
    [
      'dark',
      {
        ...dark,
        ...colours("html[data-contrast='more']"),
        ...colours("html.dark[data-contrast='more']"),
      },
    ],
  ])('reach AAA for text and 3:1 for lines in high contrast, %s theme', (_, palette) => {
    expect(worst(palette, TEXTS)).toBeGreaterThanOrEqual(7);
    expect(ratio(palette['note-text'], palette.note)).toBeGreaterThanOrEqual(7);
    expect(worst(palette, ['line'])).toBeGreaterThanOrEqual(3);
  });
});
