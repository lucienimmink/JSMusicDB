/**
 * A native `EventTarget` whose events are typed `CustomEvent`s.
 *
 * `M` maps each event name to the type of its `detail` payload. Listeners
 * receive the payload directly; pass an `AbortSignal` to remove them.
 */
export class TypedEventTarget<M extends object> extends EventTarget {
  protected emit<K extends keyof M & string>(type: K, detail: M[K]) {
    this.dispatchEvent(new CustomEvent<M[K]>(type, { detail }));
  }

  /**
   * Listens for `type`. Returns a function that removes the listener; passing
   * `options.signal` removes it when the signal aborts.
   */
  on<K extends keyof M & string>(
    type: K,
    listener: (detail: M[K], event: CustomEvent<M[K]>) => void,
    options?: AddEventListenerOptions,
  ): () => void {
    const handler = (event: Event) => {
      const customEvent = event as CustomEvent<M[K]>;
      listener(customEvent.detail, customEvent);
    };
    this.addEventListener(type, handler, options);
    return () => this.removeEventListener(type, handler, options);
  }
}
