/** Asks for the same file, in another way. */
type Ask = (options: {
  method: string;
  headers: Record<string, string>;
  cache: RequestCache;
  timeout: number;
}) => Promise<Response>;

/** How long the download takes at least before its progress shows, in ms. */
export const PROGRESS_AFTER = 500;

/**
 * How large the file is once it is unpacked, as the server sends it
 * compressed and only says how large that is. A range is of the file as it
 * is, so asking about one gives its own size. Undefined when unknown.
 */
const unpackedSize = async (ask: Ask) => {
  try {
    const response = await ask({
      method: 'HEAD',
      headers: { Range: 'bytes=0-' },
      cache: 'no-store',
      timeout: 10_000,
    });
    if (!response.ok) return undefined;
    return Number(response.headers.get('Content-Length')) || undefined;
  } catch {
    return undefined;
  }
};

/**
 * Reads the JSON of a response, and reports how far it is, from 0 to 1, when
 * that takes a while. A collection from the cache is there at once and
 * reports nothing.
 */
export const readJson = async <T>(
  response: Response,
  ask: Ask,
  report: (done: number | undefined) => void,
): Promise<T> => {
  if (!response.body) return response.json();
  let size: number | undefined;
  let read = 0;
  const update = () => {
    // larger than it should be: the size was of something else
    if (size) report(read > size ? undefined : read / size);
  };
  let finished = false;
  const timer = setTimeout(async () => {
    const found = await unpackedSize(ask);
    if (finished) return;
    size = found;
    update();
  }, PROGRESS_AFTER);
  const counted = response.body.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, controller) {
        read += chunk.byteLength;
        update();
        controller.enqueue(chunk);
      },
    }),
  );
  try {
    return await new Response(counted).json();
  } finally {
    finished = true;
    clearTimeout(timer);
  }
};
