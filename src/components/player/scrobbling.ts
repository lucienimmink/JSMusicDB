import type { ScrobbleService } from '../../plugins/api.js';
import { toPluginTrack } from '../../plugins/convert';
import type { PluginService } from '../../services/plugin-service';
import { announceNowPlaying, isLastFmLinked } from '../../utils/lastfm';
import {
  announceListenBrainzNowPlaying,
  type ListenBrainzTrack,
} from '../../utils/listenbrainz';
import { sendPlay } from '../../utils/unsent';
import type { Track } from '../musicdb';
import { isLocalTrack } from '../musicdb/local';

const ONE_MINUTE = 60 * 1000;
const FOUR_MINUTES = 4 * ONE_MINUTE;
/** Last.fm only takes tracks longer than this. */
const MIN_SCROBBLE_DURATION = 30 * 1000;
const SERVICES: readonly ScrobbleService[] = ['lastfm', 'listenbrainz'];

/**
 * Whether a play counts, as Last.fm has it: a track longer than 30 seconds,
 * played for half its length or four minutes, whichever comes first.
 */
export const shouldScrobble = ({ duration, position = 0 }: Track) =>
  duration > MIN_SCROBBLE_DURATION &&
  (position > FOUR_MINUTES || position > duration / 2);

/**
 * What ListenBrainz gets of a track: its names, and the MusicBrainz IDs the
 * collection has, so the listen links to the right release and artists.
 * The artists' IDs go only when each artist has one, as ListenBrainz takes
 * the list as the whole credit.
 */
export const listenOf = (track: Track): ListenBrainzTrack => {
  const artistMbids = (track.artists ?? []).map(artist => artist.mbid);
  const recordingMbid = isLocalTrack(track)
    ? track.local.recordingMbid
    : undefined;
  return {
    artist: track.credit,
    title: track.title,
    album: track.album?.name ?? '',
    durationMs: track.duration,
    ...(track.album?.mbid && { releaseMbid: track.album.mbid }),
    ...(artistMbids.length > 0 &&
      artistMbids.every(Boolean) && { artistMbids }),
    ...(recordingMbid && { recordingMbid }),
  };
};

/**
 * Tells the services what plays now. A service that does not answer misses
 * it: by the time it does, something else may play.
 */
export const announcePlaying = async (
  track: Track,
  listenbrainzToken: string,
) => {
  const results = await Promise.allSettled([
    announceNowPlaying(track),
    listenbrainzToken &&
      announceListenBrainzNowPlaying(listenbrainzToken, listenOf(track)),
  ]);
  for (const result of results) {
    if (result.status === 'rejected')
      console.warn('Unable to tell what plays now:', result.reason);
  }
};

/**
 * Sends a play to Last.fm and ListenBrainz, except to the services a plugin
 * holds it back from (manual scrobbling). When the plugin cannot keep it,
 * it is sent after all, so a play is never lost. One a service does
 * not take waits until it does. Resolves without waiting for either.
 */
export const sendScrobble = async (
  track: Track,
  listenbrainzToken: string,
  plugins: PluginService | undefined,
  // a play on a device while the app slept: when it played
  at = new Date(),
) => {
  const send = (services: readonly ScrobbleService[]) => {
    for (const service of services) {
      if (service === 'listenbrainz' && !listenbrainzToken) continue;
      void sendPlay(service, track, listenOf(track), at, listenbrainzToken);
    }
  };
  const scrobble = {
    track: toPluginTrack(track),
    scrobbledAt: Math.floor(at.getTime() / 1000),
  };
  let held: ScrobbleService[] = [];
  if (plugins) {
    const linked: ScrobbleService[] = [];
    if (await isLastFmLinked()) linked.push('lastfm');
    if (listenbrainzToken) linked.push('listenbrainz');
    held = plugins.heldServices(scrobble, linked);
  }
  send(SERVICES.filter(service => !held.includes(service)));
  if (!held.length) return;
  plugins!.hold(scrobble, held).catch(error => {
    console.error('A held-back scrobble was not kept; sending it:', error);
    send(held);
  });
};
