import { createNodeMp3StreamClient } from './client';
import { normalizeApiError } from './errors';
import type { components } from './generated/schema.js';

type Schemas = components['schemas'];
export type PlaybackTarget = Schemas['PlaybackTarget'];
export type PlaybackState = Schemas['PlaybackState'];
export type PlaybackTransport = Schemas['PlaybackTransportState'];
export type PlaybackQueueItem = Schemas['PlaybackQueueItem'];
export type PlaybackLogEntry = Schemas['PlaybackLogEntry'];
export type LoadMediaResponse = Schemas['LoadMediaResponse'];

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

const target = (targetId: string) => ({ params: { path: { targetId } } });

/** Plays `item` on the device, with up to three tracks to follow it. */
export const loadPlaybackMedia = async (
  server: string,
  targetId: string,
  item: PlaybackQueueItem,
  {
    positionMs,
    autoplay,
    next,
  }: { positionMs: number; autoplay: boolean; next: PlaybackQueueItem[] },
): Promise<LoadMediaResponse> => {
  const { data, error, response } = await clientFor(server).PUT(
    '/api/playback/targets/{targetId}/media',
    { ...target(targetId), body: { ...item, positionMs, autoplay, next } },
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
) => {
  const { error, response } = await clientFor(server).PUT(
    '/api/playback/targets/{targetId}/next',
    { ...target(targetId), body: { next }, parseAs: 'text' },
  );
  if (!response.ok)
    throw await normalizeApiError(
      response,
      'Unable to send the next tracks',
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
    default:
      return undefined;
  }
};
