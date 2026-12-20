/**
 * Draws what plays, frame by frame: the base of the visualisations.
 *
 * Nothing is drawn while the element does not show, or while the audio is
 * paused and the drawing has come to rest.
 */
export abstract class AudioAnimation {
  private readonly resizing: ResizeObserver;
  private visible = false;
  private frame: number | undefined;

  /** Draws from `source`, which plays into `input`, in `element`. */
  constructor(
    protected readonly source: MediaElementAudioSourceNode,
    private readonly input: AudioNode,
    element: HTMLElement,
  ) {
    source.connect(input);
    source.mediaElement.addEventListener('play', this.start);
    // also reports the size there is now, which starts the drawing
    this.resizing = new ResizeObserver(() => {
      this.visible = element.clientWidth > 0 && element.clientHeight > 0;
      this.refreshStyle();
    });
    this.resizing.observe(element);
  }

  destroy() {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.resizing.disconnect();
    this.source.mediaElement.removeEventListener('play', this.start);
    this.source.disconnect(this.input);
  }

  /** The size or the colours changed. */
  refreshStyle() {
    this.start();
  }

  /** Draws a frame, and returns whether it still moves. */
  protected abstract draw(now: number): boolean;

  private readonly start = () => {
    this.frame ??= requestAnimationFrame(this.tick);
  };

  private readonly tick = (now: number) => {
    this.frame = undefined;
    if (!this.visible) return;
    const moving = this.draw(now);
    const { mediaElement, context } = this.source;
    // a context that does not run keeps giving the last sound
    if (mediaElement.paused && (!moving || context.state !== 'running')) {
      return;
    }
    this.start();
  };
}
