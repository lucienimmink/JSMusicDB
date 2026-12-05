export class NodeMp3StreamApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'NodeMp3StreamApiError';
    this.status = status;
    this.code = code;
    this.details = details;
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
  // openapi-typesafe-fetch consumes the response body to populate `data`/`error`, so
  // prefer the already-parsed body and never clone a used response.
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

  const code =
    typeof details === 'object' &&
    details !== null &&
    'code' in details &&
    typeof details.code === 'string'
      ? details.code
      : undefined;
  return new NodeMp3StreamApiError(fallback, response.status, code, details);
};
