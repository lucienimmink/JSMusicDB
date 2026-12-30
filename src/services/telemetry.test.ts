// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiCall } from './telemetry-core';

const core = vi.hoisted(() => ({
  problem: vi.fn(),
  endCall: vi.fn(),
  mediaCreated: vi.fn(),
  playback: vi.fn(),
  plugin: vi.fn(),
  check: vi.fn(async () => {}),
  startCall: vi.fn(),
  isEnabled: true,
}));
vi.mock('./telemetry-core', () => ({
  Telemetry: class {
    constructor() {
      return core;
    }
  },
}));

describe('telemetry before its code is there', () => {
  let telemetry: import('./telemetry').TelemetryFront;
  const controller = new AbortController();

  beforeEach(async () => {
    vi.clearAllMocks();
    // a new page: its code not loaded yet
    vi.resetModules();
    const { TelemetryFront } = await import('./telemetry');
    telemetry = new TelemetryFront();
  });
  afterEach(() => vi.useRealTimers());

  it('passes on what happened, in order, as it was then', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-21T10:00:00Z') });
    const call = telemetry.startCall('https://music', 'post', '/api/media')!;
    expect(call).toMatchObject({ method: 'POST', route: '/api/media' });
    expect(call.traceparent).toBeUndefined();
    const response = new Response('{}', { status: 201 });
    telemetry.endCall(call, response);
    const media = { url: 'https://music/api/media/t', mediaId: 'm' };
    telemetry.mediaCreated(media, response);
    const audio = {
      currentSrc: media.url,
      currentTime: 12,
      networkState: 2,
      readyState: 1,
      error: null,
    } as HTMLAudioElement;
    telemetry.playback('Audio stalled', audio, { level: 'warn' });
    audio.currentTime = 30;
    telemetry.plugin('Overlay failed', new Error('x'), { id: 'lyrics' });
    expect(telemetry.isEnabled).toBe(false);
    vi.setSystemTime(new Date('2026-12-21T10:00:05Z'));
    vi.useRealTimers();

    await telemetry.check();
    const at = '2026-12-21T10:00:00.000Z';
    expect(core.endCall).toHaveBeenCalledWith(
      call,
      response,
      undefined,
      expect.any(Number),
      response,
    );
    expect(core.mediaCreated).toHaveBeenCalledWith(media, response);
    expect(core.playback).toHaveBeenCalledWith(
      'Audio stalled',
      expect.objectContaining({ currentSrc: media.url, currentTime: 12 }),
      { level: 'warn' },
      at,
    );
    expect(core.plugin).toHaveBeenCalledWith(
      'Overlay failed',
      expect.any(Error),
      { id: 'lyrics' },
      at,
    );
    const order = (fn: { mock: { invocationCallOrder: number[] } }) =>
      fn.mock.invocationCallOrder[0]!;
    expect(order(core.endCall)).toBeLessThan(order(core.mediaCreated));
    expect(order(core.mediaCreated)).toBeLessThan(order(core.playback));
    expect(telemetry.isEnabled).toBe(true);
  });

  it('keeps the time a request took, and what went wrong with it', async () => {
    const call = telemetry.startCall('https://music', 'GET', '/login')!;
    const response = Response.json(
      { error: { code: 'NOPE' } },
      { status: 500 },
    );
    telemetry.endCall(call, response);
    // the app reads the answer before the code is there
    await response.json();
    await telemetry.check();
    const [, , , ended, body] = core.endCall.mock.calls[0] as [
      ApiCall,
      Response,
      unknown,
      number,
      Response,
    ];
    expect(ended).toBeGreaterThanOrEqual(call.started);
    expect(await body.json()).toEqual({ error: { code: 'NOPE' } });
  });

  it('loads its code as soon as something goes wrong', async () => {
    telemetry.problem({ kind: 'worker', message: 'broken' });
    await vi.waitFor(() =>
      expect(core.problem).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'worker', message: 'broken' }),
      ),
    );
  });

  it('catches what nothing else does', async () => {
    telemetry.listen(controller.signal);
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
    await telemetry.check();
    controller.abort();
    expect(core.problem.mock.calls.map(([{ message }]) => message)).toEqual([
      'TypeError: x is not a function',
      'Unhandled rejection: Error: nobody listened',
    ]);
  });

  it('tells what the content security policy stops, once and without paths', async () => {
    const listening = new AbortController();
    telemetry.listen(listening.signal);
    const violation = (blockedURI: string, more = {}) =>
      window.dispatchEvent(
        Object.assign(new Event('securitypolicyviolation'), {
          blockedURI,
          effectiveDirective: 'img-src',
          disposition: 'report',
          sourceFile: '',
          lineNumber: 0,
          ...more,
        }),
      );
    violation('http://art.example/secret/1.jpg?key=secret');
    violation('http://art.example/secret/2.jpg?key=secret');
    violation('inline', {
      effectiveDirective: 'script-src-attr',
      disposition: 'enforce',
      sourceFile: 'https://app.example/app/index.js?key=secret',
      lineNumber: 12,
    });
    violation('data');
    violation('data:text/plain,secret');
    violation('eval', { sourceFile: 'chrome-extension://abc/x.js' });
    violation('eval', { sourceFile: 'moz-extension' });
    await telemetry.check();
    listening.abort();
    expect(
      core.problem.mock.calls.map(([{ level, message }]) => [level, message]),
    ).toEqual([
      [
        'warn',
        'Content security policy would block http://art.example for img-src',
      ],
      [
        'warn',
        'Content security policy blocked inline for script-src-attr (https://app.example/app/index.js:12)',
      ],
      ['warn', 'Content security policy would block data for img-src'],
      ['warn', 'Content security policy would block data: for img-src'],
    ]);
  });
});
