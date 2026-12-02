import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createNodeMp3StreamClient } from './client';
import { proxyImage, startLibraryScan } from './index';

const authState = vi.hoisted(() => ({
  jwt: 'expired-access-token',
  refreshToken: 'refresh-token-1',
  setAuthenticationTokens: vi.fn(
    async (tokens: { jwt: string; refreshToken: string }) => {
      authState.jwt = tokens.jwt;
      authState.refreshToken = tokens.refreshToken;
    },
  ),
}));

vi.mock('./auth', () => ({
  getJwt: async () => authState.jwt,
  getRefreshToken: async () => authState.refreshToken,
  setAuthenticationTokens: authState.setAuthenticationTokens,
}));

describe('node-mp3stream token refresh', () => {
  beforeEach(() => {
    authState.jwt = 'expired-access-token';
    authState.refreshToken = 'refresh-token-1';
    authState.setAuthenticationTokens.mockClear();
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
});
