// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

const musicbrainzGet = vi.hoisted(() => vi.fn());
const getMetaInfo = vi.hoisted(() => vi.fn());
vi.mock('../musicbrainz', () => ({ musicbrainzGet }));
vi.mock('../../components/album-art/provider/metainfo', () => ({
  getMetaInfo,
  hasLastfmKey: () => true,
}));

const { DropAlbums } = await import('./build');
const { fillFromRelease, forgetLookups, lookupRelease, toRelease } =
  await import('./lookup');
const { dropped } = await import('./test-helpers');

const RELEASE = {
  id: 'release-id',
  date: '2001-03-12',
  'artist-credit': [{ name: 'Opeth', artist: { id: 'artist-id' } }],
  media: [
    {
      position: 1,
      tracks: [
        { position: 1, title: 'The Leper Affinity', recording: { id: 'r1' } },
        { position: 2, title: 'Bleak', recording: { id: 'r2' } },
      ],
    },
  ],
};

afterEach(() => {
  forgetLookups();
  musicbrainzGet.mockReset();
  getMetaInfo.mockReset();
});

describe('looking up a dropped album', () => {
  it('reads the release of the id in the tags, once per album', async () => {
    musicbrainzGet.mockResolvedValue(RELEASE);
    const album = {
      artist: 'Opeth',
      name: 'Blackwater Park',
      mbid: 'release-id',
    };
    const [first, again] = await Promise.all([
      lookupRelease(album),
      lookupRelease(album),
    ]);
    expect(first).toBe(again);
    expect(musicbrainzGet).toHaveBeenCalledOnce();
    expect(musicbrainzGet).toHaveBeenCalledWith('/release/release-id', {
      inc: 'recordings+artist-credits',
    });
    expect(getMetaInfo).not.toHaveBeenCalled();
  });

  it('asks Last.fm for the id when the tags have none', async () => {
    getMetaInfo.mockResolvedValue({ album: { mbid: 'release-id' } });
    musicbrainzGet.mockResolvedValue(RELEASE);
    const release = await lookupRelease({
      artist: 'Opeth',
      name: 'Blackwater Park',
    });
    expect(release?.id).toBe('release-id');
    expect(getMetaInfo).toHaveBeenCalledWith({
      artist: 'Opeth',
      album: 'Blackwater Park',
    });
  });

  it('gives nothing when nothing knows the album', async () => {
    getMetaInfo.mockResolvedValue({ error: 6 });
    expect(
      await lookupRelease({ artist: 'Nobody', name: 'Nothing' }),
    ).toBeUndefined();
    expect(musicbrainzGet).not.toHaveBeenCalled();
  });
});

describe('filling in from a release', () => {
  const release = toRelease(RELEASE)!;

  it('fills only what is empty: the tags always win', () => {
    const albums = new DropAlbums();
    const track = dropped(
      'A/02.flac',
      {
        title: 'Bleak (my edit)',
        album: 'Blackwater Park',
        number: 2,
        year: 1999,
      },
      albums,
    );
    expect(fillFromRelease(track, release)).toBe(true);
    expect(track.title).toBe('Bleak (my edit)');
    expect(track.local.sources.title).toBe('tag');
    expect(track.album.year).toBe('1999');
    expect(track.album.mbid).toBe('release-id');
    expect(track.local.sources.releaseMbid).toBe('lookup');
    expect(track.album.artist.name).toBe('Opeth');
    expect(track.local.sources.albumArtist).toBe('lookup');
    expect(track.local.recordingMbid).toBe('r2');
  });

  it('fills a missing title and year from the place on the release', () => {
    const track = dropped('A/x.flac', { album: 'Blackwater Park', number: 1 });
    fillFromRelease(track, release);
    expect(track.title).toBe('The Leper Affinity');
    expect(track.local.sources.title).toBe('lookup');
    expect(track.album.year).toBe('2001');
  });
});
