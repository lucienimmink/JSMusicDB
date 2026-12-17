/**
 * A file type as people read it: the format's own name, such as FLAC or
 * MP3, not the extension (`.flac`) or the raw lowercase type (`flac`).
 */
export const formatFileType = (type: string | undefined): string =>
  (type ?? '').replace(/^\./, '').toUpperCase();
