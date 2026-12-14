import type { ScrobbleService } from '../plugins/api.js';
import { isLastFmLinked } from './lastfm';
import { getSettingByName } from './settings';

/** Which scrobbling accounts are linked on this device, never their keys. */
export const linkedAccounts = async (): Promise<
  Record<ScrobbleService, boolean>
> => {
  const [lastfm, token] = await Promise.all([
    isLastFmLinked(),
    getSettingByName('listenbrainzToken'),
  ]);
  return { lastfm, listenbrainz: !!token };
};
