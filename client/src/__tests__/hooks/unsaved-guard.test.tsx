import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { useUnsavedGuard } from '@/hooks/useUnsavedGuard';

const switchDay = vi.fn();

function Editor() {
  const [dirty, setDirty] = useState(false);
  const { guarded, dialog } = useUnsavedGuard(dirty);
  return (
    <>
      <button onClick={() => setDirty(true)}>Modifier</button>
      <button onClick={() => guarded(switchDay)}>Autre jour</button>
      <Link to="/news">Actualités</Link>
      {dialog}
    </>
  );
}

function open() {
  const router = createMemoryRouter(
    [
      { path: '/home', element: <p>Accueil</p> },
      { path: '/calendar', element: <Editor /> },
      { path: '/news', element: <p>Page des actualités</p> },
    ],
    { initialEntries: ['/home', '/calendar'] }
  );
  render(<RouterProvider router={router} />);
  return router;
}

const click = (name: string) =>
  fireEvent.click(screen.getByRole(name === 'Actualités' ? 'link' : 'button', { name }));

describe('leaving unsaved changes', () => {
  it('lets a page without any go', async () => {
    open();
    click('Actualités');
    expect(await screen.findByText('Page des actualités')).toBeDefined();
  });

  it('asks before a link, and stays when told to', async () => {
    const router = open();
    click('Modifier');
    click('Actualités');
    await screen.findByRole('alertdialog');

    click('Rester');

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(router.state.location.pathname).toBe('/calendar');
  });

  it('asks before the back button, then leaves', async () => {
    const router = open();
    click('Modifier');
    await act(() => router.navigate(-1));
    await screen.findByRole('alertdialog');

    click('Continuer sans enregistrer');

    expect(await screen.findByText('Accueil')).toBeDefined();
  });

  it('asks before an action of the page itself', async () => {
    open();
    click('Modifier');
    click('Autre jour');
    await screen.findByRole('alertdialog');
    expect(switchDay).not.toHaveBeenCalled();

    click('Continuer sans enregistrer');

    expect(switchDay).toHaveBeenCalledOnce();
  });
});
