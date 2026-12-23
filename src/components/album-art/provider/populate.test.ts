import { describe, expect, it, vi } from 'vitest';
import { findArt, populate } from './populate';

describe('artwork providers', () => {
  it('lets a slower provider with an image win over a fast empty result', async () => {
    const config = [
      { provider: async () => '' },
      {
        provider: async (mbid: string) => {
          await new Promise(resolve => setTimeout(resolve, 5));
          return `https://images.example/${mbid}.jpg`;
        },
        key: 'mbid' as const,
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

  it('takes the first provider’s image without asking the others', async () => {
    const other = vi.fn(async () => 'https://images.example/other.jpg');
    const config = [
      {
        provider: async (mbid: string) => {
          await new Promise(resolve => setTimeout(resolve, 5));
          return `https://server.example/${mbid}.jpg`;
        },
        key: 'mbid' as const,
      },
      { provider: other },
    ];

    await expect(findArt({ mbid: 'abc' }, config)).resolves.toBe(
      'https://server.example/abc.jpg',
    );
    expect(other).not.toHaveBeenCalled();
  });

  it('asks the others when the first provider has no image', async () => {
    const config = [
      {
        provider: async () => {
          throw new Error('no art found');
        },
      },
      { provider: async () => '' },
      { provider: async () => 'https://images.example/other.jpg' },
    ];

    await expect(findArt({}, config)).resolves.toBe(
      'https://images.example/other.jpg',
    );
  });

  it('asks the fallback providers only when all others have no image', async () => {
    const none = { provider: async () => '' };
    const some = { provider: async () => 'https://images.example/a.jpg' };
    const fallback = vi.fn(async () => 'https://images.example/fallback.jpg');

    await expect(
      findArt({}, [none, some], [{ provider: fallback }]),
    ).resolves.toBe('https://images.example/a.jpg');
    expect(fallback).not.toHaveBeenCalled();

    await expect(
      findArt({}, [none, none], [{ provider: fallback }]),
    ).resolves.toBe('https://images.example/fallback.jpg');
    await expect(findArt({}, [none], [none])).rejects.toBeInstanceOf(
      AggregateError,
    );
  });

  it('rejects when no provider has an image', async () => {
    const config = [
      { provider: async () => '' },
      { provider: async () => undefined },
    ];

    await expect(findArt({}, config)).rejects.toBeInstanceOf(AggregateError);
  });
});
