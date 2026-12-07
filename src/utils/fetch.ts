export const fetchWithTimeout = (
  resource: string,
  {
    timeout = 1500,
    signal,
    ...options
  }: RequestInit & { timeout?: number } = {},
): Promise<Response> => {
  const timeoutSignal = AbortSignal.timeout(timeout);
  return fetch(resource, {
    ...options,
    signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal,
  });
};

export const sleep = (milliseconds: number | undefined) =>
  new Promise(resolve => setTimeout(resolve, milliseconds));
