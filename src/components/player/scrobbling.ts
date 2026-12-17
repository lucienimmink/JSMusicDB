import type { ScrobbleService } from '../../plugins/api.js';
import { toPluginTrack } from '../../plugins/convert';
import type { PluginService } from '../../services/plugin-service';
import { isLastFmLinked, scrobbleTrack } from '../../utils/lastfm';
import { scrobbleListenBrainzTrack } from '../../utils/listenbrainz';
import type { Track } from '../musicdb';

const ONE_MINUTE = 60 * 1000;
const FOUR_MINUTES = 4 * ONE_MINUTE;
/** Last.fm only takes tracks longer than this. */
const MIN_SCROBBLE_DURATION = 30 * 1000;
const SERVICES: readonly ScrobbleService[] = ['lastfm', 'listenbrainz'];

/**
 * Whether a play counts, as Last.fm has it: a track longer than 30 seconds,
 * played for half its length or four minutes, whichever comes first.
 */
export const shouldScrobble = (track: Track) =>
  track.duration > MIN_SCROBBLE_DURATION &&
  (track.position > FOUR_MINUTES || track.position > track.duration / 2);

/**
 * Sends a play to Last.fm and ListenBrainz, except to the services a plugin
 * holds it back from (manual scrobbling). When the plugin cannot keep it,
 * it is sent after all, so a play is never lost. Resolves once it is sent,
 * without waiting for the plugin.
 */
export const sendScrobble = async (
  track: Track,
  listenbrainzToken: string,
  plugins: PluginService | undefined,
) => {
  const send = (services: readonly ScrobbleService[]) => {
    if (services.includes('lastfm')) scrobbleTrack(track);
    if (services.includes('listenbrainz') && listenbrainzToken) {
      scrobbleListenBrainzTrack(
        listenbrainzToken,
        {
          artist: track.trackArtist,
          title: track.title,
          album: track.album?.name ?? '',
          durationMs: track.duration,
        },
        Math.floor(Date.now()),
      );
    }
  };
  const scrobble = {
    track: toPluginTrack(track),
    scrobbledAt: Math.floor(Date.now() / 1000),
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
