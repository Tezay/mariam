import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { SiteProvider } from '@/contexts/SiteContext';
import { Moved } from '@/pages/admin/SettingsPage';

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

describe('the pages moved into the settings', () => {
  it('send an old link to the new address, query kept', () => {
    render(
      <SiteProvider site={{ org: 'crous', site: 'nord' }}>
        <MemoryRouter initialEntries={['/admin/crous/nord/users?invite=1']}>
          <Routes>
            <Route path="/admin/:org/:site/users" element={<Moved to="/settings/team" />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </SiteProvider>
    );

    expect(screen.getByTestId('where').textContent).toBe(
      '/admin/crous/nord/settings/team?invite=1'
    );
  });
});
