// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOAST_TIMEOUT, type AppToast } from './app-toast';
import './app-toast';
import { ToastEvent } from './toast-event';
import { showModalDialog } from '../../utils/open-layers';

const mount = async () => {
  const toast = document.createElement('app-toast') as AppToast;
  document.body.append(toast);
  await toast.updateComplete;
  return toast;
};
const text = (toast: AppToast) =>
  toast.shadowRoot!.querySelector('.title')?.textContent?.trim();
const spinner = (toast: AppToast) =>
  toast.shadowRoot!.querySelector('loading-indicator');
const settle = async (toast: AppToast) => {
  await vi.advanceTimersByTimeAsync(0);
  await toast.updateComplete;
};

describe('<app-toast>', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('rises above an open dialog with each toast', async () => {
    const toast = await mount();
    const show = vi.fn();
    Object.assign(toast, { showPopover: show, hidePopover: vi.fn() });
    expect(toast.popover).toBe('manual');
    window.dispatchEvent(new ToastEvent('Saved'));
    window.dispatchEvent(new ToastEvent('Saved again'));
    expect(show).toHaveBeenCalledTimes(2);
  });

  it('is in the dialog on top, where its buttons work, and goes back after', async () => {
    const toast = await mount();
    const after = document.body.appendChild(document.createElement('hr'));
    const [first, second] = ['a', 'b'].map(() =>
      document.body.appendChild(document.createElement('dialog')),
    );
    showModalDialog(first);
    expect(toast.parentNode).toBe(document.body);
    window.dispatchEvent(new ToastEvent('Saved'));
    expect(toast.parentNode).toBe(first);
    showModalDialog(second);
    expect(toast.parentNode).toBe(second);
    second.close();
    expect(toast.parentNode).toBe(first);
    // a dialog that goes without closing
    first.remove();
    await settle(toast);
    expect(toast.nextSibling).toBe(after);
    expect(text(toast)).toBe('Saved');
    // still heard, and still gone after a while
    window.dispatchEvent(new ToastEvent('Saved again'));
    await toast.updateComplete;
    expect(text(toast)).toBe('Saved again');
    await vi.advanceTimersByTimeAsync(TOAST_TIMEOUT);
    await toast.updateComplete;
    expect(text(toast)).toBeUndefined();
  });

  it('shows a toast in a live region, and hides it after a while', async () => {
    const toast = await mount();
    window.dispatchEvent(new ToastEvent('Saved'));
    await toast.updateComplete;
    expect(toast.shadowRoot!.querySelector('[role=status]')).not.toBeNull();
    expect(text(toast)).toBe('Saved');
    expect(spinner(toast)).toBeNull();

    await vi.advanceTimersByTimeAsync(TOAST_TIMEOUT);
    await toast.updateComplete;
    expect(text(toast)).toBeUndefined();
  });

  it('waits with a spinner, then says how it went', async () => {
    const toast = await mount();
    const { promise, resolve } = Promise.withResolvers<string>();
    window.dispatchEvent(new ToastEvent('Working…', { pending: promise }));
    await toast.updateComplete;
    expect(text(toast)).toBe('Working…');
    expect(spinner(toast)).not.toBeNull();

    // it stays while it waits
    await vi.advanceTimersByTimeAsync(TOAST_TIMEOUT * 2);
    expect(text(toast)).toBe('Working…');

    resolve('Done');
    await settle(toast);
    expect(text(toast)).toBe('Done');
    expect(spinner(toast)).toBeNull();
  });

  it('says it failed when what it waits for fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const toast = await mount();
    window.dispatchEvent(
      new ToastEvent('Working…', {
        pending: Promise.reject(new Error('no')),
        failure: 'It did not work',
      }),
    );
    await settle(toast);
    expect(text(toast)).toBe('It did not work');
  });

  it('stays closed once closed', async () => {
    const toast = await mount();
    const { promise, resolve } = Promise.withResolvers<string>();
    window.dispatchEvent(new ToastEvent('Working…', { pending: promise }));
    await toast.updateComplete;
    toast.shadowRoot!.querySelector<HTMLButtonElement>('.close')!.click();
    await toast.updateComplete;
    expect(text(toast)).toBeUndefined();

    resolve('Done');
    await settle(toast);
    expect(text(toast)).toBeUndefined();
  });
});
