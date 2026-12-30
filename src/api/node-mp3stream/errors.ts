export class NodeMp3StreamApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;
  /** How many seconds to wait before trying again, when the server says so. */
  readonly retryAfter?: number;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
    retryAfter?: number,
  ) {
    super(message);
    this.name = 'NodeMp3StreamApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter;
  }
}

export class NodeMp3StreamNetworkError extends NodeMp3StreamApiError {
  constructor(cause?: unknown) {
    super('Unable to reach node-mp3stream', 0, 'NETWORK_ERROR', cause);
    this.name = 'NodeMp3StreamNetworkError';
  }
}

export const normalizeApiError = async (
  response: Response,
  fallback: string,
  parsedBody?: unknown,
): Promise<NodeMp3StreamApiError> => {
  let details: unknown = parsedBody;
  if (details === undefined && !response.bodyUsed) {
    try {
      const text = await response.clone().text();
      try {
        details = JSON.parse(text);
      } catch {
        details = text;
      }
    } catch {
      details = undefined;
    }
  }

  // The server answers `{ error: { code, message } }`.
  const body = details as
    { code?: unknown; error?: { code?: unknown } } | null | undefined;
  const code = body?.error?.code ?? body?.code;
  return new NodeMp3StreamApiError(
    fallback,
    response.status,
    typeof code === 'string' ? code : undefined,
    details,
    Number(response.headers.get('Retry-After')) || undefined,
  );
};
