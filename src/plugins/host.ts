import { createStore, del, delMany, get, keys, set } from 'idb-keyval';
import {
  getJwt,
  getServer,
  refreshAccessToken,
} from '../api/node-mp3stream/index.js';
import musicdb, { type MusicDB, type Track } from '../components/musicdb';
import {
  findTrackById,
  findTracksByIds,
} from '../components/musicdb/track-ids';
import {
  hasLastfmKey,
  lastfmRead,
} from '../components/album-art/provider/metainfo';
import '../components/plugins/plugin-dialog';
import { ToastEvent } from '../components/toast/toast-event';
import { libraryService } from '../services/library-service';
import { navigationService } from '../services/navigation-service';
import { playerService } from '../services/player-service';
import type {
  PageActionPoint,
  PluginEntry,
  PluginService,
} from '../services/plugin-service';
import { sessionService } from '../services/session-service';
import { settingsService } from '../services/settings-service';
import boxedList from '../styles/boxed-list';
import buttons from '../styles/buttons';
import container from '../styles/container';
import forms from '../styles/forms';
import headers from '../styles/headers';
import pageTitle from '../styles/page-title';
import smallMuted from '../styles/small-muted';
import statusPage from '../styles/status-page';
import tag from '../styles/tag';
import toggleGroup from '../styles/toggle-group';
import pluginLayout from '../styles/plugin-layout';
// part of the plugin API: plugins render these elements as they are
import '../components/album-art/album-art';
import '../components/loading-indicator/loading-indicator';
import { linkedAccounts } from '../utils/accounts';
import {
  getLastFMUserName,
  MAX_SCROBBLES_PER_CALL,
  scrobbleBatch,
  takeLegacyScrobbles,
} from '../utils/lastfm';
import {
  getCachedListenBrainzUserName,
  getListenBrainzStats,
  importListenBrainzListens,
  MAX_LISTENS_PER_CALL,
} from '../utils/listenbrainz';
import { getLinkedListenBrainzUser } from '../utils/listenbrainz-session';
import { musicbrainzGet } from '../utils/musicbrainz';
import { getSettingByName } from '../utils/settings';
import {
  getCurrentPlaylist,
  setCurrentPlaylist,
  setCurrentTime,
} from '../utils/player';
import type {
  LibraryQuery,
  LifecycleEvents,
  On,
  PlaybackState,
  PlayerEvents,
  PluginAlbum,
  PluginArtist,
  PluginDialog,
  PluginHost,
  PluginPageActions,
  ScrobbleService,
  SettingValue,
  PluginTarget,
} from './api.js';
import type { PlaybackTarget } from '../api/node-mp3stream/playback';
import { PLUGIN_API_VERSION } from './api.js';
import * as lit from './lit-exports.js';
import { toPluginAlbum, toPluginArtist, toPluginTrack } from './convert.js';
import { sanitize } from './sanitize.js';
import { createEqualizer } from './equalizer.js';
import { telemetry } from '../services/telemetry';
import { targetsService } from '../services/targets-service';

const storage = () => createStore('jsmusicdb-plugin-storage', 'storage');
const PROGRESS_INTERVAL = 1000;

/** A device as plugins see it: a copy, without the server's details. */
const toPluginTarget = (
  target: PlaybackTarget | undefined,
): PluginTarget | undefined =>
  target && { id: target.id, name: target.name, type: target.type };

// --- plain copies of the library's objects ---------------------------------

export { toPluginAlbum, toPluginArtist, toPluginTrack } from './convert.js';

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

/** Last.fm methods that only read, such as artist.getInfo. */
const LASTFM_READ = /^[a-z]+\.(get[a-z]*|search)$/i;
/** Parameters the host sets itself, never the plugin. */
const LASTFM_OWN = new Set(['api_key', 'sk', 'api_sig', 'format', 'method']);

/** The app's language, as a primary language subtag such as `en`. */
const appLanguage = () =>
  (document.documentElement.lang || 'en').split('-')[0].toLowerCase();

/**
 * An artist, album or track by name, as a plain copy. The collection answers
 * with an empty album or track, not with nothing, for one it does not have.
 */
const findByName = (mdb: MusicDB, { artist, album, track }: LibraryQuery) => {
  if (track !== undefined) {
    const found = mdb.getTrackByArtistAndName(String(artist), String(track));
    return found?.title ? toPluginTrack(found) : undefined;
  }
  const owner = mdb.getArtistByName(String(artist));
  if (!owner) return undefined;
  if (album === undefined) return toPluginArtist(owner);
  const found = mdb.getAlbumByArtistAndName(owner, String(album));
  return found?.name ? toPluginAlbum(found) : undefined;
};

/** Reading whose accounts are linked, not only that they are. */
const ACCOUNTS_READ = 'accounts:read';

