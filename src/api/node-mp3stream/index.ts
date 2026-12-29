import { createNodeMp3StreamClient } from './client';
import type { components } from './generated/schema.js';
import { normalizeApiError, NodeMp3StreamNetworkError } from './errors';
import { telemetry } from '../../services/telemetry';

export type RsaPublicKey = components['schemas']['RsaPublicKey'];
export type CreateMediaRequest = components['schemas']['CreateMediaRequest'];
export type CreateMediaResponse = components['schemas']['CreateMediaResponse'];
export type PluginManifest = components['schemas']['PluginManifest'];
export type PluginContributions = components['schemas']['PluginContributions'];
export type PluginSetting = components['schemas']['PluginSetting'];
export type ServerPlugin = components['schemas']['Plugin'];
export type PluginList = components['schemas']['PluginList'];
export type UploadCapabilities = components['schemas']['UploadCapabilities'];
export type UploadFileRequest = components['schemas']['UploadFileRequest'];
export type UploadMetadata = components['schemas']['UploadMetadata'];
export type UploadFieldSource = components['schemas']['UploadFieldSource'];
export type Upload = components['schemas']['Upload'];
export type UploadFileStatus = components['schemas']['UploadFileStatus'];
export type UploadCommit = components['schemas']['UploadCommit'];
export type UploadCommitFile = components['schemas']['UploadCommitFile'];
export type UploadProgressEvent =
  components['schemas']['UploadProgressEventData'];
export type LookupService = components['schemas']['LookupService'];
export type LookupServiceChoices =
  components['schemas']['LookupServiceChoices'];
export type NamingScheme = components['schemas']['NamingScheme'];
export type NamingSchemeSettings =
  components['schemas']['NamingSchemeSettings'];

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

/** Asks the scanner to look up missing MusicBrainz IDs (`POST /lookup`). */
export const startMusicBrainzLookup = async (server: string) => {
  const { error, response } = await clientFor(server).POST('/lookup', {
    parseAs: 'text',
  });
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to start the MusicBrainz lookup',
      error,
    );
};

/** The web services the lookup asks; null for a server before 8.6.0. */
export const getLookupServices = async (
  server: string,
): Promise<LookupService[] | null> => {
  const { data, error, response } = await clientFor(server).GET(
    '/api/lookup/services',
  );
  if (response.status === 404) return null;
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to read the lookup services',
      error,
    );
  if (!data)
    throw await normalizeApiError(response, 'Malformed lookup services');
  return data.services;
};

/** Turns the web services named on or off. */
export const setLookupServices = async (
  server: string,
  choices: LookupServiceChoices,
): Promise<LookupService[]> => {
  const { data, error, response } = await clientFor(server).PUT(
    '/api/lookup/services',
    { body: choices },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to save the lookup services',
      error,
    );
  if (!data)
    throw await normalizeApiError(response, 'Malformed lookup services');
  return data.services;
};

export const findCachedImage = async (
  server: string,
  mbid?: string,
  signal?: AbortSignal,
) => {
  const { data, error, response } = await clientFor(server).GET('/image', {
    params: { query: mbid ? { mbid } : {} },
    signal,
  });
  if (!response.ok)
    throw await normalizeApiError(response, 'No cached artwork found', error);
  return data;
};

export const proxyImage = async (
  server: string,
  remote: string,
  signal?: AbortSignal,
) => {
  const { response } = await clientFor(server).GET('/proxy', {
    params: { query: { remote } },
    parseAs: 'stream',
    signal,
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
  telemetry.mediaCreated(data, response);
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

/* ----- uploads ----- */

/** What this account may upload; null when the server has no uploads. */
export const getUploads = async (
  server: string,
): Promise<UploadCapabilities | null> => {
  const { data, error, response } = await clientFor(server).GET('/api/uploads');
  if (response.status === 404) return null;
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to read uploads', error);
  if (!data) throw await normalizeApiError(response, 'Malformed uploads');
  return data;
};

/** Starts an upload: the server says which files it has already. */
export const createUpload = async (
  server: string,
  files: UploadFileRequest[],
  { sendAll = false } = {},
): Promise<Upload> => {
  const { data, error, response } = await clientFor(server).POST(
    '/api/uploads',
    { body: { files, sendAll } },
  );
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to start upload', error);
  if (!data) throw await normalizeApiError(response, 'Malformed upload');
  return data;
};

/** Sends a part of a file, from `start`; `size` is the whole file's. */
export const uploadFileBytes = async (
  server: string,
  uploadId: string,
  fileId: string,
  part: Blob,
  start: number,
  size: number,
): Promise<UploadFileStatus> => {
  const { data, error, response } = await clientFor(server).PUT(
    '/api/uploads/{uploadId}/files/{fileId}',
    {
      params: {
        path: { uploadId, fileId },
        header: {
          'Content-Range': `bytes ${start}-${start + part.size - 1}/${size}`,
        },
      },
      headers: { 'Content-Type': 'application/octet-stream' },
      // a Blob body is sent as it is
      body: part as never,
    },
  );
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to send file', error);
  if (!data) throw await normalizeApiError(response, 'Malformed file status');
  return data;
};

/** How many bytes of a file the server has, to resume from there. */
export const getUploadOffset = async (
  server: string,
  uploadId: string,
  fileId: string,
): Promise<number> => {
  const { error, response } = await clientFor(server).HEAD(
    '/api/uploads/{uploadId}/files/{fileId}',
    { params: { path: { uploadId, fileId } }, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to resume file', error);
  return Number(response.headers.get('Upload-Offset')) || 0;
};

/** Saves an upload in the collection; with `dryRun`, shows what would happen. */
export const commitUpload = async (
  server: string,
  uploadId: string,
  dryRun: boolean,
  overwrite = false,
): Promise<UploadCommit> => {
  const { data, error, response } = await clientFor(server).POST(
    '/api/uploads/{uploadId}/commit',
    { params: { path: { uploadId } }, body: { dryRun, overwrite } },
  );
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to save upload', error);
  if (!data) throw await normalizeApiError(response, 'Malformed commit');
  return data;
};

export const cancelUpload = async (server: string, uploadId: string) => {
  const { error, response } = await clientFor(server).DELETE(
    '/api/uploads/{uploadId}',
    { params: { path: { uploadId } }, parseAs: 'text' },
  );
  if (!response.ok && response.status !== 404)
    throw await normalizeApiError(response, 'Unable to cancel upload', error);
};

export const getNamingScheme = async (
  server: string,
): Promise<NamingSchemeSettings | null> => {
  const { data, error, response } = await clientFor(server).GET(
    '/api/uploads/naming-scheme',
  );
  if (response.status === 404) return null;
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to read naming', error);
  if (!data) throw await normalizeApiError(response, 'Malformed naming');
  return data;
};

export const setNamingScheme = async (
  server: string,
  scheme: NamingScheme,
): Promise<NamingSchemeSettings> => {
  const { data, error, response } = await clientFor(server).PUT(
    '/api/uploads/naming-scheme',
    { body: scheme },
  );
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to save naming', error);
  if (!data) throw await normalizeApiError(response, 'Malformed naming');
  return data;
};

/** The error code the server gave, such as `UPLOAD_PATH_EXISTS`. */
export const apiErrorCode = (error: unknown): string | undefined => {
  const details = (error as { details?: unknown })?.details as
    { error?: { code?: unknown } } | undefined;
  return typeof details?.error?.code === 'string'
    ? details.error.code
    : undefined;
};

/** The problems the server listed with a rejected upload or naming scheme. */
export const uploadProblems = pluginProblems;
