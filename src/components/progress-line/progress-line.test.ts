// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './progress-line';

const mount = async (value?: number, max?: number) => {
  const element = document.createElement('progress-line');
  element.value = value;
  if (max !== undefined) element.max = max;
  document.body.append(element);
  await element.updateComplete;
  return element.shadowRoot!.querySelector<HTMLElement>('[role=progressbar]')!;
};

describe('<progress-line>', () => {
  it('says and shows how far it is, of any total', async () => {
    const bar = await mount(50, 200);
    expect(bar.getAttribute('aria-valuenow')).toBe('25');
    expect(bar.style.getPropertyValue('--done')).toBe('25');
    expect(bar.classList.contains('unknown')).toBe(false);
    expect((await mount(300, 200)).getAttribute('aria-valuenow')).toBe('100');
  });

  it('moves, without a number, when that is not known', async () => {
    const bar = await mount();
    expect(bar.classList.contains('unknown')).toBe(true);
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
  });
});
