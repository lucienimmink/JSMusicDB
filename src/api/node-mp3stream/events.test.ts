import { describe, expect, it } from 'vitest';
import {
  extractSseFrames,
  parseLibraryScanProgressEvent,
  parsePluginsChangedEvent,
  parseSseFrame,
} from './events';

describe('SSE parsing', () => {
  it('parses event id and multiline JSON data', () => {
    const event = parseSseFrame(
      'id: 42\nevent: library.scan-progress\ndata: {"progress":42,\ndata: "status":"scanning"}',
    );
    expect(event?.id).toBe('42');
    expect(event?.event).toBe('library.scan-progress');
    expect(event?.data).toBe('{"progress":42,\n"status":"scanning"}');
  });

  it('extracts multiple events and retains partial chunks', () => {
    const first = extractSseFrames(
      'event: message\ndata: one\n\nid: 2\nevent: second\ndata: tw',
    );
    expect(first.frames).toHaveLength(1);
    expect(first.buffer).toContain('id: 2');

    const second = extractSseFrames(`${first.buffer}o\n\n`);
    expect(second.frames).toHaveLength(1);
    expect(parseSseFrame(second.frames[0])?.data).toBe('two');
  });

  it('ignores comments', () => {
    expect(parseSseFrame(': keepalive')).toBeUndefined();
  });

  it('reads scan status from the named event envelope', () => {
    const event = new MessageEvent('library.scan-progress', {
      data: JSON.stringify({
        eventId: '23',
        timestamp: '2026-12-01T10:00:00.000Z',
        data: { progress: 42, status: 'scanning' },
      }),
    });

    expect(parseLibraryScanProgressEvent(event)).toEqual({
      progress: 42,
      status: 'scanning',
    });
  });

  it('reads the looking-up status of a MusicBrainz lookup', () => {
    const event = new MessageEvent('library.scan-progress', {
      data: JSON.stringify({
        eventId: '24',
        timestamp: '2026-12-01T10:05:00.000Z',
        data: { progress: 10, status: 'looking-up' },
      }),
    });

    expect(parseLibraryScanProgressEvent(event)).toEqual({
      progress: 10,
      status: 'looking-up',
    });
  });

  it('reads what the lookup does, and a percentage with decimals', () => {
    const lookup = {
      step: 'searching',
      done: 812,
      total: 3260,
      found: 640,
      source: 'ListenBrainz',
      current: 'Opeth – Damnation',
      unavailable: ['MusicBrainz'],
    };
    const event = new MessageEvent('library.scan-progress', {
      data: JSON.stringify({
        eventId: '25',
        timestamp: '2026-12-01T10:06:00.000Z',
        data: { progress: 24.91, status: 'looking-up', lookup },
      }),
    });

    expect(parseLibraryScanProgressEvent(event)).toEqual({
      progress: 24.91,
      status: 'looking-up',
      lookup,
    });
  });

  it('refuses lookup details it does not know', () => {
    const event = new MessageEvent('library.scan-progress', {
      data: JSON.stringify({
        eventId: '26',
        timestamp: '2026-12-01T10:07:00.000Z',
        data: {
          progress: 10,
          status: 'looking-up',
          lookup: { step: 'guessing', done: 1, total: 2, found: 0 },
        },
      }),
    });

    expect(() => parseLibraryScanProgressEvent(event)).toThrow(
      'Malformed library scan progress event',
    );
  });

  it('ignores other named SSE events', () => {
    const event = new MessageEvent('playback.state', {
      data: JSON.stringify({ data: { transport: 'playing' } }),
    });

    expect(parseLibraryScanProgressEvent(event)).toBeUndefined();
  });

  it('rejects malformed scan event envelopes', () => {
    const event = new MessageEvent('library.scan-progress', {
      data: JSON.stringify({
        eventId: '23',
        timestamp: '2026-12-01T10:00:00.000Z',
        data: { progress: 101, status: 'scanning' },
      }),
    });

    expect(() => parseLibraryScanProgressEvent(event)).toThrow(
      'Malformed library scan progress event',
    );
  });
});

describe('plugins.changed', () => {
  const event = (data: unknown) =>
    new MessageEvent('plugins.changed', {
      data: JSON.stringify({
        eventId: '8476',
        timestamp: '2026-12-14T10:12:00.000Z',
        data,
      }),
    });

  it('parses an installed or removed plugin', () => {
    expect(
      parsePluginsChangedEvent(
        event({ change: 'installed', id: 'lyrics', version: '1.0.0' }),
      ),
    ).toEqual({ change: 'installed', id: 'lyrics', version: '1.0.0' });
    expect(
      parsePluginsChangedEvent(event({ change: 'removed', id: 'lyrics' })),
    ).toEqual({ change: 'removed', id: 'lyrics' });
  });

  it('ignores other events', () => {
    expect(
      parsePluginsChangedEvent(
        new MessageEvent('library.scan-progress', { data: '{}' }),
      ),
    ).toBeUndefined();
  });

  it('rejects malformed plugin events', () => {
    expect(() =>
      parsePluginsChangedEvent(event({ change: 'enabled', id: 'lyrics' })),
    ).toThrow('Malformed plugins changed event');
    expect(() =>
      parsePluginsChangedEvent(event({ change: 'exploded', id: 'lyrics' })),
    ).toThrow('Malformed plugins changed event');
  });
});
