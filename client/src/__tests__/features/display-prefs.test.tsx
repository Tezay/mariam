import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { DisplaySettings } from '@/features/display/DisplaySettings';

const script = fs.readFileSync(path.resolve(import.meta.dirname, '../../theme-init.js'), 'utf8');
const root = document.documentElement;

function load(pathname: string, { dark = false, moreContrast = false, phone = false } = {}) {
  window.history.pushState({}, '', pathname);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches:
      (query.includes('prefers-color-scheme: dark') && dark) ||
      (query.includes('prefers-contrast: more') && moreContrast) ||
      (query.includes('max-width') && phone),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  new Function(script)();
}

beforeEach(() => {
  localStorage.clear();
  root.className = '';
  for (const name of ['data-contrast', 'data-text-size', 'data-spacing', 'data-font'])
    root.removeAttribute(name);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete window.__mariamDisplay;
});

describe('the reading settings before the first paint', () => {
  it("apply a visitor's choices on a public page", () => {
    localStorage.setItem(
      'mariam-display',
      JSON.stringify({
        theme: 'dark',
        contrast: 'more',
        textSize: 'large',
        spacing: 'airy',
        font: 'atkinson',
      })
    );

    load('/crous/nord');

    expect(root.classList.contains('dark')).toBe(true);
    expect(root.getAttribute('data-contrast')).toBe('more');
    expect(root.getAttribute('data-text-size')).toBe('large');
    expect(root.getAttribute('data-spacing')).toBe('airy');
    expect(root.getAttribute('data-font')).toBe('atkinson');
  });

  it('follow the system until the visitor chooses', () => {
    load('/crous/nord', { dark: true, moreContrast: true });

    expect(root.classList.contains('dark')).toBe(true);
    expect(root.getAttribute('data-contrast')).toBe('more');
  });

  it("keep the dashboard's own theme, and its colours out of the public contrast", () => {
    localStorage.setItem('mariam-theme', 'light');
    localStorage.setItem(
      'mariam-display',
      JSON.stringify({ theme: 'dark', contrast: 'more', font: 'opendyslexic' })
    );

    load('/admin/crous/nord', { dark: true });

    expect(root.classList.contains('dark')).toBe(false);
    expect(root.hasAttribute('data-contrast')).toBe(false);
    expect(root.getAttribute('data-font')).toBe('opendyslexic');
  });

  it('leave the TV as it is drawn', () => {
    localStorage.setItem('mariam-display', JSON.stringify({ theme: 'dark', textSize: 'larger' }));

    load('/crous/nord/tv', { dark: true });

    expect(root.classList.contains('dark')).toBe(false);
    expect(root.hasAttribute('data-text-size')).toBe(false);
  });

  it('ignore a value they do not know', () => {
    localStorage.setItem('mariam-display', JSON.stringify({ font: 'comic', textSize: 'huge' }));

    load('/crous/nord');

    expect(root.hasAttribute('data-font')).toBe(false);
    expect(root.hasAttribute('data-text-size')).toBe(false);
  });
});

describe('the reading settings panel', () => {
  it('applies and keeps a choice at once, and resets it', () => {
    load('/crous/nord');
    render(<DisplaySettings tone="public" />);

    fireEvent.click(screen.getByRole('radio', { name: 'Très grande' }));

    expect(root.getAttribute('data-text-size')).toBe('larger');
    expect(JSON.parse(localStorage.getItem('mariam-display') ?? '{}')).toEqual({
      textSize: 'larger',
    });

    fireEvent.click(screen.getByRole('button', { name: /Rétablir/ }));

    expect(root.hasAttribute('data-text-size')).toBe(false);
    expect(localStorage.getItem('mariam-display')).toBeNull();
  });

  it.each([
    ['public', false, ['Standard', 'Grande', 'Très grande']],
    ['dashboard', false, ['Standard', 'Grande', 'Très grande']],
    ['public', true, ['Petite', 'Standard', 'Grande', 'Très grande']],
    ['dashboard', true, ['Petite', 'Standard', 'Grande']],
  ] as const)('offers the text sizes of the %s pages, on a phone: %s', (tone, phone, labels) => {
    load('/crous/nord', { phone });
    render(<DisplaySettings tone={tone} only={['textSize']} />);

    expect(screen.getAllByRole('radio')).toHaveLength(labels.length);
    for (const name of labels)
      expect(screen.getByRole('radio', { name })).toHaveProperty('checked', name === 'Standard');
  });

  it('shows the large size as the standard one on the dashboard of a phone, which it equals', () => {
    localStorage.setItem('mariam-display', JSON.stringify({ textSize: 'large' }));
    load('/admin/account', { phone: true });
    render(<DisplaySettings tone="dashboard" only={['textSize']} />);

    expect(screen.getByRole('radio', { name: 'Standard' })).toHaveProperty('checked', true);
  });

  it('shows only the settings asked for', () => {
    load('/admin/account');
    render(<DisplaySettings tone="dashboard" only={['font']} />);

    expect(screen.getByText('Police')).toBeDefined();
    expect(screen.queryByText('Thème')).toBeNull();
  });
});
