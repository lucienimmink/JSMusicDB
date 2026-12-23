import { getJwt } from './auth';
import { refreshAccessToken } from './token-refresh';
import { telemetry } from '../../services/telemetry';
import type { components } from './generated/schema.js';

const RECONNECT_DELAY_MS = 3000;

export interface SseEvent {
  id?: string;
  event: string;
  data: string;
}

export type LibraryScanEventData =
  components['schemas']['LibraryScanEventData'];

export const parseLibraryScanProgressEvent = (
  event: MessageEvent,
): LibraryScanEventData | undefined => {
  if (event.type !== 'library.scan-progress') return undefined;

  const envelope: unknown = JSON.parse(event.data);
  if (
    !isRecord(envelope) ||
    typeof envelope.eventId !== 'string' ||
    typeof envelope.timestamp !== 'string' ||
    !isLibraryScanEventData(envelope.data)
  ) {
    throw new Error('Malformed library scan progress event');
  }

  return envelope.data;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export type LookupProgress = components['schemas']['LookupProgress'];

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** What the MusicBrainz ID lookup does, as node-mp3stream 8.5 sends it. */
const isLookupProgress = (value: unknown): value is LookupProgress =>
  isRecord(value) &&
  (value.step === 'indexing' ||
    value.step === 'reading' ||
    value.step === 'searching') &&
  isCount(value.done) &&
  isCount(value.total) &&
  isCount(value.found) &&
  (value.source === undefined || typeof value.source === 'string') &&
  (value.current === undefined || typeof value.current === 'string') &&
  (value.unavailable === undefined ||
    (Array.isArray(value.unavailable) &&
      value.unavailable.every(entry => typeof entry === 'string')));

const isLibraryScanEventData = (
  value: unknown,
): value is LibraryScanEventData =>
  isRecord(value) &&
  (value.progress === undefined ||
    typeof value.progress === 'string' ||
    // the scanner writes two decimals when the whole percentage stays
    (typeof value.progress === 'number' &&
      Number.isFinite(value.progress) &&
      value.progress >= 0 &&
      value.progress <= 100)) &&
  (value.status === 'ready' ||
    value.status === 'scanning' ||
    value.status === 'looking-up' ||
    value.status === 'error') &&
  (value.lookup === undefined || isLookupProgress(value.lookup));

export type PluginsChangedEventData =
  components['schemas']['PluginsChangedEventData'];

const PLUGIN_CHANGES = ['installed', 'updated', 'enabled', 'disabled'];

/** The data of a `plugins.changed` event; undefined for any other event. */
export const parsePluginsChangedEvent = (
  event: MessageEvent,
): PluginsChangedEventData | undefined => {
  if (event.type !== 'plugins.changed') return undefined;

  const envelope: unknown = JSON.parse(event.data);
  const data = isRecord(envelope) ? envelope.data : undefined;
  if (
    !isRecord(envelope) ||
    typeof envelope.eventId !== 'string' ||
    typeof envelope.timestamp !== 'string' ||
    !isRecord(data) ||
    typeof data.id !== 'string' ||
    !(
      data.change === 'removed' ||
      (PLUGIN_CHANGES.includes(data.change as string) &&
        typeof data.version === 'string')
    )
  ) {
    throw new Error('Malformed plugins changed event');
  }

  return data as PluginsChangedEventData;
};

export class NodeMp3StreamEventSource {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onopen: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  private abortController = new AbortController();
  private closed = false;
  private lostAt?: number;

  /** `clientId` ties the stream to this window, for commands to it. */
  constructor(
    private readonly server: string,
    private readonly clientId?: string,
  ) {
    void this.open();
  }

  private get url() {
    return this.clientId
      ? `${this.server}/stream?clientId=${encodeURIComponent(this.clientId)}`
      : `${this.server}/stream`;
  }

  close() {
    this.closed = true;
    this.abortController.abort();
  }

  private async open() {
    while (!this.closed) {
      try {
        const jwt = await getJwt();
        if (!jwt) {
          this.onerror?.(new Event('error'));
          return;
        }

        const headers = new Headers({
          Accept: 'text/event-stream',
          Authorization: `Bearer ${jwt}`,
        });
        let response = await fetch(this.url, {
          headers,
          signal: this.abortController.signal,
        });
        if (response.status === 401) {
          const refreshedJwt = await refreshAccessToken(this.server, jwt);
          if (refreshedJwt) {
            headers.set('Authorization', `Bearer ${refreshedJwt}`);
            response = await fetch(this.url, {
              headers,
              signal: this.abortController.signal,
            });
          }
        }
        if (response.status === 401 || response.status === 403) {
          // signed out, or no longer allowed: trying again changes nothing
          telemetry.problem({
            kind: 'events',
            message: `Event stream refused: ${response.status}`,
            details: { status: response.status },
          });
          this.onerror?.(new Event('error'));
          return;
        }
        if (!response.ok || !response.body) {
          // a server that restarts, or a proxy before it (502, 503): it comes back
          this.reportLost(`refused: ${response.status}`);
          this.onerror?.(new Event('error'));
        } else {
          this.reportBack();
          this.onopen?.(new Event('open'));
          await this.consume(response.body);
          if (this.closed) return;
          this.reportLost('closed by the server');
          this.onerror?.(new Event('error'));
        }
      } catch (error) {
        if (this.closed) return;
        this.reportLost(error instanceof Error ? error.message : String(error));
        this.onerror?.(new Event('error'));
      }

      if (!this.closed) {
        await new Promise(resolve => setTimeout(resolve, RECONNECT_DELAY_MS));
      }
    }
  }

  /** Once: not for every time it fails to come back. */
  private reportLost(reason: string) {
    if (this.lostAt !== undefined) return;
    this.lostAt = Date.now();
    telemetry.problem({
      kind: 'events',
      level: 'warn',
      message: `Event stream lost: ${reason}`,
    });
  }

  private reportBack() {
    if (this.lostAt === undefined) return;
    telemetry.problem({
      kind: 'events',
      level: 'info',
      message: 'Event stream is back',
      details: { durationMs: Date.now() - this.lostAt },
    });
    this.lostAt = undefined;
  }

  private async consume(body: ReadableStream<Uint8Array>) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (!this.closed) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const result = extractSseFrames(buffer);
        buffer = result.buffer;
        for (const frame of result.frames) this.dispatch(frame);
      }
    } finally {
      reader.releaseLock();
    }
  }

  private dispatch(frame: string) {
    const event = parseSseFrame(frame);
    if (!event) return;
    this.onmessage?.(
      new MessageEvent(event.event, {
        data: event.data,
        lastEventId: event.id,
      }),
    );
  }
}

