import { beforeAll, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { dish, get, update } = vi.hoisted(() => ({
  dish: {
    id: 7,
    name: 'Blanquette',
    category_id: 1,
    image_url: null as string | null,
    tags: [],
    certifications: [],
    usage_count: 0,
  },
  get: vi.fn(),
  update: vi.fn(),
}));

vi.mock('@/lib/api/categories', () => ({ categoriesApi: { list: async () => [] } }));
vi.mock('@/lib/api/public', () => ({
  publicApi: {
    getTaxonomy: async () => ({ dietary_tag_categories: [], certification_categories: [] }),
  },
}));
vi.mock('@/lib/api/dishes', () => ({
  dishesApi: {
    get,
    update,
    getStats: () => new Promise(() => {}),
    uploadImage: async () => {
      get.mockResolvedValue({ ...dish, image_url: 'https://photos.test/new.jpg' });
    },
  },
}));

import { SiteProvider } from '@/contexts/SiteContext';
import { DishDetailPage } from '@/pages/admin/catalogue/DishDetailPage';

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/7']}>
        <SiteProvider site={{ org: 'crous', site: 'nord' }}>
          <Link to="/8">Autre plat</Link>
          <Routes>
            <Route path="/:id" element={<DishDetailPage />} />
          </Routes>
        </SiteProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

it('keeps the unsaved fields of a dish when its photo changes', async () => {
  get.mockResolvedValue(dish);
  const { container } = open();
  fireEvent.click(await screen.findByRole('button', { name: 'Modifier' }));
  fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Blanquette de veau' } });

  const file = new File(['x'], 'new.jpg', { type: 'image/jpeg' });
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });

  await waitFor(() =>
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://photos.test/new.jpg')
  );
  expect(screen.getByLabelText('Nom')).toHaveProperty('value', 'Blanquette de veau');
});

it('tells a dish that failed to load from one that is gone', async () => {
  get.mockRejectedValue(new Error('offline'));
  open();

  expect(await screen.findByText('Plat indisponible')).toBeTruthy();
});

it('reads another dish afresh, without the fields left unsaved', async () => {
  get.mockImplementation(async (_site, id) =>
    id === 8 ? { ...dish, id: 8, name: 'Gratin' } : dish
  );
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Modifier' }));
  fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Blanquette de veau' } });
  fireEvent.click(screen.getByText('Autre plat'));

  expect(await screen.findByRole('heading', { name: 'Gratin' })).toBeTruthy();
  expect(screen.queryByLabelText('Nom')).toBeNull();
});

it('reopens the form on the saved dish, before it is read again', async () => {
  get.mockResolvedValueOnce(dish).mockReturnValue(new Promise(() => {}));
  update.mockImplementation(async (_site, _id, patch) => ({ ...dish, name: patch.name }));
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Modifier' }));
  fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Blanquette de veau' } });
  fireEvent.click(screen.getByRole('button', { name: /Enregistrer/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Modifier' }));

  expect(screen.getByLabelText('Nom')).toHaveProperty('value', 'Blanquette de veau');
});
