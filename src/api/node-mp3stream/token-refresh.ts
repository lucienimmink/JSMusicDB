import createClient from 'openapi-typesafe-fetch';
import type { paths } from './generated/schema.js';
import {
  getJwt,
  getRefreshToken,
  resetServer,
  setAuthenticationTokens,
} from './auth';
import { normalizeApiError } from './errors';

const refreshesInFlight = new Map<string, Promise<string | undefined>>();
const sessionExpiredListeners = new Set<() => void>();

export const onSessionExpired = (listener: () => void) => {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
};

const expireSession = async () => {
  await resetServer();
  for (const listener of sessionExpiredListeners) {
    try {
      listener();
    } catch (error) {
      console.error(error);
    }
  }
};

const withRefreshLock = async <T>(
  baseUrl: string,
  task: () => Promise<T>,
): Promise<T> => {
  const locks = globalThis.navigator?.locks;
  if (!locks) return task();
  return locks.request(`node-mp3stream-refresh:${baseUrl}`, task);
};

const performRefresh = async (
  baseUrl: string,
  rejectedJwt?: string,
): Promise<string | undefined> => {
  const currentJwt = await getJwt();
  if (rejectedJwt && currentJwt && currentJwt !== rejectedJwt) {
    return currentJwt;
  }

  const refreshToken = await getRefreshToken();
  if (!refreshToken) {
    if (currentJwt) await expireSession();
    return undefined;
  }

  const client = createClient<paths>({ baseUrl });
  const { data, error, response } = await client.POST('/refresh-token', {
    body: { refreshToken },
  });
  if (response.status === 400 || response.status === 401) {
    await expireSession();
    return undefined;
  }
  if (!response.ok) {
    throw await normalizeApiError(
      response,
      'Unable to refresh access token',
      error,
    );
  }
  if (!data?.jwt || !data.refreshToken) {
    throw await normalizeApiError(response, 'Malformed token refresh response');
  }
  await setAuthenticationTokens(data);
  return data.jwt;
};

export const refreshAccessToken = async (
  baseUrl: string,
  rejectedJwt?: string,
): Promise<string | undefined> => {
  const existingRefresh = refreshesInFlight.get(baseUrl);
  if (existingRefresh) return existingRefresh;

  const promise = withRefreshLock(baseUrl, () =>
    performRefresh(baseUrl, rejectedJwt),
  );

  refreshesInFlight.set(baseUrl, promise);
  try {
    return await promise;
  } finally {
    if (refreshesInFlight.get(baseUrl) === promise) {
      refreshesInFlight.delete(baseUrl);
    }
  }
};
