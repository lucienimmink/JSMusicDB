import { html, nothing } from 'lit';
import type { Track } from '../musicdb';

/** Whether the track's release has more than one disc. */
export const hasMoreDiscs = (track: Track | null | undefined) =>
  Object.keys(track?.album?.discs ?? {}).length > 1;

/**
 * The track's disc number as small, dimmed `(2)`, only for a release with
 * more than one disc; shown after the album name.
 */
export const renderDisc = (track: Track | null | undefined) =>
  hasMoreDiscs(track)
    ? html`<span class="small muted">(${track?.disc})</span>`
    : nothing;
