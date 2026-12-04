import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { useScrollToHash } from '@/hooks/useScrollToHash';

const scrolled = vi.fn();

beforeEach(() => {
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled(this.id);
  };
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});

afterEach(() => {
  scrolled.mockReset();
  vi.unstubAllGlobals();
});

let showCard: () => void = () => {};

function Page() {
  useScrollToHash();
  const [loaded, setLoaded] = useState(false);
  showCard = () => setLoaded(true);
  return loaded ? <section id="capacity">Capacité</section> : <p>Chargement</p>;
}

describe('useScrollToHash', () => {
  it('brings the named part into view once the page draws it', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/crous/nord/settings/hours#capacity']}>
        <Page />
      </MemoryRouter>
    );
    expect(scrolled).not.toHaveBeenCalled();

    await act(async () => showCard());

    expect(scrolled).toHaveBeenCalledWith('capacity');
  });

  it('leaves an address without a fragment where it is', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/crous/nord/settings/hours']}>
        <Page />
      </MemoryRouter>
    );

    await act(async () => showCard());

    expect(scrolled).not.toHaveBeenCalled();
  });
});
