/**
 * What is open over the page, for Back: the modal dialogs, and the sheet with
 * the playlist on Now playing. Back closes the one on top, or goes back inside
 * it, while the page behind it stays as it is.
 */
interface Layer {
  isOpen: () => boolean;
  /** Closes it, or goes back inside it. */
  back: () => void;
}

let layers: Layer[] = [];
let dialogs: HTMLDialogElement[] = [];
/** Tells with `change` that a modal dialog opened or closed. */
export const dialogChanges = new EventTarget();

/** The modal dialog on top. Nothing outside it takes a click. */
export const topDialog = () => {
  dialogs = dialogs.filter(dialog => dialog.open && dialog.isConnected);
  return dialogs.at(-1);
};
/** The history entry on its way back, after a Back the browser let through. */
let returning: string | undefined;

/** Something opened over the page: Back goes to it, for as long as it is
 *  open. */
export const takeBack = (layer: Layer) => {
  layers = layers.filter(other => other !== layer && other.isOpen());
  layers.push(layer);
};

/**
 * Opens a dialog as a modal one, which Back closes; `back` goes back inside
 * it first, and says false when there is nowhere to go.
 */
export const showModalDialog = (
  dialog: HTMLDialogElement,
  back?: () => boolean,
) => {
  takeBack({
    isOpen: () => dialog.open && dialog.isConnected,
    back: () => {
      if (back?.()) return;
      // as Escape does: a dialog that closes in its own way hears `cancel`
      if (dialog.requestClose) dialog.requestClose();
      else dialog.close();
    },
  });
  dialog.showModal();
  dialogs = [...dialogs.filter(other => other !== dialog), dialog];
  const tell = () => dialogChanges.dispatchEvent(new Event('change'));
  dialog.addEventListener('close', tell, { once: true });
  tell();
};

const PAGE_STAYS = { scroll: 'manual', focusReset: 'manual' } as const;
const ignore = () => {};

/**
 * Whether a navigation was a Back for what is on top, and is dealt with.
 *
 * A browser lets a page stop Back only once after each click or key press.
 * When it does not, the app goes along, shows nothing of it, and returns to
 * the entry it was at.
 */
export const layerTakesBack = (event: NavigateEvent) => {
  const navigation = globalThis.navigation;
  const { destination } = event;
  if (returning !== undefined && destination.key === returning) {
    returning = undefined;
    if (event.canIntercept) event.intercept(PAGE_STAYS);
    return true;
  }
  const here = navigation?.currentEntry;
  if (event.navigationType !== 'traverse' || !here) return false;
  if (destination.index >= here.index) return false;
  const top = layers.findLast(layer => layer.isOpen());
  if (!top || !(event.cancelable || event.canIntercept)) return false;
  if (event.cancelable) {
    event.preventDefault();
  } else {
    event.intercept({
      ...PAGE_STAYS,
      handler: async () => {
        returning = here.key;
        const { committed, finished } = navigation.traverseTo(here.key);
        committed?.catch(() => (returning = undefined));
        finished?.catch(ignore);
      },
    });
  }
  top.back();
  return true;
};
