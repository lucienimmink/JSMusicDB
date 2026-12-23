// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { LitElement } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => ({ theme: 'dark' as string }));
let release: () => void = () => {};
const gate = vi.hoisted(() => ({ hold: false }));
vi.mock('../utils/settings', () => ({
  getSettingByName: vi.fn(async (name: 'theme') => {
    if (gate.hold) await new Promise<void>(resolve => (release = resolve));
    return stored[name];
  }),
  setSetting: vi.fn(async () => {}),
}));

import { settingsContext } from './contexts';
import { SettingsService } from './settings-service';
import { SettingWatch } from './setting-watch';

const seen: [unknown, boolean][] = [];

class ThemeWatcher extends LitElement {
  readonly theme = new SettingWatch(this, 'theme', (value, initial) =>
    seen.push([value, initial]),
  );
}
customElements.define('setting-watch-test', ThemeWatcher);

class FeedWatcher extends LitElement {
  readonly feed = new SettingWatch(
    this,
    'feed',
    (value, initial) => seen.push([value, initial]),
    { read: false },
  );
}
customElements.define('setting-watch-feed-test', FeedWatcher);

class ProviderRoot extends HTMLElement {
  readonly provider = new ContextProvider(this, {
    context: settingsContext,
    initialValue: new SettingsService(),
  });
}
customElements.define('setting-watch-provider-test', ProviderRoot);

const mount = async (tag: string) => {
  const root = new ProviderRoot();
  document.body.append(root);
  const element = document.createElement(tag) as LitElement;
  root.append(element);
  await element.updateComplete;
  return { root, element, settings: root.provider.value };
};

const flush = () => new Promise(resolve => setTimeout(resolve));

describe('SettingWatch', () => {
  beforeEach(() => {
    seen.length = 0;
    gate.hold = false;
    stored.theme = 'dark';
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('reads the stored value, then applies changes to that setting only', async () => {
    const { settings } = await mount('setting-watch-test');
    await flush();
    expect(seen).toEqual([['dark', true]]);

    settings.notifyChange({ setting: 'feed', value: 'x' });
    settings.notifyChange({ setting: 'theme', value: 'light' });
    expect(seen).toEqual([
      ['dark', true],
      ['light', false],
    ]);
  });

  it('stops following once off the page, and reads again when back', async () => {
    const { root, element, settings } = await mount('setting-watch-test');
    await flush();
    element.remove();
    settings.notifyChange({ setting: 'theme', value: 'light' });
    expect(seen).toEqual([['dark', true]]);

    stored.theme = 'light';
    root.append(element);
    await flush();
    expect(seen).toEqual([
      ['dark', true],
      ['light', true],
    ]);
  });

  it('lets a change win over a read that is still on its way', async () => {
    gate.hold = true;
    const { settings } = await mount('setting-watch-test');
    settings.notifyChange({ setting: 'theme', value: 'light' });
    release();
    await flush();
    expect(seen).toEqual([['light', false]]);
  });

  it('only follows changes when told not to read', async () => {
    const { settings } = await mount('setting-watch-feed-test');
    await flush();
    expect(seen).toEqual([]);
    settings.notifyChange({ setting: 'feed', value: 'https://example.org' });
    expect(seen).toEqual([['https://example.org', false]]);
  });
});
