import {
  html,
  type ReactiveController,
  type ReactiveControllerHost,
} from 'lit';
import {
  DEFAULT_SETTINGS,
  getSettingByName,
  setSetting,
} from '../../utils/settings';

/** The panes' height, in percent of the viewport. */
const SPLIT = { min: 15, max: 75, step: 2 } as const;
const clamp = (split: number) =>
  Math.round(Math.min(SPLIT.max, Math.max(SPLIT.min, split)));

/**
 * The divider between the columns and the playlist: dragging it, or the
 * arrow keys on it, set how tall the columns are; letting go keeps that in
 * the settings, and a double click resets it.
 */
export class PaneSplit implements ReactiveController {
  /** The columns' height, in percent of the viewport. */
  value: number = DEFAULT_SETTINGS.browseSplit;

  constructor(
    private readonly host: ReactiveControllerHost,
    /** The top of the panes being resized, in viewport pixels. */
    private readonly panesTop: () => number | undefined,
  ) {
    host.addController(this);
  }

  hostConnected() {
    void getSettingByName('browseSplit').then(split => {
      if (Number.isFinite(split)) this.set(split, false);
    });
  }

  private set(split: number, save = true) {
    this.value = clamp(split);
    this.host.requestUpdate();
    if (save) void setSetting('browseSplit', this.value);
  }

  private drag = (event: PointerEvent) => {
    const top = this.panesTop();
    if (event.button !== 0 || top === undefined) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const controller = new AbortController();
    const { signal } = controller;
    handle.addEventListener(
      'pointermove',
      (move: PointerEvent) =>
        this.set(((move.clientY - top) / innerHeight) * 100, false),
      { signal },
    );
    const end = () => {
      controller.abort();
      this.set(this.value);
    };
    handle.addEventListener('pointerup', end, { signal });
    handle.addEventListener('pointercancel', end, { signal });
  };

  private keydown = (event: KeyboardEvent) => {
    const next: Record<string, number> = {
      ArrowUp: this.value - SPLIT.step,
      ArrowDown: this.value + SPLIT.step,
      PageUp: this.value - SPLIT.step * 5,
      PageDown: this.value + SPLIT.step * 5,
      Home: SPLIT.min,
      End: SPLIT.max,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    this.set(next[event.key]);
  };

  private reset = () => this.set(DEFAULT_SETTINGS.browseSplit);

  render() {
    return html`<div
      class="divider"
      role="separator"
      tabindex="0"
      aria-orientation="horizontal"
      aria-label="Resize the columns and the playlist"
      aria-valuemin=${SPLIT.min}
      aria-valuemax=${SPLIT.max}
      aria-valuenow=${this.value}
      title="Drag to resize, double-click to reset"
      @pointerdown=${this.drag}
      @keydown=${this.keydown}
      @dblclick=${this.reset}
    ></div>`;
  }
}
