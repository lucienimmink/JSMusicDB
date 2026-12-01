import { describe, expect, it } from 'vitest';
import { extractSseFrames, parseSseFrame } from './events';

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
});
