export interface EventPalette {
  bg: string;
  border: string;
  text: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.substring(0, 2), 16),
    parseInt(clean.substring(2, 4), 16),
    parseInt(clean.substring(4, 6), 16),
  ];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0,
    s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / d + 2) / 6;
        break;
      case b:
        h = ((r - g) / d + 4) / 6;
        break;
    }
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** A pale card in the colour's hue; its text keeps a 4.5:1 contrast (WCAG AA). */
export function generateEventPalette(hex: string): EventPalette {
  const [h, s] = rgbToHsl(...hexToRgb(hex));
  const bg = hslToHex(h, Math.min(s, 30), 96);
  const border = hslToHex(h, Math.min(s, 40), 85);
  const text = hslToHex(h, Math.min(s, 30), 15);
  return { bg, border, text };
}

export const EVENT_PRESET_COLORS = [
  { hex: '#E74C3C', label: 'Rouge' },
  { hex: '#E67E22', label: 'Orange' },
  { hex: '#F1C40F', label: 'Jaune' },
  { hex: '#2ECC71', label: 'Vert' },
  { hex: '#1ABC9C', label: 'Émeraude' },
  { hex: '#3498DB', label: 'Bleu' },
  { hex: '#9B59B6', label: 'Violet' },
  { hex: '#E91E63', label: 'Rose' },
  { hex: '#795548', label: 'Marron' },
  { hex: '#607D8B', label: 'Ardoise' },
];
