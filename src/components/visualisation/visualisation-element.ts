import { LitElement } from 'lit';
import { property } from 'lit/decorators.js';
import type { AudioAnimation } from './audio-animation';

/** A visualisation of what plays from `source`, as an element. The page that
 * it is on gives it its place and size. */
export abstract class VisualisationElement extends LitElement {
  @property({ attribute: false })
  source: MediaElementAudioSourceNode | undefined;
  protected animation: AudioAnimation | undefined;

  /** Starts drawing the source in what was rendered. */
  protected abstract startAnimation(
    source: MediaElementAudioSourceNode,
  ): AudioAnimation;

  connectedCallback() {
    super.connectedCallback();
    // back on the page: start again
    this.requestUpdate();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.stop();
  }
  protected updated() {
    this.stop();
    if (this.source && this.isConnected) {
      this.animation = this.startAnimation(this.source);
    }
  }
  private stop() {
    this.animation?.destroy();
    this.animation = undefined;
  }
}
