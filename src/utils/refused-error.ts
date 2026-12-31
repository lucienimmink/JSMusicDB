/**
 * A service that will never take what was sent, such as a play without an
 * artist: sending it again does not help, unlike after any other error.
 */
export class RefusedError extends Error {
  override name = 'RefusedError';
}
