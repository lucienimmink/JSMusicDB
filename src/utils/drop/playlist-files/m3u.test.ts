import { describe, expect, it } from 'vitest';
import { decodePlaylistText } from './decode';
import { parseM3u } from './m3u';

const utf8 = (text: string) => new TextEncoder().encode(text).buffer;

describe('reading an M3U playlist', () => {
  it('reads entries with their #EXTINF, and the playlist names', () => {
    const playlist = parseM3u(
      [
        '#EXTM3U',
        '#PLAYLIST:Road trip',
        '#EXTALB:Mixtape',
        '#EXTART:Various',
        '#EXTINF:556,Opeth - Bleak',
        'Opeth\\Blackwater Park\\02 Bleak.flac',
        '#EXTINF:-1,Untitled',
        'loose.mp3',
        'http://radio.example/stream.mp3',
      ].join('\r\n'),
    );
    expect(playlist).toMatchObject({
      name: 'Road trip',
      album: 'Mixtape',
      artist: 'Various',
      skipped: 1,
    });
    expect(playlist.entries).toEqual([
      {
        location: 'Opeth/Blackwater Park/02 Bleak.flac',
        absolute: false,
        duration: 556,
        artist: 'Opeth',
        title: 'Bleak',
      },
      {
        location: 'loose.mp3',
        absolute: false,
        duration: undefined,
        artist: undefined,
        title: 'Untitled',
      },
    ]);
  });

  it('reads Windows paths and file URLs as absolute paths', () => {
    const { entries } = parseM3u(
      [
        'C:\\Music\\Opeth\\02 Bleak.flac',
        'file:///C:/Music/Sigur%20R%C3%B3s/01.flac',
        'file:///home/me/Music/a.mp3',
        '/srv/music/b.mp3',
      ].join('\n'),
    );
    expect(entries.map(e => [e.location, e.absolute])).toEqual([
      ['C:/Music/Opeth/02 Bleak.flac', true],
      ['C:/Music/Sigur Rós/01.flac', true],
      ['/home/me/Music/a.mp3', true],
      ['/srv/music/b.mp3', true],
    ]);
  });

  it('reads an M3U8 as UTF-8, with or without a byte order mark', () => {
    const text = '\uFEFF#EXTM3U\nSigur Rós/Ágætis byrjun/01 Intro.flac\n';
    const { entries } = parseM3u(decodePlaylistText(utf8(text), 'a.m3u8'));
    expect(entries[0].location).toBe('Sigur Rós/Ágætis byrjun/01 Intro.flac');
  });
});
