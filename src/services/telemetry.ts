import { whenIdle } from '../utils/idle-preload';
import type {
  ApiCall,
  AudioState,
  ProblemInput,
  Telemetry,
  TelemetryTransport,
} from './telemetry-core';

export type {
  ApiCall,
  SendResult,
  TelemetryReport,
  TelemetryTransport,
  TraceRef,
} from './telemetry-core';

/** How long the app may keep its first quiet moment from reports. */
const IDLE_TIMEOUT = 5000;
/** What waits for the reports' code, at most: the oldest go first. */
const MAX_WAITING = 500;

export const isAbort = (error: unknown) =>
  error instanceof Error && error.name === 'AbortError';

export const describe = (error: unknown) =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error);

/** Where an address leads, without its path: that can hold a token. */
const originOf = (address: string) => {
  const url = URL.parse(address);
  // `inline` and `eval` are no address, and `data:` has no origin
  if (!url) return address;
  return url.origin === 'null' ? url.protocol : url.origin;
};

/** The file, without what follows a `?`. */
const placeOf = ({ sourceFile, lineNumber }: SecurityPolicyViolationEvent) => {
  const url = URL.parse(sourceFile);
  return url ? ` (${url.origin}${url.pathname}:${lineNumber})` : '';
};

/**
 * What goes wrong in the app, for the server's telemetry: see
 * telemetry-core.ts. The code that makes and sends reports loads once the app
 * has started, or as soon as something goes wrong. Until then what happens
 * waits here, with the time it happened, and what the audio was doing.
 */
export class TelemetryFront {
  private core?: Telemetry;
  private loading?: Promise<Telemetry | undefined>;
  /** Undefined once it could not load: then this page reports nothing. */
  private waiting?: ((core: Telemetry) => void)[] = [];
  /** What the content security policy stopped, each told once per page. */
  private readonly violations = new Set<string>();

  get isEnabled() {
    return this.core?.isEnabled ?? false;
  }

  /** Records what nothing else catches. Call it before anything can fail. */
  listen(signal?: AbortSignal) {
    window.addEventListener(
      'error',
      event => {
        // a layout notice of the browser, not a failure
        if (event.message?.startsWith('ResizeObserver loop')) return;
        this.problem({
          kind: 'error',
          message: event.error ? describe(event.error) : event.message,
          error: event.error,
        });
      },
      { signal },
    );
    window.addEventListener(
      'unhandledrejection',
      ({ reason }) => {
        if (isAbort(reason)) return;
        this.problem({
          kind: 'error',
          message: `Unhandled rejection: ${describe(reason)}`,
          error: reason,
        });
      },
      { signal },
    );
    window.addEventListener(
      'securitypolicyviolation',
      event => this.violation(event),
      { signal },
    );
  }

  /** See scripts/content-security-policy.mjs. */
  private violation(event: SecurityPolicyViolationEvent) {
    // a browser extension's doing, not the app's
    if (/^[a-z-]+-extension:?/.test(event.sourceFile)) return;
    if (/^[a-z-]+-extension:?/.test(event.blockedURI)) return;
    const what = `${originOf(event.blockedURI)} for ${event.effectiveDirective}`;
    if (this.violations.has(what)) return;
    this.violations.add(what);
    const did = event.disposition === 'report' ? 'would block' : 'blocked';
    this.problem({
      kind: 'error',
      level: 'warn',
      message: `Content security policy ${did} ${what}${placeOf(event)}`,
    });
  }

  /** Starts sending, once the app has started, if the server wants it. */
  async start(transport: TelemetryTransport, signal?: AbortSignal) {
    await whenIdle(IDLE_TIMEOUT);
    await (await this.load())?.start(transport, signal);
  }

  /** Signed in or out: ask (again) whether the server wants reports. */
  async accountChanged() {
    await (await this.load())?.accountChanged();
  }

  /** Finds out whether the server collects telemetry, unless that is known. */
  async check() {
    await (await this.load())?.check();
  }

  problem(input: ProblemInput) {
    const at = new Date().toISOString();
    this.run(core => core.problem({ at, ...input }), true);
  }

  /** Follows a request to the server. Undefined for one that is not followed. */
  startCall(
    server: string,
    method: string,
    route: string,
  ): ApiCall | undefined {
    if (this.core) return this.core.startCall(server, method, route);
    // Whether the server knows the header is not known yet: no trace, so
    // no ids, and no `traceparent`.
    return {
      traceId: '',
      spanId: '',
      method: method.toUpperCase(),
      route,
      startedAt: Date.now(),
      started: performance.now(),
    };
  }

  /** `response` is undefined when there was no answer. */
  endCall(call: ApiCall, response?: Response, error?: unknown) {
    if (this.core) return this.core.endCall(call, response, error);
    const ended = performance.now();
    // what went wrong is in the body, which the app reads in the meantime
    const body =
      response && response.status >= 400 ? response.clone() : response;
    this.run(core => core.endCall(call, response, error, ended, body));
  }

  /** Audio cannot carry a trace: remember which request made its address. */
  mediaCreated(media: { url: string; mediaId: string }, response: Response) {
    this.run(core => core.mediaCreated(media, response));
  }

  playback(
    message: string,
    audio: HTMLAudioElement | null,
    options?: Parameters<Telemetry['playback']>[2],
  ) {
    const at = new Date().toISOString();
    const state: AudioState | null = audio && {
      currentSrc: audio.currentSrc,
      currentTime: audio.currentTime,
      networkState: audio.networkState,
      readyState: audio.readyState,
      error: audio.error,
    };
    this.run(core => core.playback(message, state, options, at), true);
  }

  plugin(
    message: string,
    error: unknown,
    plugin?: { id?: string; version?: string },
  ) {
    const at = new Date().toISOString();
    this.run(core => core.plugin(message, error, plugin, at), true);
  }

  /** Does it now, or once the code is there; `load` when that is now. */
  private run(task: (core: Telemetry) => void, load = false) {
    if (this.core) return task(this.core);
    if (!this.waiting) return;
    this.waiting.push(task);
    if (this.waiting.length > MAX_WAITING) this.waiting.shift();
    if (load) void this.load();
  }

  private load() {
    this.loading ??= import('./telemetry-core').then(
      ({ Telemetry }) => {
        const core = new Telemetry();
        for (const task of this.waiting ?? []) task(core);
        this.waiting = [];
        this.core = core;
        return core;
      },
      () => {
        this.waiting = undefined;
        return undefined;
      },
    );
    return this.loading;
  }
}

export const telemetry = new TelemetryFront();
