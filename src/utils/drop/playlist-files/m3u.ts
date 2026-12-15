import { lines } from './decode';

export interface M3uEntry {
  /** As written, with backslashes made `/` and a file URL decoded. */
  location: string;
  absolute: boolean;
  /** From #EXTINF, in seconds. */
  duration?: number;
  artist?: string;
  title?: string;
}

export interface M3uPlaylist {
  name?: string;
  album?: string;
  artist?: string;
  entries: M3uEntry[];
  /** http(s) entries, which are not played. */
  skipped: number;
}

const fileUrl = (location: string) => {
  try {
    const url = new URL(location);
    // file:///C:/Music/… and file:///music/…
    const path = decodeURIComponent(url.pathname);
    return /^\/[A-Za-z]:\//.test(path) ? path.slice(1) : path;
  } catch {
    return location.slice('file://'.length);
  }
};

const isAbsolute = (location: string) =>
  location.startsWith('/') || /^[A-Za-z]:\//.test(location);

/** Reads an M3U or M3U8 playlist: its entries, in order, and its names. */
export const parseM3u = (text: string): M3uPlaylist => {
  const playlist: M3uPlaylist = { entries: [], skipped: 0 };
  let info: Pick<M3uEntry, 'duration' | 'artist' | 'title'> | undefined;
  for (const raw of lines(text)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      const [tag, ...rest] = line.split(':');
      const value = rest.join(':').trim();
      switch (tag.toUpperCase()) {
        case '#EXTINF': {
          const comma = value.indexOf(',');
          const seconds = Number(
            comma === -1 ? value : value.slice(0, comma).split(' ')[0],
          );
          const names = comma === -1 ? '' : value.slice(comma + 1).trim();
          const dash = names.indexOf(' - ');
          info = {
            duration:
              Number.isFinite(seconds) && seconds > 0 ? seconds : undefined,
            artist: dash === -1 ? undefined : names.slice(0, dash).trim(),
            title:
              (dash === -1 ? names : names.slice(dash + 3)).trim() || undefined,
          };
          break;
        }
        case '#PLAYLIST':
          playlist.name = value || undefined;
          break;
        case '#EXTALB':
          playlist.album = value || undefined;
          break;
        case '#EXTART':
          playlist.artist = value || undefined;
          break;
      }
      continue;
    }
    if (/^https?:\/\//i.test(line)) {
      playlist.skipped++;
      info = undefined;
      continue;
    }
    const location = (
      /^file:\/\//i.test(line) ? fileUrl(line) : line
    ).replaceAll('\\', '/');
    playlist.entries.push({
      location,
      absolute: isAbsolute(location),
      ...info,
    });
    info = undefined;
  }
  return playlist;
};
