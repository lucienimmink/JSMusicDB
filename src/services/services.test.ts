// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { LibraryService } from './library-service';
import { dialogForRoute, NavigationService } from './navigation-service';
import {
  PLAY_PLAYER,
  PlayerService,
  type PlayerController,
  type PlayerTrack,
} from './player-service';
import { SettingsService } from './settings-service';
import { FakeNavigation } from '../test/fake-navigation';
import type { AudioTap } from '../utils/audio-tap';

const settingsStore = vi.hoisted(() => new Map<string, unknown>());
vi.mock('../utils/settings', () => ({
  setSetting: vi.fn(async (setting: string, value: unknown) => {
    settingsStore.set(setting, value);
  }),
}));

const fakeTrack = (fields: Partial<PlayerTrack>) => fields as PlayerTrack;

const createController = (): PlayerController => ({
  startCurrentPlaylist: vi.fn(),
  togglePlayPause: vi.fn(),
  toggleLoved: vi.fn(),
  previous: vi.fn(),
  next: vi.fn(),
  setPosition: vi.fn(),
  toggleShuffle: vi.fn(),
});

describe('PlayerService', () => {
  it('routes playback commands to the attached controller', () => {
    const player = new PlayerService();
    const controller = createController();
    player.attachController(controller, new AbortController().signal);

    player.togglePlayPause();
    player.previous();
    player.next();
    player.setPosition(42);
    player.toggleLoved();
    player.toggleShuffle();

    expect(controller.togglePlayPause).toHaveBeenCalledOnce();
    expect(controller.previous).toHaveBeenCalledOnce();
    expect(controller.next).toHaveBeenCalledOnce();
    expect(controller.setPosition).toHaveBeenCalledWith(42);
    expect(controller.toggleLoved).toHaveBeenCalledOnce();
    expect(controller.toggleShuffle).toHaveBeenCalledOnce();
  });

  it('detaches the controller when its signal aborts', () => {
    const player = new PlayerService();
    const controller = createController();
    const abort = new AbortController();
    player.attachController(controller, abort.signal);

    abort.abort();
    player.next();

    expect(controller.next).not.toHaveBeenCalled();
  });

  it('keeps a newer controller when an older one detaches', () => {
    const player = new PlayerService();
    const first = createController();
    const second = createController();
    const firstAbort = new AbortController();
    player.attachController(first, firstAbort.signal);
    player.attachController(second, new AbortController().signal);

    firstAbort.abort();
    player.next();

    expect(second.next).toHaveBeenCalledOnce();
  });

  it('activates the player when a playlist starts, even without a controller', () => {
    const player = new PlayerService();
    const activity: boolean[] = [];
    player.on('active-change', ({ active }) => activity.push(active));

    player.startCurrentPlaylist();
    player.stopped();

    expect(activity).toEqual([true, false]);
    expect(player.active).toBe(false);
  });

  it('keeps a start or load for the player that is not there yet', () => {
    const player = new PlayerService();
    player.loadCurrentPlaylist();
    expect(player.active).toBe(true);
    expect(player.takePending()).toBe('load');
    // once only
    expect(player.takePending()).toBeUndefined();
    player.startCurrentPlaylist();
    expect(player.takePending()).toBe('start');

    // the player attaches before it takes what waits for it
    player.loadCurrentPlaylist();
    const opened = new AbortController();
    player.attachController(createController(), opened.signal);
    expect(player.takePending()).toBe('load');
    opened.abort();

    // with a player, it goes to it, and nothing waits
    const controller = {
      ...createController(),
      loadCurrentPlaylist: vi.fn(),
    };
    player.attachController(controller, new AbortController().signal);
    player.loadCurrentPlaylist();
    expect(controller.loadCurrentPlaylist).toHaveBeenCalledOnce();
    expect(player.takePending()).toBeUndefined();
  });

  it('resumes by showing the player, which then plays where it was', () => {
    const player = new PlayerService();
    const controller = createController();
    player.attachController(controller, new AbortController().signal);
    player.resumeCurrentPlaylist();
    expect(player.active).toBe(true);
    // the player resumes by itself: no start from the beginning
    expect(controller.startCurrentPlaylist).not.toHaveBeenCalled();
    expect(player.takePending()).toBeUndefined();
  });

  it('publishes typed state notifications and keeps the latest state', () => {
    const player = new PlayerService();
    const updates: unknown[] = [];
    const shuffles: boolean[] = [];
    player.on('track-update', update => updates.push(update));
    player.on('shuffle-change', ({ isShuffled }) => shuffles.push(isShuffled));

    const track = fakeTrack({ id: 't1' });
    player.publishTrackUpdate({ track, type: PLAY_PLAYER });
    player.setShuffled(true);
    player.setError(true);

    expect(updates).toEqual([{ track, type: PLAY_PLAYER }]);
    expect(shuffles).toEqual([true]);
    expect(player.isShuffled).toBe(true);
    expect(player.hasError).toBe(true);
  });

  it('remembers the current track and audio source for late consumers', () => {
    const player = new PlayerService();
    const track = fakeTrack({ id: 't2' });
    const source = {} as AudioTap;

    player.publishTrackChange({ track });
    player.setAudioSource(source);

    expect(player.currentTrack).toBe(track);
    expect(player.audioSource).toBe(source);
  });

  it('tells the lists which track it is on when details change before it says so', () => {
    const player = new PlayerService();
    const before = fakeTrack({ id: 'before' });
    const ready = fakeTrack({ id: 'ready' });
    player.publishTrackChange({ track: before });
    player.attachController(
      { refreshTrack: () => ready } as never,
      new AbortController().signal,
    );
    const updates: string[] = [];
    player.on('track-update', ({ track }) => updates.push(track.id));

    player.trackDetailsChanged();
    expect(updates).toEqual(['ready']);
    expect(player.currentTrack).toBe(ready);
  });

  it('knows what the scanner does, and when the scan wrote the collection', () => {
    const library = new LibraryService();
    const events: string[] = [];
    library.on('scan-progress', ({ status }) => events.push(status));
    library.on('scan-written', () => events.push('written'));
    library.on('scan-finished', () => events.push('finished'));

    library.scanProgress('scanning');
    library.scanProgress('scanning');
    expect(library.scanStatus).toBe('scanning');
    library.scanProgress('looking-up');
    library.scanProgress('looking-up');
    expect(library.scanStatus).toBe('looking-up');
    library.scanFinished();
    expect(library.scanStatus).toBeUndefined();
    // a lookup on its own wrote nothing before it
    library.scanProgress('looking-up');

    expect(events).toEqual([
      'scanning',
      'scanning',
      'looking-up',
      'written',
      'looking-up',
      'finished',
      'looking-up',
    ]);
  });

  it('removes listeners registered with an aborted signal', () => {
    const player = new PlayerService();
    const listener = vi.fn();
    const abort = new AbortController();
    player.on('track-update', listener, { signal: abort.signal });

    abort.abort();
    player.publishTrackUpdate({ track: fakeTrack({ id: 't1' }) });

    expect(listener).not.toHaveBeenCalled();
  });
});

