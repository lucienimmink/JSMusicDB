import { describe, expect, it } from 'vitest';
import { parsePlaybackEvent } from './playback';

const message = (type: string, envelope: object) =>
  new MessageEvent(type, { data: JSON.stringify(envelope) });

describe('parsePlaybackEvent', () => {
  it('reads a device that came, and what a device does', () => {
    const target = { id: 'dlna:uuid:tv', name: 'TV' };
    expect(
      parsePlaybackEvent(
        message('playback.target-added', {
          eventId: '1',
          timestamp: 'now',
          targetId: target.id,
          data: { target },
        }),
      ),
    ).toEqual({ type: 'target-added', target });
    expect(
      parsePlaybackEvent(
        message('playback.state', {
          eventId: '2',
          timestamp: 'now',
          targetId: target.id,
          data: { transport: 'playing', trackId: 't1' },
        }),
      ),
    ).toEqual({
      type: 'state',
      targetId: target.id,
      data: { transport: 'playing', trackId: 't1' },
    });
  });

  it('reads a command to this window, and refuses one without its request', () => {
    const data = {
      requestId: 'r1',
      type: 'load',
      trackId: 't1',
      from: 'Android phone',
    };
    expect(
      parsePlaybackEvent(
        message('playback.command', {
          eventId: '3',
          timestamp: 'now',
          targetId: 'jsmusicdb:k1F3s9aQ',
          data,
        }),
      ),
    ).toEqual({ type: 'command', targetId: 'jsmusicdb:k1F3s9aQ', data });
    expect(() =>
      parsePlaybackEvent(
        message('playback.command', {
          targetId: 'jsmusicdb:k1F3s9aQ',
          data: { type: 'play' },
        }),
      ),
    ).toThrow();
  });

  it('reads a button pressed on a window that follows this one', () => {
    const data = { requestId: 'f1', command: { type: 'next' } };
    const targetId = 'jsmusicdb:k1F3s9aQ';
    expect(
      parsePlaybackEvent(message('playback.remote', { targetId, data })),
    ).toEqual({ type: 'remote', targetId, data });
    expect(() =>
      parsePlaybackEvent(
        message('playback.remote', { targetId, data: { requestId: 'f1' } }),
      ),
    ).toThrow();
  });

  it('leaves other events alone, and refuses one without its device', () => {
    expect(
      parsePlaybackEvent(message('plugins.changed', { data: {} })),
    ).toBeUndefined();
    expect(() =>
      parsePlaybackEvent(
        message('playback.state', { data: { transport: 'idle' } }),
      ),
    ).toThrow();
  });
});
