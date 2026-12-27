// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { JumpEvent } from './jump-list';
import type { JumpList } from './jump-list';

// happy-dom may lack the modal dialog API
HTMLDialogElement.prototype.showModal ??= function () {};
HTMLDialogElement.prototype.close ??= function () {};

describe('<jump-list>', () => {
  it('lists the labels and fires a jump event for the one chosen', async () => {
    const list = document.createElement('jump-list') as JumpList;
    list.labels = ['A', 'B', 1999];
    document.body.append(list);
    await list.updateComplete;

    const buttons = [...list.shadowRoot!.querySelectorAll('button')];
    expect(buttons.map(button => button.textContent!.trim())).toEqual([
      'A',
      'B',
      '1999',
    ]);

    const jumps: string[] = [];
    list.addEventListener(JumpEvent.eventName, event =>
      jumps.push(event.label),
    );
    buttons[2].click();
    expect(jumps).toEqual(['1999']);
    list.remove();
  });

  it('knows where the heading is that it opens from', async () => {
    const list = document.createElement('jump-list') as JumpList;
    list.labels = ['A', 'B'];
    document.body.append(list);
    const heading = document.createElement('button');
    heading.getBoundingClientRect = () => ({ left: 24, bottom: 80 }) as DOMRect;
    await list.open('B', heading);
    expect(list.style.getPropertyValue('--from-x')).toBe('24px');
    expect(list.style.getPropertyValue('--from-y')).toBe('80px');
    list.remove();
  });

  it('keeps Tab focus inside, wrapping from the last label to the first', async () => {
    const list = document.createElement('jump-list') as JumpList;
    list.labels = ['A', 'B', 'C'];
    document.body.append(list);
    await list.updateComplete;
    const dialog = list.shadowRoot!.querySelector('dialog')!;
    const buttons = [...list.shadowRoot!.querySelectorAll('button')];
    const tab = (shiftKey = false) => {
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey,
        cancelable: true,
      });
      dialog.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const focused = () => list.shadowRoot!.activeElement;

    buttons[2].focus();
    expect(tab()).toBe(true);
    expect(focused()).toBe(buttons[0]);

    expect(tab(true)).toBe(true);
    expect(focused()).toBe(buttons[2]);

    // in the middle, Tab moves on as usual
    buttons[1].focus();
    expect(tab()).toBe(false);
    list.remove();
  });

  it('highlights and autofocuses the label it is opened on', async () => {
    const list = document.createElement('jump-list') as JumpList;
    list.labels = ['A', 'B', 'C'];
    document.body.append(list);
    await list.updateComplete;
    await list.open('B');

    const buttons = [...list.shadowRoot!.querySelectorAll('button')];
    expect(buttons.map(button => button.getAttribute('aria-current'))).toEqual([
      'false',
      'true',
      'false',
    ]);
    expect(buttons.map(button => button.hasAttribute('autofocus'))).toEqual([
      false,
      true,
      false,
    ]);
    list.remove();
  });
});
