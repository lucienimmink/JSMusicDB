import { delMany, get, set, setMany } from 'idb-keyval';
import type { components } from './generated/schema.js';

const JWT = 'jwt';
const REFRESH_TOKEN = 'refresh-token';
const SERVER = 'server';
type AuthenticationTokens = components['schemas']['AuthenticationTokens'];

export const getJwt = async (): Promise<string | undefined> => {
  const jwt = await get<string>(JWT);
  return typeof jwt === 'string' && jwt.length > 0 ? jwt : undefined;
};

export const setJwt = async (jwt: string) => set(JWT, jwt);

export const getRefreshToken = async (): Promise<string | undefined> => {
  const token = await get<string>(REFRESH_TOKEN);
  return typeof token === 'string' && token.length > 0 ? token : undefined;
};

export const setAuthenticationTokens = async ({
  jwt,
  refreshToken,
}: AuthenticationTokens) => {
  // Write both tokens in one transaction so a rotated refresh token is never
  // stored without its matching JWT (or vice versa).
  await setMany([
    [JWT, jwt],
    [REFRESH_TOKEN, refreshToken],
  ]);
};

export const getServer = async (): Promise<string | undefined> => {
  const server = await get<string>(SERVER);
  return typeof server === 'string' && server.length > 0 ? server : undefined;
};

export const setServer = async (server: string) => set(SERVER, server);

export const resetServer = async () => delMany([JWT, REFRESH_TOKEN]);
