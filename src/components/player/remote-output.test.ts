// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../musicdb';
import type { PlaybackTarget } from '../../api/node-mp3stream/playback';

const api = vi.hoisted(() => ({
  loadPlaybackMedia: vi.fn(),
  setPlaybackNext: vi.fn(async () => {}),
  setPlaybackSound: vi.fn(async () => {}),
  sendPlaybackCommand: vi.fn(async () => {}),
  seekPlaybackTarget: vi.fn(async () => {}),
  getPlaybackState: vi.fn(),
  getPlaybackLog: vi.fn(async () => []),
}));
vi.mock('../../api/node-mp3stream/playback', () => api);
vi.mock('../../utils/node-mp3stream', () => ({
  getServer: async () => 'https://music.example',
}));
const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (key: string) => db.get(key),
  set: async () => {},
  del: async () => {},
  clear: async () => db.clear(),
}));
// the art the app looks up when it has none yet
const fetchArt = vi.hoisted(() => ({
  fetchArtForAlbum: vi.fn(async (): Promise<string> => ''),
  fetchArtForArtist: vi.fn(async () => ''),
}));
vi.mock('../album-art/fetchArt', () => fetchArt);
// the silent loop: no audio in tests
const audio = vi.hoisted(() => ({ play: vi.fn(), pause: vi.fn() }));
vi.stubGlobal(
  'Audio',
  class {
    loop = false;
    paused = true;
    play() {
      this.paused = false;
      audio.play();
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
      audio.pause();
    }
  },
);
URL.createObjectURL = () => 'blob:silence';
URL.revokeObjectURL = () => {};

const { RemoteOutput, queueItem } = await import('./remote-output');
const { clearArt } = await import('../album-art/art-store');
const { TargetsService } = await import('../../services/targets-service');

const TARGET = {
  id: 'dlna:uuid:tv',
  type: 'dlna' as const,
  name: 'Living room',
  available: true,
  capabilities: {
    play: true,
    pause: true,
    stop: true,
    seek: true,
    volume: true,
    mute: true,
  },
};

const track = (id: string) =>
  ({
    id,
    title: `Track ${id}`,
    credit: 'Opeth',
    album: {
      name: 'Blackwater Park',
      artist: { name: 'Opeth' },
      mbid: '8f2b7a4e-1c3d-4e5f-9a0b-1c2d3e4f5a6b',
      key: '3f9a1c0d7e2b4a65',
    },
    duration: 200_000,
    position: 0,
    source: { url: `Opeth/Blackwater Park/${id}.flac` },
  }) as unknown as Track;

const setup = (target: typeof TARGET | PlaybackTarget = TARGET) => {
  const targets = new TargetsService();
  const tracks = ['a', 'b', 'c', 'd', 'e'].map(track);
  let index = 0;
  const host = {
    started: vi.fn(),
    playing: vi.fn(),
    paused: vi.fn(),
    time: vi.fn(),
    ended: vi.fn(),
    buffered: vi.fn(),
    loadStart: vi.fn(),
    seeked: vi.fn(),
    failed: vi.fn(),
    reload: vi.fn(),
    upcoming: () => tracks.slice(index + 1),
    playlist: () => ({ name: 'Opeth', tracks, index }),
    takenOver: vi.fn(),
    displaced: vi.fn(),
    sound: vi.fn(async () => ({ replayGain: true })),
  };
  const output = new RemoteOutput(target, targets, host, t => t.id);
  const event = (type: string, data: object) =>
    targets.handle({ type, targetId: target.id, data } as never);
  const moveTo = (at: number) => (index = at);
  return { output, host, targets, tracks, event, moveTo };
};

beforeEach(async () => {
  vi.clearAllMocks();
  // also that nobody had the art, which a test before may have found
  await clearArt();
  api.loadPlaybackMedia.mockResolvedValue({
    targetId: TARGET.id,
    mediaId: 'm1',
    state: 'transitioning',
  });
});

