// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { settings, isApp } = vi.hoisted(() => ({
  settings: { playOn: true, playHere: true },
  isApp: vi.fn(() => true),
}));
vi.mock('../utils/settings', () => ({ getSettings: async () => settings }));
vi.mock('../utils/device', () => ({ runsAsApp: isApp }));
vi.mock('./receiver-service', () => ({ receiverService: 'receiver' }));

const { loadReceiver } = await import('./load-receiver');

describe('loadReceiver', () => {
  beforeEach(() => {
    Object.assign(settings, { playOn: true, playHere: true });
    isApp.mockReturnValue(true);
  });

  it('loads for either way of playing with other devices', async () => {
    settings.playOn = false;
    expect(await loadReceiver()).toBe('receiver');
    Object.assign(settings, { playOn: true, playHere: false });
    expect(await loadReceiver()).toBe('receiver');
  });

  it('stays away with both turned off, and in a tab', async () => {
    Object.assign(settings, { playOn: false, playHere: false });
    expect(await loadReceiver()).toBeUndefined();
    Object.assign(settings, { playOn: true, playHere: true });
    isApp.mockReturnValue(false);
    expect(await loadReceiver()).toBeUndefined();
  });
});
