import { createNodeMp3StreamClient } from './client';
import { clientNameHeaders } from './client-name';
import { normalizeApiError } from './errors';
import type { components } from './generated/schema.js';

type Schemas = components['schemas'];
export type PlaybackTarget = Schemas['PlaybackTarget'];
export type PlaybackState = Schemas['PlaybackState'];
export type PlaybackTransport = Schemas['PlaybackTransportState'];
export type PlaybackQueueItem = Schemas['PlaybackQueueItem'];
export type PlaybackHandoverPlaylist = Schemas['PlaybackHandoverPlaylist'];
export type PlaybackSound = Schemas['PlaybackSound'];
export type PlaybackOutputMode = Schemas['PlaybackOutputMode'];
export type PlaybackLogEntry = Schemas['PlaybackLogEntry'];
export type LoadMediaResponse = Schemas['LoadMediaResponse'];
export type PlaybackCommand = Schemas['PlaybackCommandEventData'];
export type PlaybackNowPlaying = Schemas['PlaybackNowPlaying'];
export type PlaybackRemote = Schemas['PlaybackRemoteEventData'];
export type PlaybackRemoteCommand = Schemas['PlaybackRemoteCommand'];
export type PlaybackClientRegistration = Schemas['PlaybackClientRegistration'];
export type PlaybackClientReport = Schemas['PlaybackClientReport'];

const clientFor = (server: string) =>
  createNodeMp3StreamClient({ baseUrl: server });

/**
 * The devices on the network the server can play on. Empty when the server
 * has remote playback off (501), or has none at all (an older server).
 */
export const listPlaybackTargets = async (
  server: string,
): Promise<PlaybackTarget[]> => {
  const { data, error, response } = await clientFor(server).GET(
    '/api/playback/targets',
  );
  if (response.status === 404 || response.status === 501) return [];
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to list devices', error);
  return data?.targets ?? [];
};

/** Asks the server to look for devices now. */
export const discoverPlaybackTargets = async (server: string) => {
  const { error, response } = await clientFor(server).POST(
    '/api/playback/discover',
    { parseAs: 'text' },
  );
  if (!response.ok && response.status !== 501)
    throw await normalizeApiError(
      response,
      'Unable to look for devices',
      error,
    );
};

/** A call to a device, naming this one for a JSMusicDB app that plays. */
const target = (targetId: string) => {
  const headers = clientNameHeaders();
  return { params: { path: { targetId } }, ...(headers && { headers }) };
};

/** Plays `item` on the device, with up to three tracks to follow it. */
export const loadPlaybackMedia = async (
  server: string,
  targetId: string,
  item: PlaybackQueueItem,
  {
    positionMs,
    autoplay,
    next,
    playlist,
    sound,
  }: {
    positionMs: number;
    autoplay: boolean;
    next: PlaybackQueueItem[];
    /** The whole playlist, for a JSMusicDB app. */
    playlist?: PlaybackHandoverPlaylist;
    /** Only for a device with `capabilities.sound`: an older server refuses it. */
    sound?: PlaybackSound;
  },
): Promise<LoadMediaResponse> => {
  const { data, error, response } = await clientFor(server).PUT(
    '/api/playback/targets/{targetId}/media',
    {
      ...target(targetId),
      body: {
        ...item,
        positionMs,
        autoplay,
        next,
        ...(playlist && { playlist }),
        ...(sound && { sound }),
      },
    },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to play on the device',
      error,
    );
  if (!data)
    throw await normalizeApiError(response, 'Malformed media response');
  return data;
};

/** The tracks the device plays after this one, on its own. */
export const setPlaybackNext = async (
  server: string,
  targetId: string,
  next: PlaybackQueueItem[],
  playlist?: PlaybackHandoverPlaylist,
) => {
  const { error, response } = await clientFor(server).PUT(
    '/api/playback/targets/{targetId}/next',
    {
      ...target(targetId),
      body: { next, ...(playlist && { playlist }) },
      parseAs: 'text',
    },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to send the next tracks',
      error,
    );
};

