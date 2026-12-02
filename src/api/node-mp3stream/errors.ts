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
): Promise<NodeMp3StreamApiError> => {
  let details: unknown;
  try {
    details = await response.clone().json();
  } catch {
    details = await response.clone().text();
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
