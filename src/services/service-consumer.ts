import { ContextConsumer, type Context } from '@lit/context';
import type { ReactiveController, ReactiveControllerHost } from 'lit';

type Host = ReactiveControllerHost & HTMLElement;

/**
 * Consumes a service provided through `@lit/context` and (re)attaches the
 * host's listeners to it.
 *
 * `setup` runs whenever the service is provided: on every connect and when
 * the provider swaps the instance. Listeners registered with the given
 * `signal` are removed when the host disconnects or before `setup` runs again.
 */
export class ServiceConsumer<T> implements ReactiveController {
  private readonly consumer: ContextConsumer<Context<unknown, T>, Host>;
  private abortController: AbortController | undefined;

  constructor(
    host: Host,
    context: Context<unknown, T>,
    private readonly setup?: (service: T, signal: AbortSignal) => void,
  ) {
    host.addController(this);
    this.consumer = new ContextConsumer(host, {
      context,
      subscribe: true,
      callback: service => this.connect(service),
    });
  }

  /** The provided service, or `undefined` while the host is not connected. */
  get value(): T | undefined {
    return this.consumer.value;
  }

  hostDisconnected() {
    this.abortController?.abort();
    this.abortController = undefined;
  }

  private connect(service: T) {
    this.abortController?.abort();
    this.abortController = new AbortController();
    this.setup?.(service, this.abortController.signal);
  }
}
