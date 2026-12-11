import { del, get, set } from 'idb-keyval';
import { getSettingByName, setSetting } from './settings';

const SKIPPED = 'listenbrainz-skipped';
const USERNAME = 'listenbrainz-username';

/** True once a token is saved or the ListenBrainz step of the set-up skipped. */
export const isListenBrainzSetUp = async () =>
  !!(await getSettingByName('listenbrainzToken')) ||
  (await get(SKIPPED)) === true;

export const isListenBrainzSkipped = async () => (await get(SKIPPED)) === true;

export const skipListenBrainz = () => set(SKIPPED, true);

/** The user name of the linked account, as saved when it was linked. */
export const getLinkedListenBrainzUser = () => get<string>(USERNAME);

export const setLinkedListenBrainzUser = (userName: string) =>
  set(USERNAME, userName);

export const linkListenBrainz = async (token: string, userName: string) => {
  await del(SKIPPED);
  await set(USERNAME, userName);
  await setSetting('listenbrainzToken', token);
};

/**
 * Forgets the skip and the linked user, so the set-up asks for a token again.
 * The token itself is cleared through the settings service, so that the
 * player and playlists hear about it.
 */
export const resetListenBrainzSetUp = async () => {
  await del(SKIPPED);
  await del(USERNAME);
};
