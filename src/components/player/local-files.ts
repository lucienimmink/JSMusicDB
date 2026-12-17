import { allowAccess, loadFile } from '../../utils/drop/access';
import type { Track } from '../musicdb';
import type { LocalTrack } from '../musicdb/local';

export const CANT_RESUME =
  "Dropped files can't be resumed. Drop them again to play.";

/** A dropped file whose folder the user has yet to allow again. */
export class AccessNeeded extends Error {}

/**
 * Dropped files as object URLs: one at a time, the one that plays, freed
 * when another plays. A file restored after a restart is read from its
 * handle once the user allows its folder.
 */
export class LocalFileUrls {
  private current: { file: File; url: string } | undefined;

  /**
   * The URL of a dropped file. Throws AccessNeeded until the user allows
   * its folder, which a click on Play asks for. When the user says no,
   * `refused` runs first and it throws CANT_RESUME.
   */
  async url(
    track: LocalTrack,
    playlist: Track[],
    refused: () => Promise<void>,
  ) {
    if (!track.local.file) {
      if (!(await allowAccess(playlist, true))) {
        if (navigator.userActivation?.isActive) {
          // the user said no: as without handles
          await refused();
          throw new Error(CANT_RESUME);
        }
        throw new AccessNeeded();
      }
      await loadFile(track);
    }
    const file = track.local.file;
    if (!file) throw new Error('The dropped file is gone');
    if (this.current?.file !== file) {
      this.revoke();
      this.current = { file, url: URL.createObjectURL(file) };
    }
    return this.current.url;
  }

  /** Frees the URL, as when the collection's copy takes over. */
  revoke() {
    if (!this.current) return;
    URL.revokeObjectURL(this.current.url);
    this.current = undefined;
  }
}
