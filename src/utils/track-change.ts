import type { Track } from '../components/musicdb';
import { artistName } from './album-info';
import type { SlideDirection } from './animations';
import { localArtUrl } from './drop/art';

const artOf = (track: Track) =>
  localArtUrl(track) ??
  JSON.stringify([artistName(track.album?.artist), track.album?.name]);

/**
 * Follows which track shows, for the track that leaves to animate out while
 * the next comes in. Call `show` before each render; the first track shows
 * at once, without animating.
 */
export class TrackChange {
  /** A new number for every change of track; 0 until the first. */
  key = 0;
  direction: SlideDirection = 'up';
  /** The track that made way for the one that shows. */
  left: Track | undefined;
  /** As `key`, for the art: tracks of one album share theirs. */
  artKey = 0;
  /** The track whose art made way for the art that shows. */
  leftArt: Track | undefined;
  private shown: Track | undefined;

  /** Whether `track` is another track than the one that showed. */
  show(track: Track | null, direction: SlideDirection): boolean {
    const previous = this.shown;
    this.shown = track ?? undefined;
    if (!track || !previous) {
      this.left = undefined;
      this.leftArt = undefined;
      return false;
    }
    if (track.id === previous.id) return false;
    this.left = previous;
    this.direction = direction;
    this.key++;
    if (artOf(previous) !== artOf(track)) {
      this.leftArt = previous;
      this.artKey++;
    }
    return true;
  }
}