export const parseSseFrame = (frame: string): SseEvent | undefined => {
  if (frame === '' || frame.startsWith(':')) return undefined;
  const event: SseEvent = { event: 'message', data: '' };
  const dataLines: string[] = [];
  for (const line of frame.split(/\r?\n/)) {
    if (line.startsWith(':')) continue;
    const separator = line.indexOf(':');
    const field = separator === -1 ? line : line.slice(0, separator);
    const value =
      separator === -1 ? '' : line.slice(separator + 1).replace(/^ /, '');
    if (field === 'event') event.event = value;
    if (field === 'id') event.id = value;
    if (field === 'data') dataLines.push(value);
  }
  event.data = dataLines.join('\n');
  return event;
};

export const extractSseFrames = (
  buffer: string,
): { buffer: string; frames: string[] } => {
  const frames: string[] = [];
  let remaining = buffer;

  let match = remaining.search(/\r?\n\r?\n/);
  while (match !== -1) {
    frames.push(remaining.slice(0, match));
    const separator = remaining.slice(match).match(/^(\r?\n){2}/);
    const separatorLength = separator?.[0].length ?? 2;
    remaining = remaining.slice(match + separatorLength);
    match = remaining.search(/\r?\n\r?\n/);
  }

  return { buffer: remaining, frames };
};
