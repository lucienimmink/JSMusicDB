/**
 * Asks for a toast: a short message at the bottom of the window. With
 * `pending`, it shows a spinner until the promise settles, and then the
 * message the promise gives, or `failure` when it fails.
 */
export class ToastEvent extends Event {
  static readonly eventName = 'show-toast';
  readonly pending?: Promise<string>;
  readonly failure: string;
  constructor(
    readonly title: string,
    {
      pending,
      failure = 'Something went wrong',
    }: { pending?: Promise<string>; failure?: string } = {},
  ) {
    super(ToastEvent.eventName, { bubbles: true, composed: true });
    this.pending = pending;
    this.failure = failure;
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
