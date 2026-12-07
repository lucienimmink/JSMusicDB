// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { parseReleaseFeed, safeLink } from './release-feed';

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
