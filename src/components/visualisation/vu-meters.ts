import { html, svg } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import vuMeters from '../../styles/vu-meters';
import { VisualisationElement } from './visualisation-element';
import { VuLevels, vuPosition } from './vu-levels';

export type VuLook = 'modern' | 'classic';

/** A dial of 200 by 120, with its scale on a circle about (100, cy). */
interface Dial {
  cy: number;
  r: number;
  /** How many degrees the scale covers, about the middle of the dial. */
  sweep: number;
}
const MODERN: Dial = { cy: 102, r: 82, sweep: 180 };
const CLASSIC: Dial = { cy: 125, r: 84, sweep: 90 };

const MODERN_MARKS = [-20, -10, -5, 0, 3];
const CLASSIC_MARKS = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3];

/** Where a level in VU is on the dial, in degrees from the top. */
const angle = ({ sweep }: Dial, vu: number) => (vuPosition(vu) - 0.5) * sweep;

/** An arc of the scale. With 360 as its length it is in degrees, which start
 * at three o'clock; the CSS may set another length. */
const arc = (dial: Dial, className: string, from: number, to: number) =>
  svg`<circle
    class=${className}
    cx="100"
    cy=${dial.cy}
    r=${dial.r}
    pathLength="360"
    stroke-dasharray="${to - from} 360"
    transform="rotate(${from - 90} 100 ${dial.cy})"
  />`;

/**
 * Two VU meters, for the left and the right channel: modern ones, in the
 * colours of the app, or classic analogue ones with a needle. Their
 * `.reading` gets --level and --peak, and the CSS does the rest.
 */
@customElement('vu-meters')
export class VuMeters extends VisualisationElement {
  @property({ reflect: true })
  look: VuLook = 'modern';

  static styles = [vuMeters];

  protected startAnimation(source: MediaElementAudioSourceNode) {
    return new VuLevels(source, this, [
      ...this.renderRoot.querySelectorAll<SVGElement>('.reading'),
    ]);
  }
  private renderModern(channel: string) {
    const start = -MODERN.sweep / 2;
    const zero = angle(MODERN, 0);
    const end = MODERN.sweep / 2;
    return html`<svg viewBox="0 0 200 120" aria-hidden="true">
      <rect class="face" width="200" height="120" rx="12" />
      ${arc(MODERN, 'track', start, zero)}
      ${arc(MODERN, 'track over', zero, end)}
      <g class="reading">
        ${arc(MODERN, 'level over', zero, end)}
        ${arc(MODERN, 'level', start, end)}
        <line
          class="peak"
          x1="100"
          x2="100"
          y1=${MODERN.cy - MODERN.r - 6}
          y2=${MODERN.cy - MODERN.r + 6}
        />
      </g>
      ${MODERN_MARKS.map(vu => {
        const turn = angle(MODERN, vu);
        return svg`<g transform="rotate(${turn} 100 ${MODERN.cy})">
          <text
            class=${vu > 0 ? 'mark over' : 'mark'}
            transform="translate(100 41) rotate(${-turn})"
            dy="0.35em"
          >${vu > 0 ? `+${vu}` : vu}</text>
        </g>`;
      })}
      <text class="channel" x="100" y="92">${channel}</text>
      <text class="unit" x="100" y="106">VU</text>
    </svg>`;
  }
  private renderClassic(channel: string) {
    const zero = angle(CLASSIC, 0);
    const end = CLASSIC.sweep / 2;
    return html`<svg viewBox="0 0 200 120" aria-hidden="true">
      <rect class="face" width="200" height="120" rx="8" />
      ${arc(CLASSIC, 'scale', -end, zero)}
      ${arc(CLASSIC, 'scale over', zero, end)}
      ${CLASSIC_MARKS.map(
        vu =>
          svg`<g
            class=${vu > 0 ? 'mark over' : 'mark'}
            transform="rotate(${angle(CLASSIC, vu)} 100 ${CLASSIC.cy})"
          >
            <line x1="100" x2="100" y1="41" y2="34" />
            <text x="100" y="30">${Math.abs(vu)}</text>
          </g>`,
      )}
      <text class="unit" x="100" y="78">VU</text>
      <text class="channel" x="14" y="108">${channel}</text>
      <g class="reading">
        <line class="needle" x1="100" x2="100" y1="117" y2="37" />
      </g>
      <path class="pivot" d="M78 120a22 18 0 0 1 44 0z" />
    </svg>`;
  }
  render() {
    return this.look === 'classic'
      ? html`${this.renderClassic('L')} ${this.renderClassic('R')}`
      : html`${this.renderModern('L')} ${this.renderModern('R')}`;
  }
}
