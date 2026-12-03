// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it } from 'vitest';
import { navigationContext } from '../../services/contexts';
import { NavigationService } from '../../services/navigation-service';
import './app-link';

class TestRoot extends HTMLElement {}
customElements.define('app-link-test-root', TestRoot);

describe('app-link', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('pushes history and asks the navigation service to route', async () => {
    const root = new TestRoot();
    const navigation = new NavigationService(() => document.documentElement);
    new ContextProvider(root, {
      context: navigationContext,
      initialValue: navigation,
    });
    document.body.append(root);
    const link = document.createElement('app-link') as any;
    link.href = '/artists';
    root.attachShadow({ mode: 'open' }).append(link);
    await link.updateComplete;
    const paths: string[] = [];
    navigation.on('navigate', ({ path }) => paths.push(path));

    link.shadowRoot.querySelector('a').click();

    expect(paths).toEqual(['/artists']);
    expect(window.location.pathname).toBe('/artists');
  });
});
