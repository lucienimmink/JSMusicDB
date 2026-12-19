import type { MediaSessionActions } from './media-session';

/** Input types the arrow keys do not move a text cursor in. */
const NOT_TEXT =
  /^(button|checkbox|color|file|image|radio|range|reset|submit)$/;

const isTextField = (target: EventTarget | undefined) =>
  target instanceof HTMLInputElement
    ? !NOT_TEXT.test(target.type)
    : target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable);

/**
 * Playback from a keyboard without media keys: Ctrl+Space plays or pauses,
 * also on a Mac, where ⌘Space is Spotlight; Ctrl (⌘) with ← or → goes to the
 * previous or next track, and with . stops. They work wherever the focus is,
 * so they are caught before a list or a slider takes the arrow keys. Only in
 * a text field Ctrl with an arrow still moves the cursor.
 */
export const handlePlaybackKeys = (
  actions: MediaSessionActions,
  signal: AbortSignal,
) => {
  const actionFor = (event: KeyboardEvent) => {
    if (event.altKey || event.shiftKey) return undefined;
    if (event.key === ' ') {
      return event.ctrlKey && !event.metaKey
        ? actions.togglePlayPause
        : undefined;
    }
    if (!event.ctrlKey && !event.metaKey) return undefined;
    if (event.key === '.') return actions.stop;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return undefined;
    }
    if (isTextField(event.composedPath()[0])) return undefined;
    return event.key === 'ArrowLeft' ? actions.previous : actions.next;
  };
  window.addEventListener(
    'keydown',
    event => {
      const action = actionFor(event);
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      // holding the keys down does it once
      if (!event.repeat) action();
    },
    { capture: true, signal },
  );
};
