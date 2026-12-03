import { describe, expect, it } from 'vitest';
import { populate } from './populate';

describe('artwork providers', () => {
  it('lets a slower provider with an image win over a fast empty result', async () => {
    const config = [
      { provider: async () => '' },
      {
        provider: async (mbid: string) => {
          await new Promise(resolve => setTimeout(resolve, 5));
          return `https://images.example/${mbid}.jpg`;
        },
        key: 'mbid',
      },
    ];

    await expect(Promise.any(populate({ mbid: 'abc' }, config))).resolves.toBe(
      'https://images.example/abc.jpg',
    );
  });

  it('rejects when no provider returns an image', async () => {
    const config = [
      { provider: async () => '' },
      { provider: async () => undefined },
      {
        provider: async () => {
          throw new Error('not found');
        },
      },
    ];

    await expect(Promise.any(populate({}, config))).rejects.toBeInstanceOf(
      AggregateError,
    );
  });
});
