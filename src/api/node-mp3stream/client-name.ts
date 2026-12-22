/**
 * This device's name, sent with calls to a playback target, so the JSMusicDB
 * app that plays says who plays on it. Undefined in a tab: it is never sent.
 */
let clientName: string | undefined;

export const setClientName = (name: string | undefined) => {
  clientName = name?.trim() || undefined;
};

/** The header that names this device, when it has a name. */
export const clientNameHeaders = (): Record<string, string> | undefined =>
  clientName ? { 'X-Client-Name': encodeURIComponent(clientName) } : undefined;
