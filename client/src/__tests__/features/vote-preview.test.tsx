import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { SettingsState } from '@/pages/admin/settings/useSettingsState';

vi.mock('@/contexts/SiteContext', () => ({ useSiteRef: () => ({ org: 'crous', site: 'nord' }) }));
vi.mock('@/lib/api/categories', () => ({ categoriesApi: { list: async () => [] } }));

const { SatisfactionTab } = await import('@/pages/admin/settings/SatisfactionTab');

const state = {
  voteEnabled: true,
  setVoteEnabled: vi.fn(),
  voteCategoryIds: [],
  setVoteCategoryIds: vi.fn(),
  voteIconPreset: 'faces',
  setVoteIconPreset: vi.fn(),
  showCrowdFavourites: true,
  setShowCrowdFavourites: vi.fn(),
} as unknown as SettingsState;

describe("the preview of the students' card", () => {
  it('is the card itself, whose rating can be picked', () => {
    render(<SatisfactionTab state={state} />);

    const loved = screen.getByRole('button', { name: "J'ai adoré" });
    fireEvent.click(loved);

    expect(loved.getAttribute('aria-pressed')).toBe('true');
    expect(state.setVoteIconPreset).not.toHaveBeenCalled();
  });
});
