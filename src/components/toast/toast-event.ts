/** A button in a toast. Using it closes the toast. */
export interface ToastAction {
  label: string;
  run: () => unknown;
}

/**
 * Asks for a toast: a short message at the bottom of the window. With
 * `pending`, it shows a spinner until the promise settles, and then the
 * message the promise gives (none: it goes), or `failure` when it fails. With `actions`,
 * it has a button for each, and stays until one is used or it is closed.
 */
export class ToastEvent extends Event {
  static readonly eventName = 'show-toast';
  readonly pending?: Promise<string>;
  readonly failure: string;
  readonly actions: ToastAction[];
  constructor(
    readonly title: string,
    {
      pending,
      failure = 'Something went wrong',
      actions = [],
    }: {
      pending?: Promise<string>;
      failure?: string;
      actions?: ToastAction[];
    } = {},
  ) {
    super(ToastEvent.eventName, { bubbles: true, composed: true });
    this.pending = pending;
    this.failure = failure;
    this.actions = actions;
  }
}

declare global {
  interface WindowEventMap {
    [ToastEvent.eventName]: ToastEvent;
  }
  interface HTMLElementEventMap {
    [ToastEvent.eventName]: ToastEvent;
  }
}
