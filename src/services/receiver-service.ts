import { createStore, get, set } from 'idb-keyval';
import type {
  PlaybackClientRegistration,
  PlaybackClientReport,
  PlaybackCommand,
} from '../api/node-mp3stream/playback';
import type { components } from '../api/node-mp3stream/generated/schema.js';
import { getSettingByName } from '../utils/settings';
import { getServer } from '../utils/node-mp3stream';
import { setClientName } from '../api/node-mp3stream/client-name';
import type { SettingsService } from './settings-service';
import { TypedEventTarget } from './typed-event-target';

export type ReceiverState = PlaybackClientReport['state'];
type ErrorCode = components['schemas']['PlaybackErrorCode'];
type Kind = PlaybackClientRegistration['kind'];
/** The playlist of the device that plays here: its tracks in play order. */
export type HandoverPlaylist =
  components['schemas']['PlaybackHandoverPlaylist'];

/** How often a controlled window says where it is while it plays. */
const REPORT_EVERY_MS = 5000;
/**
 * How often it registers again while its stream is open: the server drops
 * a window it hasn't heard from in 90 s, and asks for one every 30 s.
 */
const HEARTBEAT_MS = 20_000;
/** How long a track waits for the player to show: the server waits 5 seconds. */
const PLAYER_WAIT_MS = 4000;
const CLIENT_ID_KEY = 'client-id';

/** A track another device asks this one to play. */
export interface LoadCommand {
  /** The track's id in the collection. */
  trackId: string;
  /** In ms from the start of the track. */
  positionMs: number;
  autoplay: boolean;
  /** The ids of the tracks after it. */
  next: string[];
  /** The whole playlist, when the device that plays here sends it. */
  playlist?: HandoverPlaylist;
}

/** The tracks after the one that plays changed on the device that plays here. */
export interface UpcomingCommand {
  next: string[];
  playlist?: HandoverPlaylist;
}

/** What the player does for the receiver. */
export interface ReceiverController {
  /** Resolves once it plays, or is ready when it is not to start. */
  load(command: LoadCommand): Promise<void>;
  /** What plays after the track, without touching the one that plays. */
  upcoming(command: UpcomingCommand): void;
  play(): Promise<void>;
  pause(): Promise<void>;
  stop(): Promise<void>;
  /** In ms from the start of the track. */
  seek(positionMs: number): Promise<void>;
  state(): ReceiverState;
  /**
   * Another device no longer plays on this one: with `keep`, the music plays
   * on here as this device's own; without, something else plays here now.
   */
  takeOver(keep: boolean): void;
}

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

export interface ReceiverEvents {
  /** Another device controls this one now, or no longer: undefined. '' for one without a name. */
  'controlled-change': {
    controlledBy: string | undefined;
    /** The target of the device that controls this one, when it says. */
    fromTargetId: string | undefined;
  };
}

export interface ReceiverApi {
  register(
    server: string,
    clientId: string,
    registration: PlaybackClientRegistration,
  ): Promise<void>;
  unregister(server: string, clientId: string): Promise<void>;
  report(
    server: string,
    clientId: string,
    report: PlaybackClientReport,
  ): Promise<void>;
}

export interface ReceiverOptions {
  api?: ReceiverApi;
  server?: () => Promise<string | undefined>;
  /** Whether this runs as the installed app: a tab is never played on. */
  isApp?: () => boolean;
  clientId?: () => Promise<string>;
  playHere?: () => Promise<boolean>;
  deviceName?: () => Promise<string>;
  /** Names this device in its calls to a device, for an app that plays. */
  setClientName?: (name: string | undefined, id?: string) => void;
  now?: () => number;
  /** How often it registers again while its stream is open. */
  heartbeatMs?: number;
  /** Shows the player, which is only there while something plays. */
  showPlayer?: () => void;
  /** How long a track waits for the player to show. */
  playerWaitMs?: number;
}

const AUDIO_TYPES = [
  'audio/mpeg',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
  'audio/ogg',
  'audio/opus',
  'audio/wav',
  'audio/webm',
];

/** The display modes of an installed app. */
export const runsAsApp = () =>
  typeof matchMedia === 'function' &&
  ['standalone', 'minimal-ui', 'window-controls-overlay', 'fullscreen'].some(
    mode => matchMedia(`(display-mode: ${mode})`).matches,
  );

/** What kind of device this is, for its icon on the others. */
export const deviceKind = (userAgent = navigator.userAgent): Kind =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ? 'phone' : 'computer';

/** A name from the browser and system, such as "Chrome on Linux". */
export const defaultDeviceName = (userAgent = navigator.userAgent): string => {
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /OPR\//.test(userAgent)
      ? 'Opera'
      : /Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Chrome\//.test(userAgent)
          ? 'Chrome'
          : /Safari\//.test(userAgent)
            ? 'Safari'
            : 'JSMusicDB';
  const system = /Android/.test(userAgent)
    ? 'Android'
    : /iPhone|iPod/.test(userAgent)
      ? 'iPhone'
      : /iPad/.test(userAgent)
        ? 'iPad'
        : /CrOS/.test(userAgent)
          ? 'ChromeOS'
          : /Windows/.test(userAgent)
            ? 'Windows'
            : /Mac OS X|Macintosh/.test(userAgent)
              ? 'Mac'
              : /Linux/.test(userAgent)
                ? 'Linux'
                : '';
  return system ? `${browser} on ${system}` : browser;
};

