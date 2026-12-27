import type { components } from '../api/node-mp3stream/generated/schema.js';

type ErrorCode = components['schemas']['PlaybackErrorCode'];

/** A command this device could not carry out, with the code the server passes on. */
export class ReceiverError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ReceiverError';
  }
}
