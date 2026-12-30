import { html, noChange, nothing } from 'lit';
import {
  Directive,
  directive,
  PartType,
  type AttributePart,
  type ElementPart,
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

/** Further than this, in milliseconds, is a jump rather than playing on. */
export const JUMP = 2000;

/**
 * Marks the progress bar with data-jump when its position jumps: back, or
 * more than JUMP ahead, as a seek does. Playing on, the bar glides a second
 * to each new position; a jump the CSS makes quick instead.
 */
class Jump extends Directive {
  private last: number | undefined;
  constructor(part: PartInfo) {
    super(part);
    if (part.type !== PartType.ELEMENT) {
      throw new Error('jump() can only be used on an element');
    }
  }
  // the parameter types jump()'s argument; update() reads it
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  render(_position: number) {
    return nothing;
  }
  update(part: ElementPart, [position]: [number]) {
    const last = this.last;
    this.last = position;
    const jumped =
      last !== undefined && (position < last || position - last > JUMP);
    part.element.toggleAttribute('data-jump', jumped);
    return nothing;
  }
}
const jump = directive(Jump);

type SeekTrack = Pick<Track, 'duration' | 'position' | 'isPlaying'> & {
  id?: Track['id'];
  buffered?: Track['buffered'];
};

export interface SeekBarModel {
  track: SeekTrack | null | undefined;
  /** Goes to a position, in seconds. */
  onSeek: (seconds: number) => void;
  /**
   * Where it is, before the names of its parts: they move from the player to
   * Now playing and back (view-transitions.css).
   */
  place?: 'player' | 'np';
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
export const renderSeekBar = ({ track, onSeek, place }: SeekBarModel) => {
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
  // not past the end: a file can have more than this track
  const percent = (value: number) =>
    `${duration ? Math.min(value / duration, 1) * 100 : 0}%`;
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
      html`<div class="track" part=${place ? `${place}-seek` : nothing}>
          <div
            class="progress-bar progress-buffered-bar"
            style=${styleMap({
              '--progress-perc': percent(track?.buffered?.end ?? 0),
            })}
          ></div>
          <div
            class="progress-bar ${track?.isPlaying ? '' : 'paused'}"
            style=${styleMap({ '--progress-perc': percent(position) })}
            ${jump(position)}
          ></div>
        </div>
        <!-- the handle, where a skin has the seek bar as a slider -->
        <div class="seek-handle">
          <div
            style=${styleMap({ '--progress-perc': percent(position) })}
            ${jump(position)}
          >
            <span part=${place ? `${place}-seek-handle` : nothing}></span>
          </div>
        </div>`,
    )}
  </div>`;
};
