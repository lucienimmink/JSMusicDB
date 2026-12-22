import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createNodeMp3StreamClient } from './client';
import {
  createMediaResource,
  proxyImage,
  startLibraryScan,
  startMusicBrainzLookup,
} from './index';
import { onSessionExpired } from './token-refresh';
import { telemetry } from '../../services/telemetry';
import { telemetryTransport } from './telemetry-transport';

const authState = vi.hoisted(() => ({
  jwt: 'expired-access-token' as string | undefined,
  refreshToken: 'refresh-token-1' as string | undefined,
  setAuthenticationTokens: vi.fn(
    async (tokens: { jwt: string; refreshToken: string }) => {
      authState.jwt = tokens.jwt;
      authState.refreshToken = tokens.refreshToken;
    },
  ),
  resetServer: vi.fn(async () => {
    authState.jwt = undefined;
    authState.refreshToken = undefined;
  }),
}));

vi.mock('./auth', () => ({
  getJwt: async () => authState.jwt,
  getRefreshToken: async () => authState.refreshToken,
  setAuthenticationTokens: authState.setAuthenticationTokens,
  resetServer: authState.resetServer,
}));

describe('node-mp3stream token refresh', () => {
  beforeEach(() => {
    authState.jwt = 'expired-access-token';
    authState.refreshToken = 'refresh-token-1';
    authState.setAuthenticationTokens.mockClear();
    authState.resetServer.mockClear();
  });

  it('retries a POST with its original body after refreshing the token', async () => {
    const requests: Request[] = [];
    const bodies: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        requests.push(request);
        const path = new URL(request.url).pathname;
        if (path === '/refresh-token') {
          return Response.json({
            jwt: 'access-token-2',
            refreshToken: 'refresh-token-2',
          });
        }
        bodies.push(await request.json());
        if (request.headers.get('Authorization') !== 'Bearer access-token-2') {
          return Response.json({ code: 'UNAUTHORIZED' }, { status: 401 });
        }
        return Response.json({ url: '/media/abc' }, { status: 201 });
      }),
    );

    const result = await createMediaResource(
      'https://music.example',
      'artist/album/track.mp3',
    );

    expect(result).toEqual({ url: '/media/abc' });
    expect(requests.map(request => new URL(request.url).pathname)).toEqual([
      '/api/media',
      '/refresh-token',
      '/api/media',
    ]);
    expect(bodies).toEqual([
      { path: 'artist/album/track.mp3', purpose: 'browser' },
      { path: 'artist/album/track.mp3', purpose: 'browser' },
    ]);
  });

  it('expires the session when the refresh token is rejected', async () => {
    const expired = vi.fn();
    const unsubscribe = onSessionExpired(expired);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        if (new URL(request.url).pathname === '/refresh-token') {
          return Response.json({ code: 'INVALID_TOKEN' }, { status: 401 });
        }
        return Response.json({ code: 'UNAUTHORIZED' }, { status: 401 });
      }),
    );

    try {
      await expect(
        createMediaResource('https://music.example', 'track.mp3'),
      ).rejects.toMatchObject({
        name: 'NodeMp3StreamApiError',
        status: 401,
        code: 'UNAUTHORIZED',
      });
      expect(authState.resetServer).toHaveBeenCalledOnce();
      expect(expired).toHaveBeenCalledOnce();
      expect(authState.setAuthenticationTokens).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it('rotates tokens and retries a 401 with the new Bearer token', async () => {
    const requests: Request[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        requests.push(request);
        if (new URL(request.url).pathname.endsWith('/login')) {
          if (
            request.headers.get('Authorization') === 'Bearer access-token-2'
          ) {
            return Response.json({ success: true });
          }
          return new Response(null, { status: 401 });
        }
        return Response.json({
          jwt: 'access-token-2',
          refreshToken: 'refresh-token-2',
        });
      }),
    );

    const client = createNodeMp3StreamClient({
      baseUrl: 'https://music.example',
    });
    const result = await client.GET('/login');

    expect(result.data).toEqual({ success: true });
    expect(requests.map(request => new URL(request.url).pathname)).toEqual([
      '/login',
      '/refresh-token',
      '/login',
    ]);
    expect(
      requests.some(request => request.url.includes('refresh-token-1')),
    ).toBe(false);
    expect(requests[1].headers.get('Authorization')).toBeNull();
    expect(await requests[1].clone().json()).toEqual({
      refreshToken: 'refresh-token-1',
    });
    expect(requests[2].headers.get('Authorization')).toBe(
      'Bearer access-token-2',
    );
    expect(authState.setAuthenticationTokens).toHaveBeenCalledWith({
      jwt: 'access-token-2',
      refreshToken: 'refresh-token-2',
    });
  });

  it('preserves XML proxy responses without attempting JSON parsing', async () => {
    const xml = '<?xml version="1.0"?><rss><channel/></rss>';
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(xml, {
            headers: { 'Content-Type': 'application/rss+xml' },
          }),
      ),
    );

    const response = await proxyImage(
      'https://music.example',
      'https://feed.example/rss',
    );

    expect(await response.text()).toBe(xml);
  });

  it('accepts a text response from the scan endpoint without rereading it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Scan started', { status: 202 })),
    );

    await expect(
      startLibraryScan('https://music.example'),
    ).resolves.toBeUndefined();
  });

  it('starts a MusicBrainz lookup with POST /lookup', async () => {
    const requests: Request[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push(new Request(input, init));
        return new Response(null, { status: 202 });
      }),
    );

    await expect(
      startMusicBrainzLookup('https://music.example'),
    ).resolves.toBeUndefined();
    expect(requests.at(-1)!.method).toBe('POST');
    expect(new URL(requests.at(-1)!.url).pathname).toBe('/lookup');
  });
});

