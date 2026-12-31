// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prepareArt = vi.hoisted(() => vi.fn());
vi.mock('../components/album-art/prepare-art', () => ({ prepareArt }));

const { ArtService } = await import('./art-service');

describe('ArtService', () => {
  const toast = vi.fn();
  beforeEach(() => {
    toast.mockReset();
    prepareArt.mockReset();
    window.addEventListener('show-toast', toast);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 29));
  });
  afterEach(() => vi.useRealTimers());

  it('does not start before the day Cloudinary has room again', async () => {
    const service = new ArtService();
    vi.setSystemTime(new Date(2027, 0, 28, 23, 59));
    expect(service.pausedUntil).toEqual(new Date(2027, 0, 29));
    await service.prepare();
    expect(prepareArt).not.toHaveBeenCalled();
    vi.setSystemTime(new Date(2027, 0, 29));
    expect(service.pausedUntil).toBeUndefined();
  });

  it('shows how far it is until it is done, and runs once', async () => {
    const service = new ArtService();
    const seen: unknown[] = [];
    service.on('change', ({ progress }) => seen.push(progress?.done));
    prepareArt.mockImplementation(async (_signal, onProgress) => {
      onProgress({ done: 1, total: 2, current: 'Ayreon' });
      return { found: 1, failed: 0, total: 2 };
    });
    await Promise.all([service.prepare(), service.prepare()]);
    expect(prepareArt).toHaveBeenCalledOnce();
    expect(seen).toEqual([0, 1, undefined]);
    expect(service.progress).toBeUndefined();
    expect(toast).toHaveBeenCalledOnce();
  });

  it('stops at once, quietly, and can start again', async () => {
    const service = new ArtService();
    prepareArt.mockImplementation(
      (signal: AbortSignal) =>
        new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason)),
        ),
    );
    const first = service.prepare();
    await vi.waitFor(() => expect(prepareArt).toHaveBeenCalled());
    service.stop();
    expect(service.progress).toBeUndefined();
    prepareArt.mockResolvedValue({ found: 0, failed: 0, total: 0 });
    const second = service.prepare();
    await first;
    expect(service.progress).toBeDefined();
    await second;
    expect(toast).toHaveBeenCalledOnce();
  });
});
