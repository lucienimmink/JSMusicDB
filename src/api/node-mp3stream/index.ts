import { createNodeMp3StreamClient } from './client';
import type { components } from './generated/schema.js';
import { normalizeApiError, NodeMp3StreamNetworkError } from './errors';

export type RsaPublicKey = components['schemas']['RsaPublicKey'];
export type CreateMediaRequest = components['schemas']['CreateMediaRequest'];
export type CreateMediaResponse = components['schemas']['CreateMediaResponse'];

const clientFor = (server: string) =>
  createNodeMp3StreamClient({ baseUrl: server });

export const getServerVersion = async (server: string) => {
  try {
    const { data, error, response } = await clientFor(server).GET('/version');
    if (!response.ok) {
      throw await normalizeApiError(
        response,
        'Unable to get server version',
        error,
      );
    }
    if (!data)
      throw await normalizeApiError(response, 'Malformed version response');
    return data;
  } catch (error) {
    if (error instanceof Error && error.name === 'NodeMp3StreamApiError')
      throw error;
    throw new NodeMp3StreamNetworkError(error);
  }
};

export const getPublicKey = async (server: string): Promise<RsaPublicKey> => {
  const { data, error, response } = await clientFor(server).GET('/public-key');
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to get public key', error);
  if (!data)
    throw await normalizeApiError(response, 'Malformed public key response');
  return data;
};

export const authenticate = async (
  server: string,
  encryptedPayload: string,
) => {
  const { data, error, response } = await clientFor(server).POST(
    '/authenticate',
    {
      body: { encryptedPayload },
    },
  );
  if (!response.ok)
    throw await normalizeApiError(response, 'Authentication failed', error);
  if (!data)
    throw await normalizeApiError(
      response,
      'Malformed authentication response',
    );
  return data;
};

export const checkLogin = async (server: string) => {
  const { data, error, response } = await clientFor(server).GET('/login');
  if (!response.ok)
    throw await normalizeApiError(response, 'Login validation failed', error);
  return data;
};

export const startLibraryScan = async (server: string) => {
  const { error, response } = await clientFor(server).POST('/rescan', {
    parseAs: 'text',
  });
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to start library scan',
      error,
    );
};

export const findCachedImage = async (server: string, mbid?: string) => {
  const { data, error, response } = await clientFor(server).GET('/image', {
    params: { query: mbid ? { mbid } : {} },
  });
  if (!response.ok)
    throw await normalizeApiError(response, 'No cached artwork found', error);
  return data;
};

export const proxyImage = async (server: string, remote: string) => {
  const { response } = await clientFor(server).GET('/proxy', {
    params: { query: { remote } },
    parseAs: 'stream',
  });
  return response;
};

export const createMediaResource = async (
  server: string,
  path: string,
  purpose: 'browser' | 'renderer' = 'browser',
  targetId?: string,
): Promise<CreateMediaResponse> => {
  const body: CreateMediaRequest = {
    path,
    purpose,
    ...(targetId ? { targetId } : {}),
  };
  const { data, error, response } = await clientFor(server).POST('/api/media', {
    body,
  });
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to create media resource',
      error,
    );
  if (!data)
    throw await normalizeApiError(
      response,
      'Malformed media resource response',
    );
  if (data.url.includes(`?${'jwt'}=`) || data.url.includes(`&${'jwt'}=`)) {
    throw new Error('node-mp3stream returned a JWT in the media URL');
  }
  return data;
};

export {
  getServer,
  getJwt,
  getRefreshToken,
  setJwt,
  setServer,
  setAuthenticationTokens,
  resetServer,
} from './auth';
export { createNodeMp3StreamClient } from './client';
export { onSessionExpired, refreshAccessToken } from './token-refresh';
export {
  NodeMp3StreamApiError,
  NodeMp3StreamNetworkError,
  normalizeApiError,
} from './errors';
