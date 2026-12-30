import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchData } from './collection';

const server = 'https://music.example';
const tokens = vi.hoisted(() => ({
  jwt: undefined as string | undefined,
  refreshToken: undefined as string | undefined,
}));
vi.mock('./auth', () => ({
  getJwt: async () => tokens.jwt,
  getRefreshToken: async () => tokens.refreshToken,
  setAuthenticationTokens: async (next: typeof tokens) =>
    void Object.assign(tokens, next),
  resetServer: async () =>
    void Object.assign(tokens, { jwt: undefined, refreshToken: undefined }),
}));

const token = (secondsLeft: number) =>
  `x.${btoa(JSON.stringify({ exp: Date.now() / 1000 + secondsLeft }))}.x`;

/** The tokens the file was asked for with. */
let asked: (string | null)[];
let refreshes: number;
/** Answers for the file; `accepts` says which tokens it takes. */
const serve = (accepts: (authorization: string | null) => boolean) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      if (request.url.endsWith('/refresh-token')) {
        refreshes++;
        return tokens.refreshToken === 'good'
          ? Response.json({ jwt: 'new', refreshToken: 'next' })
          : new Response(null, { status: 401 });
      }
      const authorization = request.headers.get('Authorization');
      asked.push(authorization);
      return new Response('{}', { status: accepts(authorization) ? 200 : 401 });
    }),
  );
};

describe('fetchData', () => {
  beforeEach(() => {
    asked = [];
    refreshes = 0;
    Object.assign(tokens, { jwt: token(3600), refreshToken: 'good' });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks signed in, once', async () => {
    serve(() => true);
    const { jwt } = tokens;
    expect((await fetchData(server, 'a.json')).status).toBe(200);
    expect(asked).toEqual([`Bearer ${jwt}`]);
    expect(refreshes).toBe(0);
  });

  it('asks without a token when there is none', async () => {
    serve(() => true);
    tokens.jwt = undefined;
    await fetchData(server, 'a.json');
    expect(asked).toEqual([null]);
  });

  it('asks again with a new token when the server refuses this one', async () => {
    serve(authorization => authorization === 'Bearer new');
    const response = await fetchData(server, 'a.json');
    expect(response.status).toBe(200);
    expect(asked.at(-1)).toBe('Bearer new');
    expect(asked).toHaveLength(2);
  });

  it('gives the refusal when the session is over', async () => {
    serve(() => false);
    tokens.refreshToken = 'over';
    expect((await fetchData(server, 'a.json')).status).toBe(401);
    expect(asked).toHaveLength(1);
    expect(tokens.jwt).toBeUndefined();
  });

  it('has the service worker look again once an expired token is refreshed', async () => {
    serve(() => true);
    tokens.jwt = token(-60);
    expect((await fetchData(server, 'a.json')).status).toBe(200);
    await vi.waitFor(() => expect(asked).toHaveLength(2));
    expect(asked[1]).toBe('Bearer new');
    expect(refreshes).toBe(1);
  });
});
