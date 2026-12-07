// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { updateContext } from '../../services/contexts';
import { UpdateService } from '../../services/update-service';
import './update-alert';
import type UpdateAlert from './update-alert';

class TestRoot extends HTMLElement {}
customElements.define('update-alert-test-root', TestRoot);

const mount = async () => {
  const root = new TestRoot();
  const updates = new UpdateService();
  new ContextProvider(root, { context: updateContext, initialValue: updates });
  document.body.append(root);
  const alert = document.createElement('update-alert') as UpdateAlert;
  root.attachShadow({ mode: 'open' }).append(alert);
  await alert.updateComplete;
  return { alert, updates };
};

describe('<update-alert>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders nothing without a waiting update', async () => {
    const { alert } = await mount();
    expect(alert.shadowRoot!.querySelector('.alert')).toBeNull();
  });

  it('shows a banner whose button starts the update', async () => {
    const { alert, updates } = await mount();
    const apply = vi.fn();
    updates.setAvailable(apply);
    await alert.updateComplete;

    const banner = alert.shadowRoot!.querySelector('.alert');
    expect(banner?.textContent).toContain('new version');
    banner!.querySelector('button')!.click();
    expect(apply).toHaveBeenCalledOnce();
  });

  it('hides the banner once the update is no longer waiting', async () => {
    const { alert, updates } = await mount();
    updates.setAvailable(() => {});
    await alert.updateComplete;
    updates.setAvailable(undefined);
    await alert.updateComplete;
    expect(alert.shadowRoot!.querySelector('.alert')).toBeNull();
  });
});