describe('node-mp3stream telemetry', () => {
  const server = 'https://music.example';
  const stub = (status: number, body: unknown) => {
    const requests: Request[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push(new Request(input, init));
        return Response.json(body, { status });
      }),
    );
    return requests;
  };

  beforeEach(() => {
    authState.jwt = 'access-token';
  });

  it('has one trace for a request and its second try', async () => {
    const call = {
      traceId: 'a'.repeat(32),
      spanId: 'b'.repeat(16),
      method: 'POST',
      route: '/rescan',
      startedAt: Date.now(),
      started: performance.now(),
      traceparent: `00-${'a'.repeat(32)}-${'b'.repeat(16)}-01`,
    };
    const start = vi.spyOn(telemetry, 'startCall').mockReturnValueOnce(call);
    const end = vi.spyOn(telemetry, 'endCall').mockReturnValue();
    authState.jwt = 'expired-access-token';
    authState.refreshToken = 'refresh-token-1';
    const headers: (string | null)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        if (request.url.endsWith('/refresh-token')) {
          return Response.json({ jwt: 'new', refreshToken: 'newer' });
        }
        headers.push(request.headers.get('traceparent'));
        const fresh = request.headers.get('Authorization') === 'Bearer new';
        return new Response(null, { status: fresh ? 202 : 401 });
      }),
    );
    await startLibraryScan(server);
    expect(headers).toEqual([call.traceparent, call.traceparent]);
    expect(end).toHaveBeenCalledTimes(1);
    expect(end.mock.calls[0]![1]!.status).toBe(202);
    start.mockRestore();
    end.mockRestore();
  });

  it('takes a server without the endpoint as one without telemetry', async () => {
    const requests = stub(404, {});
    expect(await telemetryTransport.enabled(server)).toBe(false);
    expect(requests[0]!.headers.has('traceparent')).toBe(false);
    stub(503, {});
    expect(await telemetryTransport.enabled(server)).toBeUndefined();
    stub(200, { enabled: true });
    expect(await telemetryTransport.enabled(server)).toBe(true);
  });

  it('has the code of the error the server answered', async () => {
    stub(404, { error: { code: 'MEDIA_NOT_FOUND', message: 'Not found' } });
    await expect(createMediaResource(server, 'a.mp3')).rejects.toMatchObject({
      status: 404,
      code: 'MEDIA_NOT_FOUND',
    });
  });
});
