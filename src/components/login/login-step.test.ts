// @vitest-environment happy-dom
import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLOSE_LOGIN_PREVIEW } from '../../utils/login-preview';
import { LoginError, LoginStep, entryRow } from './login-step';

const calls: string[] = [];
let outcome: 'ok' | 'rejected' | 'broken' = 'ok';

@customElement('test-login-step')
class TestLoginStep extends LoginStep {
  protected readonly heading = 'Test';
  protected readonly description = 'A test step';
  protected readonly submitLabel = 'Go';
  protected async check(form: FormData) {
    calls.push(`check ${form.get('token')}`);
    if (outcome === 'rejected') throw new LoginError('Nope');
    if (outcome === 'broken') throw new Error('internal detail');
    return async () => calls.push('save');
  }
  protected async skip() {
    calls.push('skip');
  }
  protected renderFields() {
    return entryRow({ id: 'token', label: 'Token', value: 'abc' });
  }
  protected renderInfo() {
    return html`<p>Info</p>`;
  }
}

const reload = vi.fn();

async function mount(preview = false) {
  const step = new TestLoginStep();
  step.preview = preview;
  document.body.append(step);
  await step.updateComplete;
  return step;
}

const submit = async (step: TestLoginStep) => {
  step.shadowRoot!.querySelector('form')!.requestSubmit();
  await vi.waitFor(() => expect(step.checking).toBe(false));
  await step.updateComplete;
};

const skipButton = (step: TestLoginStep) =>
  [...step.shadowRoot!.querySelectorAll('button')].find(
    b => b.textContent?.trim() === 'Skip',
  )!;

describe('LoginStep', () => {
  beforeEach(() => {
    calls.length = 0;
    outcome = 'ok';
    reload.mockReset();
    vi.stubGlobal('location', { ...window.location, reload });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('checks the form, saves and reloads', async () => {
    const step = await mount();
    step.shadowRoot!.querySelector('form')!.requestSubmit();
    await vi.waitFor(() => expect(reload).toHaveBeenCalled());
    expect(calls).toEqual(['check abc', 'save']);
    // stays busy until the page reloads
    expect(step.checking).toBe(true);
  });

  it('shows the message of a LoginError and saves nothing', async () => {
    outcome = 'rejected';
    const step = await mount();
    await submit(step);
    expect(step.shadowRoot!.querySelector('[role=alert]')?.textContent).toBe(
      'Nope',
    );
    expect(calls).toEqual(['check abc']);
    expect(reload).not.toHaveBeenCalled();
  });

  it('hides the message of any other error', async () => {
    outcome = 'broken';
    const step = await mount();
    await submit(step);
    expect(step.error).toBe('Something went wrong. Please try again.');
  });

  it('skips and reloads', async () => {
    const step = await mount();
    skipButton(step).click();
    await vi.waitFor(() => expect(reload).toHaveBeenCalled());
    expect(calls).toEqual(['skip']);
  });

  it('in a preview, checks but neither saves nor skips', async () => {
    const step = await mount(true);
    const closed = vi.fn();
    step.addEventListener(CLOSE_LOGIN_PREVIEW, closed);
    await submit(step);
    skipButton(step).click();
    expect(calls).toEqual(['check abc']);
    expect(closed).toHaveBeenCalledTimes(2);
    expect(reload).not.toHaveBeenCalled();
  });
});
