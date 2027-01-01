// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { updateContext } from '../../services/contexts';
import { UpdateService } from '../../services/update-service';
import { ToastEvent } from '../toast/toast-event';
import './about-dialog';

class TestRoot extends HTMLElement {}
customElements.define('about-test-root', TestRoot);

/** The dialog on its Troubleshooting page, with `updates` to check. */
const troubleshooting = async (updates: UpdateService) => {
  const root = new TestRoot();
  new ContextProvider(root, { context: updateContext, initialValue: updates });
  document.body.append(root);
  const about = document.createElement('about-dialog') as any;
  root.attachShadow({ mode: 'open' }).append(about);
  about.page = { id: 'troubleshooting', title: 'Troubleshooting' };
  await about.updateComplete;
  const shadow = about.shadowRoot as ShadowRoot;
  const toasts: ToastEvent[] = [];
  window.addEventListener(ToastEvent.eventName, event => toasts.push(event));
  /** What the last toast says once its check is done. */
  const toast = async () => {
    const last = toasts.at(-1);
    return last?.pending ? await last.pending : last?.title;
  };
  return { about, shadow, toasts, toast };
};

describe('<about-dialog> Troubleshooting', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('says when this version was built', async () => {
    const { shadow } = await troubleshooting(new UpdateService());
    const titles = [...shadow.querySelectorAll('dt')].map(dt =>
      dt.textContent?.trim(),
    );
    expect(titles).toContain('Built');
  });

  it('checks for a new version when the version is tapped, in a toast', async () => {
    const updates = new UpdateService();
    const check = vi.fn(async () => false);
    updates.setChecker(check);
    const { about, shadow, toasts, toast } = await troubleshooting(updates);
    const before = shadow.innerHTML.length;

    shadow.querySelector<HTMLButtonElement>('.check')?.click();
    expect(toasts.at(-1)?.title).toBe('Checking for a new version…');
    expect(await toast()).toBe('This is the latest version');
    expect(check).toHaveBeenCalledOnce();
    await about.updateComplete;
    // the dialog shows nothing more: the toast says it
    expect(shadow.innerHTML.length).toBe(before);

    updates.setChecker(async () => true);
    shadow.querySelector<HTMLButtonElement>('.check')?.click();
    expect(await toast()).toBe(
      'A new version is installing: the app updates when it may',
    );
  });

  it('reloads into what it found, in a development version', async () => {
    const updates = new UpdateService();
    updates.setChecker(async () => true);
    const apply = vi.fn();
    const { shadow, toast } = await troubleshooting(updates);
    const tap = async () => {
      shadow.querySelector<HTMLButtonElement>('.check')?.click();
      return toast();
    };
    await tap();
    updates.setAvailable(apply);
    expect(apply).not.toHaveBeenCalled();
    updates.setAvailable(undefined);

    vi.stubEnv('PACKAGE_VERSION', '5.17.0-dev.c034b933');
    expect(await tap()).toBe(
      'A new version is installing: the app reloads in a moment',
    );
    expect(apply).not.toHaveBeenCalled();
    updates.setAvailable(apply);
    expect(apply).toHaveBeenCalledOnce();

    // it was installed before the tap
    await tap();
    expect(apply).toHaveBeenCalledTimes(2);
    vi.unstubAllEnvs();
  });

  it('checks for a new version from the version on the About page too', async () => {
    const updates = new UpdateService();
    const check = vi.fn(async () => false);
    updates.setChecker(check);
    const { about, shadow, toast } = await troubleshooting(updates);
    about.page = null;
    await about.updateComplete;
    shadow.querySelector<HTMLButtonElement>('.version')?.click();
    expect(await toast()).toBe('This is the latest version');
    expect(check).toHaveBeenCalledOnce();
  });

  it("says when it couldn't check, such as offline", async () => {
    const { shadow, toast } = await troubleshooting(new UpdateService());
    shadow.querySelector<HTMLButtonElement>('.check')?.click();
    expect(await toast()).toBe("Couldn't check for a new version");
  });
});

describe("<about-dialog> What's New", () => {
  it('shows the changelog inside the dialog, without its Markdown', async () => {
    const about = document.createElement('about-dialog') as any;
    document.body.append(about);
    await about.updateComplete;
    const shadow = about.shadowRoot as ShadowRoot;
    shadow.querySelector<HTMLButtonElement>('[data-page="whats-new"]')?.click();
    const notes = await vi.waitFor(() => {
      const found = shadow.querySelector('release-notes');
      if (!found?.shadowRoot) throw new Error('not loaded yet');
      return found;
    });
    await notes.updateComplete;
    const root = notes.shadowRoot as ShadowRoot;
    // headings of a list, which stick or not as the skin and the user have it
    const versions = [...root.querySelectorAll('.releases .header')].map(
      heading => heading.querySelector('a')?.textContent,
    );
    expect(versions).toContain('5.14.0');
    expect(root.querySelector('time')?.getAttribute('datetime')).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    // code may have such characters; the rest of the text may not
    for (const code of root.querySelectorAll('code')) code.remove();
    expect(root.textContent).not.toMatch(/\*\*|`|\]\(|(^|\s)_\w/);
    for (const link of root.querySelectorAll('a')) {
      expect(link.getAttribute('href')).toMatch(/^https:/);
    }
    about.remove();
  });
});

describe('<about-dialog> Credits', () => {
  it('names who helped, with what, and links to them', async () => {
    const about = document.createElement('about-dialog') as any;
    document.body.append(about);
    about.page = { id: 'credits', title: 'Credits' };
    await about.updateComplete;
    const rows = [
      ...(about.shadowRoot as ShadowRoot).querySelectorAll(
        '[aria-labelledby="thanks"] a',
      ),
    ];
    expect(rows.map(row => row.getAttribute('href'))).toContain(
      'https://github.com/rsb1813',
    );
    for (const row of rows) {
      expect(row.querySelector('.row-subtitle')?.textContent).toBeTruthy();
    }
    about.remove();
  });
});
