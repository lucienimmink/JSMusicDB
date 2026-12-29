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

/**
 * Whether an image loaded. If not: `refused` when it won't, such as one that
 * is gone, or too large for Cloudinary; `failed` when it may another time.
 */
export type Loaded = 'loaded' | 'refused' | 'failed';

/** Whether a failed answer is final, rather than for now. */
export const isRefused = ({ status, headers }: Response) =>
  status === 404 || /too large/i.test(headers.get('X-Cld-Error') ?? '');

/** An image doesn't tell why it failed; the headers of its address do. */
const askWhy = async (url: string, options: ArtRequestOptions) => {
  if (globalThis.navigator?.onLine === false) return 'failed';
  const response = await artRequest(
    signal => fetch(url, { method: 'HEAD', signal }),
    { ...options, image: true },
  );
  if (response.ok) return 'fine';
  noteFailure(url, response);
  return isRefused(response) ? 'refused' : 'failed';
};

/**
 * Loads an image, so an `<img>` can show it at once. Rejects when its signal
 * aborts.
 */
export const loadImage = async (
  url: string,
  options: ArtRequestOptions,
): Promise<Loaded> => {
  if (loaded.has(url)) return 'loaded';
  if (!mayAsk(url)) return 'failed';
  const attempt = async () => {
    await artRequest(
      async signal => {
        // elsewhere on the page, while this one waited
        if (!loaded.has(url)) await load(url, signal, !!options.first);
      },
      { ...options, image: true },
    );
    loaded.add(url);
  };
  try {
    await attempt();
    return 'loaded';
  } catch {
    options.signal?.throwIfAborted();
  }
  try {
    const why = await askWhy(url, options);
    if (why !== 'fine') return why;
    // Cloudinary has it by now, as after a source that was slow
    await attempt();
    return 'loaded';
  } catch {
    options.signal?.throwIfAborted();
    return 'failed';
  }
};
