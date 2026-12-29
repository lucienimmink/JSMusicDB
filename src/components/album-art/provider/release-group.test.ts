import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const musicbrainzGet = vi.hoisted(() => vi.fn());
vi.mock('../../../utils/musicbrainz', () => ({ musicbrainzGet }));

const COVER = 'https://images.example/cover.jpg';
const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_FANART_APIKEY', 'key');
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  musicbrainzGet.mockReset();
  musicbrainzGet.mockResolvedValue({ 'release-group': { id: 'group' } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('album art by release group', () => {
  it('shares one MusicBrainz call between the providers', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes('fanart')
        ? Response.json({ albums: { group: { albumcover: [{ url: COVER }] } } })
        : Response.json({
            images: [{ front: true, thumbnails: { 500: COVER } }],
          }),
    );
    const archive = await import('./album/coverartarchive');
    const fanart = await import('./album/fanart');

    await expect(
      Promise.all([
        archive.fetchReleaseGroupArt('release'),
        fanart.fetchArt('release'),
      ]),
    ).resolves.toEqual([COVER, COVER]);
    expect(musicbrainzGet).toHaveBeenCalledOnce();
    expect(musicbrainzGet).toHaveBeenCalledWith(
      '/release/release',
      { inc: 'release-groups' },
      expect.anything(),
    );
    const urls = fetchMock.mock.calls.map(([url]) => url);
    expect(urls).toContain('https://coverartarchive.org/release-group/group/');
    expect(urls).toContainEqual(
      expect.stringContaining('/v3/music/albums/group?'),
    );
  });

  it('rejects when fanart.tv has no cover, only disc art', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ albums: { group: { cdart: [{ url: COVER }] } } }),
    );
    const { fetchArt } = await import('./album/fanart');
    await expect(fetchArt('release')).rejects.toThrow('no art found');
  });

  it('asks MusicBrainz again after a failed look-up', async () => {
    musicbrainzGet.mockRejectedValueOnce(new Error('503'));
    const { getReleaseGroup } = await import('./release-group');
    await expect(getReleaseGroup('release')).rejects.toThrow('503');
    await expect(getReleaseGroup('release')).resolves.toBe('group');
  });

  it('does not ask MusicBrainz without an mbid', async () => {
    const { getReleaseGroup } = await import('./release-group');
    await expect(getReleaseGroup('')).rejects.toThrow('no mbid');
    expect(musicbrainzGet).not.toHaveBeenCalled();
  });
});
