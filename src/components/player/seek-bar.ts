import { html, noChange } from 'lit';
import {
  Directive,
  directive,
  PartType,
  type AttributePart,
  type PartInfo,
} from 'lit/directive.js';
import { keyed } from 'lit/directives/keyed.js';
import { styleMap } from 'lit/directives/style-map.js';
import { setSeekHover } from '../../utils/seekbar';
import { formatClock } from '../../utils/time';
import type { Track } from '../musicdb';

/** Sets a range's value, except while it is dragged: then the drag wins. */
class RangeValue extends Directive {
  constructor(part: PartInfo) {
    super(part);
    if (part.type !== PartType.PROPERTY) {
      throw new Error('rangeValue() can only be bound to .value');
    }
  }
  render(value: number) {
    return String(value);
  }
  update(part: AttributePart, [value]: [number]) {
    const input = part.element as HTMLInputElement;
    if (!input.matches(':active')) input.value = String(value);
    return noChange;
  }
}
const rangeValue = directive(RangeValue);

type SeekTrack = Pick<Track, 'duration' | 'position' | 'isPlaying'> & {
  id?: Track['id'];
  buffered?: Track['buffered'];
};

export interface SeekBarModel {
  track: SeekTrack | null | undefined;
  /** Goes to a position, in seconds. */
  onSeek: (seconds: number) => void;
}

/** Arrows step 5 seconds, Page Up and Page Down 30, as in GNOME's players. */
const STEPS: Record<string, number> = {
  ArrowLeft: -5,
  ArrowDown: -5,
  ArrowRight: 5,
  ArrowUp: 5,
  PageDown: -30,
  PageUp: 30,
};

/**
 * The seek bar: the progress drawn as bars, under a native range input that
 * takes the pointer and the keyboard, and tells assistive technology where
 * the track is. It seeks when the input changes: on letting go, or a key.
 */
export const renderSeekBar = ({ track, onSeek }: SeekBarModel) => {
  const duration = track?.duration || 0;
  const position = track?.position ?? 0;
  const max = duration / 1000;
  const seek = (seconds: number) => onSeek(Math.min(Math.max(seconds, 0), max));
  const keydown = (event: KeyboardEvent) => {
    if (!max) return;
    const current = position / 1000;
    const to =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? max - 1
          : event.key in STEPS
            ? current + STEPS[event.key]
            : undefined;
    if (to === undefined) return;
    event.preventDefault();
    seek(to);
  };
  const percent = (value: number) =>
    `${duration ? (value / duration) * 100 : 0}%`;
  return html`<div
    class="progress"
    @pointermove=${(event: PointerEvent) => setSeekHover(event, duration)}
  >
    <input
      type="range"
      min="0"
      max=${Math.round(max)}
      step="1"
      .value=${rangeValue(Math.round(position / 1000))}
      aria-label="Seek"
      aria-valuetext="${formatClock(position, duration)} of ${formatClock(
        duration,
      )}"
      @keydown=${keydown}
      @change=${(event: Event) =>
        seek((event.currentTarget as HTMLInputElement).valueAsNumber)}
    />
    <!-- new bars for a new track: they start where it starts, instead of
         gliding back from where the last one ended -->
    ${keyed(
      track?.id,
      html`<div class="track">
        <div
          class="progress-bar progress-buffered-bar"
          style=${styleMap({
            '--progress-perc': percent(track?.buffered?.end ?? 0),
          })}
        ></div>
        <div
          class="progress-bar ${track?.isPlaying ? '' : 'paused'}"
          style=${styleMap({ '--progress-perc': percent(position) })}
        ></div>
      </div>`,
    )}
  </div>`;
};
