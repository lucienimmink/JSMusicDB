import { fetchWithTimeout } from '../../../utils/fetch';
import { MUSICBRAINZ, musicbrainzFetch } from '../../../utils/musicbrainz';
const LASTFMAPIKEY = import.meta.env.VITE_LASTFM_APIKEY;

/** Last.fm answers kept for a while, so the art and plugins share them. */
const LASTFM_CACHE_SIZE = 100;
const lastfmAnswers = new Map<string, Promise<Record<string, unknown>>>();

/** Whether this build has a Last.fm API key. */
export const hasLastfmKey = () => !!LASTFMAPIKEY;

/**
 * Reads a Last.fm method, such as `artist.getinfo`, with the app's API key.
 * The same question asked again gets the same answer, so the album art and
 * the plugins ask Last.fm once. An answer with an error is not kept.
 */
export const lastfmRead = (
  method: string,
  params: Record<string, string> = {},
): Promise<Record<string, unknown>> => {
  if (!LASTFMAPIKEY) {
    return Promise.reject(
      new Error('no last.fm api key provided, cannot use provider'),
    );
  }
  const question = new URLSearchParams({
    ...params,
    method: method.toLowerCase(),
  });
  question.sort();
  const key = question.toString();
  const known = lastfmAnswers.get(key);
  if (known) return known;

  const searchParams = new URLSearchParams(question);
  searchParams.set('api_key', LASTFMAPIKEY);
  searchParams.set('format', 'json');
  const answer = (async () => {
    const response = await fetchWithTimeout(
      `https://ws.audioscrobbler.com/2.0/?${searchParams}`,
      { timeout: 10000 },
    );
    const json = (await response.json()) as Record<string, unknown>;
    if (!response.ok || json.error) lastfmAnswers.delete(key);
    return json;
  })();
  answer.catch(() => lastfmAnswers.delete(key));
  lastfmAnswers.set(key, answer);
  if (lastfmAnswers.size > LASTFM_CACHE_SIZE) {
    lastfmAnswers.delete(lastfmAnswers.keys().next().value!);
  }
  return answer;
};

const getMetaInfo = async ({
  artist,
  album,
}: {
  artist: string;
  album: string;
}): Promise<any> => {
  if (album) {
    return lastfmRead('album.getinfo', { artist, album, autocorrect: '1' });
  }
  return lastfmRead('artist.getinfo', { artist, autocorrect: '1' });
};

const getMBID = async (artist: string) => {
  const searchParams = new URLSearchParams();
  searchParams.set('fmt', 'json');
  searchParams.set('query', artist);
  const response = await musicbrainzFetch(
    `${MUSICBRAINZ}/artist/?${searchParams}`,
  );
  const { artists } = await response.json();
  return artists[0].id;
};

export { getMBID, getMetaInfo };
