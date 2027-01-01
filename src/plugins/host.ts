import { currentRoute } from '../utils/base-path';
import musicdb from '../components/musicdb';
import { ToastEvent } from '../components/toast/toast-event';
import { navigationService } from '../services/navigation-service';
import { playerService } from '../services/player-service';
import type { PluginEntry, PluginService } from '../services/plugin-service';
import { targetsService } from '../services/targets-service';
import {
  appendToCurrentPlaylist,
  setCurrentPlaylist,
  setCurrentTime,
} from '../utils/player';
// part of the plugin API: plugins render these elements as they are
import '../components/album-art/album-art';
import '../components/loading-indicator/loading-indicator';
import type {
  LifecycleEvents,
  PlayerEvents,
  PluginHost,
  SettingValue,
} from './api.js';
import { PLUGIN_API_VERSION } from './api.js';
import { toPluginTrack } from './convert.js';
import { createEqualizer } from './equalizer.js';
import { contributionsApi } from './host-contributions.js';
import { dialogApi } from './host-dialog.js';
import {
  emit,
  followApp,
  followPlayback,
  onTarget,
  toPluginTarget,
} from './host-events.js';
import {
  ACCOUNTS_READ,
  accountUser,
  libraryApi,
  musicbrainzApi,
  scrobbleServicesApi,
  serverApi,
  storageApi,
  stylesApi,
} from './host-services.js';
import * as lit from './lit-exports.js';
import { sanitize } from './sanitize.js';
import { createVolume } from './volume.js';
import { windowApi } from './host-window.js';
import { pluginWindow } from '../utils/plugin-window';
import { showBackdrop } from './show-backdrop.js';
import { showSeekBar } from './show-seek-bar.js';

export { toPluginAlbum, toPluginArtist, toPluginTrack } from './convert.js';

/** The app's language, as a primary language subtag such as `en`. */
const appLanguage = () =>
  (document.documentElement.lang || 'en').split('-')[0].toLowerCase();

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
  const options = { signal };
  const app = await followApp(service, id, signal);
  const playback = followPlayback(signal);
  const contributions = contributionsApi(service, manifest, signal);

  // ids saved before format 2 find their track, which has the new id
  const tracksById = async (ids: string[]) =>
    (await musicdb).findTracksByIds(ids);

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

  const host: PluginHost = {
    apiVersion: PLUGIN_API_VERSION,
    plugin: manifest,
    signal,
    assetUrl: path => new URL(path, entry.base).href,
    on: onTarget<LifecycleEvents>(() => app.target, signal),
    player: {
      on: onTarget<PlayerEvents>(() => playback.target, signal),
      get state() {
        return playback.state();
      },
      currentTrack: () =>
        playerService.currentTrack
          ? toPluginTrack(playerService.currentTrack)
          : undefined,
      currentTime: () => playerService.currentTime ?? playback.position(),
      get target() {
        return toPluginTarget(targetsService.selected);
      },
      get art() {
        return playerService.active ? playerService.art : undefined;
      },
      play: () =>
        playback.state() === 'paused' && playerService.togglePlayPause(),
      pause: () =>
        playback.state() === 'playing' && playerService.togglePlayPause(),
      togglePlayPause: () => playerService.togglePlayPause(),
      previous: () => playerService.previous(),
      next: () => playerService.next(),
      seek: seconds => playerService.setPosition(seconds),
      showBackdrop: (element, { signal: own } = {}) =>
        showBackdrop(element, own ? AbortSignal.any([signal, own]) : signal),
      showSeekBar: (element, { signal: own } = {}) =>
        showSeekBar(element, own ? AbortSignal.any([signal, own]) : signal),
      async playTracks(
        ids,
        { start = 0, name = manifest.name, continueWith } = {},
      ) {
        if (
          continueWith !== undefined &&
          !service.registry(id, signal)?.queueProviders.has(continueWith)
        ) {
          throw new Error(`${continueWith} is not one of its queueProviders`);
        }
        const tracks = await tracksById(ids);
        if (!tracks.length || signal.aborted) return;
        await setCurrentPlaylist({
          name,
          tracks,
          index: Math.min(Math.max(start, 0), tracks.length - 1),
          type: 'playlist',
          ...(continueWith && { provider: `${id}/${continueWith}` }),
        });
        await setCurrentTime(0);
        playerService.startCurrentPlaylist();
      },
      async queueTracks(ids) {
        const tracks = await tracksById(ids);
        if (!tracks.length || signal.aborted) return;
        await appendToCurrentPlaylist(tracks, current => ({
          name: current?.name ?? manifest.name,
          type: current?.type ?? 'playlist',
        }));
      },
    },
    library: libraryApi(),
    navigation: {
      navigate: path => navigationService.navigate(path),
      get route() {
        return currentRoute();
      },
    },
    ...contributions.api,
    dialog: dialogApi(manifest, signal),
    floatingWindow: windowApi(manifest, signal),
    ...scrobbleServicesApi(),
    accounts: {
      get lastfm() {
        return app.accounts().lastfm;
      },
      get listenbrainz() {
        return app.accounts().listenbrainz;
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
    musicbrainz: musicbrainzApi(),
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
        contributions.register(registry =>
          hidden
            ? registry.hidden.add(`settings:${key}`)
            : registry.hidden.delete(`settings:${key}`),
        );
      },
    },
    storage: storageApi(id),
    notify: text =>
      pluginWindow(id).dispatchEvent(new ToastEvent(String(text))),
    styles: stylesApi(),
    lit,
    equalizer: await createEqualizer(id, manifest.permissions, signal),
    volume: createVolume(signal),
    server: serverApi(),
  };
  return host;
}
