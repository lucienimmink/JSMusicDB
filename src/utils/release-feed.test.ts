// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

const getRSSFeed = vi.hoisted(() => vi.fn());
vi.mock('./node-mp3stream', () => ({ getRSSFeed }));
const { parseReleaseFeed, readReleaseFeed, safeLink } =
  await import('./release-feed');

const library = new Map([
  ['the gathering', 'thegathering'],
  ['static-x', 'staticx'],
  ['sirenia', 'sirenia'],
]);
const mdb = {
  getArtistByName: (name: string) => {
    const escapedName = library.get(name.toLowerCase());
    return escapedName ? ({ escapedName } as never) : undefined;
  },
};

const feed = (...items: Array<[title: string, link?: string]>) =>
  `<?xml version="1.0"?><rss><channel>${items
    .map(
      ([title, link = 'https://example.org/release']) =>
        `<item><title>${title}</title><link>${link}</link></item>`,
    )
    .join('')}</channel></rss>`;

const parse = (...items: Array<[string, string?]>) =>
  parseReleaseFeed(feed(...items), mdb);

describe('parseReleaseFeed', () => {
  it('reads artist, album and link', () => {
    expect(parse(['The Gathering - Beautiful Distortion'])).toEqual([
      {
        artist: 'The Gathering',
        artistKey: 'thegathering',
        album: 'Beautiful Distortion',
        link: 'https://example.org/release',
        isHires: false,
      },
    ]);
  });

  it('marks lossless releases and drops the marker from the album', () => {
    const [release] = parse(['Sirenia - 1977 (Lossless)']);
    expect(release).toMatchObject({ album: '1977', isHires: true });
  });

  it('keeps dashes inside the album name', () => {
    const [release] = parse(['The Gathering - Album - Part II']);
    expect(release).toMatchObject({
      artist: 'The Gathering',
      album: 'Album - Part II',
    });
  });

  it('matches artists with a dash in their name', () => {
    expect(parse(['Static-X - Project Regeneration'])[0]).toMatchObject({
      artist: 'Static-X',
      artistKey: 'staticx',
      album: 'Project Regeneration',
    });
    expect(parse(['Static-X-Cult of Static'])[0]).toMatchObject({
      artist: 'Static-X',
      album: 'Cult of Static',
    });
  });

  it('accepts en and em dashes as separator', () => {
    expect(parse(['Sirenia – Riddles'])[0]).toMatchObject({ album: 'Riddles' });
    expect(parse(['Sirenia — Riddles'])[0]).toMatchObject({ album: 'Riddles' });
  });

  it('skips artists outside the library and malformed titles', () => {
    expect(
      parse(['Unknown Band - Debut'], ['The Gathering'], ['- Untitled'], ['']),
    ).toEqual([]);
  });

  it('drops links that are not http(s)', () => {
    const [release] = parse([
      'Sirenia - Riddles',
      'javascript:alert(document.domain)',
    ]);
    expect(release.link).toBeUndefined();
  });

  it('rejects a document that is not XML', () => {
    expect(() => parseReleaseFeed('<html><body>oops', mdb)).toThrow();
  });
});

describe('safeLink', () => {
  it.each([
    ['https://example.org/a', 'https://example.org/a'],
    [' http://example.org/a ', 'http://example.org/a'],
    ['javascript:alert(1)', undefined],
    ['JAVASCRIPT:alert(1)', undefined],
    ['data:text/html,<b>x</b>', undefined],
    ['/relative', undefined],
    ['', undefined],
    [null, undefined],
  ])('%s', (input, expected) => {
    expect(safeLink(input)).toBe(expected);
  });
});

describe('parseReleaseFeed with an Atom feed', () => {
  const library = new Map([
    ['ben e. king', 'beneking'],
    ['sirenia', 'sirenia'],
    ['various artists', 'variousartists'],
  ]);
  const lookup = {
    getArtistByName: (name: string) => {
      const escapedName = library.get(name.toLowerCase());
      return escapedName ? ({ escapedName } as never) : undefined;
    },
  };
  const id = '9b790e62-e576-460f-93af-73a131f54dc7';
  // as in the feed, with its two slashes
  const page = `https://listenbrainz.org/release//${id}`;
  const atom = (...titles: string[]) =>
    parseReleaseFeed(
      `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Fresh Releases by Sirenia</title><link href="https://listenbrainz.org/" rel="self"/>${titles
        .map(
          title =>
            `<entry><id>x</id><title>${title}</title><content type="html">&lt;p&gt;</content><link href="https://listenbrainz.org/feed" rel="self"/><link href="${page}"/></entry>`,
        )
        .join('')}</feed>`,
      lookup,
    );

  it('reads the album, the artist and the link as ListenBrainz writes them', () => {
    expect(atom('Riddles by Sirenia', 'Debut by Unknown Band')).toEqual([
      {
        artist: 'Sirenia',
        artistKey: 'sirenia',
        album: 'Riddles',
        // its own page of a new release often isn't there yet
        link: `https://musicbrainz.org/release/${id}`,
        isHires: false,
      },
    ]);
  });

  it('keeps a "by" in the album, and reads titles with a dash', () => {
    const albums = atom('Stand by Me by Ben E. King', 'Sirenia - 1977');
    expect(albums.map(({ artist, album }) => [artist, album])).toEqual([
      ['Ben E. King', 'Stand by Me'],
      ['Sirenia', '1977'],
    ]);
  });

  it('leaves out compilations, and other editions of the same album', () => {
    const albums = atom(
      'Best of 2026 by Various Artists',
      'Riddles by Sirenia',
      'Riddles by Sirenia',
    );
    expect(albums.map(({ album }) => album)).toEqual(['Riddles']);
  });
});

describe('readReleaseFeed', () => {
  it('reads a feed once an hour, and again after it failed', async () => {
    vi.useFakeTimers();
    try {
      getRSSFeed.mockRejectedValueOnce(new Error('offline'));
      await expect(readReleaseFeed('s', 'j', 'a')).rejects.toThrow('offline');
      getRSSFeed.mockResolvedValue('<rss/>');
      await readReleaseFeed('s', 'j', 'a');
      await readReleaseFeed('s', 'j', 'a');
      expect(getRSSFeed).toHaveBeenCalledTimes(2);
      await readReleaseFeed('s', 'j', 'b');
      expect(getRSSFeed).toHaveBeenCalledTimes(3);
      vi.advanceTimersByTime(60 * 60 * 1000);
      await readReleaseFeed('s', 'j', 'b');
      expect(getRSSFeed).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });
});
