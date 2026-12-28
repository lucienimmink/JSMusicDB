// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import type { ProgressLine } from '../components/progress-line/progress-line';
import { showLoadingProgress } from './loading-progress';

describe('showLoadingProgress', () => {
  afterEach(() => document.body.replaceChildren());

  it('shows the bar only while it is known how far loading is', () => {
    document.body.innerHTML =
      '<div class="loader"><progress-line hidden></progress-line></div>';
    const bar = document.querySelector<ProgressLine>('progress-line')!;

    showLoadingProgress(0.42);
    expect(bar.hidden).toBe(false);
    expect(bar.value).toBe(42);

    showLoadingProgress(undefined);
    expect(bar.hidden).toBe(true);
  });

  it('does nothing without the screen', () => {
    expect(() => showLoadingProgress(0.5)).not.toThrow();
  });
});
