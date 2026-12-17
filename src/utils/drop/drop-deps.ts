import musicdb, { type MusicDB } from '../../components/musicdb';
import { ToastEvent } from '../../components/toast/toast-event';
import {
  playerService,
  type PlayerService,
} from '../../services/player-service';
import { navigationService } from '../../services/navigation-service';
import { getJwt } from '../node-mp3stream';
import { canPlay, readHandles, type DropSource } from './files';
import type { FileTags } from './tag-fields';
import { readTags } from './tags';

/** What a drop uses from the rest of the app; tests give their own. */
export interface DropDeps {
  readTags: (file: Blob, name: string) => Promise<FileTags>;
  /** The collection, when signed in and loaded; otherwise undefined. */
  collection: () => Promise<MusicDB | undefined>;
  canPlay: (type: string) => boolean;
  player: PlayerService;
  toast: (event: ToastEvent) => void;
  /** Whether to look up what the tags miss, online. */
  lookups: boolean;
  /** Shows the dropped playlist. */
  show: () => void;
  /** Asks for a folder, for playlist entries the drop does not have. */
  pickFolder?: (startIn?: FileSystemHandle) => Promise<DropSource | undefined>;
  /** Shows the entries of a playlist file that were not found. */
  details?: (heading: string, description: string, items: string[]) => void;
}

const pickFolder = async (startIn?: FileSystemHandle) => {
  if (!window.showDirectoryPicker) return undefined;
  try {
    const folder = await window.showDirectoryPicker({
      id: 'drop',
      mode: 'read',
      startIn,
    });
    return readHandles([folder]);
  } catch (error) {
    // the user closed the picker
    if (error instanceof DOMException && error.name === 'AbortError') {
      return undefined;
    }
    throw error;
  }
};

export const defaults = (): DropDeps => ({
  readTags,
  collection: async () =>
    (await getJwt()) ? musicdb.catch(() => undefined) : undefined,
  canPlay,
  player: playerService,
  toast: event => window.dispatchEvent(event),
  lookups: true,
  show: () => navigationService.navigate('/playlists/current'),
  pickFolder,
  details: (heading, description, items) =>
    void import('../../components/drop/drop-details').then(module =>
      module.showDropDetails(heading, description, items),
    ),
});
