import type { Album, Artist, MusicDB, Track } from '../../components/musicdb';
import type { LocalTrack } from '../../components/musicdb/local';
import { createLocalTrack, DropAlbums, type Layer } from './build';
import type { FileTags } from './tag-fields';

/** A dropped track, as the pipeline makes it from tags. */
export const dropped = (
  path: string,
  tags: FileTags,
  albums = new DropAlbums(),
  extra: Layer[] = [],
): LocalTrack =>
  createLocalTrack(
    {
      key: path,
      entry: { path, file: new File([], path.split('/').at(-1)!) },
      layers: [['tag', tags], ...extra],
    },
    albums,
  );

/** A small collection: artists, albums and tracks, as musicdbcore has them. */
export const collection = (
  albums: {
    artist: string;
    name: string;
    mbid?: string;
    tracks: { title: string; number: number; disc?: number; seconds: number }[];
  }[],
): MusicDB => {
  const artists = new Map<string, Artist>();
  const tracks: Record<string, Track> = {};
  const key = (name: string) =>
    name
      .toUpperCase()
      .trim()
      .replace(/^(THE |A )/, '');
  for (const spec of albums) {
    let artist = artists.get(key(spec.artist));
    if (!artist) {
      artist = {
        name: spec.artist,
        key: key(spec.artist).toLowerCase(),
        albums: [],
        letter: { escapedLetter: spec.artist[0] },
        escapedName: encodeURIComponent(key(spec.artist)),
        mbid: '',
      } as unknown as Artist;
      artists.set(key(spec.artist), artist);
    }
    const folder = `${spec.artist}/${spec.name}`;
    const album = {
      name: spec.name,
      escapedName: encodeURIComponent(spec.name.toUpperCase()),
      key: folder,
      folder,
      artist,
      artists: [artist],
      credit: spec.artist,
      compilation: false,
      isCollection: false,
      tracks: [],
      discs: {},
      mbid: spec.mbid ?? '',
      year: '2001',
      albumGain: -8,
    } as unknown as Album;
    artist.albums.push(album);
    for (const track of spec.tracks) {
      const id = `${spec.name}-${track.disc ?? 1}-${track.number}`;
      const made = {
        id,
        title: track.title,
        credit: spec.artist,
        artists: [artist],
        mbid: '',
        number: track.number,
        disc: track.disc ?? 1,
        duration: track.seconds * 1000,
        trackGain: -6,
        type: 'mp3',
        bitrate: 320_000,
        samplerate: 44100,
        bits_per_sample: 0,
        channels: 2,
        album,
        artist,
        source: { url: `${folder}/${track.number}.mp3` },
      } as unknown as Track;
      album.tracks.push(made);
      tracks[id] = made;
    }
  }
  const none = { id: '' } as Track;
  return {
    tracks,
    getArtistByName: (name: string) => artists.get(key(name)),
    getTrackByArtistAndName: (name: string, title: string) =>
      artists
        .get(key(name))
        ?.albums.flatMap(album => album.tracks)
        .find(track => track.title.toLowerCase() === title.toLowerCase()) ??
      none,
  } as unknown as MusicDB;
};
