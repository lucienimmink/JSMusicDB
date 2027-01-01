import type { PlaybackClientRegistration } from '../api/node-mp3stream/playback';

type Kind = PlaybackClientRegistration['kind'];

/** The display modes of an installed app. */
export const runsAsApp = () =>
  typeof matchMedia === 'function' &&
  ['standalone', 'minimal-ui', 'window-controls-overlay', 'fullscreen'].some(
    mode => matchMedia(`(display-mode: ${mode})`).matches,
  );

/** What kind of device this is, for its icon on the others. */
export const deviceKind = (userAgent = navigator.userAgent): Kind =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ? 'phone' : 'computer';

/** A name from the browser and system, such as "Chrome on Linux". */
export const defaultDeviceName = (userAgent = navigator.userAgent): string => {
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /OPR\//.test(userAgent)
      ? 'Opera'
      : /Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Chrome\//.test(userAgent)
          ? 'Chrome'
          : /Safari\//.test(userAgent)
            ? 'Safari'
            : 'JSMusicDB';
  const system = /Android/.test(userAgent)
    ? 'Android'
    : /iPhone|iPod/.test(userAgent)
      ? 'iPhone'
      : /iPad/.test(userAgent)
        ? 'iPad'
        : /CrOS/.test(userAgent)
          ? 'ChromeOS'
          : /Windows/.test(userAgent)
            ? 'Windows'
            : /Mac OS X|Macintosh/.test(userAgent)
              ? 'Mac'
              : /Linux/.test(userAgent)
                ? 'Linux'
                : '';
  return system ? `${browser} on ${system}` : browser;
};

const MAX_NAME = 100;

/** A version between releases, such as 5.17.0-dev.c034b933. */
export const isDevVersion = (
  version: string = import.meta.env.PACKAGE_VERSION ?? '',
) => /-dev\b/.test(version);

/**
 * The name other devices list this one by: the one chosen, or else the
 * default. A development version (5.17.0-dev.…) has [dev] after it, to tell it
 * from the released app on the same device.
 */
export const listedDeviceName = (
  chosen?: string,
  version: string = import.meta.env.PACKAGE_VERSION ?? '',
): string => {
  const suffix = isDevVersion(version) ? ' [dev]' : '';
  const name = (chosen || '').trim() || defaultDeviceName();
  return name.slice(0, MAX_NAME - suffix.length) + suffix;
};
