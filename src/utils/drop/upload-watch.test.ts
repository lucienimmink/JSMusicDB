import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('./upload-capabilities', () => ({
  refreshUploadCapabilities: refresh,
}));

import { uploadService } from '../../services/upload-service';
import { UploadWatch } from './upload-watch';

const makeHost = () => {
  const controllers: ReactiveController[] = [];
  const host = {
    addController: (c: ReactiveController) => controllers.push(c),
    removeController: () => {},
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
    connect: () => controllers.forEach(c => c.hostConnected?.()),
    disconnect: () => controllers.forEach(c => c.hostDisconnected?.()),
  };
  return host as typeof host & ReactiveControllerHost;
};

const capabilities = { canUpload: true } as NonNullable<
  typeof uploadService.capabilities
>;

describe('UploadWatch', () => {
  beforeEach(() => {
    refresh.mockClear();
    uploadService.setCapabilities(null);
    uploadService.hide();
  });
  afterEach(() => {
    uploadService.setCapabilities(null);
    uploadService.hide();
  });

  it('renders its host again on both events while connected', () => {
    const host = makeHost();
    new UploadWatch(host);
    host.connect();
    uploadService.setCapabilities(capabilities);
    uploadService.show({ label: 'Album', done: 1, total: 2 });
    expect(host.requestUpdate).toHaveBeenCalledTimes(2);

    host.disconnect();
    uploadService.hide();
    expect(host.requestUpdate).toHaveBeenCalledTimes(2);
  });

  it('follows only the events it is given, with its own callback', () => {
    const host = makeHost();
    const onChange = vi.fn();
    new UploadWatch(host, { events: ['capabilities'], onChange });
    host.connect();
    uploadService.show({ label: 'Album', done: 0, total: 1 });
    expect(onChange).not.toHaveBeenCalled();
    uploadService.setCapabilities(capabilities);
    expect(onChange).toHaveBeenCalledOnce();
    expect(host.requestUpdate).not.toHaveBeenCalled();
  });

  it('asks the server only when what the account may upload is unknown', () => {
    const host = makeHost();
    new UploadWatch(host);
    host.connect();
    expect(refresh).toHaveBeenCalledOnce();
    host.disconnect();

    uploadService.setCapabilities(capabilities);
    host.connect();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('does not ask when told not to', () => {
    const host = makeHost();
    new UploadWatch(host, { ask: false });
    host.connect();
    expect(refresh).not.toHaveBeenCalled();
  });
});
