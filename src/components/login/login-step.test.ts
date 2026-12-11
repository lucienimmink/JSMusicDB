// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionContext } from '../../services/contexts';
import { SessionService } from '../../services/session-service';
import { CLOSE_LOGIN_PREVIEW } from '../../utils/login-preview';
import { LoginError, LoginStep, entryRow } from './login-step';

const calls: string[] = [];
let outcome: 'ok' | 'rejected' | 'broken' = 'ok';

@customElement('test-login-step')
class TestLoginStep extends LoginStep {
  protected readonly account = 'lastfm';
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

class TestRoot extends HTMLElement {}
customElements.define('login-step-test-root', TestRoot);

const changed = vi.fn();

async function mount(preview = false) {
  const root = new TestRoot();
  const session = new SessionService();
  session.on('account-change', detail => changed(detail));
  new ContextProvider(root, { context: sessionContext, initialValue: session });
  document.body.append(root);
  const step = new TestLoginStep();
  step.preview = preview;
  root.attachShadow({ mode: 'open' }).append(step);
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
    changed.mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('checks the form, saves and tells the session', async () => {
    const step = await mount();
    step.shadowRoot!.querySelector('form')!.requestSubmit();
    await vi.waitFor(() =>
      expect(changed).toHaveBeenCalledWith({ account: 'lastfm' }),
    );
    expect(calls).toEqual(['check abc', 'save']);
    // stays busy until the app moves on to the next step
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
    expect(changed).not.toHaveBeenCalled();
  });

  it('hides the message of any other error', async () => {
    outcome = 'broken';
    const step = await mount();
    await submit(step);
    expect(step.error).toBe('Something went wrong. Please try again.');
  });

  it('skips and tells the session', async () => {
    const step = await mount();
    skipButton(step).click();
    await vi.waitFor(() =>
      expect(changed).toHaveBeenCalledWith({ account: 'lastfm' }),
    );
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
    expect(changed).not.toHaveBeenCalled();
  });
});
