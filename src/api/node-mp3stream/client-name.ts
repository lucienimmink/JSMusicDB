/**
 * This device's name and client id, sent with calls to a playback target, so
 * the JSMusicDB app that plays says who plays on it and leaves this device
 * out of its own list. Undefined in a tab: they are never sent.
 */
let clientName: string | undefined;
let clientId: string | undefined;

export const setClientName = (
  name: string | undefined,
  id?: string | undefined,
) => {
  clientName = name?.trim() || undefined;
  clientId = id || undefined;
};

/** The headers that name this device, when it has a name or an id. */
export const clientNameHeaders = (): Record<string, string> | undefined => {
  if (!clientName && !clientId) return undefined;
  return {
    ...(clientName && { 'X-Client-Name': encodeURIComponent(clientName) }),
    ...(clientId && { 'X-Client-Id': clientId }),
  };
};
