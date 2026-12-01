import { fetchWithTimeout } from '../../../utils/fetch';
import { LASTFMAPIKEY } from '../../../utils/lastfm';

const MUSICBRAINZ_MAX_ATTEMPTS = 3;
const MUSICBRAINZ_RETRY_DELAY = 1000;
const MUSICBRAINZ_MAX_RETRY_DELAY = 30000;

const retryDelay = (response: Response, retryNumber: number) => {
  const retryAfter = response.headers.get('Retry-After');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1000, MUSICBRAINZ_MAX_RETRY_DELAY);
    }

    const retryAt = Date.parse(retryAfter);
    if (!Number.isNaN(retryAt)) {
      return Math.min(
        Math.max(0, retryAt - Date.now()),
        MUSICBRAINZ_MAX_RETRY_DELAY,
      );
    }
  }

  return Math.min(
    MUSICBRAINZ_RETRY_DELAY * 2 ** (retryNumber - 1),
    MUSICBRAINZ_MAX_RETRY_DELAY,
  );
};

const fetchMusicBrainzArtist = async (url: string) => {
  for (let attempt = 1; attempt <= MUSICBRAINZ_MAX_ATTEMPTS; attempt++) {
    const response = await fetchWithTimeout(url, { timeout: 10000 });
    if (response.status !== 503) return response;
    if (attempt === MUSICBRAINZ_MAX_ATTEMPTS) {
      throw new Error(
        `MusicBrainz artist request failed with status 503 after ${attempt} attempts`,
      );
    }

    const delay = retryDelay(response, attempt);
    if (delay > 0) {
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw new Error('MusicBrainz artist request exhausted its retry attempts');
};

const getMetaInfo = async ({
  artist,
  album,
}: {
  artist: string;
  album: string;
}) => {
  if (!LASTFMAPIKEY)
    throw Error('no last.fm api key provided, cannot use provider');
  const searchParams = new URLSearchParams();
  searchParams.set('api_key', LASTFMAPIKEY);
  searchParams.set('artist', artist);
  searchParams.set('format', 'json');
  searchParams.set('autoCorrect', 'true');
  if (album) {
    searchParams.set('method', 'album.getinfo');
    searchParams.set('album', album);
  } else {
    searchParams.set('method', 'artist.getinfo');
  }
  const response = await fetchWithTimeout(
    `https://ws.audioscrobbler.com/2.0/?${searchParams}`,
    { timeout: 10000 },
  );
  const json = await response.json();
  return json;
};

const getMBID = async (artist: string) => {
  const searchParams = new URLSearchParams();
  searchParams.set('fmt', 'json');
  searchParams.set('query', artist);
  const response = await fetchMusicBrainzArtist(
    `https://musicbrainz.org/ws/2/artist/?${searchParams}`,
  );
  const { artists } = await response.json();
  return artists[0].id;
};

export { getMBID, getMetaInfo };
