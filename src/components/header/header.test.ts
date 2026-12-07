// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { updateContext } from '../../services/contexts';
import { UpdateService } from '../../services/update-service';
import './header';
import type { Header } from './header';

vi.mock('../musicdb', () => ({ default: Promise.resolve({}) }));
vi.mock('../../utils/node-mp3stream', () => ({
  getJwt: async () => undefined,
  getServer: async () => undefined,
  setupStream: () => undefined,
}));

class TestRoot extends HTMLElement {}
customElements.define('header-test-root', TestRoot);

const mount = async () => {
  const root = new TestRoot();
  const updates = new UpdateService();
  new ContextProvider(root, { context: updateContext, initialValue: updates });
  document.body.append(root);
  const header = document.createElement('main-header') as Header;
  root.attachShadow({ mode: 'open' }).append(header);
  await header.updateComplete;
  return { header, updates };
};

describe('<main-header> update indicator', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('marks the menu button while an update is waiting', async () => {
    const { header, updates } = await mount();
    const button = () => header.shadowRoot!.querySelector('.menu-toggle')!;
    expect(button().querySelector('.update-badge')).toBeNull();
    expect(button().getAttribute('aria-label')).toBe('open menu');

    updates.setAvailable(() => {});
    await header.updateComplete;
    expect(button().querySelector('.update-badge.lg-down')).not.toBeNull();
    expect(button().getAttribute('aria-label')).toBe(
      'open menu (update available)',
    );

    updates.setAvailable(undefined);
    await header.updateComplete;
    expect(button().querySelector('.update-badge')).toBeNull();
  });
});
