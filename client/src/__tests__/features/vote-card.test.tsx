import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const api = vi.hoisted(() => ({ getVote: vi.fn(), putVote: vi.fn() }));
vi.mock('@/lib/api/menus', () => ({ menusApi: api }));
vi.mock('@/lib/device-id', () => ({ getDeviceId: async () => 'device' }));
vi.mock('@/lib/device-fingerprint', () => ({ deviceFingerprint: async () => 'fingerprint' }));
vi.mock('@/lib/date-utils', () => ({ parisToday: () => '2026-12-07' }));
vi.mock('canvas-confetti', () => ({
  default: { create: () => () => {}, shapeFromText: () => ({}) },
}));

const { VoteCard } = await import('@/pages/public/menu/VoteCard');

const dish = {
  id: 7,
  name: 'Gratin',
  image_url: null,
  tags: [],
  certifications: [],
  crowd_favourite: null,
};
const categories = [{ id: 3, label: 'Plats', is_highlighted: true, order: 0, items: [{ dish }] }];

function opens() {
  api.getVote.mockResolvedValue({
    vote: null,
    voting_open: true,
    dish_groups: [{ category_id: 3, label: 'Plats', dishes: [{ id: 7, name: 'Gratin' }] }],
    service_days: ['2026-12-07', '2026-12-04'],
  });
}

describe('the vote', () => {
  it('asks the meal, then the dish, then shows the series', async () => {
    localStorage.setItem('mariam-vote-days', '["2026-12-04"]');
    opens();
    api.putVote
      .mockResolvedValueOnce({ rating: 3, dish_ids: [], updated_at: null })
      .mockResolvedValueOnce({ rating: 3, dish_ids: [7], updated_at: null });
    render(
      <VoteCard
        today="2026-12-07"
        org="crous"
        siteSlug="mail"
        iconPreset="thumbs"
        categories={categories}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: /J'ai adoré/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Gratin/ }));

    expect(await screen.findByText('repas notés', {}, { timeout: 2000 })).toBeDefined();
    expect(screen.getByText('2')).toBeDefined();
    expect(api.putVote).toHaveBeenLastCalledWith(
      { org: 'crous', site: 'mail' },
      '2026-12-07',
      'device',
      { rating: 3, dish_ids: [7], fingerprint: 'fingerprint' }
    );
  });

  it('shows no series for a first vote', async () => {
    localStorage.clear();
    opens();
    api.putVote.mockResolvedValue({ rating: 2, dish_ids: [], updated_at: null });
    render(
      <VoteCard
        today="2026-12-07"
        org="crous"
        siteSlug="mail"
        iconPreset="thumbs"
        categories={categories}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: /J'ai aimé/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Passer' }));

    expect(await screen.findByRole('button', { name: /Modifier ma réponse/ })).toBeDefined();
    expect(screen.queryByText('repas notés')).toBeNull();
  });

  it('points down to the card only while it is still below', async () => {
    opens();
    render(
      <VoteCard
        today="2026-12-07"
        org="crous"
        siteSlug="mail"
        iconPreset="thumbs"
        categories={categories}
      />
    );
    await screen.findByRole('button', { name: /J'ai adoré/ });
    const position = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    const nudgeAt = (top: number) => {
      position.mockReturnValue(new DOMRect(0, top, 300, 200));
      window.scrollY = 1000;
      fireEvent.scroll(window);
      return screen.queryByRole('button', { name: 'Votre avis sur ce menu' });
    };

    expect(nudgeAt(window.innerHeight)).not.toBeNull();
    expect(nudgeAt(window.innerHeight - 200)).toBeNull();
    expect(nudgeAt(-500)).toBeNull();
    position.mockRestore();
  });
});
