/**
 * The text of a playlist file. `.m3u8` is UTF-8. `.m3u` and `.cue` are
 * UTF-8 when they decode as it, and else the Windows code page, as CD
 * rippers on Windows write them.
 */
export const decodePlaylistText = (bytes: ArrayBuffer, name: string) => {
  const utf8Only = name.toLowerCase().endsWith('.m3u8');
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
