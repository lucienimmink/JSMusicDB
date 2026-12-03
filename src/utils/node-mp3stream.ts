import {
  authenticate as apiAuthenticate,
  createMediaResource,
  findCachedImage,
  getPublicKey as apiGetPublicKey,
  getServerVersion,
  proxyImage,
  startLibraryScan,
  getJwt,
  getServer,
  getRefreshToken,
  setJwt,
  setServer,
  setAuthenticationTokens,
  resetServer,
  onSessionExpired,
} from '../api/node-mp3stream';
import { NodeMp3StreamEventSource } from '../api/node-mp3stream/events';
import { global as EventBus } from './EventBus';

export const MINIMALSTREAMVERSION = '6.0.0';

export const IS_RELOADING = 'is-reloading';
export const DONE_RELOADING = 'done-reloading';
export const RESET_SERVER = 'reset-server';
export const HAS_SSE = 'has-sse';

// The refresh token was rejected: tokens are already cleared, so send the
// user back to the login screen just like a manual reset does.
onSessionExpired(() => EventBus.emit(RESET_SERVER, globalThis));

export const canLogin = async (server: string) => {
  const serverVersion = await _versionCheck(server);
  return _semver(serverVersion.version, MINIMALSTREAMVERSION);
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
) => {
  void jwt;
  return proxyImage(server, remote);
};

export const authenticate = async (server: string, payload: ArrayBuffer) => {
  try {
    return await apiAuthenticate(server, _arrayBufferToBase64(payload));
  } catch (e) {
    console.error(e);
    return false;
  }
};

export const getRescan = async (server: string, jwt: string) => {
  void jwt;
  await startLibraryScan(server);
};

export const setupStream = async (server: string, jwt: string) => {
  void jwt;
  return new NodeMp3StreamEventSource(server);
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

const _semver = (v1: string, v2: string) => {
  const v1s = v1.split('.');
  const v2s = v2.split('.');
  if (Number(v1s[0]) > Number(v2s[0])) return true; // major
  if (Number(v1s[0]) === Number(v2s[0]) && Number(v1s[1]) > Number(v2s[1]))
    return true; // minor
  if (
    Number(v1s[0]) === Number(v2s[0]) &&
    Number(v1s[1]) === Number(v2s[1]) &&
    Number(v1s[2]) >= Number(v2s[2])
  )
    return true; // minor
  return false;
};
