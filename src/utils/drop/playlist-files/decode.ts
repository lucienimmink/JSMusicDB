/**
 * UTF-16, as EAC writes a "Unicode" cue sheet: by its byte order mark, or
 * else by the zero bytes that ASCII text has in every other byte.
 */
const utf16Of = (bytes: Uint8Array) => {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  const sample = bytes.subarray(0, 512);
  if (sample.length < 4) return undefined;
  let even = 0;
  let odd = 0;
  sample.forEach((byte, index) => {
    if (byte === 0) {
      if (index % 2) odd++;
      else even++;
    }
  });
  const half = sample.length / 2;
  if (odd > half * 0.9 && even === 0) return 'utf-16le';
  if (even > half * 0.9 && odd === 0) return 'utf-16be';
  return undefined;
};

/**
 * The text of a playlist file. `.m3u8` is UTF-8. `.m3u` and `.cue` are
 * UTF-16 when they say so, UTF-8 when they decode as it, and else the
 * Windows code page, as CD rippers on Windows write them.
 */
export const decodePlaylistText = (bytes: ArrayBuffer, name: string) => {
  const utf8Only = name.toLowerCase().endsWith('.m3u8');
  const utf16 = utf8Only ? undefined : utf16Of(new Uint8Array(bytes));
  if (utf16) {
    return new TextDecoder(utf16).decode(bytes);
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: !utf8Only }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  return text.replace(/^\uFEFF/, '');
};

/** Lines, whatever line endings the file has. */
export const lines = (text: string) => text.split(/\r\n|\n|\r/);