/** How the music sounds on the device from now on, while it plays. */
export const setPlaybackSound = async (
  server: string,
  targetId: string,
  sound: PlaybackSound,
) => {
  const { error, response } = await clientFor(server).PUT(
    '/api/playback/targets/{targetId}/sound',
    { ...target(targetId), body: sound, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to change the sound of the device',
      error,
    );
};

/** Has the device its sound card to itself, or shares it; only with `output.canSwitch`. */
export const setPlaybackOutput = async (
  server: string,
  targetId: string,
  mode: PlaybackOutputMode,
) => {
  const { error, response } = await clientFor(server).PUT(
    '/api/playback/targets/{targetId}/output',
    { ...target(targetId), body: { mode }, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to switch the device',
      error,
    );
};

type Command = 'play' | 'pause' | 'stop';

export const sendPlaybackCommand = async (
  server: string,
  targetId: string,
  command: Command,
) => {
  const client = clientFor(server);
  const options = { ...target(targetId), parseAs: 'text' as const };
  const { error, response } =
    command === 'play'
      ? await client.POST('/api/playback/targets/{targetId}/play', options)
      : command === 'pause'
        ? await client.POST('/api/playback/targets/{targetId}/pause', options)
        : await client.POST('/api/playback/targets/{targetId}/stop', options);
  if (!response.ok)
    throw await normalizeApiError(
      response,
      `Unable to ${command} the device`,
      error,
    );
};

/** Moves to a position in the track, in ms from its start. */
export const seekPlaybackTarget = async (
  server: string,
  targetId: string,
  positionMs: number,
) => {
  const { error, response } = await clientFor(server).PUT(
    '/api/playback/targets/{targetId}/position',
    { ...target(targetId), body: { positionMs }, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to seek on the device',
      error,
    );
};

/** Sets the volume of the device, from 0 to 1, mutes it, or both. */
export const setPlaybackVolume = async (
  server: string,
  targetId: string,
  change: { volume?: number; muted?: boolean },
) => {
  const { error, response } = await clientFor(server).PUT(
    '/api/playback/targets/{targetId}/volume',
    { ...target(targetId), body: change, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to change the volume of the device',
      error,
    );
};

/** What the device plays, asked of it now. */
export const getPlaybackState = async (
  server: string,
  targetId: string,
): Promise<PlaybackState> => {
  const { data, error, response } = await clientFor(server).GET(
    '/api/playback/targets/{targetId}/state',
    target(targetId),
  );
  if (!response.ok)
    throw await normalizeApiError(response, 'Unable to read the device', error);
  if (!data)
    throw await normalizeApiError(response, 'Malformed state response');
  return data;
};

/** The plays on the device that started after `since`, oldest first. */
export const getPlaybackLog = async (
  server: string,
  targetId: string,
  since?: Date,
): Promise<PlaybackLogEntry[]> => {
  const { data, error, response } = await clientFor(server).GET(
    '/api/playback/targets/{targetId}/log',
    {
      params: {
        path: { targetId },
        query: since ? { since: since.toISOString() } : {},
      },
    },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to read the play log',
      error,
    );
  return data?.entries ?? [];
};

const client = (clientId: string) => ({ params: { path: { clientId } } });

/** Lets this window be played on from the account's other windows, or updates its name. */
export const registerPlaybackClient = async (
  server: string,
  clientId: string,
  registration: PlaybackClientRegistration,
) => {
  const { error, response } = await clientFor(server).PUT(
    '/api/playback/clients/{clientId}',
    { ...client(clientId), body: registration, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to let this window be played on',
      error,
    );
};

/** This window is no longer played on from elsewhere. */
export const unregisterPlaybackClient = async (
  server: string,
  clientId: string,
) => {
  const { error, response } = await clientFor(server).DELETE(
    '/api/playback/clients/{clientId}',
    { ...client(clientId), parseAs: 'text' },
  );
  if (!response.ok && response.status !== 404 && response.status !== 501)
    throw await normalizeApiError(
      response,
      'Unable to stop being played on',
      error,
    );
};

/** This window's answer to a command, or its state while it is controlled. */
export const reportPlaybackClient = async (
  server: string,
  clientId: string,
  report: PlaybackClientReport,
) => {
  const { error, response } = await clientFor(server).POST(
    '/api/playback/clients/{clientId}/reports',
    { ...client(clientId), body: report, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to report to the server',
      error,
    );
};

/** What this window plays of its own, for the account's other windows to follow. */
export const publishNowPlaying = async (
  server: string,
  clientId: string,
  state: PlaybackNowPlaying,
) => {
  const { error, response } = await clientFor(server).PUT(
    '/api/playback/clients/{clientId}/now-playing',
    { ...client(clientId), body: state, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to tell what plays here',
      error,
    );
};

/** What another JSMusicDB app plays, with its queue; undefined when it plays nothing. */
export const getNowPlaying = async (
  server: string,
  targetId: string,
): Promise<PlaybackNowPlaying | undefined> => {
  const { data, error, response } = await clientFor(server).GET(
    '/api/playback/targets/{targetId}/now-playing',
    target(targetId),
  );
  if (response.status === 404) return undefined;
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to read what the device plays',
      error,
    );
  return data;
};

/** Presses a button of another JSMusicDB app. */
export const sendPlaybackRemote = async (
  server: string,
  targetId: string,
  command: PlaybackRemoteCommand,
) => {
  const { error, response } = await clientFor(server).POST(
    '/api/playback/targets/{targetId}/remote',
    { ...target(targetId), body: command, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to control the device',
      error,
    );
};

/** A `playback.*` event of the server's event stream. */
export type PlaybackEvent =
  | { type: 'target-added' | 'target-updated'; target: PlaybackTarget }
  | { type: 'target-removed'; targetId: string }
  | {
      type: 'state';
      targetId: string;
      data: Schemas['PlaybackStateEventData'];
    }
  | {
      type: 'position';
      targetId: string;
      data: Schemas['PlaybackPositionEventData'];
    }
  | {
      type: 'ended';
      targetId: string;
      data: Schemas['PlaybackEndedEventData'];
    }
  | {
      type: 'error';
      targetId: string;
      data: Schemas['PlaybackErrorEventData'];
    }
  | {
      type: 'volume';
      targetId: string;
      data: { volume?: number; muted?: boolean };
    }
  | {
      /** What a JSMusicDB app plays of its own; `idle` for nothing. */
      type: 'now-playing';
      targetId: string;
      data: PlaybackNowPlaying;
    }
  | {
      /** To this window only: another window plays on it. */
      type: 'command';
      targetId: string;
      data: PlaybackCommand;
    }
  | {
      /** To this window only: another window follows it, and presses a button. */
      type: 'remote';
      targetId: string;
      data: PlaybackRemote;
    };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** The playback event in a message of the stream; undefined for any other. */
export const parsePlaybackEvent = (
  event: MessageEvent,
): PlaybackEvent | undefined => {
  if (!event.type.startsWith('playback.')) return undefined;
  const type = event.type.slice('playback.'.length);
  const envelope: unknown = JSON.parse(event.data);
  const data = isRecord(envelope) ? envelope.data : undefined;
  if (!isRecord(envelope) || !isRecord(data))
    throw new Error(`Malformed ${event.type} event`);
  const targetId =
    typeof envelope.targetId === 'string' ? envelope.targetId : undefined;
  switch (type) {
    case 'target-added':
    case 'target-updated':
      if (!isRecord(data.target) || typeof data.target.id !== 'string')
        throw new Error(`Malformed ${event.type} event`);
      return { type, target: data.target as PlaybackTarget };
    case 'target-removed': {
      const id = typeof data.targetId === 'string' ? data.targetId : targetId;
      if (!id) throw new Error(`Malformed ${event.type} event`);
      return { type, targetId: id };
    }
    case 'state':
    case 'position':
    case 'ended':
    case 'error':
    case 'volume':
      if (!targetId) throw new Error(`Malformed ${event.type} event`);
      return { type, targetId, data } as PlaybackEvent;
    case 'now-playing':
      if (!targetId || typeof data.transport !== 'string')
        throw new Error(`Malformed ${event.type} event`);
      return { type, targetId, data: data as PlaybackNowPlaying };
    case 'command':
      if (
        !targetId ||
        typeof data.requestId !== 'string' ||
        typeof data.type !== 'string'
      )
        throw new Error(`Malformed ${event.type} event`);
      return { type, targetId, data: data as PlaybackCommand };
    case 'remote':
      if (
        !targetId ||
        typeof data.requestId !== 'string' ||
        !isRecord(data.command) ||
        typeof data.command.type !== 'string'
      )
        throw new Error(`Malformed ${event.type} event`);
      return { type, targetId, data: data as PlaybackRemote };
    default:
      return undefined;
  }
};