/** The audio types this browser plays. */
const playableTypes = () => {
  if (typeof Audio !== 'function') return undefined;
  const audio = new Audio();
  return AUDIO_TYPES.filter(type => audio.canPlayType(type) !== '');
};

/** A random id for this device, kept for good. */
const storedClientId = async () => {
  const store = createStore('jsmusicdb-device', 'device');
  const known = await get<string>(CLIENT_ID_KEY, store).catch(() => undefined);
  if (known) return known;
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const id = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  await set(CLIENT_ID_KEY, id, store).catch(() => {});
  return id;
};

const defaultApi: ReceiverApi = {
  register: async (...args) =>
    (await import('../api/node-mp3stream/playback')).registerPlaybackClient(
      ...args,
    ),
  unregister: async (...args) =>
    (await import('../api/node-mp3stream/playback')).unregisterPlaybackClient(
      ...args,
    ),
  report: async (...args) =>
    (await import('../api/node-mp3stream/playback')).reportPlaybackClient(
      ...args,
    ),
};

/**
 * This device as a place to play on, from the account's other devices: the
 * installed app only. It registers with the server while its event stream is
 * open, carries out the commands that come in on it through the player, and
 * reports what the player does while it is controlled.
 */
export class ReceiverService extends TypedEventTarget<ReceiverEvents> {
  private readonly options: Required<ReceiverOptions>;
  private clientIdPromise: Promise<string> | undefined;
  private controller: ReceiverController | undefined;
  private connected = false;
  private registered = false;
  private _controlledBy: string | undefined;
  private _fromTargetId: string | undefined;
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  /** Waiting for the player to show, for a track. */
  private attached: (() => void) | undefined;
  /** Commands run one after the other, in the order they came. */
  private queue: Promise<void> = Promise.resolve();
  private lastSent: { state: ReceiverState; at: number } | undefined;

  constructor(options: ReceiverOptions = {}) {
    super();
    this.options = {
      api: defaultApi,
      server: getServer,
      isApp: runsAsApp,
      clientId: storedClientId,
      playHere: async () => (await getSettingByName('playHere')) !== false,
      deviceName: async () =>
        ((await getSettingByName('deviceName')) ?? '').trim() ||
        defaultDeviceName(),
      setClientName,
      now: Date.now,
      heartbeatMs: HEARTBEAT_MS,
      showPlayer: () => {},
      playerWaitMs: PLAYER_WAIT_MS,
      ...options,
    };
  }

  /** The name of the device that controls this one; undefined while none does. */
  get controlledBy() {
    return this._controlledBy;
  }

  /** The target of the device that controls this one: it can't be played on from here. */
  get fromTargetId() {
    return this._fromTargetId;
  }

  get isApp() {
    return this.options.isApp();
  }

  clientId(): Promise<string> {
    this.clientIdPromise ??= this.options.clientId();
    return this.clientIdPromise;
  }

  /** The client id for the event stream: only the app ties its stream to it. */
  async streamClientId(): Promise<string | undefined> {
    return this.isApp ? this.clientId() : undefined;
  }

  attachController(controller: ReceiverController, signal: AbortSignal) {
    this.controller = controller;
    this.attached?.();
    signal.addEventListener('abort', () => {
      if (this.controller === controller) this.controller = undefined;
    });
  }

  /** How it shows the player for a track, when nothing plays here. */
  setShowPlayer(show: () => void) {
    this.options.showPlayer = show;
  }

  /** Follows the settings that decide whether, and by what name, it is played on. */
  watchSettings(settings: SettingsService) {
    void this.updateName();
    settings.on('change', ({ setting }) => {
      if (setting === 'deviceName') void this.updateName();
      if (setting === 'playHere' || setting === 'deviceName')
        void this.register();
    });
  }

  /** The name and id this device's calls to a device carry: in the installed app only. */
  async updateName() {
    if (!this.isApp) return this.options.setClientName(undefined);
    this.options.setClientName(
      await this.options.deviceName(),
      await this.clientId(),
    );
  }

  /** The event stream is open: the server knows this device again. */
  streamOpened() {
    this.connected = true;
    this.registered = false;
    void this.register();
    if (this.isApp && this.heartbeat === undefined)
      this.heartbeat = setInterval(() => {
        if (this.registered) void this.register();
      }, this.options.heartbeatMs);
  }

  streamClosed() {
    this.connected = false;
    clearInterval(this.heartbeat);
    this.heartbeat = undefined;
  }

