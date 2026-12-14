import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  installPlugin,
  listPlugins,
  pluginProblems,
  removePlugin,
  setPluginEnabled,
} from './index';

vi.mock('./auth', () => ({
  getJwt: async () => 'access-token',
  getRefreshToken: async () => 'refresh-token',
  setAuthenticationTokens: vi.fn(),
  resetServer: vi.fn(),
}));

const SERVER = 'https://music.example';

const respond = (status: number, body?: unknown) => {
  const requests: Request[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request: Request) => {
      requests.push(request);
      return new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  return requests;
};

afterEach(() => vi.unstubAllGlobals());

describe('plugin endpoints', () => {
  it('lists the plugins with the Bearer token', async () => {
    const list = { canManage: false, plugins: [] };
    const requests = respond(200, list);

    await expect(listPlugins(SERVER)).resolves.toEqual(list);
    expect(requests[0].url).toBe(`${SERVER}/api/plugins`);
    expect(requests[0].headers.get('Authorization')).toBe(
      'Bearer access-token',
    );
  });

  it('answers null for a server without plugin support', async () => {
    respond(404);
    await expect(listPlugins(SERVER)).resolves.toBeNull();
  });

  it('uploads the zip as multipart form data', async () => {
    const requests = respond(201, { manifest: { id: 'lyrics' } });
    const zip = new Blob(['PK'], { type: 'application/zip' });

    await installPlugin(SERVER, zip);

    const [request] = requests;
    expect(request.method).toBe('POST');
    expect(request.headers.get('Content-Type')).toMatch(
      /^multipart\/form-data; boundary=/,
    );
    const form = await request.formData();
    expect(form.get('file')).toBeInstanceOf(Blob);
  });

  it('collects every problem of a rejected zip', async () => {
    const problems = ['plugin.json: id is invalid', 'a.exe: not allowed'];
    respond(400, {
      error: {
        code: 'PLUGIN_INVALID',
        message: 'The plugin was not installed',
        details: { problems },
      },
    });

    const error = await installPlugin(SERVER, new Blob(['PK'])).catch(
      e => e as unknown,
    );
    expect(pluginProblems(error)).toEqual(problems);
  });

  it('enables and removes a plugin by id', async () => {
    const requests = respond(200, { manifest: { id: 'lyrics' } });
    await setPluginEnabled(SERVER, 'lyrics', true);
    expect(requests[0].method).toBe('PUT');
    expect(requests[0].url).toBe(`${SERVER}/api/plugins/lyrics/enabled`);
    expect(await requests[0].json()).toEqual({ enabled: true });

    const removals = respond(204);
    await removePlugin(SERVER, 'lyrics');
    expect(removals[0].method).toBe('DELETE');
    expect(removals[0].url).toBe(`${SERVER}/api/plugins/lyrics`);
  });
});
