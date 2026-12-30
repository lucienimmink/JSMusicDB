// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sessionContext } from '../../services/contexts';
import { SessionService } from '../../services/session-service';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  setMany: async () => {},
  delMany: async () => {},
}));
vi.stubGlobal('matchMedia', undefined);

class LoginRoot extends HTMLElement {}
customElements.define('mp3stream-login-test-root', LoginRoot);

const publicKey = async () => {
  const { publicKey: key } = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      hash: 'SHA-512',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ['encrypt', 'decrypt'],
  );
  return crypto.subtle.exportKey('jwk', key);
};

const signIn = async (refusal: () => Response) => {
  const key = await publicKey();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const { pathname } = new URL(
        input instanceof Request ? input.url : String(input),
      );
      if (pathname === '/version') return Response.json({ version: '8.12.0' });
      if (pathname === '/public-key') return Response.json(key);
      return refusal();
    }),
  );
  await import('./login');
  const root = new LoginRoot();
  new ContextProvider(root, {
    context: sessionContext,
    initialValue: new SessionService(),
  });
  document.body.append(root);
  const login = document.createElement('mp3stream-login') as HTMLElement & {
    updateComplete: Promise<unknown>;
    check(form: FormData): Promise<unknown>;
  };
  root.attachShadow({ mode: 'open' }).append(login);
  await login.updateComplete;
  const form = new FormData();
  form.set('name', 'anna');
  form.set('password', 'wrong');
  form.set('server', 'https://music.example');
  return login.check(form);
};

describe('a refused sign-in', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  it.each([
    ['840', 'Too many failed sign-ins. Try again in 14 minutes.'],
    ['20', 'Too many failed sign-ins. Try again in 1 minute.'],
    [undefined, 'Too many failed sign-ins. Try again later.'],
  ])('says how long to wait, for %s seconds', async (wait, message) => {
    const refused = signIn(() =>
      Response.json(
        { error: { code: 'TOO_MANY_SIGN_INS', message: 'No' } },
        { status: 429, headers: wait ? { 'Retry-After': wait } : {} },
      ),
    );
    await expect(refused).rejects.toThrow(message);
  });

  it('asks to check the password otherwise', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const refused = signIn(() =>
      Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 }),
    );
    await expect(refused).rejects.toThrow('check your username and password');
  });
});
