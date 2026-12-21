import { ContextConsumer, type Context } from '@lit/context';
import type { ReactiveController, ReactiveControllerHost } from 'lit';

type Host = ReactiveControllerHost & HTMLElement;

export class ServiceConsumer<T> implements ReactiveController {
  private readonly consumer: ContextConsumer<Context<unknown, T>, Host>;
  private abortController: AbortController | undefined;

  constructor(
    host: Host,
    context: Context<unknown, T>,
    private readonly setup?: (
      service: NonNullable<T>,
      signal: AbortSignal,
    ) => void,
  ) {
    host.addController(this);
    this.consumer = new ContextConsumer(host, {
      context,
      subscribe: true,
      callback: service => this.connect(service),
    });
  }

  get value(): T | undefined {
    return this.consumer.value;
  }

  hostDisconnected() {
    this.abortController?.abort();
    this.abortController = undefined;
  }

  private connect(service: T) {
    this.abortController?.abort();
    // a service the app loads later: there once it is provided
    if (service === undefined) return;
    this.abortController = new AbortController();
    this.setup?.(service as NonNullable<T>, this.abortController.signal);
  }
}
