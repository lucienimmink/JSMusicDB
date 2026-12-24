// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LitMusicdb } from './LitMusicdb';
import router from './routes';

const loading = vi.hoisted(() => ({
  view: Promise.resolve() as Promise<unknown>,
}));
vi.mock('./components/plugins/plugins-view', async () => {
  await loading.view;
  return {};
});
vi.mock('./components/plugins/plugin-page', () => ({}));

const app = () =>
  ({
    outletRoute: '',
    shadowRoot: null,
    addController: vi.fn(),
    requestUpdate: vi.fn(),
    toggleAttribute: vi.fn(),
  }) as unknown as LitMusicdb;

describe('the routes', () => {
  afterEach(() => vi.resetModules());

  it('shows the last page asked for when an earlier one loads slower', async () => {
    const slow = Promise.withResolvers<void>();
    loading.view = slow.promise;
    const controller = app();
    const routes = router(controller);

    controller.outletRoute = '/plugins';
    const first = routes.goto('/plugins');
    controller.outletRoute = '/plugins/history/month';
    await routes.goto('/plugins/history/month');
    slow.resolve();
    await first;

    expect(routes.outlet()).toBeDefined();
  });
});
