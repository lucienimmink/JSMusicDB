import { createContext } from '@lit/context';
import type { FollowService } from './follow-service';
import type { LibraryService } from './library-service';
import type { NavigationService } from './navigation-service';
import type { PlayerService } from './player-service';
import type { PluginService } from './plugin-service';
import type { ReceiverService } from './receiver-service';
import type { SessionService } from './session-service';
import type { SettingsService } from './settings-service';
import type { TargetsService } from './targets-service';
import type { UpdateService } from './update-service';

export const playerContext = createContext<PlayerService>(
  Symbol('player-service'),
);
export const settingsContext = createContext<SettingsService>(
  Symbol('settings-service'),
);
export const navigationContext = createContext<NavigationService>(
  Symbol('navigation-service'),
);
export const libraryContext = createContext<LibraryService>(
  Symbol('library-service'),
);
export const sessionContext = createContext<SessionService>(
  Symbol('session-service'),
);
export const updateContext = createContext<UpdateService>(
  Symbol('update-service'),
);
/** The devices on the network the music can play on. */
export const targetsContext = createContext<TargetsService>(
  Symbol('targets-service'),
);
/**
 * This device as a place the account's other devices play on. Undefined in a
 * tab, and until the app has loaded it.
 */
export const receiverContext = createContext<ReceiverService | undefined>(
  Symbol('receiver-service'),
);
/**
 * What the account's other devices play, and the one this device follows.
 * Undefined until the app has loaded it, which it does with Play on turned on.
 */
export const followContext = createContext<FollowService | undefined>(
  Symbol('follow-service'),
);
/** Undefined until the app has loaded it, once it is usable. */
export const pluginContext = createContext<PluginService | undefined>(
  Symbol('plugin-service'),
);
