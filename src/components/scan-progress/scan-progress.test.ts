// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './scan-progress';
import type { ScanProgress } from './scan-progress';

const mount = async (progress?: number) => {
  const element = document.createElement('scan-progress') as ScanProgress;
  element.progress = progress;
  document.body.append(element);
  await element.updateComplete;
  return element;
};

describe('<scan-progress>', () => {
  it('shows how far the scan is, on its button and in its popover', async () => {
    const element = await mount(42);
    const root = element.shadowRoot!;
    const button = root.querySelector('.menu-button')!;
    expect(button.getAttribute('aria-label')).toBe(
      'Updating your collection, 42%',
    );
    expect(button.getAttribute('popovertarget')).toBe('scan-progress');
    expect(root.querySelector('.bar')!.getAttribute('stroke-dashoffset')).toBe(
      '58',
    );
    expect(root.querySelector('progress')!.getAttribute('value')).toBe('42');
    expect(root.querySelector('.subtitle')!.textContent).toContain('42% done');
    element.remove();
  });

  it('spins while the server gives no percentage', async () => {
    const element = await mount(undefined);
    const root = element.shadowRoot!;
    expect(root.querySelector('loading-indicator')).not.toBeNull();
    expect(root.querySelector('.ring')).toBeNull();
    // an indeterminate progress bar has no value
    expect(root.querySelector('progress')!.hasAttribute('value')).toBe(false);
    expect(root.querySelector('.menu-button')!.getAttribute('aria-label')).toBe(
      'Updating your collection',
    );
    element.remove();
  });
});