describe('SettingsService', () => {
  it('persists a setting before notifying listeners about it', async () => {
    const settings = new SettingsService();
    const source = {};
    const seen: unknown[] = [];
    settings.on('change', change =>
      seen.push({ ...change, stored: settingsStore.get(change.setting) }),
    );

    await settings.set('visual', true, source);

    expect(seen).toEqual([
      { setting: 'visual', value: true, source, stored: true },
    ]);
  });
});

describe('NavigationService', () => {
  const createRoot = () => {
    const classes = new Set<string>();
    return {
      classList: {
        toggle: (name: string, force: boolean) =>
          force ? classes.add(name) : classes.delete(name),
      },
      matches: () => classes.has('playing'),
      classes,
    };
  };

  it('locks scrolling except on the now playing view', () => {
    const root = createRoot();
    const navigation = new NavigationService(() => root as any);
    navigation.setScrollLocked(true);
    expect(root.classes.has('noscroll')).toBe(true);
    navigation.setScrollLocked(false);
    expect(root.classes.has('noscroll')).toBe(false);
    // the app shell has its playing attribute: html:has(...) matches
    root.classes.add('playing');
    navigation.setScrollLocked(true);
    expect(root.classes.has('noscroll')).toBe(false);
  });

  it('routes to the album of a track in place of the current entry', () => {
    const fake = new FakeNavigation();
    const navigation = new NavigationService(
      () => undefined,
      () => fake as any,
    );
    navigation.showTrackAlbum({
      id: 'track-1',
      artist: { letter: { escapedLetter: 'B' }, escapedName: 'Beatles' },
      album: { escapedName: 'Abbey%20Road' },
    });
    expect(fake.entries).toEqual([
      {
        url: '/letter/B/artist/Beatles/album/Abbey%20Road?id=track-1',
        type: 'replace',
      },
    ]);
  });

  it('selects the track in the column browser while it is open', () => {
    history.replaceState(null, '', '/browse/ABBA');
    const fake = new FakeNavigation();
    const navigation = new NavigationService(
      () => undefined,
      () => fake as any,
    );
    navigation.showTrackAlbum({
      id: 'track-1',
      artist: { escapedName: 'VARIOUS%20ARTISTS' },
      album: { escapedName: 'HITS' },
    });
    expect(fake.entries).toEqual([
      { url: '/browse/VARIOUS%20ARTISTS/HITS', type: 'replace' },
    ]);
  });

  it('goes back while the page before is the app’s, or else up', () => {
    const fake = new FakeNavigation();
    const navigation = new NavigationService(
      () => undefined,
      () => fake as any,
    );

    fake.canGoBack = true;
    navigation.goBack('/letter/C/artist/CURE');
    expect(fake.entries).toEqual([{ url: '', type: 'traverse' }]);

    fake.canGoBack = false;
    navigation.goBack('/letter/C/artist/CURE/album/DISINTEGRATION');
    expect(fake.entries.at(-1)).toEqual({
      url: '/letter/C/artist/CURE',
      type: 'replace',
    });
  });

  it('does not go back from the app to the website next to it', () => {
    vi.stubEnv('BASE_URL', '/app/');
    const pages = (before: string) => {
      const fake = {
        canGoBack: true,
        currentEntry: { index: 1 },
        entries: () => [{ url: before }, { url: 'https://music.example/app/' }],
        back: vi.fn(() => ({})),
        navigate: vi.fn(() => ({})),
      };
      new NavigationService(
        () => undefined,
        () => fake as any,
      ).goBack('/letter/C/artist/CURE');
      return fake;
    };
    const website = pages('https://music.example/');
    expect(website.back).not.toHaveBeenCalled();
    expect(website.navigate).toHaveBeenCalledWith('/app/artists', {
      history: 'replace',
    });
    expect(pages('https://music.example/app/albums').back).toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it('pushes a new entry, or replaces the current one', () => {
    const fake = new FakeNavigation();
    const navigation = new NavigationService(
      () => undefined,
      () => fake as any,
    );
    navigation.navigate('/artists');
    navigation.navigate('/albums', { replace: true });
    expect(fake.entries).toEqual([
      { url: '/artists', type: 'push' },
      { url: '/albums', type: 'replace' },
    ]);
  });

  it('asks for a dialog, at a page', () => {
    const navigation = new NavigationService(() => undefined);
    const requests: unknown[] = [];
    navigation.on('dialog-request', request => requests.push(request));

    navigation.openDialog('preferences', 'library');
    navigation.openDialog('about');

    expect(requests).toEqual([
      { dialog: 'preferences', page: 'library' },
      { dialog: 'about', page: undefined },
    ]);
  });

  it('turns the old preferences addresses into dialogs', () => {
    expect(dialogForRoute('/settings')).toEqual({ dialog: 'preferences' });
    expect(dialogForRoute('/settings/')).toEqual({ dialog: 'preferences' });
    expect(dialogForRoute('/settings/appearance')).toEqual({
      dialog: 'preferences',
      page: 'appearance',
    });
    expect(dialogForRoute('/settings/about')).toEqual({ dialog: 'about' });
    expect(dialogForRoute('/scrobble-cache')).toBeNull();
    expect(dialogForRoute('/')).toBeNull();
    expect(dialogForRoute('/settings-of-mine')).toBeNull();
    expect(dialogForRoute('/search/settings')).toBeNull();
  });
});

describe('LibraryService', () => {
  it('reports every scan completion, not only state changes', () => {
    const library = new LibraryService();
    const finished = vi.fn();
    library.on('scan-finished', finished);

    library.scanFinished();
    library.scanFinished();

    expect(finished).toHaveBeenCalledTimes(2);
  });

  it('tracks the SSE connection state', () => {
    const library = new LibraryService();
    library.setSseConnected(true);
    expect(library.sseConnected).toBe(true);
  });
});
