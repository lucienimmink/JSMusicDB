// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { layerTakesBack, showModalDialog, takeBack } from './open-layers';

const traverseTo = vi.fn(() => ({
  committed: Promise.resolve(),
  finished: Promise.resolve(),
}));

const navigate = ({
  cancelable = true,
  ...fields
}: { cancelable?: boolean; [field: string]: unknown } = {}) => {
  let handler: (() => Promise<void>) | undefined;
  const event = Object.assign(new Event('navigate', { cancelable }), {
    canIntercept: true,
    navigationType: 'traverse',
    destination: { index: 1, key: 'before' },
    intercept: vi.fn((options: { handler?: () => Promise<void> }) => {
      handler = options.handler;
    }),
    ...fields,
  });
  const taken = layerTakesBack(event as unknown as NavigateEvent);
  return { event, taken, handle: () => handler?.() };
};

const open = (back?: () => boolean) => {
  const dialog = document.createElement('dialog');
  document.body.append(dialog);
  showModalDialog(dialog, back);
  return dialog;
};

describe('Back while a dialog is open', () => {
  beforeEach(() => {
    vi.stubGlobal('navigation', {
      currentEntry: { index: 2, key: 'here' },
      traverseTo,
    });
  });
  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    traverseTo.mockClear();
  });

  it('closes the dialog on top, and leaves the page', () => {
    const below = open();
    const top = open();
    const { event, taken } = navigate();
    expect(taken).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect([below.open, top.open]).toEqual([true, false]);
    navigate();
    expect(below.open).toBe(false);
    expect(navigate().taken).toBe(false);
  });

  it('goes back inside the dialog first', () => {
    let subpage = true;
    const dialog = open(() => {
      const was = subpage;
      subpage = false;
      return was;
    });
    navigate();
    expect(dialog.open).toBe(true);
    navigate();
    expect(dialog.open).toBe(false);
  });

  it('closes a sheet under the dialog after it', () => {
    let sheet = true;
    takeBack({ isOpen: () => sheet, back: () => (sheet = false) });
    const dialog = open();
    navigate();
    expect([sheet, dialog.open]).toEqual([true, false]);
    navigate();
    expect(sheet).toBe(false);
    expect(navigate().taken).toBe(false);
  });

  it('returns to the page when the browser does not let it stop Back', async () => {
    const dialog = open();
    const { event, taken, handle } = navigate({ cancelable: false });
    expect(taken).toBe(true);
    expect(event.intercept).toHaveBeenCalled();
    expect(dialog.open).toBe(false);
    await handle();
    expect(traverseTo).toHaveBeenCalledWith('here');
    // the way there shows nothing either
    expect(navigate({ destination: { index: 2, key: 'here' } }).taken).toBe(
      true,
    );
    expect(navigate().taken).toBe(false);
  });

  it('leaves Forward and links alone', () => {
    const dialog = open();
    expect(navigate({ destination: { index: 3, key: 'next' } }).taken).toBe(
      false,
    );
    expect(navigate({ navigationType: 'push' }).taken).toBe(false);
    expect(dialog.open).toBe(true);
  });
});
