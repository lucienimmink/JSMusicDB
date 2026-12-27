// @vitest-environment happy-dom
import { render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { numberRow } from './rows';

const mount = (value: number, step: number | 'any' = 1) => {
  const onChange = vi.fn();
  render(
    numberRow({
      name: 'length',
      title: 'Length',
      value,
      min: 10,
      max: 12,
      step,
      onChange,
    }),
    document.body,
  );
  const press = (which: 'up' | 'down') =>
    document.querySelector<HTMLButtonElement>(`.step.${which}`)!.click();
  return { input: document.querySelector('input')!, onChange, press };
};

describe('numberRow', () => {
  afterEach(() => render(null, document.body));

  it.each([1, 'any'] as const)(
    'steps within its limits, and tells of each change (step %s)',
    step => {
      const { input, onChange, press } = mount(11, step);
      press('up');
      expect(input.value).toBe('12');
      press('up');
      expect(input.value).toBe('12');
      expect(onChange).toHaveBeenCalledTimes(1);
      press('down');
      expect(input.value).toBe('11');
      expect(onChange).toHaveBeenCalledTimes(2);
    },
  );

  it('does nothing while it is disabled', () => {
    const { input, onChange, press } = mount(11);
    input.disabled = true;
    press('up');
    expect(input.value).toBe('11');
    expect(onChange).not.toHaveBeenCalled();
  });
});
