import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { SiteProvider } from '@/contexts/SiteContext';
import { SetupPanel } from '@/features/setup/SetupGuide';
import { stepsFor, type SetupStep } from '@/features/setup/useSiteTodo';
import type { SiteTodo } from '@/lib/api/sites';

const TODO: SiteTodo = {
  menus_due: [],
  next_service: null,
  setup: [
    { key: 'service_hours', done: true, admin: true },
    { key: 'categories', done: false, admin: true },
    { key: 'catalogue', done: false, admin: false },
    { key: 'push', done: true, admin: false },
  ],
};

function renderPanel(steps: SetupStep[]) {
  render(
    <MemoryRouter>
      <SiteProvider site={{ org: 'crous', site: 'nord' }}>
        <SetupPanel steps={steps} open onOpenChange={() => {}} />
      </SiteProvider>
    </MemoryRouter>
  );
}

describe('stepsFor', () => {
  it('gives an editor its own steps, and a supervisor none', () => {
    expect(stepsFor(TODO, 'admin')).toHaveLength(4);
    expect(stepsFor(TODO, 'editor').map((step) => step.key)).toEqual(['catalogue', 'push']);
    expect(stepsFor(TODO, 'org_admin')).toEqual([]);
  });
});

describe('the setup guide', () => {
  it('counts the steps taken and opens the next one', () => {
    renderPanel(TODO.setup);

    expect(screen.getByText('2 étapes franchies sur 4')).toBeTruthy();
    const next = screen.getByRole('button', { name: /Catégories du menu/ });
    expect(next.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'Organiser' }).getAttribute('href')).toBe(
      '/admin/crous/nord/settings/categories'
    );
  });

  it('opens one step at a time', async () => {
    renderPanel(TODO.setup);

    await userEvent.click(screen.getByRole('button', { name: /10 plats au catalogue/ }));

    expect(
      screen.getByRole('button', { name: /Catégories du menu/ }).getAttribute('aria-expanded')
    ).toBe('false');
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('link', { name: 'Ajouter' }).getAttribute('href')).toBe(
      '/admin/crous/nord/catalogue'
    );
  });

  it('leads to the part of the page a step is about', async () => {
    renderPanel(TODO.setup);

    await userEvent.click(screen.getByRole('button', { name: /Notifications/ }));

    expect(screen.getByRole('link', { name: 'Activer' }).getAttribute('href')).toBe(
      '/admin/account#notifications'
    );
  });
});
