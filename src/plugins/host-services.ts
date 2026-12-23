import { createStore, del, delMany, get, keys, set } from 'idb-keyval';
import {
  getJwt,
  getServer,
  refreshAccessToken,
} from '../api/node-mp3stream/index.js';
import {
  hasLastfmKey,
  lastfmRead,
} from '../components/album-art/provider/metainfo';
import musicdb, { type MusicDB } from '../components/musicdb';
import { findTrackById } from '../components/musicdb/track-ids';
import boxedList from '../styles/boxed-list';
import buttons from '../styles/buttons';
import container from '../styles/container';
import forms from '../styles/forms';
import headers from '../styles/headers';
import pageTitle from '../styles/page-title';
import pluginLayout from '../styles/plugin-layout';
import smallMuted from '../styles/small-muted';
import statusPage from '../styles/status-page';
import tag from '../styles/tag';
import toggleGroup from '../styles/toggle-group';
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
import type { LibraryQuery, PluginHost, ScrobbleService } from './api.js';
import { toPluginAlbum, toPluginArtist, toPluginTrack } from './convert.js';

/*
 * The parts of the plugin API that are the same for every plugin: the
 * collection, the services the app talks to, and its styles.
 */

const storage = () => createStore('jsmusicdb-plugin-storage', 'storage');

/** Last.fm methods that only read, such as artist.getInfo. */
const LASTFM_READ = /^[a-z]+\.(get[a-z]*|search)$/i;
/** Parameters the host sets itself, never the plugin. */
const LASTFM_OWN = new Set(['api_key', 'sk', 'api_sig', 'format', 'method']);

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
export const ACCOUNTS_READ = 'accounts:read';

/** The user name of a linked account; undefined when it is not linked. */
export const accountUser = async (service: ScrobbleService) => {
  if (!(await linkedAccounts())[service]) return undefined;
  if (service === 'lastfm') return getLastFMUserName();
  return (
    (await getLinkedListenBrainzUser()) ||
    getCachedListenBrainzUserName(await getSettingByName('listenbrainzToken'))
  );
};

export const libraryApi = (): PluginHost['library'] => ({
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
    if (artistName === undefined) return mdb.sortedAlbums.map(toPluginAlbum);
    return (mdb.getArtistByName(artistName)?.albums ?? []).map(toPluginAlbum);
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
});

export const scrobbleServicesApi = (): Pick<
  PluginHost,
  'lastfm' | 'listenbrainz'
> => ({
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
});

export const musicbrainzApi = (): PluginHost['musicbrainz'] => ({
  get: (path, params = {}) => {
    const own = Object.fromEntries(
      Object.entries(params)
        .filter(([key]) => key !== 'fmt')
        .map(([key, value]) => [key, String(value)]),
    );
    return musicbrainzGet(path, own);
  },
});

/** A plugin's server calls: as the signed-in user, to the app's server. */
export const serverApi = (): PluginHost['server'] => ({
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
});

/** A plugin's own storage: its keys are kept apart from other plugins'. */
export const storageApi = (id: string): PluginHost['storage'] => {
  const prefix = `${id}\u0000`;
  return {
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
  };
};

export const stylesApi = (): PluginHost['styles'] => ({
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
});
