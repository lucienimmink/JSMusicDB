import { runsAsApp } from '../utils/device';
import { getSettings } from '../utils/settings';
import type { ReceiverService } from './receiver-service';

/**
 * This device as a place to play on: loaded in the installed app only, and
 * only when it plays with other devices, either way (Preferences › Playback).
 */
export const loadReceiver = async (): Promise<ReceiverService | undefined> => {
  if (!runsAsApp()) return undefined;
  const { playOn, playHere } = await getSettings();
  if (!playOn && !playHere) return undefined;
  return (await import('./receiver-service')).receiverService;
};
