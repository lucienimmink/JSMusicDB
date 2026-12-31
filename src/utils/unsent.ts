import { get, update } from 'idb-keyval';
import type { ScrobbleService } from '../plugins/api.js';
import type { Track } from '../components/musicdb';
import { artistName } from './album-info';
import {
  getLastFMUserName,
  isLastFmLinked,
  scrobbleBatch,
  scrobbleTrack,
  toggleLoved,
  type BatchScrobble,
} from './lastfm';
import {
  importListenBrainzListens,
  scrobbleListenBrainzTrack,
  setRecordingFeedback,
  type ListenBrainzTrack,
} from './listenbrainz';
import { getLinkedListenBrainzUser } from './listenbrainz-session';
import { RefusedError } from './refused-error';
import { getSettingByName } from './settings';

/* Scrobbles and hearts a service did not take, because it or the network was
   away. They wait in IndexedDB, and go once the service answers again. */

const KEY = 'unsent';
/** The oldest go first when more than this many wait. */
const MAX_KEPT = 1000;
/** How many scrobbles go in one call; Last.fm takes no more. */
const BATCH = 50;
/** Last.fm ignores scrobbles older than this. */
const LASTFM_MAX_AGE_S = 14 * 24 * 60 * 60;

/** What the hearts of both services need of a track. */
type HeartTrack = Pick<Track, 'title' | 'credit'> & {
  artist: { name: string };
  album: { name: string; artist: { name: string } };
};
interface Kept {
  /** What it is about: a newer one with the same key takes its place. */
  key: string;
  /** The user it is for, so it never goes to another account. */
  account?: string;
}
type Unsent = Kept &
  (
    | { type: 'lastfm-play'; play: BatchScrobble }
    | {
        type: 'listenbrainz-play';
        play: { track: ListenBrainzTrack; listenedAt: number };
      }
    | {
        type: 'heart';
        service: ScrobbleService;
        track: HeartTrack;
        loved: boolean;
      }
  );
type Of<Type extends Unsent['type']> = Extract<Unsent, { type: Type }>;

const accountOf = (service: ScrobbleService) =>
  service === 'lastfm'
    ? (getLastFMUserName() as Promise<string | undefined>)
    : getLinkedListenBrainzUser();

const change = (to: (list: Unsent[]) => Unsent[]) =>
  update<Unsent[]>(KEY, (list = []) => to(list));

const keep = async (entry: Unsent, service: ScrobbleService) => {
  try {
    const account = await accountOf(service);
    await change(list =>
      [
        ...list.filter(({ key }) => key !== entry.key),
        { ...entry, account },
      ].slice(-MAX_KEPT),
    );
  } catch (error) {
    console.error('Unable to keep what was not sent:', error);
  }
};

const forget = async (keys: string[]) => {
  if (!keys.length) return;
  // most of the time nothing waits: no need to write then
  if (!(await get<Unsent[]>(KEY))?.length) return;
  await change(list => list.filter(({ key }) => !keys.includes(key)));
};

/**
 * Sends a play to a service, or keeps it with its own time to send later.
 * Never rejects.
 */
export const sendPlay = async (
  service: ScrobbleService,
  track: Track,
  listen: ListenBrainzTrack,
  at: Date,
  listenbrainzToken: string,
) => {
  const seconds = Math.floor(at.getTime() / 1000);
  try {
    if (service === 'lastfm') await scrobbleTrack(track, at);
    else await scrobbleListenBrainzTrack(listenbrainzToken, listen, +at);
  } catch (error) {
    if (error instanceof RefusedError) {
      console.warn(`A scrobble was refused by ${service}:`, error);
      return;
    }
    console.warn(`A scrobble waits until ${service} answers again:`, error);
    const key = `play|${service}|${seconds}|${track.title}`;
    await keep(
      service === 'lastfm'
        ? {
            key,
            type: 'lastfm-play',
            play: {
              artist: track.credit,
              track: track.title,
              album: track.album.name,
              timestamp: seconds,
            },
          }
        : {
            key,
            type: 'listenbrainz-play',
            play: { track: listen, listenedAt: seconds },
          },
      service,
    );
    return;
  }
  void flushUnsent();
};

const sendHeartTo = (
  service: ScrobbleService,
  track: Track | HeartTrack,
  loved: boolean,
  token: string,
) =>
  service === 'lastfm'
    ? toggleLoved(track, loved)
    : setRecordingFeedback(token, track, loved ? 1 : 0);

/** The last heart given to each track, by key: only that one counts. */
const newestHeart = new Map<string, symbol>();

/**
 * Loves or unloves a track on the linked services. One that does not answer
 * gets it later. Never rejects; resolves with false when they all refused.
 */
