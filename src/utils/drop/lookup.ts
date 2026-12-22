import {
  getMetaInfo,
  hasLastfmKey,
} from '../../components/album-art/provider/metainfo';
import type { LocalField, LocalTrack } from '../../components/musicdb/local';
import { musicbrainzGet } from '../musicbrainz';

/** The parts of a MusicBrainz release that fill in a dropped album. */
export interface Release {
  id: string;
  date?: string;
  artist?: { name: string; id?: string };
  tracks: {
    disc: number;
    number: number;
    title: string;
    recording?: string;
    artist?: string;
  }[];
}

interface MbCredit {
  name?: string;
  artist?: { id?: string; name?: string };
}
interface MbRelease {
  id?: string;
  date?: string;
  'artist-credit'?: MbCredit[];
  media?: {
    position?: number;
    tracks?: {
      position?: number;
      number?: string;
      title?: string;
      recording?: { id?: string; title?: string };
      'artist-credit'?: MbCredit[];
    }[];
  }[];
}

const credit = (credits: MbCredit[] | undefined) =>
  credits?.length
    ? credits.map(part => part.name ?? part.artist?.name ?? '').join(' & ')
    : undefined;

export const toRelease = (json: MbRelease): Release | undefined => {
  if (!json.id) return undefined;
  const [first] = json['artist-credit'] ?? [];
  return {
    id: json.id,
    date: json.date,
    artist: first
      ? {
          name: credit(json['artist-credit']) ?? '',
          id: first.artist?.id,
        }
      : undefined,
    tracks: (json.media ?? []).flatMap((medium, index) =>
      (medium.tracks ?? []).map(track => ({
        disc: medium.position ?? index + 1,
        number: track.position ?? (Number(track.number) || 0),
        title: track.title ?? track.recording?.title ?? '',
        recording: track.recording?.id,
        artist: credit(track['artist-credit']),
      })),
    ),
  };
};

/** Looked up once per album, for the session. */
const releases = new Map<string, Promise<Release | undefined>>();

const fetchRelease = async (id: string) =>
  toRelease(
    (await musicbrainzGet(`/release/${id}`, {
      inc: 'recordings+artist-credits',
    })) as MbRelease,
  );

/**
 * The MusicBrainz release of a dropped album: by the id in its tags, or
 * else by the id Last.fm knows for its artist and name.
 */
export const lookupRelease = (album: {
  artist: string;
  name: string;
  mbid?: string;
}): Promise<Release | undefined> => {
  const key = album.mbid || `${album.artist}\u0000${album.name}`.toLowerCase();
  let release = releases.get(key);
  if (!release) {
    release = (async () => {
      let id = album.mbid;
      if (!id && album.artist && album.name && hasLastfmKey()) {
        const json = await getMetaInfo({
          artist: album.artist,
          album: album.name,
        });
        id = json?.album?.mbid || undefined;
      }
      return id ? fetchRelease(id) : undefined;
    })().catch(error => {
      console.warn('Unable to look up the album:', error);
      return undefined;
    });
    releases.set(key, release);
  }
  return release;
};

/** For tests: forget what was looked up. */
export const forgetLookups = () => releases.clear();

const yearOf = (date?: string) => {
  const year = Number(date?.slice(0, 4));
  return Number.isFinite(year) && year > 0 ? year : undefined;
};

/**
 * Fills what a dropped track misses from its release. Tags always win: a
 * detail that came from anywhere is kept, and only empty ones are filled.
 */
export const fillFromRelease = (track: LocalTrack, release: Release) => {
  const { sources } = track.local;
  const has = (field: LocalField) => sources[field] !== undefined;
  const fill = (field: LocalField, apply: () => void) => {
    if (has(field)) return false;
    apply();
    sources[field] = 'lookup';
    return true;
  };
  const same = (a = '', b = '') => a.toLowerCase() === b.toLowerCase();
  const own =
    release.tracks.find(
      ({ recording }) => !!recording && recording === track.local.recordingMbid,
    ) ??
    (has('number')
      ? release.tracks.find(
          ({ disc, number }) =>
            number === track.number && disc === (track.disc || 1),
        )
      : undefined) ??
    (has('title')
      ? release.tracks.find(({ title }) => same(title, track.title))
      : undefined);
  const album = track.album;
  let changed = false;
  const year = yearOf(release.date);
  if (year) {
    changed =
      fill('year', () => {
        if (!Number(album.year)) album.year = String(year);
      }) || changed;
  }
  changed =
    fill('releaseMbid', () => {
      if (!album.mbid) album.mbid = release.id;
    }) || changed;
  if (release.artist) {
    const { name, id } = release.artist;
    changed =
      fill('albumArtist', () => {
        album.artist.name = name;
        album.credit = name;
      }) || changed;
    if (id) {
      changed =
        fill('artistMbid', () => {
          if (!album.artist.mbid) album.artist.mbid = id;
          track.local.artistMbid ??= id;
        }) || changed;
    }
  }
  if (own) {
    changed = fill('disc', () => (track.disc = own.disc)) || changed;
    changed = fill('number', () => (track.number = own.number)) || changed;
    changed = fill('title', () => (track.title = own.title)) || changed;
    if (own.artist) {
      changed = fill('artist', () => (track.credit = own.artist!)) || changed;
    }
    if (own.recording) {
      changed =
        fill(
          'recordingMbid',
          () => (track.local.recordingMbid = own.recording),
        ) || changed;
    }
  }
  return changed;
};