  /** Registers, or unregisters when it isn't to be played on any more. */
  async register() {
    if (!this.isApp || !this.connected) return;
    const server = await this.options.server();
    if (!server) return;
    const clientId = await this.clientId();
    try {
      if (await this.options.playHere()) {
        const formats = playableTypes();
        await this.options.api.register(server, clientId, {
          name: (await this.options.deviceName()).slice(0, 100),
          kind: deviceKind(),
          ...(formats && { formats }),
        });
        this.registered = true;
      } else if (this.registered) {
        this.registered = false;
        this.release();
        await this.options.api.unregister(server, clientId);
      }
    } catch (error) {
      console.warn('Unable to register to be played on:', error);
    }
  }

  /** A command from the event stream. */
  handle(command: PlaybackCommand) {
    this.queue = this.queue.then(() => this.run(command));
    return this.queue;
  }

  /** The player's state changed: the server hears of it while it is controlled. */
  changed() {
    if (this._controlledBy === undefined || !this.controller) return;
    const state = this.controller.state();
    const last = this.lastSent;
    const now = this.options.now();
    if (
      last &&
      last.state.transport === state.transport &&
      last.state.trackId === state.trackId &&
      now - last.at < REPORT_EVERY_MS
    )
      return;
    void this.send({ state });
  }

  /**
   * The × on the pill: the music plays on here as this device's own. Without
   * `keep`, something else plays here now. The other device lets go.
   */
  takeOver(keep = true) {
    if (this._controlledBy === undefined) return;
    const state = this.controller?.state() ?? { transport: 'stopped' };
    this.release();
    this.controller?.takeOver(keep);
    void this.send({
      error: { code: 'TAKEN_OVER', message: 'Taken over on this device' },
      state,
    });
  }

  /** The player, shown first for a track when nothing played here. */
  private async player(command: PlaybackCommand) {
    if (this.controller || command.type !== 'load') return this.controller;
    const shown = new Promise<void>(resolve => {
      this.attached = resolve;
      setTimeout(resolve, this.options.playerWaitMs);
    });
    this.options.showPlayer();
    await shown;
    this.attached = undefined;
    return this.controller;
  }

  private async run(command: PlaybackCommand) {
    const controller = await this.player(command);
    // only a track makes this device played on: a late command after it was
    // taken over doesn't
    const free = this._controlledBy === undefined;
    if (command.type === 'load')
      this.control(command.from ?? '', command.fromTargetId);
    let error: PlaybackClientReport['error'];
    try {
      if (!controller)
        throw new ReceiverError(
          'TARGET_UNAVAILABLE',
          'The player is not ready.',
        );
      if (free && command.type !== 'load' && command.type !== 'stop') {
        if (command.type !== 'next')
          throw new ReceiverError('TAKEN_OVER', 'Taken over on this device');
      } else await this.carryOut(controller, command);
    } catch (thrown) {
      error =
        thrown instanceof ReceiverError
          ? { code: thrown.code, message: thrown.message }
          : {
              code: 'INTERNAL_ERROR',
              message:
                thrown instanceof Error ? thrown.message : String(thrown),
            };
    }
    // stopped: the device that controlled this one moved on
    if (command.type === 'stop') this.release();
    await this.send({
      requestId: command.requestId,
      ...(error && { error }),
      state: controller?.state() ?? { transport: 'idle' },
    });
  }

  private carryOut(controller: ReceiverController, command: PlaybackCommand) {
    switch (command.type) {
      case 'load':
        if (!command.trackId)
          throw new ReceiverError('MEDIA_NOT_FOUND', 'No track to play.');
        return controller.load({
          trackId: command.trackId,
          positionMs: command.positionMs ?? 0,
          autoplay: command.autoplay ?? true,
          next: command.next ?? [],
          ...(command.playlist && { playlist: command.playlist }),
        });
      case 'next':
        return controller.upcoming({
          next: command.next ?? [],
          ...(command.playlist && { playlist: command.playlist }),
        });
      case 'play':
        return controller.play();
      case 'pause':
        return controller.pause();
      case 'stop':
        return controller.stop();
      case 'seek':
        return controller.seek(command.positionMs ?? 0);
    }
  }

  private control(from: string, fromTargetId: string | undefined) {
    if (this._controlledBy === from && this._fromTargetId === fromTargetId)
      return;
    this._controlledBy = from;
    this._fromTargetId = fromTargetId;
    this.emit('controlled-change', { controlledBy: from, fromTargetId });
  }

  private release() {
    if (this._controlledBy === undefined) return;
    this._controlledBy = undefined;
    this._fromTargetId = undefined;
    this.lastSent = undefined;
    this.emit('controlled-change', {
      controlledBy: undefined,
      fromTargetId: undefined,
    });
  }

  private async send(report: PlaybackClientReport) {
    this.lastSent = { state: report.state, at: this.options.now() };
    const server = await this.options.server();
    if (!server) return;
    try {
      await this.options.api.report(server, await this.clientId(), report);
    } catch (error) {
      console.warn('Unable to report to the server:', error);
    }
  }
}

export const receiverService = new ReceiverService();
