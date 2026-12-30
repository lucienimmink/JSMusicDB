import { fetchWithTimeout } from '../../utils/fetch';
import { getJwt } from './auth';
import { refreshAccessToken } from './token-refresh';

type Options = Omit<
  NonNullable<Parameters<typeof fetchWithTimeout>[1]>,
  'headers'
> & {
  headers?: Record<string, string>;
};

/** Whether the token says that its time is over; not when it cannot be read. */
const isExpired = (jwt: string) => {
  try {
    const payload = jwt.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(payload)) as { exp?: unknown };
    return typeof exp === 'number' && exp * 1000 <= Date.now();
  } catch {
    return false;
  }
};

/**
 * Fetches a file in the server's data folder, signed in. The other calls go
 * through the API client; this one needs the response as it comes in, and the
 * service worker may answer it from its cache.
 */
export const fetchData = async (
  server: string,
  file: string,
  options: Options = {},
): Promise<Response> => {
  const send = (jwt: string | undefined) =>
    fetchWithTimeout(`${server}/data/${file}`, {
      ...options,
      headers: {
        ...options.headers,
        ...(jwt && { Authorization: `Bearer ${jwt}` }),
      },
    });
  const jwt = await getJwt();
  const response = await send(jwt);
  if (!jwt) return response;
  if (response.status === 401) {
    const refreshed = await refreshAccessToken(server, jwt);
    return refreshed && refreshed !== jwt ? send(refreshed) : response;
  }
  // The cache answers whatever the token is, but the service worker cannot
  // look for a newer version with one that is over: it can once this one is
  // refreshed, and says so when there is one. Not waited for: the app may be
  // offline.
  if (response.ok && isExpired(jwt)) {
    void refreshAccessToken(server, jwt)
      .then(async refreshed => {
        if (!refreshed || refreshed === jwt) return;
        await (await send(refreshed)).body?.cancel();
      })
      .catch(() => undefined);
  }
  return response;
};
