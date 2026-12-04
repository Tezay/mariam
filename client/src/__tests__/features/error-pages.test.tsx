import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { PlaceProvider } from '@/contexts/PlaceContext';
import { NotFound } from '@/pages/errors';

describe("the dashboard's missing page", () => {
  it("leads back to the place's home, never to the public site", () => {
    render(
      <MemoryRouter>
        <PlaceProvider
          value={{ place: { kind: 'site', org: 'crous', site: 'nord' }, role: 'editor' }}
        >
          <NotFound />
        </PlaceProvider>
      </MemoryRouter>
    );

    const back = screen.getByRole('link', { name: 'Retour au tableau de bord' });
    expect(back.getAttribute('href')).toBe('/admin/crous/nord');
  });

  it('leads to the dashboard outside any place', () => {
    render(
      <MemoryRouter>
        <NotFound />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('link', { name: 'Retour au tableau de bord' }).getAttribute('href')
    ).toBe('/admin');
  });
});
