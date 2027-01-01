// @vitest-environment happy-dom
import { render } from 'lit';
import { describe, expect, it, vi } from 'vitest';
import { entryRow } from './entry-row';

const mount = (template: unknown) => {
  const root = document.createElement('div');
  render(template, root);
  return {
    root,
    input: root.querySelector('input')!,
    label: root.querySelector('label')!,
  };
};

describe('entryRow', () => {
  it('can wrap long text, and is still one line', () => {
    const onInput = vi.fn();
    const onKeydown = vi.fn();
    const { root } = mount(
      entryRow({
        id: 'pattern',
        label: 'Pattern',
        value: 'a',
        wrap: true,
        onInput,
        onKeydown,
      }),
    );
    const field = root.querySelector('textarea')!;
    expect(field.value).toBe('a');
    expect(root.querySelector('input')).toBeNull();

    const enter = new KeyboardEvent('keydown', {
      key: 'Enter',
      cancelable: true,
    });
    field.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(onKeydown).toHaveBeenCalledOnce();

    // pasted
    field.value = 'one/\r\ntwo\n';
    field.dispatchEvent(new Event('input'));
    expect(field.value).toBe('one/two');
    expect(onInput).toHaveBeenCalledOnce();
  });

  it('is a text field named after its id, its label tied to it, autocomplete off', () => {
    const { input, label } = mount(entryRow({ id: 'feed', label: 'Feed' }));
    expect(input.type).toBe('text');
    expect(input.name).toBe('feed');
    expect(input.required).toBe(false);
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.hasAttribute('aria-invalid')).toBe(false);
    expect(label.htmlFor).toBe('feed');
    expect(label.textContent).toBe('Feed');
  });

  it('takes what a field needs, and calls back on change, input and keys', () => {
    const onChange = vi.fn();
    const onInput = vi.fn();
    const onKeydown = vi.fn();
    const { root, input } = mount(
      entryRow({
        id: 'password',
        name: 'pass',
        label: 'Password',
        type: 'password',
        value: 'secret',
        required: true,
        maxLength: 10,
        autocomplete: 'current-password',
        describedby: 'hint',
        invalid: true,
        onChange,
        onInput,
        onKeydown,
        suffix: 'apply',
      }),
    );
    expect(input.name).toBe('pass');
    expect(input.type).toBe('password');
    expect(input.value).toBe('secret');
    expect(input.required).toBe(true);
    expect(input.maxLength).toBe(10);
    expect(input.getAttribute('autocomplete')).toBe('current-password');
    expect(input.getAttribute('aria-describedby')).toBe('hint');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(root.textContent).toContain('apply');

    input.dispatchEvent(new Event('change'));
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(onChange).toHaveBeenCalledOnce();
    expect(onInput).toHaveBeenCalledOnce();
    expect(onKeydown).toHaveBeenCalledOnce();
  });
});
