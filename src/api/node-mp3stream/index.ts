import { createNodeMp3StreamClient } from './client';
import type { components } from './generated/schema.js';
import { normalizeApiError, NodeMp3StreamNetworkError } from './errors';

export type RsaPublicKey = components['schemas']['RsaPublicKey'];
export type CreateMediaRequest = components['schemas']['CreateMediaRequest'];
export type CreateMediaResponse = components['schemas']['CreateMediaResponse'];
export type PluginManifest = components['schemas']['PluginManifest'];
export type PluginContributions = components['schemas']['PluginContributions'];
export type PluginSetting = components['schemas']['PluginSetting'];
export type ServerPlugin = components['schemas']['Plugin'];
export type PluginList = components['schemas']['PluginList'];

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

/**
 * Every plugin installed on the server, and whether this account may manage
 * them. Null when the server has no plugin support (an answer of 404).
 */
export const listPlugins = async (
  server: string,
): Promise<PluginList | null> => {
  const { data, error, response } = await clientFor(server).GET('/api/plugins');
  if (response.status === 404) return null;
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to list plugins', error);
  if (!data)
    throw await normalizeApiError(response, 'Malformed plugin list response');
  return data;
};

/** The problems the server found in a rejected plugin zip. */
export const pluginProblems = (error: unknown): string[] => {
  const details = (error as { details?: unknown })?.details as
    { error?: { details?: { problems?: unknown } } } | undefined;
  const problems = details?.error?.details?.problems;
  return Array.isArray(problems)
    ? problems.filter(
        (problem): problem is string => typeof problem === 'string',
      )
    : [];
};

/** Installs a plugin zip, or updates the plugin with its id. */
export const installPlugin = async (
  server: string,
  zip: Blob,
): Promise<ServerPlugin> => {
  const form = new FormData();
  form.append('file', zip);
  const { data, error, response } = await clientFor(server).POST(
    '/api/plugins',
    // a FormData body is sent as it is, with its own Content-Type
    { body: form as never },
  );
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to install plugin', error);
  if (!data)
    throw await normalizeApiError(response, 'Malformed plugin response');
  return data;
};

/** Turns a plugin on or off for everyone on the server. */
export const setPluginEnabled = async (
  server: string,
  pluginId: string,
  enabled: boolean,
): Promise<ServerPlugin> => {
  const { data, error, response } = await clientFor(server).PUT(
    '/api/plugins/{pluginId}/enabled',
    { params: { path: { pluginId } }, body: { enabled } },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      `Unable to ${enabled ? 'enable' : 'disable'} plugin`,
      error,
    );
  if (!data)
    throw await normalizeApiError(response, 'Malformed plugin response');
  return data;
};

/** Removes a plugin and its files from the server. */
export const removePlugin = async (server: string, pluginId: string) => {
  const { error, response } = await clientFor(server).DELETE(
    '/api/plugins/{pluginId}',
    { params: { path: { pluginId } }, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to remove plugin', error);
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
