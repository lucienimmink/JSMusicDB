import { describe, expect, it } from 'vitest';
import { redact } from './redact';

// the same examples as in node-mp3stream, test/unit/client-reports.test.ts
describe('redact', () => {
  it.each([
    [
      'GET http://user:pass@nas:16882/api/media/AbC_-9 failed',
      'GET http://nas:16882/api/media/[token] failed',
    ],
    [
      'Authorization: Bearer eyJhbGci.eyJuYW1l.c2ln',
      'Authorization: Bearer [token]',
    ],
    [
      'https://ws.audioscrobbler.com/2.0/?method=x&sk=abc&api_sig=1 broke',
      'https://ws.audioscrobbler.com/2.0/ broke',
    ],
    [
      'at play (https://www.jsmusicdb.com/index.js?v=1:200:14)',
      'at play (https://www.jsmusicdb.com/index.js:200:14)',
    ],
    ['{"refreshToken":"abc","n":1}', '{"refreshToken":"[removed]","n":1}'],
  ])('takes the secrets out of %s', (input, expected) => {
    expect(redact(input)).toBe(expected);
  });

  it.each([
    'Unexpected token < in JSON',
    'AC/DC - Are you ready?',
    'at play (index.js:1:200)',
  ])('leaves %s alone', text => {
    expect(redact(text)).toBe(text);
  });

  it.each(['x', 'a.', '/', '/a', 'eyJ-', 'a://', '?', 'token=', ':1'])(
    'does not take long over a lot of %s',
    part => {
      const start = performance.now();
      redact(part.repeat(8000 / part.length));
      expect(performance.now() - start).toBeLessThan(250);
    },
  );
});
