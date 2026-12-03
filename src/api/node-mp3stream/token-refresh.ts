import createClient from 'openapi-fetch';
import type { paths } from './generated/schema.js';
import { getJwt, getRefreshToken, setAuthenticationTokens } from './auth';
import { normalizeApiError } from './errors';

const refreshesInFlight = new Map<string, Promise<string | undefined>>();

export const refreshAccessToken = async (
  baseUrl: string,
  rejectedJwt?: string,
): Promise<string | undefined> => {
  const currentJwt = await getJwt();
  if (rejectedJwt && currentJwt && currentJwt !== rejectedJwt) {
    return currentJwt;
  }

  const existingRefresh = refreshesInFlight.get(baseUrl);
  if (existingRefresh) return existingRefresh;

  const promise = (async () => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) return undefined;
    const client = createClient<paths>({ baseUrl });
    const { data, error, response } = await client.POST('/refresh-token', {
      body: { refreshToken },
    });
    if (!response.ok) {
      throw await normalizeApiError(
        response,
        'Unable to refresh access token',
        error,
      );
    }
    if (!data?.jwt || !data.refreshToken) {
      throw await normalizeApiError(
        response,
        'Malformed token refresh response',
      );
    }
    await setAuthenticationTokens(data);
    return data.jwt;
  })();

  refreshesInFlight.set(baseUrl, promise);
  try {
    return await promise;
  } finally {
    if (refreshesInFlight.get(baseUrl) === promise) {
      refreshesInFlight.delete(baseUrl);
    }
  }
};
