/**
 * Opens a context menu once the pointer is up: letting go would close a menu
 * that opened before it. On Windows the `contextmenu` event comes after that,
 * so there it opens at once.
 */
export const openOnRelease = (e: MouseEvent, open: () => void) => {
  const isTouch = (e as PointerEvent).pointerType === 'touch';
  if (!e.buttons && !isTouch) {
    open();
    return;
  }
  // a floating window has pointer events of its own
  const view = e.view ?? window;
  const released = new AbortController();
  const { signal } = released;
  const release = (event: Event) => {
    released.abort();
    if (event.type === 'pointerup' || isTouch) setTimeout(open);
  };
  view.addEventListener('pointerup', release, { signal, capture: true });
  view.addEventListener('pointercancel', release, { signal, capture: true });
};

/** By the right mouse button or by holding, rather than with a key. */
export const isByPointer = (e: MouseEvent) =>
  (e as PointerEvent).pointerType === 'touch' || e.button === 2;
