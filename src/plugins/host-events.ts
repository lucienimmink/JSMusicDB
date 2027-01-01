import { currentRoute } from '../utils/base-path';
import type { PlaybackTarget } from '../api/node-mp3stream/playback';
import type { Track } from '../components/musicdb';
import { libraryService } from '../services/library-service';
import { playerService } from '../services/player-service';
import type { PluginService } from '../services/plugin-service';
import { sessionService } from '../services/session-service';
import { settingsService } from '../services/settings-service';
import { targetsService } from '../services/targets-service';
import { linkedAccounts } from '../utils/accounts';
import type { On, PlaybackState, PluginTarget } from './api.js';
import { toPluginTrack } from './convert.js';

const PROGRESS_INTERVAL = 1000;

export const emit = (target: EventTarget, type: string, detail: unknown) =>
  target.dispatchEvent(new CustomEvent(type, { detail }));

/** A signal that aborts with the plugin, or with the listener's own. */
const until = (plugin: AbortSignal, own?: AbortSignal) =>
  own ? AbortSignal.any([plugin, own]) : plugin;

/** An `on` over an EventTarget of CustomEvents. */
export const onTarget =
  <M>(target: () => EventTarget | undefined, plugin: AbortSignal): On<M> =>
  (type, listener, options) => {
    const controller = new AbortController();
    const signal = until(plugin, until(controller.signal, options?.signal));
    target()?.addEventListener(
      type,
      event => listener((event as CustomEvent).detail),
      { signal },
    );
    return () => controller.abort();
  };

const resolvedTheme = (): 'light' | 'dark' => {
  const theme = document.documentElement.dataset.theme;
  if (theme === 'light' || theme === 'dark') return theme;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

/** A device as plugins see it: a copy, without the server's details. */
export const toPluginTarget = (
  target: PlaybackTarget | undefined,
): PluginTarget | undefined =>
  target && { id: target.id, name: target.name, type: target.type };

// --- plain copies of the library's objects ---------------------------------

/**
 * The app's events, passed on as a plugin's own, and which accounts are
 * linked, for the plugin to read at once.
 */
export const followApp = async (
  service: PluginService,
  id: string,
  signal: AbortSignal,
) => {
  const lifecycle = new EventTarget();
  const options = { signal };
  service
    .events(id, signal)
    ?.addEventListener('ready', () => emit(lifecycle, 'ready', {}), options);
  // which accounts are linked, kept so plugins can read it at once
  let accounts = await linkedAccounts();
  sessionService.on(
    'account-change',
    async ({ account }) => {
      accounts = await linkedAccounts();
      if (signal.aborted) return;
      emit(lifecycle, 'account-change', { account });
    },
    options,
  );
  document.addEventListener(
    'visibilitychange',
    () =>
      emit(lifecycle, 'visibility-change', {
        visible: document.visibilityState === 'visible',
      }),
    options,
  );
  let theme = resolvedTheme();
  const themeChanged = () => {
    // the app sets the theme after the setting changes
    requestAnimationFrame(() => {
      const now = resolvedTheme();
      if (now === theme) return;
      theme = now;
      emit(lifecycle, 'theme-change', { theme });
    });
  };
  settingsService.on(
    'change',
    ({ setting }) => setting === 'theme' && themeChanged(),
    options,
  );
  matchMedia('(prefers-color-scheme: dark)').addEventListener(
    'change',
    themeChanged,
    options,
  );
  globalThis.navigation?.addEventListener(
    'navigatesuccess',
    () => emit(lifecycle, 'navigate', { path: currentRoute() }),
    options,
  );
  libraryService.on(
    'refresh',
    () => emit(lifecycle, 'library-refresh', {}),
    options,
  );
  libraryService.on(
    'scan-progress',
    () => emit(lifecycle, 'scan-progress', {}),
    options,
  );
  libraryService.on(
    'scan-finished',
    () => emit(lifecycle, 'scan-finished', {}),
    options,
  );

  return { target: lifecycle, accounts: () => accounts };
};

/** Playback as a plugin sees it: its events, its state and position. */
export const followPlayback = (signal: AbortSignal) => {
  const options = { signal };
  const playback = new EventTarget();
  let state: PlaybackState = playerService.active ? 'paused' : 'stopped';
  let currentId = playerService.currentTrack?.id;
  let position = (playerService.currentTrack?.position ?? 0) / 1000;
  let lastProgress = 0;
  const setState = (next: PlaybackState) => {
    if (next === state) return;
    state = next;
    emit(playback, 'playback-state', { state });
  };
  const follow = (track: Track) => {
    if (track.id !== currentId) {
      currentId = track.id;
      emit(playback, 'track-change', { track: toPluginTrack(track) });
    }
    if (track.isPlaying) setState('playing');
    else if (track.isPaused) setState('paused');
  };
  if (playerService.currentTrack) {
    const { isPlaying, isPaused } = playerService.currentTrack;
    state = isPlaying ? 'playing' : isPaused ? 'paused' : state;
  }
  playerService.on('track-change', ({ track }) => follow(track), options);
  playerService.on(
    'track-update',
    ({ track }) => {
      follow(track);
      position = (track.position ?? 0) / 1000;
      const now = Date.now();
      if (now - lastProgress < PROGRESS_INTERVAL) return;
      lastProgress = now;
      emit(playback, 'progress', {
        position,
        duration: track.duration / 1000,
      });
    },
    options,
  );
  playerService.on(
    'seek',
    detail => {
      position = detail.position;
      emit(playback, 'seek', { position });
    },
    options,
  );
  playerService.on(
    'active-change',
    ({ active }) => !active && setState('stopped'),
    options,
  );
  targetsService.on(
    'selected-change',
    ({ target }) =>
      emit(playback, 'target-change', { target: toPluginTarget(target) }),
    options,
  );
  playerService.on(
    'art-change',
    ({ art }) => emit(playback, 'art-change', { art }),
    options,
  );
  playerService.on(
    'playlist-loaded',
    () => emit(playback, 'playlist-loaded', {}),
    options,
  );
  playerService.on(
    'scrobble',
    ({ track, loved, listenedAt }) =>
      emit(playback, 'scrobble', {
        track: toPluginTrack(track),
        loved,
        listenedAt,
      }),
    options,
  );

  return {
    target: playback,
    state: () => state,
    position: () => position,
  };
};
