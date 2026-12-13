import { setDocumentStyles } from './document-styles';

export interface RGBColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

type ColorCallback = (color: RGBColor) => void;

/** How small the art is drawn to average it: plenty for one colour. */
const SAMPLE_SIZE = 16;

/**
 * The art's average colour, as a root mean square of its pixels (which
 * keeps it from turning muddy), from a small copy of the image: the browser
 * scales it down, so few pixels are read.
 */
export function getDominantColorByURL(url: string, cb: ColorCallback): void {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.addEventListener('load', () => {
    const context = new OffscreenCanvas(SAMPLE_SIZE, SAMPLE_SIZE).getContext(
      '2d',
      { willReadFrequently: true },
    );
    if (!context) return;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const { data } = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    let r = 0;
    let g = 0;
    let b = 0;
    let weight = 0;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] / 255;
      r += data[i] ** 2 * alpha;
      g += data[i + 1] ** 2 * alpha;
      b += data[i + 2] ** 2 * alpha;
      weight += alpha;
    }
    if (!weight) return;
    cb({
      r: Math.floor(Math.sqrt(r / weight)),
      g: Math.floor(Math.sqrt(g / weight)),
      b: Math.floor(Math.sqrt(b / weight)),
      a: 1,
    });
  });
  image.src = url;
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
