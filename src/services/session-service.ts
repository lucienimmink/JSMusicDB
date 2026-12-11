import { TypedEventTarget } from './typed-event-target';

/** The accounts of the sign-in flow, in the order it asks for them. */
export type Account = 'mp3stream' | 'lastfm' | 'listenbrainz';

export interface SessionEvents {
  /** An account was signed in to, skipped, unlinked or signed out of. */
  'account-change': { account: Account };
}

export class SessionService extends TypedEventTarget<SessionEvents> {
  changed(account: Account) {
    this.emit('account-change', { account });
  }
}

export const sessionService = new SessionService();
