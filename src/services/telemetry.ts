import { update } from 'idb-keyval';
import type { components } from '../api/node-mp3stream/generated/schema.js';
import { redact } from '../utils/redact';

export type TelemetryReport = components['schemas']['TelemetryReport'];
type Problem = components['schemas']['TelemetryProblem'];
type Span = components['schemas']['TelemetrySpan'];
type Details = components['schemas']['TelemetryProblemDetails'];

export const FLUSH_INTERVAL = 30_000;
const PERSIST_DELAY = 1000;
const SLOW_MS = 5000;
const MAX_PROBLEMS = 100;
const MAX_SPANS = 200;
const MAX_MEDIA = 20;
/** The server takes 64 KB, and so does a request that outlives its page. */
const MAX_REPORT_BYTES = 60_000;
const STORE_KEY = 'problem-reports';
const MAX_STORED_SESSIONS = 5;
/** Younger than this, the tab they are of may still be open and send them. */
const ORPHANED_AFTER = 2 * FLUSH_INTERVAL;

/** The reports themselves: following these would never end. */
const OWN_ROUTE = '/api/telemetry';
/** One for every picture, and most are simply not there: no trace for each. */
const QUIET_ROUTES = new Set(['/image']);
/** Takes as long as the files are large. */
const SLOW_BY_NATURE = '/api/uploads';

export interface TraceRef {
  traceId: string;
  spanId: string;
}

export type SendResult =
  | 'sent'
  /** Try again later: no answer, or too many reports. */
  | 'later'
  /** The server does not want this one. */
  | 'refused'
  /** The server has no telemetry any more. */
  | 'off';

/** How reports get to the server; see telemetry-transport.ts. */
export interface TelemetryTransport {
  /** The server that is signed in to. */
  server(): Promise<string | undefined>;
  /** Whether it collects telemetry; undefined when it cannot be asked. */
  enabled(server: string): Promise<boolean | undefined>;
  send(
    server: string,
    report: TelemetryReport,
    keepalive: boolean,
  ): Promise<SendResult>;
}

export interface ApiCall extends TraceRef {
  method: string;
  route: string;
  startedAt: number;
  started: number;
  /** For the request's `traceparent` header; undefined: leave it out. */
  traceparent?: string;
}

interface ProblemInput {
  kind: Problem['kind'];
  level?: Problem['level'];
  message: string;
  error?: unknown;
  trace?: TraceRef;
  details?: Details;
}

interface StoredSession {
  appVersion: string;
  savedAt: number;
  problems: Problem[];
}

const randomHex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

const byteLength = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).length;

/** Cut first too: the text of an error can be of any length. */
const clean = (text: string, length: number) =>
  redact(text.slice(0, 2 * length)).slice(0, length);

const isAbort = (error: unknown) =>
  error instanceof Error && error.name === 'AbortError';

const describe = (error: unknown) =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error);

