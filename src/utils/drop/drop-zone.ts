import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { carriesFiles, takeDrop } from './take-drop';

/** Whether a modal dialog is open, in the page or any shadow root in it. */
const modalOpen = (root: Document | ShadowRoot): boolean => {
  if (root.querySelector('dialog:modal')) return true;
  for (const element of root.querySelectorAll('*')) {
    if (element.shadowRoot && modalOpen(element.shadowRoot)) return true;
  }
  return false;
};

/**
 * The whole window as a place to drop files, to play them. Only a drag with
 * files counts, so dragging text or links works as before, and not while a
 * modal dialog is open, or while the app says no (before it is ready). An
 * accepted drag goes no further than the app, so the page under the overlay
 * never reacts to it: the listeners capture it first. The overlay goes when
 * the drag leaves the window, is cancelled or is dropped: not by a timer on
 * dragover, which comes as little as three times a second while the pointer
 * is still.
 */
export class DropZone implements ReactiveController {
  /** Files are dragged over the window: the host shows its overlay. */
  dragging = false;
  private dragEnd: ReturnType<typeof setTimeout> | undefined;
  private listeners: AbortController | undefined;

  constructor(
    private readonly host: ReactiveControllerHost,
    /** Whether the app takes a drop now. */
    private readonly mayDrop: () => boolean,
  ) {
    host.addController(this);
  }

  hostConnected() {
    this.listeners = new AbortController();
    const capture = { signal: this.listeners.signal, capture: true };
    window.addEventListener('dragenter', this.dragOver, capture);
    window.addEventListener('dragover', this.dragOver, capture);
    window.addEventListener('dragleave', this.dragLeave, capture);
    window.addEventListener('drop', this.drop, capture);
  }

  hostDisconnected() {
    this.listeners?.abort();
    this.listeners = undefined;
    clearTimeout(this.dragEnd);
  }

  private setDragging(dragging: boolean) {
    if (this.dragging === dragging) return;
    this.dragging = dragging;
    this.host.requestUpdate();
  }

  private accepts(event: DragEvent) {
    return (
      carriesFiles(event.dataTransfer) && this.mayDrop() && !modalOpen(document)
    );
  }

  private dragOver = (event: DragEvent) => {
    // asked once a drag, not at every dragover
    if (!carriesFiles(event.dataTransfer)) return;
    if (!this.dragging && !this.accepts(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    this.setDragging(true);
    clearTimeout(this.dragEnd);
  };

  private dragLeave = (event: DragEvent) => {
    if (!this.dragging) return;
    event.stopPropagation();
    // from one element to the next; only leaving the window has none to go to
    if (event.relatedTarget) return;
    // a browser that gives no relatedTarget at all enters again right after
    clearTimeout(this.dragEnd);
    this.dragEnd = setTimeout(() => this.setDragging(false), 100);
  };

  private drop = (event: DragEvent) => {
    clearTimeout(this.dragEnd);
    const accepted = this.dragging || this.accepts(event);
    this.setDragging(false);
    if (!event.dataTransfer || !accepted) return;
    event.preventDefault();
    event.stopPropagation();
    // the items are only there during this handler
    const pending = takeDrop(event.dataTransfer);
    void Promise.all([pending, import('./drop')]).then(([source, drop]) =>
      drop.playDrop(source),
    );
  };
}
