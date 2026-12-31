// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerService } from '../../services/player-service';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
  createStore: () => ({}),
}));
vi.mock('../album-art/album-art', () => ({}));
const sent = vi.hoisted(() => ({
  lastfm: vi.fn(),
  listenbrainz: vi.fn(),
  announced: vi.fn(),
  linked: true,
}));
vi.mock('../../utils/lastfm', async importOriginal => ({
  ...(await importOriginal<typeof import('../../utils/lastfm')>()),
  announceNowPlaying: async () => {},
  scrobbleTrack: sent.lastfm,
  isLastFmLinked: async () => sent.linked,
}));
vi.mock('../../utils/listenbrainz', async importOriginal => ({
  ...(await importOriginal<typeof import('../../utils/listenbrainz')>()),
  scrobbleListenBrainzTrack: sent.listenbrainz,
  announceListenBrainzNowPlaying: sent.announced,
}));
vi.stubGlobal('MediaMetadata', class {});
Object.defineProperty(navigator, 'mediaSession', {
  configurable: true,
  value: { setPositionState: () => {}, setActionHandler: () => {} },
});

await import('./player');

const track = {
  id: 't',
  title: 'Song',
  credit: 'Band',
  duration: 200_000,
  position: 0,
  number: 1,
  disc: 1,
  type: 'mp3',
  artist: { name: 'Band', escapedName: 'Band', letter: { escapedLetter: 'B' } },
  album: {
    name: 'Album',
    escapedName: 'Album',
    artist: {
      name: 'Band',
      escapedName: 'Band',
      letter: { escapedLetter: 'B' },
    },
  },
};

/** A player with a plugin service that holds back what `held` says. */
const player = (plugins?: {
  heldServices: (...args: unknown[]) => string[];
  hold: (...args: unknown[]) => Promise<void>;
}) => {
  const element = document.createElement('lit-player') as any;
  const service = new PlayerService();
  const published = vi.fn();
  service.on('scrobble', published);
  Object.defineProperty(element, 'playback', { value: { value: service } });
  Object.defineProperty(element, 'plugins', { value: { value: plugins } });
  return { element, published };
};

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

beforeEach(() => {
  sent.lastfm.mockReset();
  sent.listenbrainz.mockReset();
  sent.linked = true;
});

describe('lit-player scrobbling', () => {
  it('sends to both services without a plugin holding back', async () => {
    const { element, published } = player();
    await element._sendScrobble(track, 'token', false);
    expect(sent.lastfm).toHaveBeenCalledOnce();
    expect(sent.listenbrainz).toHaveBeenCalledOnce();
    expect(published).toHaveBeenCalledOnce();
  });

  it('hands held-back services to the plugin and sends the rest', async () => {
    const hold = vi.fn(async () => {});
    const heldServices = vi.fn<(...args: unknown[]) => string[]>(() => [
      'lastfm',
    ]);
    const { element } = player({ heldServices, hold });
    await element._sendScrobble(track, 'token', false);

    expect(heldServices.mock.calls[0][1]).toEqual(['lastfm', 'listenbrainz']);
    expect(sent.lastfm).not.toHaveBeenCalled();
    expect(sent.listenbrainz).toHaveBeenCalledOnce();
    expect(hold).toHaveBeenCalledWith(
      expect.objectContaining({
        track: expect.objectContaining({ title: 'Song', artist: 'Band' }),
        scrobbledAt: expect.any(Number),
      }),
      ['lastfm'],
    );
  });

  it('only offers the linked services', async () => {
    sent.linked = false;
    const heldServices = vi.fn<(...args: unknown[]) => string[]>(() => []);
    const { element } = player({ heldServices, hold: vi.fn() });
    await element._sendScrobble(track, '', false);
    expect(heldServices.mock.calls[0][1]).toEqual([]);
  });

  it('sends a scrobble after all when the plugin cannot keep it', async () => {
    const { element } = player({
      heldServices: () => ['lastfm', 'listenbrainz'],
      hold: async () => {
        throw new Error('storage is full');
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await element._sendScrobble(track, 'token', false);
    await settle();
    expect(sent.lastfm).toHaveBeenCalledOnce();
    expect(sent.listenbrainz).toHaveBeenCalledOnce();
  });

  it('goes on when a service does not hear what plays now', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    sent.announced.mockRejectedValue(new TypeError('Failed to fetch'));
    const { announcePlaying } = await import('./scrobbling');
    await announcePlaying(track as never, 'token');
    expect(sent.announced).toHaveBeenCalledOnce();
    expect(warned).toHaveBeenCalledOnce();
    warned.mockRestore();
  });
});
