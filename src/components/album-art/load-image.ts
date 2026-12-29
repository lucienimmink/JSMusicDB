import {
  artRequest,
  mayAsk,
  noteFailure,
  type ArtRequestOptions,
} from './art-requests';

/** The images that loaded this session: the browser has them at hand. */
const loaded = new Set<string>();

/** The art that has loaded, by its name, at the size it last did. */
export const anySize = new Map<string, string>();

export const forgetLoaded = () => {
  loaded.clear();
  anySize.clear();
};

const load = (url: string, signal: AbortSignal, first: boolean) =>
  new Promise<void>((resolve, reject) => {
    const image = new Image();
    const stop = () => {
      // without its source the browser stops the download
      image.removeAttribute('src');
      reject(signal.reason);
    };
    signal.addEventListener('abort', stop, { once: true });
    const settle = (done: () => void) => () => {
      signal.removeEventListener('abort', stop);
      done();
    };
    image.onload = settle(resolve);
    image.onerror = settle(() => reject(new Error('Unable to load artwork')));
    // as the <img> that shows it, so that finds it loaded
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.fetchPriority = first ? 'high' : 'auto';
    image.src = url;
  });

/** An image doesn't tell why it failed; the headers of its address do. */
const noteWhy = async (url: string) => {
  if (globalThis.navigator?.onLine === false) return;
  try {
    const response = await artRequest(
      signal => fetch(url, { method: 'HEAD', signal }),
      { image: true },
    );
    if (!response.ok) noteFailure(url, response);
  } catch {
    // no answer says nothing about asking again
  }
};

/**
 * Loads an image, so an `<img>` can show it at once. Resolves with whether
 * it loaded; rejects when its signal aborts.
 */
export const loadImage = async (
  url: string,
  options: ArtRequestOptions,
): Promise<boolean> => {
  if (loaded.has(url)) return true;
  if (!mayAsk(url)) return false;
  try {
    await artRequest(
      async signal => {
        // elsewhere on the page, while this one waited
        if (!loaded.has(url)) await load(url, signal, !!options.first);
      },
      { ...options, image: true },
    );
    loaded.add(url);
    return true;
  } catch {
    options.signal?.throwIfAborted();
    void noteWhy(url);
    return false;
  }
};
