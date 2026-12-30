import {
  authenticate as apiAuthenticate,
  createMediaResource,
  findCachedImage,
  getPublicKey as apiGetPublicKey,
  getServerVersion,
  proxyImage,
  startLibraryScan,
  startMusicBrainzLookup,
  getLookupServices,
  setLookupServices,
  getJwt,
  getServer,
  getRefreshToken,
  setJwt,
  setServer,
  setAuthenticationTokens,
  resetServer,
  onSessionExpired,
} from '../api/node-mp3stream';
import type { LookupService } from '../api/node-mp3stream';
import { NodeMp3StreamApiError } from '../api/node-mp3stream/errors';
import { sessionService } from '../services/session-service';

export const MINIMALSTREAMVERSION = '7.0.0';

onSessionExpired(() => sessionService.changed('mp3stream'));

export const canLogin = async (server: string) => {
  const serverVersion = await _versionCheck(server);
  return isAtLeast(serverVersion.version, MINIMALSTREAMVERSION);
};

export const getPublicKey = async (server: string) => {
  return apiGetPublicKey(server);
};

export const getVersion = async (server: string) => {
  const serverVersion = await _versionCheck(server);
  return serverVersion?.version;
};

export const getRSSFeed = async (
  server: string,
  jwt: string,
  remote: string,
) => {
  void jwt;
  const response = await proxyImage(server, remote);
  if (!response.ok) {
    throw new Error(`Unable to fetch RSS feed: HTTP ${response.status}`);
  }
  return response.text();
};

export const useCorsProxy = async (
  server: string,
  jwt: string,
  remote: string,
  signal?: AbortSignal,
) => {
  void jwt;
  return proxyImage(server, remote, signal);
};

/** The server takes no more sign-ins for now: too many failed. */
export class TooManySignInsError extends Error {
  /** `retryAfter` in seconds; undefined when the server did not say. */
  constructor(readonly retryAfter?: number) {
    super('Too many failed sign-ins');
    this.name = 'TooManySignInsError';
  }
}

export const authenticate = async (server: string, payload: ArrayBuffer) => {
  try {
    return await apiAuthenticate(server, _arrayBufferToBase64(payload));
  } catch (e) {
    if (e instanceof NodeMp3StreamApiError && e.status === 429) {
      throw new TooManySignInsError(e.retryAfter);
    }
    console.error(e);
    return false;
  }
};

export const getRescan = async (server: string, jwt: string) => {
  void jwt;
  await startLibraryScan(server);
};

/** Starts a lookup of missing MusicBrainz IDs on the server. */
export const lookUpMusicBrainzIds = async (server: string) => {
  await startMusicBrainzLookup(server);
};

/** The web services the server's lookup asks; null when it cannot say. */
export const lookupServices = async (server: string) =>
  getLookupServices(server);

/** Turns a web service of the server's lookup on or off. */
export const turnLookupService = async (
  server: string,
  id: LookupService['id'],
  enabled: boolean,
) => setLookupServices(server, { [id]: enabled });

/** The server's live updates; their code loads once they are asked for. */
export const setupStream = async (
  server: string,
  jwt: string,
  clientId?: string,
) => {
  void jwt;
  const { NodeMp3StreamEventSource } =
    await import('../api/node-mp3stream/events');
  return new NodeMp3StreamEventSource(server, clientId);
};

export const resolveMediaResourceUrl = (mediaUrl: string, server: string) => {
  const serverUrl = new URL(server);
  const resolvedUrl = new URL(mediaUrl, `${serverUrl.origin}/`);
  if (
    serverUrl.protocol === 'https:' &&
    resolvedUrl.protocol === 'http:' &&
    resolvedUrl.host === serverUrl.host
  ) {
    resolvedUrl.protocol = 'https:';
  }
  return resolvedUrl.href;
};

export {
  getJwt,
  getServer,
  getRefreshToken,
  setJwt,
  setServer,
  setAuthenticationTokens,
  resetServer,
};
export { createMediaResource, findCachedImage };

const _versionCheck = async (server: string) => {
  return getServerVersion(server);
};
const _arrayBufferToBase64 = (buffer: ArrayBuffer) =>
  btoa(
    new Uint8Array(buffer).reduce(
      (data, byte) => data + String.fromCharCode(byte),
      '',
    ),
  );

/** Whether version `v1` is `v2` or later. */
export const isAtLeast = (v1: string, v2: string) => {
  const v1s = v1.split('.');
  const v2s = v2.split('.');
  if (Number(v1s[0]) > Number(v2s[0])) return true;
  if (Number(v1s[0]) === Number(v2s[0]) && Number(v1s[1]) > Number(v2s[1]))
    return true;
  if (
    Number(v1s[0]) === Number(v2s[0]) &&
    Number(v1s[1]) === Number(v2s[1]) &&
    Number(v1s[2]) >= Number(v2s[2])
  )
    return true;
  return false;
};
