import { createStore, del, delMany, get, keys, set } from 'idb-keyval';
import {
  getJwt,
  getServer,
  refreshAccessToken,
} from '../api/node-mp3stream/index.js';
import musicdb, {
  type Album,
  type Artist,
  type MusicDB,
  type Track,
} from '../components/musicdb';
import { ToastEvent } from '../components/toast/toast-event';
import { libraryService } from '../services/library-service';
import {
  artistPath,
  navigationService,
  trackAlbumPath,
} from '../services/navigation-service';
import { playerService } from '../services/player-service';
import type { PluginEntry, PluginService } from '../services/plugin-service';
import { sessionService } from '../services/session-service';
import { settingsService } from '../services/settings-service';
import boxedList from '../styles/boxed-list';
import buttons from '../styles/buttons';
import container from '../styles/container';
import forms from '../styles/forms';
import headers from '../styles/headers';
import smallMuted from '../styles/small-muted';
import {
  getCurrentPlaylist,
  setCurrentPlaylist,
  setCurrentTime,
} from '../utils/player';
import type {
  LifecycleEvents,
  On,
  PlaybackState,
  PlayerEvents,
  PluginAlbum,
  PluginArtist,
  PluginHost,
  PluginTrack,
  SettingValue,
} from './api.js';
import { PLUGIN_API_VERSION } from './api.js';
import * as lit from './lit-exports.js';

const storage = () => createStore('jsmusicdb-plugin-storage', 'storage');
const PROGRESS_INTERVAL = 1000;

// --- plain copies of the library's objects ---------------------------------

const year = (album: Album | undefined) => {
  const value = Number(album?.year);
  return Number.isFinite(value) && value > 0 ? value : undefined;
};

export const toPluginTrack = (track: Track): PluginTrack => ({
  id: track.id,
  title: track.title,
  artist: track.trackArtist || track.artist?.name || '',
  albumArtist:
    track.album?.artist?.albumArtist || track.album?.artist?.name || '',
  album: track.album?.name ?? '',
  year: year(track.album),
  number: track.number,
  disc: track.disc,
  duration: track.duration / 1000,
  type: track.type,
  file: track.source?.url ?? '',
  mbid: track.album?.mbid || undefined,
  path: trackAlbumPath(track),
});

export const toPluginArtist = (artist: Artist): PluginArtist => ({
  name: artist.albumArtist || artist.name,
  albums: artist.albums?.length ?? 0,
  mbid: artist.mbid || undefined,
  path: artistPath(artist),
});

export const toPluginAlbum = (album: Album): PluginAlbum => ({
  name: album.name,
  artist: album.artist?.albumArtist || album.artist?.name || '',
  year: year(album),
  tracks: album.tracks?.length ?? 0,
  mbid: album.mbid || undefined,
  path: `${artistPath(album.artist ?? {})}/album/${album.escapedName}`,
});

// --- helpers -----------------------------------------------------------------

/** A signal that aborts with the plugin, or with the listener's own. */
const until = (plugin: AbortSignal, own?: AbortSignal) =>
  own ? AbortSignal.any([plugin, own]) : plugin;

/** An `on` over an EventTarget of CustomEvents. */
const onTarget =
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

const findTrack = (mdb: MusicDB, id: string) => {
  try {
    return mdb.getTrackById(id) || undefined;
  } catch {
    return undefined;
  }
};

// --- the host ---------------------------------------------------------------

/**
 * Makes the host object for a plugin. Everything a plugin listens to stops
 * when `signal` aborts: when the plugin is turned off, updated or removed.
 */
