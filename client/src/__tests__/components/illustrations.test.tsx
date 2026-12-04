import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { ILLUSTRATION_PALETTE } from '@/assets/illustrations/palette';
import { NotFoundIllustration } from '@/components/illustrations';

const folder = path.resolve(import.meta.dirname, '../../assets/illustrations');
const files = fs.readdirSync(folder).filter((name) => name.endsWith('.svg'));

function shortHex(color: string): string {
  const hex = color.toLowerCase();
  return /^#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3$/.test(hex) ? `#${hex[1]}${hex[3]}${hex[5]}` : hex;
}

describe('the illustration files', () => {
  it.each(files)('%s paints with the palette only, in attributes', (name) => {
    const svg = fs.readFileSync(path.join(folder, name), 'utf8');

    expect(svg).not.toMatch(/style[=>]/);
    for (const [, color] of svg.matchAll(/(?:fill|stroke|stop-color)="([^"]+)"/g)) {
      if (color === 'none') continue;
      expect(ILLUSTRATION_PALETTE, `${name}: ${color}`).toHaveProperty([shortHex(color)]);
    }
  });

  it('become drawings that scale and follow the theme', () => {
    const { container } = render(<NotFoundIllustration />);
    const painted = [...container.querySelectorAll('[fill]')].map((el) => el.getAttribute('fill'));

    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 200 150');
    expect(painted.length).toBeGreaterThan(0);
    for (const fill of painted) expect(fill).toMatch(/^(var\(--illu-[a-z-]+, #[0-9a-f]+\)|none)$/);
  });
});
