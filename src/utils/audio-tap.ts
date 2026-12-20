/** Whether the audio plays, with an event when it starts to. */
export interface PlayState extends EventTarget {
  /** True while no element plays. */
  readonly paused: boolean;
}

/**
 * What the visualisations listen to: the audio before the gain and the
 * equalizer, from whichever element plays, and whether one does.
 */
export interface AudioTap extends AudioNode {
  readonly media: PlayState;
}

/** The elements that play into one node: it plays while one of them does. */
export class Players extends EventTarget implements PlayState {
  private readonly elements = new Set<HTMLMediaElement>();

  get paused() {
    for (const element of this.elements) if (!element.paused) return false;
    return true;
  }

  has(element: HTMLMediaElement) {
    return this.elements.has(element);
  }

  add(element: HTMLMediaElement) {
    if (this.has(element)) return;
    this.elements.add(element);
    element.addEventListener('play', () =>
      this.dispatchEvent(new Event('play')),
    );
  }
}
