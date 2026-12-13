import { setDocumentStyles } from './document-styles';

export interface RGBColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

type ColorCallback = (color: RGBColor) => void;

export function getDominantColorByURL(url: string, cb: ColorCallback): void {
  const clone = new Image();
  clone.crossOrigin = 'Anonymous';
  clone.addEventListener(
    'load',
    async () => {
      const { FastAverageColor } = await import('fast-average-color');
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      canvas.width = clone.width;
      canvas.height = clone.height;
      if (!context) return;

      context.drawImage(clone, 0, 0);

      const fac = new FastAverageColor();
      const rgb = fac.getColor(canvas).value;
      cb({
        r: Math.floor(rgb[0]),
        g: Math.floor(rgb[1]),
        b: Math.floor(rgb[2]),
        a: 1,
      });
    },
    false,
  );
  clone.src = url;
}
export function addCustomCss(colors: { rgba: RGBColor }): void {
  const { rgba } = colors;
  const colour = `rgb(${rgba.r} ${rgba.g} ${rgba.b})`;
  setDocumentStyles('accent', `:root { --dynamic-accent: ${colour}; }`);
  syncThemeColor();
}
export function removeCustomCss(): void {
  setDocumentStyles('accent', undefined);
  syncThemeColor();
}

// The accent follows album art. The playing track's always wins; while
// nothing plays, a page can pin an album, as the column browser does with the
// selected album, and otherwise the album page's art is followed.
let playingArt: string | null = null;
let pinnedArt: string | null = null;
let followedArt: string | null = null;
let shownArt: string | null = null;

function showAccentArt(art: string | null): void {
  if (art === shownArt) return;
  shownArt = art;
  if (!art) {
    removeCustomCss();
    return;
  }
  getDominantColorByURL(art, rgba => {
    // a newer art may have been asked for while this one loaded
    if (shownArt === art) addCustomCss({ rgba });
  });
}

const updateAccent = () =>
  showAccentArt(playingArt ?? pinnedArt ?? followedArt);

/** Takes the accent from the playing track's art; `null` once it stops. */
export function playingAccentArt(art: string | null): void {
  playingArt = art;
  updateAccent();
}

/** Takes the accent from a page's album art, while nothing else sets it. */
export function followAccentArt(art: string | null): void {
  followedArt = art;
  updateAccent();
}

/** Pins the accent to `art` while nothing plays; `null` lets go of it. */
export function pinAccentArt(art: string | null): void {
  pinnedArt = art;
  updateAccent();
}

/** Drops every accent, for when the dynamic accent colour is turned off. */
export function clearAccentArt(): void {
  playingArt = null;
  pinnedArt = null;
  followedArt = null;
  showAccentArt(null);
}

export function syncThemeColor(): void {
  const probe = document.createElement('span');
  probe.hidden = true;
  probe.style.color = 'var(--primary)';
  document.body.append(probe);
  const primary = getComputedStyle(probe).color;
  probe.remove();
  const context = document.createElement('canvas').getContext('2d');
  if (!primary || !context) return;
  context.fillStyle = primary;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  for (const meta of document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  )) {
    meta.content = `rgb(${r} ${g} ${b})`;
  }
}
