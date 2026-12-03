import { TypedEventTarget } from './typed-event-target';

export interface SessionEvents {
  /** The node-mp3stream session ended (manual reset or expired tokens). */
  'server-reset': Record<string, never>;
  /** The Last.fm link was removed. */
  'lastfm-reset': Record<string, never>;
}

export class SessionService extends TypedEventTarget<SessionEvents> {
  serverReset() {
    this.emit('server-reset', {});
  }
  lastFmReset() {
    this.emit('lastfm-reset', {});
  }
}

export const sessionService = new SessionService();