/** The user name of a linked account; undefined when it is not linked. */
const accountUser = async (service: ScrobbleService) => {
  if (!(await linkedAccounts())[service]) return undefined;
  if (service === 'lastfm') return getLastFMUserName();
  return (
    (await getLinkedListenBrainzUser()) ||
    getCachedListenBrainzUserName(await getSettingByName('listenbrainzToken'))
  );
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

  // ids saved before format 2 find their track, which has the new id
  const tracksById = async (ids: string[]) =>
    findTracksByIds(await musicdb, ids);

  // what a plugin adds, only as listed in its manifest
  const declared = (
    point:
      | 'homePanels'
      | 'nowPlayingActions'
      | 'nowPlayingOverlays'
      | 'nowPlayingVisualizers'
      | 'playlistSources'
      | 'settingsPages'
      | PageActionPoint,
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

  const pageActions = <T>(point: PageActionPoint): PluginPageActions<T> => ({
    define(action, value) {
      declared(point, action);
      register(registry =>
        (registry[point] as Map<string, unknown>).set(action, value),
      );
    },
    setHidden(action, hidden) {
      declared(point, action);
      const key = `${point}:${action}`;
      register(registry =>
        hidden ? registry.hidden.add(key) : registry.hidden.delete(key),
      );
    },
  });

  // one dialog at a time
  let openDialog: PluginDialog | undefined;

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
      currentTime: () => playerService.currentTime ?? position,
      get target() {
        return toPluginTarget(targetsService.selected);
      },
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
        return album?.name ? toPluginAlbum(album) : undefined;
      },
      async tracks(artistName, albumName) {
        const mdb = await musicdb;
        const artist = mdb.getArtistByName(artistName);
        const album = artist && mdb.getAlbumByArtistAndName(artist, albumName);
        return (album?.tracks ?? []).map(toPluginTrack);
      },
      async track(trackId) {
        const track = await findTrackById(await musicdb, trackId);
        return track ? toPluginTrack(track) : undefined;
      },
      async match(queries) {
        if (!Array.isArray(queries)) throw new Error('match() takes a list');
        const mdb = await musicdb;
        return queries.map(query => findByName(mdb, query));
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
      define(panel, render, { link } = {}) {
        declared('homePanels', panel);
        if (link && !/^\/(?!\/)/.test(link.path)) {
          throw new Error("A panel's link takes a path in the app");
        }
        register(registry =>
          registry.panels.set(panel, {
            render,
            ...(link && {
              link: { path: link.path, title: String(link.title) },
            }),
          }),
        );
      },
      setHidden(panel, hidden) {
        declared('homePanels', panel);
        const key = `homePanels:${panel}`;
        register(registry =>
          hidden ? registry.hidden.add(key) : registry.hidden.delete(key),
        );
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
    nowPlayingOverlays: {
      define(overlay, render) {
        declared('nowPlayingOverlays', overlay);
        register(registry => registry.overlays.set(overlay, render));
      },
      setHidden(overlay, hidden) {
        declared('nowPlayingOverlays', overlay);
        const key = `nowPlayingOverlays:${overlay}`;
        register(registry =>
          hidden ? registry.hidden.add(key) : registry.hidden.delete(key),
        );
      },
    },
    nowPlayingVisualizers: {
      define(visualizer, render) {
        declared('nowPlayingVisualizers', visualizer);
        register(registry => registry.visualizers.set(visualizer, render));
      },
    },
    playlistSources: {
      define(source, render) {
        declared('playlistSources', source);
        register(registry => registry.playlistSources.set(source, render));
      },
      setHidden(source, hidden) {
        declared('playlistSources', source);
        const key = `playlistSources:${source}`;
        register(registry =>
          hidden ? registry.hidden.add(key) : registry.hidden.delete(key),
        );
      },
    },
    artistActions: pageActions<PluginArtist>('artistActions'),
    albumActions: pageActions<PluginAlbum>('albumActions'),
    dialog: {
      open({ title, render, styles = [], lang }) {
        openDialog?.close();
        const controller = new AbortController();
        const element = document.createElement('plugin-dialog');
        element.heading = String(title);
        element.contentLang = lang;
        const close = () => {
          if (controller.signal.aborted) return;
          controller.abort();
          element.close();
          element.remove();
          if (openDialog === handle) openDialog = undefined;
        };
        const handle: PluginDialog = { close, signal: controller.signal };
        openDialog = handle;
        if (signal.aborted) {
          close();
          return handle;
        }
        const own = { signal: controller.signal };
        element.addEventListener('close', close, own);
        signal.addEventListener('abort', close, own);
        globalThis.navigation?.addEventListener('navigatesuccess', close, own);
        document.body.append(element);
        void (async () => {
          await element.show();
          if (controller.signal.aborted) return;
          element.adoptStyles(styles);
          try {
            await render(element.content, controller.signal);
          } catch (error) {
            if (controller.signal.aborted) return;
            console.error(`${manifest.name}: the dialog failed`, error);
            telemetry.plugin('Plugin dialog failed', error, manifest);
            element.content.textContent = 'This could not be shown.';
          }
        })();
        return handle;
      },
    },
    lastfm: {
      get available() {
        return hasLastfmKey();
      },
      async get(method, params = {}, { fresh = false } = {}) {
        if (!hasLastfmKey()) throw new Error('This app has no Last.fm key');
        if (!LASTFM_READ.test(method)) {
          throw new Error(`lastfm.get() only reads; ${method} does not`);
        }
        const own = Object.fromEntries(
          Object.entries(params)
            .filter(([key]) => !LASTFM_OWN.has(key))
            .map(([key, value]) => [key, String(value)]),
        );
        const answer = await lastfmRead(method, own, {
          fresh,
          spread: true,
        });
        if (answer.error) {
          throw new Error(
            `Last.fm ${method} failed: ${String(answer.message ?? answer.error)}`,
          );
        }
        // the answer is shared with the app: hand out a copy
        return structuredClone(answer);
      },
      scrobble(scrobbles) {
        if (!Array.isArray(scrobbles)) {
          return Promise.reject(new Error('scrobble() takes a list'));
        }
        if (scrobbles.length > MAX_SCROBBLES_PER_CALL) {
          return Promise.reject(
            new Error(`At most ${MAX_SCROBBLES_PER_CALL} scrobbles at a time`),
          );
        }
        return scrobbleBatch(
          scrobbles.map(scrobble => ({
            artist: String(scrobble.artist),
            track: String(scrobble.track),
            timestamp: Number(scrobble.timestamp),
            ...(scrobble.album ? { album: String(scrobble.album) } : {}),
            ...(Number.isFinite(scrobble.duration)
              ? { duration: Number(scrobble.duration) }
              : {}),
          })),
        );
      },
      takeLegacyScrobbles: () => takeLegacyScrobbles(),
    },
    listenbrainz: {
      get: (path, params = {}) =>
        getListenBrainzStats(
          String(path),
          Object.fromEntries(
            Object.entries(params).map(([key, value]) => [key, String(value)]),
          ),
        ),
      async submit(listens) {
        if (!Array.isArray(listens)) throw new Error('submit() takes a list');
        if (listens.length > MAX_LISTENS_PER_CALL) {
          throw new Error(`At most ${MAX_LISTENS_PER_CALL} listens at a time`);
        }
        const token = await getSettingByName('listenbrainzToken');
        if (!token) throw new Error('No ListenBrainz account linked');
        await importListenBrainzListens(
          String(token),
          listens.map(listen => ({
            track: {
              artist: String(listen.artist),
              title: String(listen.track),
              ...(listen.album ? { album: String(listen.album) } : {}),
              ...(Number.isFinite(listen.durationMs)
                ? { durationMs: Number(listen.durationMs) }
                : {}),
            },
            listenedAt: Number(listen.listenedAt),
          })),
        );
      },
    },
    accounts: {
      get lastfm() {
        return accounts.lastfm;
      },
      get listenbrainz() {
        return accounts.listenbrainz;
      },
      async user(account) {
        if (!manifest.permissions?.includes(ACCOUNTS_READ)) {
          throw new Error(
            `${ACCOUNTS_READ} is not in the permissions of plugin.json`,
          );
        }
        return accountUser(account);
      },
    },
    scrobbling: {
      holdBack(holder) {
        if (
          typeof holder?.services !== 'function' ||
          typeof holder?.hold !== 'function'
        ) {
          throw new Error('holdBack() takes { services(), hold() }');
        }
        service.holdScrobbles(id, signal, holder);
      },
    },
    settingsPages: {
      define(page, value) {
        declared('settingsPages', page);
        if (!value?.element?.startsWith(`${id}-`)) {
          throw new Error(`A page element's name starts with "${id}-"`);
        }
        register(registry => registry.settingsPages.set(page, value));
      },
      setSubtitle(page, subtitle) {
        declared('settingsPages', page);
        register(registry => registry.subtitles.set(page, String(subtitle)));
      },
    },
    musicbrainz: {
      get: (path, params = {}) => {
        const own = Object.fromEntries(
          Object.entries(params)
            .filter(([key]) => key !== 'fmt')
            .map(([key, value]) => [key, String(value)]),
        );
        return musicbrainzGet(path, own);
      },
    },
    get language() {
      return appLanguage();
    },
    sanitize,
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
      setHidden(key, hidden) {
        if (!contributes.settings?.some(setting => setting.key === key)) {
          throw new Error(
            `${key} is not in contributes.settings of plugin.json`,
          );
        }
        register(registry =>
          hidden
            ? registry.hidden.add(`settings:${key}`)
            : registry.hidden.delete(`settings:${key}`),
        );
      },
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
      layout: pluginLayout.styleSheet!,
      toggleGroup: toggleGroup.styleSheet!,
      tag: tag.styleSheet!,
      statusPage: statusPage.styleSheet!,
      pageTitle: pageTitle.styleSheet!,
    },
    lit,
    equalizer: await createEqualizer(id, manifest.permissions, signal),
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
