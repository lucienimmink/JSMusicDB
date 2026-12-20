import { html } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import spectrumAnalyser from '../../styles/spectrum-analyser';
import { SpectrumBars, type SpectrumLook } from './spectrum-bars';
import { VisualisationElement } from './visualisation-element';

/** The spectrum of what plays: bars in the accent colour, or classic LEDs. */
@customElement('spectrum-analyser')
export class SpectrumAnalyser extends VisualisationElement {
  @property({ reflect: true })
  look: SpectrumLook = 'bars';
  @query('canvas')
  private canvas!: HTMLCanvasElement;

  static styles = [spectrumAnalyser];

  constructor() {
    super();
    // the colour has a transition, so that this tells when it changed
    this.addEventListener('transitionend', event => {
      if (event.propertyName === 'color') this.animation?.refreshStyle();
    });
  }
  protected startAnimation(source: MediaElementAudioSourceNode) {
    return new SpectrumBars(source, this.canvas, this.look);
  }
  render() {
    return html`<canvas></canvas>`;
  }
}
