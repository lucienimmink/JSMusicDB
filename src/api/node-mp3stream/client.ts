import createClient, { type Middleware } from 'openapi-typesafe-fetch';
import type { paths } from './generated/schema.js';
import { getJwt } from './auth';
import { refreshAccessToken } from './token-refresh';
import { telemetry, type ApiCall } from '../../services/telemetry';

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

  const retryableRequests = new WeakMap<Request, Request>();

  const authMiddleware: Middleware = {
    async onRequest({ request }) {
      const jwt = await tokenProvider();
      if (jwt) {
        request.headers.set('Authorization', `Bearer ${jwt}`);
        retryableRequests.set(request, request.clone());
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

      const unreadRequest = retryableRequests.get(request);
      retryableRequests.delete(request);
      if (!unreadRequest) return;
      const retryRequest = new Request(unreadRequest, {
        headers: new Headers(unreadRequest.headers),
      });
      retryRequest.headers.set('Authorization', `Bearer ${refreshedJwt}`);
      return fetch(retryRequest);
    },
  };

  const calls = new WeakMap<Request, ApiCall>();
  const telemetryMiddleware: Middleware = {
    onRequest({ request, schemaPath }) {
      const call = telemetry.startCall(baseUrl, request.method, schemaPath);
      if (!call) return;
      calls.set(request, call);
      if (call.traceparent)
        request.headers.set('traceparent', call.traceparent);
      return request;
    },
    onResponse({ request, response }) {
      const call = calls.get(request);
      if (call) telemetry.endCall(call, response);
    },
    onError({ request, error }) {
      const call = calls.get(request);
      if (call) telemetry.endCall(call, undefined, error);
    },
  };

  // The first one sees a response last: after a refreshed token's second try.
  client.use(telemetryMiddleware, authMiddleware);
  return client;
};