export const sendHeart = async (
  track: Track,
  loved: boolean,
  listenbrainzToken: string,
) => {
  const services: ScrobbleService[] = [];
  if (await isLastFmLinked()) services.push('lastfm');
  if (listenbrainzToken) services.push('listenbrainz');
  const taken = await Promise.all(
    services.map(async service => {
      const album = track.album?.name ?? '';
      const albumArtist = artistName(track.album?.artist);
      const key = `heart|${service}|${albumArtist}|${album}|${track.title}`;
      const turn = Symbol(key);
      newestHeart.set(key, turn);
      try {
        await sendHeartTo(service, track, loved, listenbrainzToken);
      } catch (error) {
        if (error instanceof RefusedError) {
          console.warn(`A heart was refused by ${service}:`, error);
          return false;
        }
        console.warn(`A heart waits until ${service} answers again:`, error);
        if (newestHeart.get(key) !== turn) return true;
        await keep(
          {
            key,
            type: 'heart',
            service,
            loved,
            track: {
              title: track.title,
              credit: track.credit,
              artist: { name: artistName(track.artist) },
              album: { name: album, artist: { name: albumArtist } },
            },
          },
          service,
        );
        return true;
      }
      // an older one that waits would undo this one
      if (newestHeart.get(key) === turn) await forget([key]).catch(() => {});
      return true;
    }),
  );
  return !taken.length || taken.includes(true);
};

/**
 * Sends plays in batches, and forgets those that are done. When a batch is
 * refused, its plays go one by one, so that a bad one only stops itself.
 */
const flushPlays = async <Entry extends Unsent>(
  entries: Entry[],
  send: (entries: Entry[]) => Promise<unknown>,
) => {
  const flush = async (batch: Entry[]) => {
    try {
      await send(batch);
    } catch (error) {
      if (!(error instanceof RefusedError)) throw error;
      if (batch.length > 1) {
        for (const entry of batch) await flush([entry]);
        return;
      }
      console.warn('A kept scrobble was refused:', error);
    }
    await forget(batch.map(({ key }) => key));
  };
  for (let i = 0; i < entries.length; i += BATCH)
    await flush(entries.slice(i, i + BATCH));
};

const flushHearts = async (hearts: Of<'heart'>[], token: string) => {
  for (const { key, service, track, loved } of hearts) {
    const turn = newestHeart.get(key);
    // given again since: that one goes by itself
    const waiting = await get<Unsent[]>(KEY);
    if (!waiting?.some(entry => entry.key === key)) continue;
    try {
      await sendHeartTo(service, track, loved, token);
    } catch (error) {
      if (!(error instanceof RefusedError)) throw error;
      console.warn('A kept heart was refused:', error);
    }
    if (newestHeart.get(key) === turn) await forget([key]);
  }
};

const flushAll = async () => {
  const all = await get<Unsent[]>(KEY);
  if (!all?.length) return;
  const oldest = Date.now() / 1000 - LASTFM_MAX_AGE_S;
  await forget(
    all
      .filter(e => e.type === 'lastfm-play' && e.play.timestamp < oldest)
      .map(({ key }) => key),
  );
  const list = (await get<Unsent[]>(KEY)) ?? [];
  const token = String((await getSettingByName('listenbrainzToken')) || '');
  const flushService = async (service: ScrobbleService) => {
    const account = await accountOf(service);
    const mine = list.filter(entry => entry.account === account);
    const of = <Type extends Unsent['type']>(type: Type) =>
      mine.filter((entry): entry is Of<Type> => entry.type === type);
    if (service === 'lastfm') {
      await flushPlays(of('lastfm-play'), entries =>
        scrobbleBatch(entries.map(({ play }) => play)),
      );
    } else {
      await flushPlays(of('listenbrainz-play'), entries =>
        importListenBrainzListens(
          token,
          entries.map(({ play }) => play),
        ),
      );
    }
    await flushHearts(
      of('heart').filter(entry => entry.service === service),
      token,
    );
  };
  const services: ScrobbleService[] = [];
  if (await isLastFmLinked()) services.push('lastfm');
  if (token) services.push('listenbrainz');
  // one that is still away keeps what waits, and does not hold up the other
  await Promise.all(
    services.map(service =>
      flushService(service).catch(error =>
        console.warn(`${service} still does not answer:`, error),
      ),
    ),
  );
};

let flushing: Promise<void> | undefined;

/** Sends what waits, once at a time. Never rejects. */
export const flushUnsent = () =>
  (flushing ??= flushAll()
    .catch(error => console.warn('Unable to send what waits:', error))
    .finally(() => (flushing = undefined)));
