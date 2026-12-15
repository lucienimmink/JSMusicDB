/**
 * What was dropped, opened or launched with, before anything is read from
 * the files: the drop, the Open items in the main menu and the operating
 * system's file handler all give a DropSource, so the rest is shared.
 */

export interface DroppedFile {
  file: File;
  /** The path within the drop: the folders that were dropped, then the name. */
  path: string;
  handle?: FileSystemFileHandle;
  /** The folder or file dropped that this file is in, with a handle. */
  root?: FileSystemHandle;
}

export interface DropSource {
  files: DroppedFile[];
  /** The names of the folders that were dropped, in their order. */
  folders: string[];
}

export type FileKind = 'playable' | 'unplayable' | 'playlist' | 'art' | 'other';

const AUDIO_TYPES: Record<string, string> = {
  mp3: 'audio/mpeg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg; codecs=opus',
};
/** Audio that is never played: it counts as a file that can't be played. */
const UNSUPPORTED_AUDIO = new Set(['wav', 'wave', 'aif', 'aiff', 'wma', 'ape']);
export const PLAYLIST_EXTENSIONS = new Set(['m3u', 'm3u8', 'cue']);
const ART_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

/** Every audio extension the app knows, as cue sheets name the files. */
export const AUDIO_EXTENSIONS = [...Object.keys(AUDIO_TYPES), 'wav', 'wave'];

export const extension = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
};
export const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
/** The folder a path is in, without a slash at the end; '' at the top. */
export const folderOf = (path: string) => {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
};
export const withoutExtension = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? name : name.slice(0, dot);
};

/** The MIME type to ask the browser about: the file's own, or by extension. */
export const audioType = (file: Pick<File, 'name' | 'type'>) => {
  const known = AUDIO_TYPES[extension(file.name)];
  return file.type.startsWith('audio/') && !file.type.includes('wav')
    ? file.type
    : known;
};

let probe: HTMLAudioElement | undefined;
/** Whether this browser can play a type, as the audio element says. */
export const canPlay = (type: string) => {
  probe ??= document.createElement('audio');
  return probe.canPlayType(type) !== '';
};

/**
 * Sorts a file into what the drop does with it: audio to play (when the
 * browser can), a playlist file, candidate art, or nothing.
 */
export const classify = (
  file: Pick<File, 'name' | 'type'>,
  playable: (type: string) => boolean = canPlay,
): FileKind => {
  const ext = extension(file.name);
  if (PLAYLIST_EXTENSIONS.has(ext)) return 'playlist';
  if (ART_EXTENSIONS.has(ext)) return 'art';
  if (UNSUPPORTED_AUDIO.has(ext) || file.type.includes('wav')) {
    return 'unplayable';
  }
  const type = audioType(file);
  if (!type) return file.type.startsWith('audio/') ? 'unplayable' : 'other';
  return playable(type) ? 'playable' : 'unplayable';
};

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});
/** Natural order: "2 - Two" before "10 - Ten". */
export const naturalCompare = (a: string, b: string) => collator.compare(a, b);

/** The name of what was dropped, for messages: a folder, or the one file. */
export const dropName = (source: DropSource) =>
  source.folders.length === 1
    ? source.folders[0]
    : source.files.length === 1
      ? baseName(source.files[0].path)
      : source.folders.length
        ? source.folders.join(', ')
        : `${source.files.length} files`;

/* ---------------------------------------------------------------------
   Reading what was dropped
   --------------------------------------------------------------------- */

/** What a drop holds, taken while the drop event lasts. */
export type PendingDrop = Promise<DropSource>;

const readEntryFile = (entry: FileSystemFileEntry) =>
  new Promise<File>((resolve, reject) => entry.file(resolve, reject));

/** All entries of a folder: readEntries gives them in batches. */
const readAllEntries = async (directory: FileSystemDirectoryEntry) => {
  const reader = directory.createReader();
  const entries: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    );
    if (!batch.length) return entries;
    entries.push(...batch);
  }
};

const walkEntry = async (
  entry: FileSystemEntry,
  path: string,
  files: DroppedFile[],
) => {
  if (entry.isFile) {
    files.push({
      file: await readEntryFile(entry as FileSystemFileEntry),
      path,
    });
    return;
  }
  if (!entry.isDirectory) return;
  for (const child of await readAllEntries(entry as FileSystemDirectoryEntry)) {
    await walkEntry(child, `${path}/${child.name}`, files);
  }
};

const walkHandle = async (
  handle: FileSystemHandle,
  path: string,
  files: DroppedFile[],
  root: FileSystemHandle,
) => {
  if (handle.kind === 'file') {
    const file = handle as FileSystemFileHandle;
    files.push({ file: await file.getFile(), path, handle: file, root });
    return;
  }
  for await (const child of (handle as FileSystemDirectoryHandle).values()) {
    await walkHandle(child, `${path}/${child.name}`, files, root);
  }
};

/** Reads handles, as a drop in Chromium or a launch gives them. */
export const readHandles = async (
  handles: readonly (FileSystemHandle | null)[],
): Promise<DropSource> => {
  const files: DroppedFile[] = [];
  const folders: string[] = [];
  for (const handle of handles) {
    if (!handle) continue;
    if (handle.kind === 'directory') folders.push(handle.name);
    await walkHandle(handle, handle.name, files, handle);
  }
  return { files, folders };
};

/**
 * Takes what a drop holds. It must be called in the drop handler itself:
 * the browser empties the items once the handler returns. The reading
 * happens after, from the handles (Chromium, which can be saved and
 * restored) or else from the entries.
 */
export const takeDrop = (transfer: DataTransfer): PendingDrop => {
  const items = [...transfer.items].filter(item => item.kind === 'file');
  if (items.length && items.every(item => item.getAsFileSystemHandle)) {
    const handles = items.map(item => item.getAsFileSystemHandle!());
    return Promise.all(handles).then(readHandles);
  }
  const entries = items.map(item => item.webkitGetAsEntry());
  const loose = [...transfer.files];
  return (async () => {
    const files: DroppedFile[] = [];
    const folders: string[] = [];
    if (!entries.some(Boolean)) {
      return { files: loose.map(file => ({ file, path: file.name })), folders };
    }
    for (const entry of entries) {
      if (!entry) continue;
      if (entry.isDirectory) folders.push(entry.name);
      await walkEntry(entry, entry.name, files);
    }
    return { files, folders };
  })();
};

/** The files an <input type="file">, with or without webkitdirectory, gave. */
export const readFileList = (list: FileList | readonly File[]): DropSource => {
  const files = [...list].map(file => ({
    file,
    path: file.webkitRelativePath || file.name,
  }));
  const folders = [
    ...new Set(
      files
        .filter(({ path }) => path.includes('/'))
        .map(({ path }) => path.slice(0, path.indexOf('/'))),
    ),
  ];
  return { files, folders };
};

/** Whether a drag carries files: text or links are left to the browser. */
export const carriesFiles = (transfer: DataTransfer | null) =>
  !!transfer && [...transfer.types].includes('Files');
