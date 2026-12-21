// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { LitElement, html } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';
import { playerContext } from './contexts';
import {
  PlayerService,
  type PlayerTrack,
  type PlayerTrackUpdate,
} from './player-service';
import { ServiceConsumer } from './service-consumer';
import { OpenTrackInfoEvent } from '../components/track/track-info-event';
import '../components/track/track';

const fakeTrack = (fields: Partial<PlayerTrack>) => fields as PlayerTrack;

class TrackStatus extends LitElement {
  track: any = null;
  readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.on(
        'track-update',
        ({ track }: PlayerTrackUpdate) => {
          this.track = track;
          this.requestUpdate();
        },
        { signal },
      );
    },
  );
  render() {
    return html`<span>${this.track?.title ?? 'idle'}</span>`;
  }
}
customElements.define('track-status-test', TrackStatus);

class ProviderRoot extends HTMLElement {
  readonly provider = new ContextProvider(this, {
    context: playerContext,
    initialValue: new PlayerService(),
  });
}
customElements.define('player-provider-test', ProviderRoot);

const mount = async <T extends HTMLElement>(tag: string) => {
  const root = new ProviderRoot();
  document.body.append(root);
  const shadow = root.attachShadow({ mode: 'open' });
  const element = document.createElement(tag) as T & LitElement;
  shadow.append(element);
  await element.updateComplete;
  return { root, element, player: root.provider.value };
};

describe('ServiceConsumer', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('re-renders a Lit consumer when the provided service publishes state', async () => {
    const { element, player } = await mount<TrackStatus>('track-status-test');

    player.publishTrackUpdate({ track: fakeTrack({ title: 'Come Together' }) });
    await element.updateComplete;

    expect(element.shadowRoot?.textContent).toContain('Come Together');
  });

  it('removes listeners on disconnect and re-attaches on reconnect', async () => {
    const { root, element, player } =
      await mount<TrackStatus>('track-status-test');

    element.remove();
    player.publishTrackUpdate({ track: fakeTrack({ title: 'Something' }) });
    expect(element.track).toBeNull();

    root.shadowRoot!.append(element);
    player.publishTrackUpdate({ track: fakeTrack({ title: 'Octopus' }) });
    expect(element.track?.title).toBe('Octopus');
  });

  it('moves listeners to a new service instance when the provider swaps it', async () => {
    const { root, element, player } =
      await mount<TrackStatus>('track-status-test');
    const replacement = new PlayerService();

    root.provider.setValue(replacement);
    player.publishTrackUpdate({ track: fakeTrack({ title: 'Old' }) });
    expect(element.track).toBeNull();

    replacement.publishTrackUpdate({ track: fakeTrack({ title: 'New' }) });
    expect(element.track?.title).toBe('New');
    expect(element.playback.value).toBe(replacement);
  });

  it('sets up once a service that loads later is provided', async () => {
    const { root, element } = await mount<TrackStatus>('track-status-test');
    // the provider had nothing yet when the consumer connected
    root.provider.setValue(undefined as unknown as PlayerService);
    expect(element.playback.value).toBeUndefined();

    const loaded = new PlayerService();
    root.provider.setValue(loaded);
    loaded.publishTrackUpdate({ track: fakeTrack({ title: 'Sun King' }) });
    expect(element.track?.title).toBe('Sun King');
  });

  it('updates track rows from player notifications', async () => {
    const { element, player } = await mount<any>('track-in-list');
    element.track = { id: 'a', title: 'Here Comes the Sun', duration: 1000 };
    await element.updateComplete;

    player.publishTrackUpdate({
      track: { ...element.track, isPlaying: true, position: 500 },
    });
    await element.updateComplete;

    expect(element.track.isPlaying).toBe(true);
    expect(element.isActive).toBe(true);
  });
});

describe('OpenTrackInfoEvent', () => {
  it('crosses shadow DOM boundaries up to the app root', async () => {
    const { root, element } = await mount<any>('track-in-list');
    const track = fakeTrack({ id: 'a', title: 'Because', duration: 1000 });
    element.track = track;
    await element.updateComplete;
    const received: unknown[] = [];
    root.addEventListener(OpenTrackInfoEvent.eventName, event =>
      received.push((event as OpenTrackInfoEvent).track),
    );
    document.addEventListener(OpenTrackInfoEvent.eventName, event =>
      received.push((event as OpenTrackInfoEvent).track),
    );

    element.dispatchEvent(new OpenTrackInfoEvent(track));

    expect(received).toEqual([track, track]);
  });
});
