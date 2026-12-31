/**
 * Art of a plugin that shows from its own address, not by way of Cloudinary.
 * It is kept with a mark before the address, as found and as shown.
 */
const MARK = 'direct:';
const SIZE = /\{size\}|%7Bsize%7D/gi;

/** The addresses that were handed out, so art that fails is known as this. */
const handedOut = new Set<string>();

export const markDirect = (url: string) => `${MARK}${url}`;

/** Whether this is art as it is kept, with the mark. */
export const isDirectArt = (kept: unknown) =>
  typeof kept === 'string' && kept.startsWith(MARK);

/** The address to show, with `{size}` in it filled in with the pixels. */
export const directArtUrl = (kept: string, size: number) => {
  const url = kept.slice(MARK.length).replace(SIZE, String(size));
  handedOut.add(url);
  return url;
};

/** Whether this address to show came from directArtUrl. */
export const isDirectUrl = (url: string) => handedOut.has(url);
