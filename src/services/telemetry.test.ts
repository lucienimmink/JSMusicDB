// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FLUSH_INTERVAL,
  Telemetry,
  type SendResult,
  type TelemetryReport,
} from './telemetry';

const storage = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  update: vi.fn(async (key: string, change: (old: unknown) => unknown) => {
    storage.set(key, structuredClone(change(storage.get(key))));
  }),
}));

const SERVER = 'https://music.example';
const TRACEPARENT = /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/;

describe('telemetry', () => {
  const controllers: AbortController[] = [];

  /** The app against a server that does, or does not, want reports. */
  const setUp = async (answer: boolean | 'unreachable' = true) => {
    const enabled = answer === 'unreachable' ? undefined : answer;
    const telemetry = new Telemetry();
    const reports: TelemetryReport[] = [];
    const transport = {
      server: vi.fn(async (): Promise<string | undefined> => SERVER),
      enabled: vi.fn(async (): Promise<boolean | undefined> => enabled),
      send: vi.fn(
        async (_: string, report: TelemetryReport): Promise<SendResult> => {
          reports.push(structuredClone(report));
          return 'sent';
        },
      ),
    };
    const controller = new AbortController();
    controllers.push(controller);
    telemetry.listen(controller.signal);
    await telemetry.start(transport, controller.signal);
    return { telemetry, transport, reports };
  };

  beforeEach(() => storage.clear());
  afterEach(() => {
    for (const controller of controllers.splice(0)) controller.abort();
    vi.useRealTimers();
  });

  it('sends a problem, and only once', async () => {
    const { telemetry, transport, reports } = await setUp();
    telemetry.problem({ kind: 'worker', message: 'broken' });
    await telemetry.flush();
    await telemetry.flush();
    expect(transport.send).toHaveBeenCalledTimes(1);
    expect(reports[0]!.problems).toMatchObject([
      { kind: 'worker', level: 'error', message: 'broken' },
    ]);
    expect(reports[0]!.sessionId).toMatch(/^[0-9a-f]{32}$/);
  });

  it('sends nothing when the server has no telemetry', async () => {
    const { telemetry, transport } = await setUp(false);
    telemetry.problem({ kind: 'worker', message: 'broken' });
    expect(telemetry.startCall(SERVER, 'GET', '/login')).toBeUndefined();
    await telemetry.flush();
    expect(transport.send).not.toHaveBeenCalled();
    expect(storage.get('problem-reports') ?? {}).toEqual({});
  });

  it('keeps problems until it knows, without adding a traceparent', async () => {
    const { telemetry, transport, reports } = await setUp('unreachable');
    const call = telemetry.startCall(SERVER, 'GET', '/login');
    expect(call?.traceparent).toBeUndefined();
    telemetry.problem({ kind: 'worker', message: 'early' });
    await telemetry.flush();
    expect(transport.send).not.toHaveBeenCalled();
    transport.enabled.mockResolvedValue(true);
    await telemetry.flush();
    expect(reports[0]!.problems[0]!.message).toBe('early');
  });

  it('adds a traceparent for the server that asked for it only', async () => {
    const { telemetry } = await setUp();
    const own = telemetry.startCall(SERVER, 'GET', '/login');
    expect(own?.traceparent).toMatch(TRACEPARENT);
    const other = telemetry.startCall('https://other', 'GET', '/version');
    expect(other?.traceparent).toBeUndefined();
    const picture = telemetry.startCall(SERVER, 'GET', '/image');
    expect(picture?.traceparent).toBeUndefined();
    expect(
      telemetry.startCall(SERVER, 'POST', '/api/telemetry'),
    ).toBeUndefined();
  });

  it('reports a failed request with its trace and the error code', async () => {
    const { telemetry, reports } = await setUp();
    const call = telemetry.startCall(SERVER, 'POST', '/api/media')!;
    telemetry.endCall(
      call,
      Response.json({ error: { code: 'MEDIA_NOT_FOUND' } }, { status: 404 }),
    );
    await new Promise(resolve => setTimeout(resolve));
    await telemetry.flush();
    const { problems, spans } = reports[0]!;
    expect(problems[0]).toMatchObject({
      kind: 'api',
      level: 'warn',
      message: 'POST /api/media failed: 404 MEDIA_NOT_FOUND',
      traceId: call.traceId,
      spanId: call.spanId,
      details: { status: 404, code: 'MEDIA_NOT_FOUND' },
    });
    expect(spans).toMatchObject([
      { traceId: call.traceId, route: '/api/media', status: 404 },
    ]);
  });

  it('does not report a missing picture, an old token or a cancelled call', async () => {
    const { telemetry, reports } = await setUp();
    const end = (route: string, response?: Response, error?: unknown) =>
      telemetry.endCall(
        telemetry.startCall(SERVER, 'GET', route)!,
        response,
        error,
      );
    end('/image', new Response(null, { status: 404 }));
    end('/login', new Response(null, { status: 401 }));
    end('/login', undefined, new DOMException('stop', 'AbortError'));
    await new Promise(resolve => setTimeout(resolve));
    await telemetry.flush();
    expect(reports[0]!.problems).toEqual([]);
    expect(reports[0]!.spans).toHaveLength(1);
  });

  it('asks again before it adds a traceparent after no answer', async () => {
    const { telemetry, transport } = await setUp();
    telemetry.endCall(
      telemetry.startCall(SERVER, 'GET', '/login')!,
      undefined,
      new TypeError('Failed to fetch'),
    );
    expect(
      telemetry.startCall(SERVER, 'GET', '/login')?.traceparent,
    ).toBeUndefined();
    await telemetry.flush();
    expect(transport.enabled).toHaveBeenCalledTimes(2);
    expect(transport.send).toHaveBeenCalledTimes(1);
  });

  it('links playback to the request that made its address', async () => {
    const { telemetry, reports } = await setUp();
    const call = telemetry.startCall(SERVER, 'POST', '/api/media')!;
    const response = new Response('{}', { status: 201 });
    telemetry.endCall(call, response);
    telemetry.mediaCreated(
      { url: 'http://nas/api/media/secret-token', mediaId: 'abcd' },
      response,
    );
    telemetry.playback('Audio stalled', {
      currentSrc: `${SERVER}/api/media/secret-token`,
      currentTime: 12,
      networkState: 2,
      readyState: 1,
      error: null,
    } as HTMLAudioElement);
    await telemetry.flush();
    expect(reports[0]!.problems[0]).toMatchObject({
      traceId: call.traceId,
      details: { mediaId: 'abcd', position: 12 },
    });
    expect(JSON.stringify(reports)).not.toContain('secret-token');
  });

  it('counts repeats, and stays within the size of a report', async () => {
    const { telemetry, reports } = await setUp();
    for (let i = 0; i < 5; i++) {
      telemetry.problem({ kind: 'error', message: 'same' });
    }
    const error = new Error('large');
    error.stack = 'x'.repeat(10_000);
    for (let i = 0; i < 150; i++) {
      telemetry.problem({ kind: 'error', message: `${i}`, error });
    }
    await telemetry.flush();
    expect(JSON.stringify(reports[0]).length).toBeLessThan(64 * 1024);
    let sent = reports[0]!.problems.length;
    expect(sent).toBeGreaterThan(5);
    while (reports.at(-1)!.problems.length && reports.length < 20) {
      const before = reports.length;
      await telemetry.flush();
      if (reports.length === before) break;
      sent += reports.at(-1)!.problems.length;
    }
    // the oldest made room, 'same' among them
    expect(sent).toBe(100);

    telemetry.problem({ kind: 'error', message: 'same' });
    telemetry.problem({ kind: 'error', message: 'same' });
    await telemetry.flush();
    expect(reports.at(-1)!.problems).toMatchObject([{ count: 2 }]);
  });

  it('keeps what the server could not take now, not what it refused', async () => {
    const { telemetry, transport, reports } = await setUp();
    transport.send.mockResolvedValueOnce('later');
    telemetry.problem({ kind: 'worker', message: 'one' });
    await telemetry.flush();
    await telemetry.flush();
    expect(reports[0]!.problems[0]!.message).toBe('one');

    transport.send.mockResolvedValueOnce('refused');
    telemetry.problem({ kind: 'worker', message: 'two' });
    await telemetry.flush();
    await telemetry.flush();
    expect(transport.send).toHaveBeenCalledTimes(3);

    transport.send.mockResolvedValueOnce('off');
    telemetry.problem({ kind: 'worker', message: 'three' });
    await telemetry.flush();
    expect(telemetry.isEnabled).toBe(false);
  });

  it('forgets the problems with one server when signing in to another', async () => {
    const { telemetry, transport } = await setUp();
    telemetry.problem({ kind: 'worker', message: 'of the first' });
    transport.server.mockResolvedValue('https://other');
    await telemetry.accountChanged();
    await telemetry.flush();
    expect(transport.send).not.toHaveBeenCalled();
  });

  it('sends the problems of a page that did not get to it, as that page', async () => {
    const first = await setUp('unreachable');
    first.telemetry.problem({ kind: 'worker', message: 'before the crash' });
    await first.telemetry.flush();
    const [[id]] = Object.entries(
      storage.get('problem-reports') as Record<string, { savedAt: number }>,
    ) as [[string, { savedAt: number }]];
    (storage.get('problem-reports') as Record<string, { savedAt: number }>)[
      id
    ]!.savedAt -= 3 * FLUSH_INTERVAL;

    const { telemetry, reports } = await setUp();
    await telemetry.flush();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      sessionId: id,
      problems: [{ message: 'before the crash' }],
    });
    expect(storage.get('problem-reports')).toEqual({});
  });

  it('catches what nothing else does', async () => {
    const { telemetry, reports } = await setUp();
    const error = new TypeError('x is not a function');
    window.dispatchEvent(new ErrorEvent('error', { error }));
    window.dispatchEvent(
      new ErrorEvent('error', { message: 'ResizeObserver loop limit' }),
    );
    const rejected = (reason: unknown) =>
      window.dispatchEvent(
        Object.assign(new Event('unhandledrejection'), { reason }),
      );
    rejected(new DOMException('stop', 'AbortError'));
    rejected(new Error('nobody listened'));
    await telemetry.flush();
    expect(reports[0]!.problems.map(({ message }) => message)).toEqual([
      'TypeError: x is not a function',
      'Unhandled rejection: Error: nobody listened',
    ]);
  });
});