describe('RemoteOutput', () => {
  it('sends a track as its file and what the device shows', () => {
    expect(queueItem(track('a'), t => t.id)).toEqual({
      source: { type: 'library', path: 'Opeth/Blackwater Park/a.flac' },
      metadata: {
        id: 'a',
        title: 'Track a',
        artist: 'Opeth',
        album: 'Blackwater Park',
        albumMbid: '8f2b7a4e-1c3d-4e5f-9a0b-1c2d3e4f5a6b',
        albumKey: '3f9a1c0d7e2b4a65',
        durationMs: 200_000,
      },
    });
  });

  it('shows how far a DAC player has loaded the track', async () => {
    const { output, host, tracks, event } = setup();
    await output.load(tracks[0], 0, { paused: false });
    const data = { mediaId: 'm1', trackId: 'a', positionMs: 0 };
    event('state', { ...data, transport: 'playing' });
    expect(host.buffered).not.toHaveBeenCalled();
    event('position', { mediaId: 'm1', positionMs: 1000, bufferedMs: 90_000 });
    event('position', { mediaId: 'm1', positionMs: 2000, bufferedMs: 90_000 });
    event('state', { ...data, transport: 'paused', bufferedMs: 200_000 });
    expect(host.buffered.mock.calls).toEqual([
      [0, 90_000],
      [0, 200_000],
    ]);
  });

  describe('when another app plays on the device', () => {
    const displaced = async () => {
      const all = setup();
      await all.output.load(all.tracks[0], 0, { paused: false });
      const data = { mediaId: 'm1', trackId: 'a', positionMs: 42_000 };
      all.event('state', { ...data, transport: 'paused' });
      all.event('state', { ...data, transport: 'playing' });
      // what the load still sends
      await new Promise(resolve => setTimeout(resolve, 20));
      vi.clearAllMocks();
      all.event('state', {
        transport: 'transitioning',
        mediaId: 'other',
        trackId: 'x',
        positionMs: 0,
      });
      return all;
    };

    it('pauses where it was, and leaves the music there alone', async () => {
      const { output, host, event } = await displaced();
      expect(host.displaced).toHaveBeenCalledOnce();
      expect(host.paused).toHaveBeenCalledExactlyOnceWith(false);
      expect(output.paused).toBe(true);
      expect(output.position()).toBeCloseTo(42, 0);
      // what it says from now on is about the other music
      event('state', { transport: 'playing', mediaId: 'other', trackId: 'x' });
      event('position', { mediaId: 'other', positionMs: 90_000 });
      event('error', { error: { code: 'INTERNAL_ERROR', message: 'x' } });
      expect(host.playing).not.toHaveBeenCalled();
      expect(host.failed).not.toHaveBeenCalled();
      output.pause();
      output.preload();
      output.soundChanged();
      output.stop();
      await new Promise(resolve => setTimeout(resolve, 20));
      expect(output.position()).toBeCloseTo(42, 0);
      expect(api.sendPlaybackCommand).not.toHaveBeenCalled();
      expect(api.setPlaybackNext).not.toHaveBeenCalled();
      expect(api.setPlaybackSound).not.toHaveBeenCalled();
    });

    it('brings its track back with Play, from where it was', async () => {
      const { output, host, event } = await displaced();
      api.loadPlaybackMedia.mockResolvedValue({
        targetId: TARGET.id,
        mediaId: 'm2',
        state: 'transitioning',
      });
      output.resume();
      await vi.waitFor(() => expect(api.loadPlaybackMedia).toHaveBeenCalled());
      const [, , item, options] = api.loadPlaybackMedia.mock.lastCall!;
      expect(item.metadata.id).toBe('a');
      expect(options.positionMs).toBeGreaterThanOrEqual(42_000);
      expect(options.autoplay).toBe(true);
      await vi.waitFor(() => expect(output.currentTime()).toBeDefined());
      event('state', { transport: 'playing', mediaId: 'm2', trackId: 'a' });
      expect(host.started).toHaveBeenCalledOnce();
    });

    it('takes a next track of its own, or a late word, for what it is', async () => {
      const { output, host, tracks, event } = setup();
      await output.load(tracks[0], 0, { paused: false });
      const load = { targetId: TARGET.id, mediaId: 'm2', state: 'playing' };
      api.loadPlaybackMedia.mockResolvedValue(load);
      await output.load(tracks[3], 0, { paused: false });
      event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
      expect(host.displaced).not.toHaveBeenCalled();
      event('ended', { mediaId: 'm2', trackId: 'd' });
      event('state', { transport: 'playing', mediaId: 'm3', trackId: 'e' });
      expect(host.displaced).not.toHaveBeenCalled();
    });
  });

  it('sends the art the app shows, as the app found it', async () => {
    const cover =
      'https://coverartarchive.org/release/8f2b7a4e-1c3d-4e5f-9a0b-1c2d3e4f5a6b/front';
    db.set('Opeth-Blackwater Park', 'https://res.cloudinary.com/x/fetch/cover');
    db.set('remoteURL-Opeth-Blackwater Park', cover);
    try {
      const { output, tracks } = setup();
      await output.load(tracks[0], 0, { paused: false });
      const [, , item, options] = api.loadPlaybackMedia.mock.calls[0];
      expect(item.metadata.artUrl).toBe(cover);
      expect(options.next[0].metadata.artUrl).toBe(cover);
    } finally {
      db.clear();
    }
  });

  it("sends no art that exists only in this browser, or that it hasn't found", async () => {
    db.set('Opeth-Blackwater Park', 'data:image/jpeg;base64,AAAA');
    db.set('remoteURL-Opeth-Blackwater Park', 'https://example.com/old.jpg');
    try {
      const { output, tracks } = setup();
      await output.load(tracks[0], 0, { paused: false });
      expect(
        api.loadPlaybackMedia.mock.calls[0][2].metadata,
      ).not.toHaveProperty('artUrl');
    } finally {
      db.clear();
    }
    api.loadPlaybackMedia.mockClear();
    const { output, tracks } = setup();
    await output.load(tracks[0], 0, { paused: false });
    expect(api.loadPlaybackMedia.mock.calls[0][2].metadata).not.toHaveProperty(
      'artUrl',
    );
  });

  it("looks up the art of the track that plays when the app hasn't shown it", async () => {
    const cover = 'https://coverartarchive.org/release/abc/front';
    fetchArt.fetchArtForAlbum.mockResolvedValueOnce(cover);
    const { output, tracks } = setup();
    await output.load(tracks[0], 0, { paused: false });
    const [, , item, options] = api.loadPlaybackMedia.mock.calls[0];
    expect(item.metadata.artUrl).toBe(cover);
    expect(fetchArt.fetchArtForAlbum).toHaveBeenCalledOnce();
    expect(fetchArt.fetchArtForAlbum).toHaveBeenCalledWith(
      expect.objectContaining({ artist: 'Opeth', album: 'Blackwater Park' }),
      expect.anything(),
    );
    // the tracks after it are not waited for
    expect(options.next[0].metadata).not.toHaveProperty('artUrl');
  });

  it('looks up the art of the next tracks after the load, and sends them again with it', async () => {
    const cover = 'https://coverartarchive.org/release/abc/front';
    fetchArt.fetchArtForAlbum.mockResolvedValue(cover);
    const { output, tracks } = setup();
    await output.load(tracks[0], 0, { paused: false });
    await vi.waitFor(() => expect(api.setPlaybackNext).toHaveBeenCalled());
    const next = (api.setPlaybackNext.mock.calls[0] as any[])[2];
    expect(next.map((item: any) => item.metadata.artUrl)).toEqual([
      cover,
      cover,
      cover,
    ]);
    // found once: it isn't sent again
    output.preload();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(api.setPlaybackNext).toHaveBeenCalledOnce();
    fetchArt.fetchArtForAlbum.mockResolvedValue('');
  });

  it('loads the track with the next three, and plays the silence along', async () => {
    const { output, host, tracks, event } = setup();
    expect(await output.load(tracks[0], 12, { paused: false })).toBe('playing');
    const [, targetId, item, options] = api.loadPlaybackMedia.mock.calls[0];
    expect(targetId).toBe(TARGET.id);
    expect(item.metadata.id).toBe('a');
    expect(options).toMatchObject({ positionMs: 12_000, autoplay: true });
    expect(options.next.map((next: any) => next.metadata.id)).toEqual([
      'b',
      'c',
      'd',
    ]);
    expect(host.loadStart).toHaveBeenCalled();
    expect(audio.play).toHaveBeenCalled();

    event('state', {
      transport: 'playing',
      mediaId: 'm1',
      trackId: 'a',
      positionMs: 12_000,
    });
    expect(host.started).toHaveBeenCalledExactlyOnceWith(12);
    expect(host.playing).toHaveBeenCalledOnce();
    expect(output.paused).toBe(false);
  });

  it('lets go when the JSMusicDB app that plays takes the music over', async () => {
    const { output, host, tracks, event } = setup();
    await output.load(tracks[0], 0, { paused: false });
    event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    expect(host.takenOver).not.toHaveBeenCalled();
    event('state', { transport: 'stopped', reason: 'TAKEN_OVER' });
    expect(host.paused).toHaveBeenCalledWith(false);
    expect(host.takenOver).toHaveBeenCalledOnce();
  });

  it('readies a track paused, without the silence', async () => {
    const { output, tracks } = setup();
    expect(await output.load(tracks[0], 0, { paused: true })).toBe('ready');
    expect(api.loadPlaybackMedia.mock.calls[0][3].autoplay).toBe(false);
    expect(audio.play).not.toHaveBeenCalled();
  });

  it('follows the position, and pauses with the device', async () => {
    const { output, host, tracks, event } = setup();
    await output.load(tracks[0], 0, { paused: false });
    event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    event('position', {
      mediaId: 'm1',
      positionMs: 30_000,
      durationMs: 200_000,
    });
    expect(host.time).toHaveBeenCalledWith(30, 200);
    expect(output.position()).toBeGreaterThanOrEqual(30);
    // another media's position is late
    event('position', { mediaId: 'm0', positionMs: 99_000 });
    expect(host.time).toHaveBeenCalledOnce();
    event('state', {
      transport: 'paused',
      mediaId: 'm1',
      trackId: 'a',
      positionMs: 31_000,
    });
    expect(host.paused).toHaveBeenCalledExactlyOnceWith(false);
    expect(audio.pause).toHaveBeenCalled();
    expect(output.position()).toBe(31);
  });

  it('seeks in the track that plays instead of loading it again', async () => {
    const { output, host, tracks, event } = setup();
    await output.load(tracks[0], 0, { paused: false });
    event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    expect(await output.load(tracks[0], 90, { paused: false })).toBe('playing');
    expect(api.loadPlaybackMedia).toHaveBeenCalledOnce();
    expect(api.seekPlaybackTarget).toHaveBeenCalledWith(
      'https://music.example',
      TARGET.id,
      90_000,
    );
    expect(host.seeked).toHaveBeenCalledWith(90);
  });

  it('loads the track again where it was when the device forgot it', async () => {
    const forgot = Object.assign(new Error('Unable to seek on the device'), {
      code: 'TAKEN_OVER',
    });
    const { output, host, tracks, event } = setup();
    await output.load(tracks[0], 0, { paused: false });
    event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    api.loadPlaybackMedia.mockClear();

    // a seek
    api.seekPlaybackTarget.mockRejectedValueOnce(forgot);
    expect(await output.load(tracks[0], 60, { paused: false })).toBe('playing');
    expect(api.loadPlaybackMedia).toHaveBeenCalledOnce();
    expect(api.loadPlaybackMedia.mock.calls[0][3]).toMatchObject({
      positionMs: 60_000,
      autoplay: true,
    });

    // Play, after a pause
    event('state', {
      transport: 'paused',
      mediaId: 'm1',
      trackId: 'a',
      positionMs: 90_000,
    });
    api.loadPlaybackMedia.mockClear();
    api.sendPlaybackCommand.mockRejectedValueOnce(forgot);
    output.resume();
    await vi.waitFor(() =>
      expect(api.loadPlaybackMedia).toHaveBeenCalledOnce(),
    );
    expect(api.loadPlaybackMedia.mock.calls[0][3]).toMatchObject({
      positionMs: 90_000,
      autoplay: true,
    });
    expect(host.failed).not.toHaveBeenCalled();
  });

  it('loads the track again after a stop, as when files were dropped', async () => {
    const { output, host, tracks, event } = setup();
    const playing = async () => {
      await output.load(tracks[0], 0, { paused: false });
      event('state', {
        transport: 'paused',
        mediaId: 'm1',
        trackId: 'a',
        positionMs: 90_000,
      });
      api.loadPlaybackMedia.mockClear();
    };

    // chosen again
    await playing();
    output.stop();
    // the device tells of the track once more, before it heard of the stop
    event('state', { transport: 'paused', mediaId: 'm1', trackId: 'a' });
    expect(await output.load(tracks[0], 0, { paused: false })).toBe('playing');
    expect(api.loadPlaybackMedia).toHaveBeenCalledOnce();
    expect(api.seekPlaybackTarget).not.toHaveBeenCalled();
    // it is there now: a seek is a seek
    await output.load(tracks[0], 30, { paused: false });
    expect(api.seekPlaybackTarget).toHaveBeenCalledOnce();
    output.stop();

    // Play, from where it was
    await playing();
    output.stop();
    api.sendPlaybackCommand.mockClear();
    output.resume();
    await vi.waitFor(() =>
      expect(api.loadPlaybackMedia).toHaveBeenCalledOnce(),
    );
    expect(api.loadPlaybackMedia.mock.calls[0][3]).toMatchObject({
      positionMs: 90_000,
      autoplay: true,
    });
    expect(api.sendPlaybackCommand).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      'play',
    );
    expect(host.failed).not.toHaveBeenCalled();

    // Play for the dropped file: not the track before it
    await playing();
    output.stop();
    const file = { ...tracks[1], local: { key: 'x' } } as unknown as Track;
    expect(await output.load(file, 0, { paused: true })).toBe('failed');
    output.resume();
    expect(host.reload).toHaveBeenCalledExactlyOnceWith(file);
    expect(api.loadPlaybackMedia).not.toHaveBeenCalled();
  });

  it('tells a seek the device refuses for another reason', async () => {
    const { output, host, tracks } = setup();
    await output.load(tracks[0], 0, { paused: false });
    api.loadPlaybackMedia.mockClear();
    api.seekPlaybackTarget.mockRejectedValueOnce(
      Object.assign(new Error('gone'), { code: 'TARGET_UNAVAILABLE' }),
    );
    expect(await output.load(tracks[0], 60, { paused: false })).toBe('failed');
    expect(host.failed).toHaveBeenCalledOnce();
    expect(api.loadPlaybackMedia).not.toHaveBeenCalled();
  });

  it('follows the device to the next track it plays by itself', async () => {
    const { output, host, tracks, event, moveTo } = setup();
    await output.load(tracks[0], 0, { paused: false });
    event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    // the device starts b before the player moves on
    event('ended', { mediaId: 'm1', trackId: 'a' });
    expect(host.ended).toHaveBeenCalledExactlyOnceWith(false);
    event('state', { transport: 'playing', mediaId: 'm2', trackId: 'b' });
    expect(host.started).toHaveBeenCalledOnce();

    moveTo(1);
    expect(output.advance(tracks[1])).toBe('switched');
    await vi.waitFor(() => expect(host.started).toHaveBeenCalledTimes(2));
    // the server gets the tracks after b
    await vi.waitFor(() => expect(api.setPlaybackNext).toHaveBeenCalled());
    const next = (api.setPlaybackNext.mock.calls[0] as any[])[2];
    expect(next.map((item: any) => item.metadata.id)).toEqual(['c', 'd', 'e']);
  });

  it('hands the whole playlist to a JSMusicDB app, and not to a TV', async () => {
    const app = setup({
      ...TARGET,
      id: 'jsmusicdb:k1',
      type: 'jsmusicdb',
      name: 'Desktop',
    } as PlaybackTarget);
    app.moveTo(1);
    await app.output.load(app.tracks[1], 0, { paused: false });
    expect(api.loadPlaybackMedia.mock.calls[0][3].playlist).toEqual({
      name: 'Opeth',
      trackIds: ['a', 'b', 'c', 'd', 'e'],
      index: 1,
    });
    app.event('state', { transport: 'playing', mediaId: 'm1', trackId: 'b' });
    // nothing changed: nothing is sent
    app.output.preload();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(api.setPlaybackNext).not.toHaveBeenCalled();
    // a track left the playlist
    app.tracks.splice(3, 1);
    app.output.preload();
    await vi.waitFor(() => expect(api.setPlaybackNext).toHaveBeenCalled());
    expect((api.setPlaybackNext.mock.calls[0] as any[])[3]).toEqual({
      name: 'Opeth',
      trackIds: ['a', 'b', 'c', 'e'],
      index: 1,
    });

    vi.clearAllMocks();
    api.loadPlaybackMedia.mockResolvedValue({
      targetId: TARGET.id,
      mediaId: 'm1',
      state: 'transitioning',
    });
    const tv = setup();
    await tv.output.load(tv.tracks[0], 0, { paused: false });
    expect(api.loadPlaybackMedia.mock.calls[0][3].playlist).toBeUndefined();
  });

  it('loads a track the device did not have next', async () => {
    const { output, tracks, event } = setup();
    await output.load(tracks[0], 0, { paused: false });
    event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    // a skip: nothing ended, so the device plays a still
    expect(output.advance(tracks[1])).toBeUndefined();
    event('ended', { mediaId: 'm1', trackId: 'a' });
    expect(output.advance(tracks[3])).toBeUndefined();
  });

  it('tells the end of the last track as an end, not a pause', async () => {
    const { output, host, tracks, event } = setup();
    await output.load(tracks[0], 0, { paused: false });
    event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    event('ended', { mediaId: 'm1', trackId: 'a' });
    event('state', { transport: 'stopped' });
    expect(host.paused).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('lets a JSMusicDB app go after its last track, and leaves a TV be', async () => {
    const app = setup({
      ...TARGET,
      id: 'jsmusicdb:k1',
      type: 'jsmusicdb',
      name: 'Desktop',
    } as PlaybackTarget);
    await app.output.load(app.tracks[0], 0, { paused: false });
    app.event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    app.event('ended', { mediaId: 'm1', trackId: 'a' });
    app.output.stop();
    await vi.waitFor(() =>
      expect(api.sendPlaybackCommand).toHaveBeenCalledWith(
        expect.anything(),
        'jsmusicdb:k1',
        'stop',
      ),
    );

    vi.clearAllMocks();
    api.loadPlaybackMedia.mockResolvedValue({
      targetId: TARGET.id,
      mediaId: 'm1',
      state: 'transitioning',
    });
    const tv = setup();
    await tv.output.load(tv.tracks[0], 0, { paused: false });
    tv.event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    tv.event('ended', { mediaId: 'm1', trackId: 'a' });
    tv.output.stop();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(api.sendPlaybackCommand).not.toHaveBeenCalled();
  });

  const DAC: PlaybackTarget = {
    ...TARGET,
    id: 'jsmusicdb:dac',
    type: 'jsmusicdb',
    capabilities: { ...TARGET.capabilities, sound: true },
  };

  it('sends its ReplayGain along to a device that takes it, and when it changes', async () => {
    const { output, host, tracks } = setup(DAC);
    await output.load(tracks[0], 0, { paused: false });
    expect(api.loadPlaybackMedia.mock.calls[0][3].sound).toEqual({
      replayGain: true,
    });
    output.setGain();
    await vi.waitFor(() => expect(host.sound).toHaveBeenCalledTimes(2));
    expect(api.setPlaybackSound).not.toHaveBeenCalled();

    host.sound.mockResolvedValue({ replayGain: false });
    output.setGain();
    await vi.waitFor(() =>
      expect(api.setPlaybackSound).toHaveBeenCalledWith(
        'https://music.example',
        DAC.id,
        { replayGain: false },
      ),
    );
  });

  it('sends the last of quick changes last, one at a time', async () => {
    const { output, host, tracks } = setup(DAC);
    await output.load(tracks[0], 0, { paused: false });
    let answer = () => {};
    api.setPlaybackSound.mockImplementationOnce(
      () => new Promise<void>(resolve => (answer = resolve)),
    );
    await vi.waitFor(() => expect(host.sound).toHaveBeenCalledTimes(2));
    host.sound.mockResolvedValue({ replayGain: false });
    output.setGain();
    await vi.waitFor(() =>
      expect(api.setPlaybackSound).toHaveBeenCalledTimes(1),
    );
    host.sound.mockResolvedValue({ replayGain: true });
    output.setGain();
    expect(api.setPlaybackSound).toHaveBeenCalledTimes(1);
    answer();
    await vi.waitFor(() =>
      expect(api.setPlaybackSound).toHaveBeenCalledTimes(2),
    );
    expect((api.setPlaybackSound.mock.calls as any[])[1][2]).toEqual({
      replayGain: true,
    });
  });

  it('sends the sound of a slider that moves only now and then, and where it ends', async () => {
    const { output, host, tracks } = setup(DAC);
    await output.load(tracks[0], 0, { paused: false });
    await vi.waitFor(() => expect(host.sound).toHaveBeenCalledTimes(2));
    for (let step = 1; step <= 20; step++) {
      host.sound.mockResolvedValue({
        replayGain: true,
        balance: step / 20,
      } as never);
      output.soundChanged();
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    await vi.waitFor(() =>
      expect(api.setPlaybackSound).toHaveBeenLastCalledWith(
        'https://music.example',
        DAC.id,
        { replayGain: true, balance: 1 },
      ),
    );
    expect(api.setPlaybackSound.mock.calls.length).toBeLessThan(5);
  });

  it('sends the next change also when one failed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { output, host, tracks } = setup(DAC);
    await output.load(tracks[0], 0, { paused: false });
    let fail = () => {};
    api.setPlaybackSound.mockImplementationOnce(
      () =>
        new Promise<void>((_, reject) => (fail = () => reject(new Error()))),
    );
    await vi.waitFor(() => expect(host.sound).toHaveBeenCalledTimes(2));
    host.sound.mockResolvedValue({ replayGain: false });
    output.setGain();
    await vi.waitFor(() =>
      expect(api.setPlaybackSound).toHaveBeenCalledTimes(1),
    );
    output.setGain();
    fail();
    await vi.waitFor(() =>
      expect(api.setPlaybackSound).toHaveBeenCalledTimes(2),
    );
  });

  it('sends its sound to a DAC player that begins to share its device', async () => {
    const alone = { ...DAC, capabilities: TARGET.capabilities };
    const { output, targets, tracks } = setup(alone);
    targets.handle({ type: 'target-added', target: alone });
    await output.load(tracks[0], 0, { paused: false });
    expect(api.setPlaybackSound).not.toHaveBeenCalled();
    targets.handle({ type: 'target-updated', target: DAC });
    await vi.waitFor(() =>
      expect(api.setPlaybackSound).toHaveBeenCalledTimes(1),
    );
    // and again the next time
    targets.handle({ type: 'target-updated', target: alone });
    targets.handle({ type: 'target-updated', target: DAC });
    await vi.waitFor(() =>
      expect(api.setPlaybackSound).toHaveBeenCalledTimes(2),
    );
  });

  it('sends no sound to a device that keeps its own', async () => {
    const { output, host, tracks } = setup();
    await output.load(tracks[0], 0, { paused: false });
    output.setGain();
    await new Promise(resolve => setTimeout(resolve));
    expect(api.loadPlaybackMedia.mock.calls[0][3]).not.toHaveProperty('sound');
    expect(host.sound).not.toHaveBeenCalled();
    expect(api.setPlaybackSound).not.toHaveBeenCalled();
  });

  it('refuses a dropped file', async () => {
    const { output, host } = setup();
    const dropped = { ...track('x'), local: { key: 'x' } } as unknown as Track;
    expect(await output.load(dropped, 0, { paused: false })).toBe('failed');
    expect(host.failed).toHaveBeenCalled();
    expect(api.loadPlaybackMedia).not.toHaveBeenCalled();
  });

  it('tells a failed load, and an error of the device', async () => {
    const { output, host, tracks, event } = setup();
    api.loadPlaybackMedia.mockRejectedValueOnce(new Error('UNSUPPORTED_MEDIA'));
    expect(await output.load(tracks[0], 0, { paused: false })).toBe('failed');
    expect(host.failed).toHaveBeenCalledOnce();
    await output.load(tracks[0], 0, { paused: false });
    event('error', {
      error: { code: 'UPNP_ERROR', message: 'Device refused' },
    });
    expect(host.failed).toHaveBeenCalledTimes(2);
  });

  it('hears nothing more once it is done with', async () => {
    const { output, host, tracks, event } = setup();
    await output.load(tracks[0], 0, { paused: false });
    output.dispose();
    event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    expect(host.started).not.toHaveBeenCalled();
  });

  it('plays the track again when the device has nothing left', async () => {
    const { output, host, tracks, event } = setup();
    await output.load(tracks[0], 0, { paused: false });
    event('state', { transport: 'playing', mediaId: 'm1', trackId: 'a' });
    event('ended', { mediaId: 'm1', trackId: 'a' });
    output.resume();
    expect(host.reload).toHaveBeenCalledWith(tracks[0]);
    expect(api.sendPlaybackCommand).not.toHaveBeenCalled();
  });
});