const tokenOf = (url: string) => url.split(/[?#]/)[0]!.split('/').at(-1) ?? '';

/**
 * Remembers what goes wrong in the app, and sends it to the server the user is
 * signed in to, if that server has a telemetry collector. Until that is known
 * problems wait here; when it has none they are dropped, and nothing is sent.
 */
export class Telemetry {
  private readonly sessionId = randomHex(16);
  private readonly appVersion = String(
    import.meta.env.PACKAGE_VERSION ?? 'unknown',
  );
  private transport?: TelemetryTransport;
  private enabled?: boolean;
  /** The server `enabled` is about. Only that one gets a `traceparent`. */
  private server?: string;
  private problems: Problem[] = [];
  private spans: Span[] = [];
  /** Problems of earlier page loads that were never sent. */
  private orphans: [string, StoredSession][] = [];
  /** By the token in the address of the audio. Never leaves this page. */
  private readonly media = new Map<string, TraceRef & { mediaId: string }>();
  private readonly traces = new WeakMap<Response, TraceRef>();
  private checking?: Promise<void>;
  private sending = false;
  private persistTimer?: ReturnType<typeof setTimeout>;

  get isEnabled() {
    return this.enabled === true;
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
  }

  /** Starts sending, if the server wants to have it. */
  async start(transport: TelemetryTransport, signal?: AbortSignal) {
    this.transport = transport;
    const timer = setInterval(() => void this.flush(), FLUSH_INTERVAL);
    signal?.addEventListener('abort', () => clearInterval(timer));
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.visibilityState === 'hidden') void this.flush(true);
      },
      { signal },
    );
    await this.adoptOrphans();
    await this.check();
  }

  /** Signed in or out: ask (again) whether the server wants reports. */
  async accountChanged() {
    this.enabled = undefined;
    await this.check();
  }

  /** Finds out whether the server collects telemetry, unless that is known. */
  async check() {
    this.checking ??= this.ask().finally(() => (this.checking = undefined));
    await this.checking;
  }

  private async ask() {
    const { transport } = this;
    if (!transport || this.enabled !== undefined) return;
    try {
      const server = await transport.server();
      if (!server) return;
      // what went wrong with one server is none of another's business
      if (this.server && this.server !== server) this.clear();
      const enabled = await transport.enabled(server);
      this.server = server;
      this.enabled = enabled;
      if (enabled === false) this.clear();
    } catch {
      // unknown still; the next flush asks again
    }
  }

  private clear() {
    this.problems = [];
    this.spans = [];
    this.orphans = [];
    this.media.clear();
    void this.persist();
  }

  problem({
    kind,
    level = 'error',
    message,
    error,
    trace,
    details,
  }: ProblemInput) {
    if (this.enabled === false) return;
    const stack = error instanceof Error ? error.stack : undefined;
    const problem: Problem = {
      kind,
      level,
      at: new Date().toISOString(),
      message: clean(message || 'Unknown error', 500),
      ...(stack && { stack: clean(stack, 4000) }),
      ...(trace && { traceId: trace.traceId, spanId: trace.spanId }),
      ...(details && { details }),
    };
    const last = this.problems.at(-1);
    if (
      last &&
      last.kind === problem.kind &&
      last.message === problem.message &&
      last.details?.mediaId === problem.details?.mediaId
    ) {
      last.count = (last.count ?? 1) + 1;
    } else {
      this.problems.push(problem);
      if (this.problems.length > MAX_PROBLEMS) this.problems.shift();
    }
    this.persistTimer ??= setTimeout(() => {
      this.persistTimer = undefined;
      void this.persist();
    }, PERSIST_DELAY);
  }

  /** Follows a request to the server. Undefined for one that is not followed. */
  startCall(
    server: string,
    method: string,
    route: string,
  ): ApiCall | undefined {
    if (route === OWN_ROUTE || this.enabled === false) return undefined;
    const call: ApiCall = {
      traceId: randomHex(16),
      spanId: randomHex(8),
      method: method.toUpperCase(),
      route,
      startedAt: Date.now(),
      started: performance.now(),
    };
    // Servers that did not say they know the header refuse the whole request.
    if (this.enabled && server === this.server && !QUIET_ROUTES.has(route)) {
      call.traceparent = `00-${call.traceId}-${call.spanId}-01`;
    }
    return call;
  }

  /** `response` is undefined when there was no answer. */
  endCall(call: ApiCall, response?: Response, error?: unknown) {
    if (isAbort(error)) return;
    const { method, route, traceparent, traceId, spanId } = call;
    const durationMs = Math.round(performance.now() - call.started);
    const status = response?.status ?? 0;
    const trace = traceparent ? { traceId, spanId } : undefined;
    if (trace) {
      if (response) this.traces.set(response, trace);
      this.spans.push({
        traceId,
        spanId,
        method: method as Span['method'],
        route,
        startedAt: new Date(call.startedAt).toISOString(),
        durationMs,
        status,
      });
      if (this.spans.length > MAX_SPANS) this.spans.shift();
      // It may be an older version by the time it is back: ask before the
      // header goes along again.
      if (!response) this.enabled = undefined;
    }
    const report = (
      level: Problem['level'],
      message: string,
      details?: Details,
    ) =>
      this.problem({
        kind: 'api',
        level,
        message: `${method} ${route} ${message}`,
        trace,
        details: { method, route, status, durationMs, ...details },
      });
    if (!response) {
      report('error', 'got no answer');
    } else if (
      status >= 500 ||
      (status >= 400 && this.isUnexpected(call, status))
    ) {
      void errorCode(response).then(code =>
        report(
          status >= 500 ? 'error' : 'warn',
          `failed: ${status}${code ? ` ${code}` : ''}`,
          code ? { code } : undefined,
        ),
      );
    } else if (durationMs > SLOW_MS && !route.startsWith(SLOW_BY_NATURE)) {
      report('warn', 'was slow');
    }
  }

  /** Not a token that ran out, nor a picture that is not there. */
  private isUnexpected({ route }: ApiCall, status: number) {
    return status !== 401 && !QUIET_ROUTES.has(route);
  }

  /** Audio cannot carry a trace: remember which request made its address. */
  mediaCreated(
    { url, mediaId }: { url: string; mediaId: string },
    response: Response,
  ) {
    const trace = this.traces.get(response);
    if (!trace) return;
    this.media.set(tokenOf(url), { ...trace, mediaId });
    if (this.media.size > MAX_MEDIA) {
      this.media.delete(this.media.keys().next().value!);
    }
  }

  playback(
    message: string,
    audio: HTMLAudioElement | null,
    {
      level,
      error,
      ...details
    }: { level?: Problem['level']; error?: unknown } & Details = {},
  ) {
    if (isAbort(error)) return;
    const media = audio?.currentSrc
      ? this.media.get(tokenOf(audio.currentSrc))
      : undefined;
    this.problem({
      kind: 'playback',
      level,
      message: error === undefined ? message : `${message}: ${describe(error)}`,
      error,
      trace: media,
      details: {
        ...(media && { mediaId: media.mediaId }),
        ...(audio && {
          networkState: audio.networkState,
          readyState: audio.readyState,
          position: Math.max(0, audio.currentTime || 0),
          ...(audio.error && { mediaError: audio.error.code }),
        }),
        ...details,
      },
    });
  }

  plugin(
    message: string,
    error: unknown,
    plugin: { id?: string; version?: string } = {},
  ) {
    this.problem({
      kind: 'plugin',
      message: `${message}: ${describe(error)}`,
      error,
      details: {
        ...(plugin.id && { pluginId: plugin.id }),
        ...(plugin.version && { pluginVersion: plugin.version }),
      },
    });
  }

  /** Sends what is waiting; `leaving` when the page may be gone any moment. */
  async flush(leaving = false) {
    if (this.sending || !this.transport || !navigator.onLine) return;
    this.sending = true;
    try {
      await this.check();
      while (this.enabled && this.server && this.orphans.length) {
        const [sessionId, stored] = this.orphans[0]!;
        const { report, problems } = this.report(stored.problems, [], {
          sessionId,
          appVersion: stored.appVersion,
        });
        if (!(await this.send(this.server, report, leaving))) return;
        stored.problems = stored.problems.filter(p => !problems.includes(p));
        if (!stored.problems.length) this.orphans.shift();
      }
      if (
        !this.enabled ||
        !this.server ||
        (!this.problems.length && !this.spans.length)
      ) {
        return;
      }
      const { report, problems, spans } = this.report(
        this.problems,
        this.spans,
        { sessionId: this.sessionId, appVersion: this.appVersion },
      );
      // taken out first: a repeat while it is being sent is a new problem
      this.problems = this.problems.filter(p => !problems.includes(p));
      this.spans = this.spans.filter(span => !spans.includes(span));
      if (!(await this.send(this.server, report, leaving)) && this.waits) {
        this.problems = [...problems, ...this.problems].slice(-MAX_PROBLEMS);
        this.spans = [...spans, ...this.spans].slice(-MAX_SPANS);
      }
    } finally {
      this.sending = false;
      void this.persist();
    }
  }

  private get waits() {
    return this.enabled !== false;
  }

  /** Whether it is dealt with: false to keep it. */
  private async send(
    server: string,
    report: TelemetryReport,
    leaving: boolean,
  ) {
    let result: SendResult;
    try {
      result = await this.transport!.send(server, report, leaving);
    } catch {
      result = 'later';
    }
    if (result === 'off') {
      this.enabled = false;
      this.clear();
    }
    return result === 'sent' || result === 'refused';
  }

  /** As much as fits: problems first, then the latest requests. */
  private report(
    problems: Problem[],
    spans: Span[],
    { sessionId, appVersion }: { sessionId: string; appVersion: string },
  ) {
    const report: TelemetryReport = {
      sessionId,
      appVersion,
      sentAt: new Date().toISOString(),
      problems: [],
      spans: [],
    };
    let bytes = byteLength(report);
    const fits = (item: Problem | Span) => {
      bytes += byteLength(item) + 1;
      return bytes <= MAX_REPORT_BYTES;
    };
    const taken: Problem[] = [];
    for (const problem of problems) {
      if (!fits(problem)) break;
      taken.push(problem);
    }
    const takenSpans: Span[] = [];
    for (const span of spans.toReversed()) {
      if (!fits(span)) break;
      takenSpans.unshift(span);
    }
    report.problems = taken;
    report.spans = takenSpans;
    return { report, problems: taken, spans: takenSpans };
  }

  /** Keeps the problems on this device, for when the page does not get to send them. */
  private async persist() {
    const { problems, orphans } = this;
    try {
      await update<Record<string, StoredSession>>(STORE_KEY, (stored = {}) => {
        const kept = Object.fromEntries(
          Object.entries(this.enabled === false ? {} : stored).filter(
            ([id]) => id !== this.sessionId && !this.adopted.has(id),
          ),
        );
        for (const [id, session] of orphans) kept[id] = session;
        if (problems.length && this.enabled !== false) {
          kept[this.sessionId] = {
            appVersion: this.appVersion,
            savedAt: Date.now(),
            problems,
          };
        }
        return Object.fromEntries(
          Object.entries(kept)
            .toSorted(([, a], [, b]) => b.savedAt - a.savedAt)
            .slice(0, MAX_STORED_SESSIONS),
        );
      });
    } catch {
      // no storage: then only this page can send them
    }
  }

  private readonly adopted = new Set<string>();

  private async adoptOrphans() {
    const found: [string, StoredSession][] = [];
    try {
      await update<Record<string, StoredSession>>(STORE_KEY, (stored = {}) => {
        for (const [id, session] of Object.entries(stored)) {
          if (session.savedAt < Date.now() - ORPHANED_AFTER) {
            found.push([id, session]);
          }
        }
        return stored;
      });
    } catch {
      return;
    }
    for (const [id] of found) this.adopted.add(id);
    this.orphans = found;
  }
}

const errorCode = async (response: Response): Promise<string | undefined> => {
  try {
    const body = (await response.clone().json()) as {
      error?: { code?: unknown };
    } | null;
    const code = body?.error?.code;
    return typeof code === 'string' ? code.slice(0, 60) : undefined;
  } catch {
    return undefined;
  }
};

export const telemetry = new Telemetry();
