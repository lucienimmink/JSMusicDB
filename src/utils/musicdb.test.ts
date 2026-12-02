import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
}));

vi.mock('idb-keyval', () => storage);

import { getRecentlyPlayed, RECENTLYPLAYED } from './musicdb';

describe('recently played storage', () => {
  beforeEach(() => {
    storage.get.mockReset();
  });

  it('returns an empty list when no recent tracks have been saved', async () => {
    storage.get.mockResolvedValue(undefined);

    await expect(getRecentlyPlayed()).resolves.toEqual([]);
    expect(storage.get).toHaveBeenCalledWith(RECENTLYPLAYED);
  });

  it('returns the saved tracks', async () => {
    const tracks = [{ name: 'Track' }];
    storage.get.mockResolvedValue(tracks);

    await expect(getRecentlyPlayed()).resolves.toBe(tracks);
  });
});
