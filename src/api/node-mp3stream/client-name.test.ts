import { afterEach, describe, expect, it, vi } from 'vitest';
import { clientNameHeaders, setClientName } from './client-name';

vi.mock('./auth', () => ({ getJwt: async () => 'jwt' }));

afterEach(() => {
  setClientName(undefined);
  vi.unstubAllGlobals();
});

describe('the client name', () => {
  it('is a header only with a name', () => {
    expect(clientNameHeaders()).toBeUndefined();
    setClientName('  ');
    expect(clientNameHeaders()).toBeUndefined();
    setClientName('Desktop – study');
    expect(clientNameHeaders()).toEqual({
      'X-Client-Name': 'Desktop%20%E2%80%93%20study',
    });
    setClientName('Desktop', 'k1F3s9aQ');
    expect(clientNameHeaders()).toEqual({
      'X-Client-Name': 'Desktop',
      'X-Client-Id': 'k1F3s9aQ',
    });
  });

  it('goes with the calls to a device', async () => {
    const requests: Request[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push(new Request(input, init));
        return new Response(null, { status: 204 });
      }),
    );
    const { sendPlaybackCommand, seekPlaybackTarget } =
      await import('./playback');
    setClientName('Android phone', 'p7');
    await sendPlaybackCommand('https://music.example', 'jsmusicdb:k1', 'play');
    await seekPlaybackTarget('https://music.example', 'jsmusicdb:k1', 1000);
    setClientName(undefined);
    await sendPlaybackCommand('https://music.example', 'cast:tv', 'pause');
    expect(
      requests.map(request => request.headers.get('X-Client-Name')),
    ).toEqual(['Android%20phone', 'Android%20phone', null]);
    expect(requests.map(request => request.headers.get('X-Client-Id'))).toEqual(
      ['p7', 'p7', null],
    );
  });
});
