import type { Track } from '../../components/musicdb';
import { isLocalTrack, type LocalTrack } from '../../components/musicdb/local';
import { embeddedArt } from './art';
import { readTags } from './tags';

/**
 * Dropped files after a restart: only their handles were saved (Chromium),
 * and reading them again needs the user's permission. A folder's handle
 * covers every file in it, so one question is asked per folder dropped.
 */

const localTracks = (tracks: Track[]) => tracks.filter(isLocalTrack);

/** The handles to ask about: each dropped folder once, or the file itself. */
export const accessHandles = (tracks: Track[]) => [
  ...new Set(
    localTracks(tracks)
      .map(track => track.local.root ?? track.local.handle)
      .filter((handle): handle is FileSystemHandle => !!handle),
  ),
];

/** Whether a local track still has to be read from its handle. */
export const needsFile = (track: Track | null | undefined) =>
  isLocalTrack(track) && !track.local.file;

const permission = async (
  handle: FileSystemHandle,
  ask: boolean,
): Promise<PermissionState> => {
  try {
    const descriptor = { mode: 'read' as const };
    if (!handle.queryPermission) return 'granted';
    const state = await handle.queryPermission(descriptor);
    if (state === 'granted' || !ask || !handle.requestPermission) return state;
    return await handle.requestPermission(descriptor);
  } catch (error) {
    console.warn('Unable to ask for access to a dropped file:', error);
    return 'denied';
  }
};

/**
 * Whether the dropped files may be read. With `ask`, the browser asks the
 * user, which needs a user gesture, such as a click on Play.
 */
export const allowAccess = async (tracks: Track[], ask = false) => {
  for (const handle of accessHandles(tracks)) {
    if ((await permission(handle, ask)) !== 'granted') return false;
  }
  return true;
};

/** Reads a restored track's file, and its art, from their handles. */
export const loadFile = async (track: LocalTrack) => {
  const { local } = track;
  if (!local.file && local.handle) local.file = await local.handle.getFile();
  const art = local.art;
  if (art && !art.file) {
    if (art.handle) {
      art.file = await art.handle.getFile();
    } else if (art.embedded && local.file) {
      const tags = await readTags(local.file, local.file.name).catch(
        () => undefined,
      );
      if (tags?.picture) art.file = embeddedArt(tags.picture).file;
    }
  }
  return local.file;
};
