/**
 * The modal dialogs that are open, for Back: it closes the one on top, or
 * goes back inside it, while the page behind it stays as it is.
 */
interface OpenDialog {
  dialog: HTMLDialogElement;
  /** Goes back inside the dialog; false when there is nowhere to go. */
  back?: () => boolean;
}

let shown: OpenDialog[] = [];
/** The history entry on its way back, after a Back the browser let through. */
let returning: string | undefined;

/** Opens a dialog as a modal one, which Back closes. */
export const showModalDialog = (
  dialog: HTMLDialogElement,
  back?: () => boolean,
) => {
  shown = shown.filter(other => other.dialog !== dialog && other.dialog.open);
  shown.push({ dialog, ...(back && { back }) });
  dialog.showModal();
};

const topDialog = () =>
  shown.findLast(({ dialog }) => dialog.open && dialog.isConnected);

const closeOrGoBack = ({ dialog, back }: OpenDialog) => {
  if (back?.()) return;
  // as Escape does: a dialog that closes in its own way hears `cancel`
  if (dialog.requestClose) dialog.requestClose();
  else dialog.close();
};

const PAGE_STAYS = { scroll: 'manual', focusReset: 'manual' } as const;
const ignore = () => {};

/**
 * Whether a navigation was a Back for the dialog on top, and is dealt with.
 *
 * A browser lets a page stop Back only once after each click or key press.
 * When it does not, the app goes along, shows nothing of it, and returns to
 * the entry it was at.
 */
export const dialogTakesBack = (event: NavigateEvent) => {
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
  const top = topDialog();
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
  closeOrGoBack(top);
  return true;
};
