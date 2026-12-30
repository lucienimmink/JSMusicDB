import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { fadeInClass, slideInClass } from '../../utils/animations';
import type { TrackChange } from '../../utils/track-change';
import type { Track } from '../musicdb';

/**
 * Renders the one that shows and the one that leaves, each in a place of its
 * own that they take in turns. So the one that leaves stays the element it
 * was, where it was: moved in the DOM, as repeat() does, it would jump to the
 * end of its transition.
 */
const inTurns = (
  key: number,
  track: Track,
  left: Track | undefined,
  render: (track: Track, leaves: boolean) => TemplateResult,
) =>
  [0, 1].map(place => {
    const leaves = key % 2 !== place;
    const shown = leaves ? left : track;
    return keyed(
      leaves ? key - 1 : key,
      shown ? render(shown, leaves) : nothing,
    );
  });

/* Both need the motion styles, in a .stack. */

/** The track's titles: the old ones slide out as the new ones slide in. */
export const renderTitles = (
  { key, direction, left }: TrackChange,
  track: Track,
  render: (track: Track, leaves: boolean) => TemplateResult,
) =>
  inTurns(
    key,
    track,
    left,
    (track, leaves) =>
      html`<div
        class="titles ${
          leaves ? `slide-out-${direction}` : slideInClass(key, direction)
        }"
        ?inert=${leaves}
        aria-hidden=${leaves ? 'true' : nothing}
      >
        ${render(track, leaves)}
      </div>`,
  );

/** The track's art: another album's fades in as the old one fades out. */
export const renderArtFade = (
  { artKey, leftArt }: TrackChange,
  track: Track,
  render: (track: Track, classes: string, leaves: boolean) => TemplateResult,
) =>
  inTurns(artKey, track, leftArt, (track, leaves) =>
    render(track, leaves ? 'fade-out' : fadeInClass(artKey), leaves),
  );