export async function createHost(
  service: PluginService,
  entry: PluginEntry,
  signal: AbortSignal,
): Promise<PluginHost> {
  const manifest = structuredClone(entry.plugin.manifest);
  const { id, contributes = {} } = manifest;

  // the app's events, passed on as the plugin's own
  const lifecycle = new EventTarget();
  const emit = (target: EventTarget, type: string, detail: unknown) =>
    target.dispatchEvent(new CustomEvent(type, { detail }));
  const options = { signal };
  service
    .events(id, signal)
    ?.addEventListener('ready', () => emit(lifecycle, 'ready', {}), options);
  sessionService.on(
    'account-change',
    ({ account }) => emit(lifecycle, 'account-change', { account }),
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
    () => emit(lifecycle, 'navigate', { path: location.pathname }),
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

  // playback, as plain objects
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
    'active-change',
    ({ active }) => !active && setState('stopped'),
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

  const tracksById = async (ids: string[]) => {
    const mdb = await musicdb;
    return ids
      .map(trackId => findTrack(mdb, trackId))
      .filter((track): track is Track => !!track);
  };

  // what a plugin adds, only as listed in its manifest
  const declared = (
    point: 'homePanels' | 'nowPlayingActions',
    item: string,
  ) => {
    if (!contributes[point]?.some(contribution => contribution.id === item)) {
      throw new Error(`${item} is not in contributes.${point} of plugin.json`);
    }
  };
  const register = (
    change: (
      registry: NonNullable<ReturnType<PluginService['registry']>>,
    ) => void,
  ) => {
    const registry = service.registry(id, signal);
    if (!registry) return;
    change(registry);
    service.contributionsChanged();
  };

  const settingsEvents = () => {
    // the host listens for `settings-change`, the plugin for `change`
    const target = new EventTarget();
    service
      .events(id, signal)
      ?.addEventListener(
        'settings-change',
        event => emit(target, 'change', (event as CustomEvent).detail),
        options,
      );
    return target;
  };
  const settingsTarget = settingsEvents();

  const prefix = `${id}\u0000`;

  const host: PluginHost = {
    apiVersion: PLUGIN_API_VERSION,
    plugin: manifest,
    signal,
    assetUrl: path => new URL(path, entry.base).href,
    on: onTarget<LifecycleEvents>(() => lifecycle, signal),
    player: {
      on: onTarget<PlayerEvents>(() => playback, signal),
      get state() {
        return state;
      },
      currentTrack: () =>
        playerService.currentTrack
          ? toPluginTrack(playerService.currentTrack)
          : undefined,
      currentTime: () => position,
      play: () => state === 'paused' && playerService.togglePlayPause(),
      pause: () => state === 'playing' && playerService.togglePlayPause(),
      togglePlayPause: () => playerService.togglePlayPause(),
      previous: () => playerService.previous(),
      next: () => playerService.next(),
      seek: seconds => playerService.setPosition(seconds),
      async playTracks(ids, { start = 0, name = manifest.name } = {}) {
        const tracks = await tracksById(ids);
        if (!tracks.length || signal.aborted) return;
        await setCurrentPlaylist({
          name,
          tracks,
          index: Math.min(Math.max(start, 0), tracks.length - 1),
          type: 'playlist',
        });
        await setCurrentTime(0);
        playerService.startCurrentPlaylist();
      },
      async queueTracks(ids) {
        const tracks = await tracksById(ids);
        if (!tracks.length || signal.aborted) return;
        const current = await getCurrentPlaylist();
        await setCurrentPlaylist({
          ...current,
          name: current?.name ?? manifest.name,
          tracks: [...(current?.tracks ?? []), ...tracks],
          index: current?.index ?? 0,
          type: current?.type ?? 'playlist',
        });
        playerService.setPlaylistLength(
          (current?.tracks.length ?? 0) + tracks.length,
        );
      },
    },
    library: {
      async search(query) {
        const mdb = await musicdb;
        const [artists, albums, tracks] = await Promise.all([
          mdb.searchArtist(query),
          mdb.searchAlbum(query),
          mdb.searchTrack(query),
        ]);
        return {
          artists: artists.map(toPluginArtist),
          albums: albums.map(toPluginAlbum),
          tracks: tracks.map(toPluginTrack),
        };
      },
      artists: async () => (await musicdb).artistsList().map(toPluginArtist),
      async artist(name) {
        const artist = (await musicdb).getArtistByName(name);
        return artist ? toPluginArtist(artist) : undefined;
      },
      async albums(artistName) {
        const mdb = await musicdb;
        if (artistName === undefined)
          return mdb.sortedAlbums.map(toPluginAlbum);
        return (mdb.getArtistByName(artistName)?.albums ?? []).map(
          toPluginAlbum,
        );
      },
      async album(artistName, name) {
        const mdb = await musicdb;
        const artist = mdb.getArtistByName(artistName);
        const album = artist && mdb.getAlbumByArtistAndName(artist, name);
        return album ? toPluginAlbum(album) : undefined;
      },
      async tracks(artistName, albumName) {
        const mdb = await musicdb;
        const artist = mdb.getArtistByName(artistName);
        const album = artist && mdb.getAlbumByArtistAndName(artist, albumName);
        return (album?.tracks ?? []).map(toPluginTrack);
      },
      async track(trackId) {
        const track = findTrack(await musicdb, trackId);
        return track ? toPluginTrack(track) : undefined;
      },
    },
    navigation: {
      navigate: path => navigationService.navigate(path),
      get route() {
        return location.pathname;
      },
    },
    pages: {
      define(path, page) {
        if (
          !contributes.pages?.some(contribution => contribution.path === path)
        ) {
          throw new Error(`${path} is not in contributes.pages of plugin.json`);
        }
        if (!page?.element?.startsWith(`${id}-`)) {
          throw new Error(`A page element's name starts with "${id}-"`);
        }
        register(registry => registry.pages.set(path, page));
      },
    },
    homePanels: {
      define(panel, render) {
        declared('homePanels', panel);
        register(registry => registry.panels.set(panel, render));
      },
    },
    nowPlayingActions: {
      define(action, value) {
        declared('nowPlayingActions', action);
        register(registry => registry.actions.set(action, value));
      },
      setHidden(action, hidden) {
        declared('nowPlayingActions', action);
        register(registry =>
          hidden ? registry.hidden.add(action) : registry.hidden.delete(action),
        );
      },
    },
    settings: {
      get: <T extends SettingValue>(key: string) =>
        service.setting(id, key) as T | undefined,
      all: () => service.settings(id),
      async set(key, value) {
        if (!contributes.settings?.some(setting => setting.key === key)) {
          throw new Error(
            `${key} is not in contributes.settings of plugin.json`,
          );
        }
        await service.setSetting(id, key, value);
      },
      on: onTarget(() => settingsTarget, signal),
    },
    storage: {
      get: key => get(prefix + key, storage()),
      set: (key, value) => set(prefix + key, value, storage()),
      delete: key => del(prefix + key, storage()),
      keys: async () =>
        (await keys(storage()))
          .map(String)
          .filter(key => key.startsWith(prefix))
          .map(key => key.slice(prefix.length)),
      async clear() {
        const own = (await keys(storage())).filter(key =>
          String(key).startsWith(prefix),
        );
        await delMany(own, storage());
      },
    },
    notify: text => window.dispatchEvent(new ToastEvent(String(text))),
    styles: {
      buttons: buttons.styleSheet!,
      forms: forms.styleSheet!,
      boxedList: boxedList.styleSheet!,
      container: container.styleSheet!,
      headers: headers.styleSheet!,
      smallMuted: smallMuted.styleSheet!,
    },
    lit,
    server: {
      async fetch(path, init = {}) {
        if (!path.startsWith('/') || path.startsWith('//')) {
          throw new Error('server.fetch() takes a path such as /api/plugins');
        }
        const server = await getServer();
        if (!server) throw new Error('Not signed in to node-mp3stream');
        const send = (jwt: string | undefined) => {
          const headers = new Headers(init.headers);
          if (jwt) headers.set('Authorization', `Bearer ${jwt}`);
          return fetch(`${server}${path}`, { ...init, headers });
        };
        const jwt = await getJwt();
        const response = await send(jwt);
        if (response.status !== 401 || !jwt) return response;
        const refreshed = await refreshAccessToken(server, jwt);
        return refreshed && refreshed !== jwt ? send(refreshed) : response;
      },
    },
  };
  return host;
}
