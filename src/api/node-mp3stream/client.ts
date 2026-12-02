import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './generated/schema.js';
import { getJwt } from './auth';
import { refreshAccessToken } from './token-refresh';

export type NodeMp3StreamClient = ReturnType<typeof createClient<paths>>;

export interface NodeMp3StreamClientOptions {
  baseUrl: string;
  tokenProvider?: () => Promise<string | undefined>;
}

export const createNodeMp3StreamClient = ({
  baseUrl,
  tokenProvider = getJwt,
}: NodeMp3StreamClientOptions) => {
  const client = createClient<paths>({
    baseUrl,
  });

  const authMiddleware: Middleware = {
    async onRequest({ request }) {
      const jwt = await tokenProvider();
      if (jwt) {
        request.headers.set('Authorization', `Bearer ${jwt}`);
      }
      return request;
    },
    async onResponse({ request, response }) {
      if (response.status !== 401) return;

      const authorization = request.headers.get('Authorization');
      if (!authorization?.startsWith('Bearer ')) return;
      const rejectedJwt = authorization.slice('Bearer '.length);
      const refreshedJwt = await refreshAccessToken(baseUrl, rejectedJwt);
      if (!refreshedJwt || refreshedJwt === rejectedJwt) return;

      const retryRequest = new Request(request, {
        headers: new Headers(request.headers),
      });
      retryRequest.headers.set('Authorization', `Bearer ${refreshedJwt}`);
      return fetch(retryRequest);
    },
  };

  client.use(authMiddleware);
  return client;
};
