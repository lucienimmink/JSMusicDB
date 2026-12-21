import type { DropSource } from './files';

/*
 * What a drag needs at once, apart from reading what was dropped
 * (files.ts), which loads when something is.
 */

/** What a drop holds, taken while the drop event lasts. */
export type PendingDrop = Promise<DropSource>;

/** Whether a drag carries files: text or links are left to the browser. */
export const carriesFiles = (transfer: DataTransfer | null) =>
  !!transfer && [...transfer.types].includes('Files');

/**
 * Takes what a drop holds. It must be called in the drop handler itself:
 * the browser empties the items once the handler returns. The reading
 * happens after, from the handles (Chromium, which can be saved and
 * restored) or else from the entries.
 */
export const takeDrop = (transfer: DataTransfer): PendingDrop => {
  const items = [...transfer.items].filter(item => item.kind === 'file');
  if (items.length && items.every(item => item.getAsFileSystemHandle)) {
    const handles = Promise.all(
      items.map(item => item.getAsFileSystemHandle!()),
    );
    return Promise.all([handles, import('./files')]).then(([found, files]) =>
      files.readHandles(found),
    );
  }
  const entries = items.map(item => item.webkitGetAsEntry());
  const loose = [...transfer.files];
  return import('./files').then(files => files.readEntries(entries, loose));
};
