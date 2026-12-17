import { html, svg } from 'lit';
import { AUDIBLE, type Band } from '../../utils/eq/model';
import { logFrequencies, responseDb } from '../../utils/eq/response';

/** The rate the graph and the automatic preamp shown are worked out at. */
export const GRAPH_RATE = 48_000;

const WIDTH = 600;
const HEIGHT = 200;
const POINTS = 240;
const GRID_FREQUENCIES = [
  20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 20_000,
];

/** A frequency in a few characters: "105 Hz", "2.7 kHz". */
export const formatFrequency = (frequency: number) =>
  frequency >= 1000
    ? `${Number((frequency / 1000).toFixed(frequency >= 10_000 ? 0 : 1))} kHz`
    : `${Number(frequency.toFixed(frequency >= 100 ? 0 : 1))} Hz`;

const x = (frequency: number) =>
  (Math.log(frequency / AUDIBLE.min) / Math.log(AUDIBLE.max / AUDIBLE.min)) *
  WIDTH;

const path = (values: number[], frequencies: number[], range: number) =>
  values
    .map((db, i) => {
      const clamped = Math.max(-range, Math.min(range, db));
      const y = HEIGHT / 2 - (clamped / range) * (HEIGHT / 2);
      return `${i ? 'L' : 'M'}${x(frequencies[i]).toFixed(1)} ${y.toFixed(1)}`;
    })
    .join('');

/**
 * The bands' curve on a log frequency scale, 20 Hz to 20 kHz, with a 0 dB
 * line; the selected band's own curve is shown faintly. The dB range grows
 * in steps of 6 dB to fit the curve, from ±12 dB.
 */
/** The dB the graph shows above and below 0, for this curve. */
export const graphRange = (bands: readonly Band[], selected?: Band) =>
  rangeOf(curves(bands, selected));

const curves = (bands: readonly Band[], selected?: Band) => {
  const frequencies = logFrequencies(POINTS);
  return {
    frequencies,
    total: responseDb(bands, frequencies, GRAPH_RATE),
    own:
      selected && selected.enabled
        ? responseDb([selected], frequencies, GRAPH_RATE)
        : undefined,
  };
};

const rangeOf = ({ total, own }: ReturnType<typeof curves>) => {
  const top = Math.max(...total.map(Math.abs), ...(own ?? []).map(Math.abs));
  return Math.min(30, Math.max(12, Math.ceil(top / 6) * 6));
};

export const eqGraph = (bands: readonly Band[], selected?: Band) => {
  const all = curves(bands, selected);
  const { frequencies, total, own } = all;
  const range = rangeOf(all);
  const levels = [];
  for (let db = -range + 6; db < range; db += 6) levels.push(db);
  return svg`<svg
    class="eq-graph"
    viewBox="0 0 ${WIDTH} ${HEIGHT}"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    ${GRID_FREQUENCIES.map(
      f => svg`<line class="grid" x1=${x(f)} x2=${x(f)} y1="0" y2=${HEIGHT} />`,
    )}
    ${levels.map(db => {
      const y = HEIGHT / 2 - (db / range) * (HEIGHT / 2);
      return svg`<line class="grid ${db === 0 ? 'zero' : ''}" x1="0" x2=${WIDTH} y1=${y} y2=${y} />`;
    })}
    ${own ? svg`<path class="band-curve" d=${path(own, frequencies, range)} />` : ''}
    <path class="curve" d=${path(total, frequencies, range)} />
  </svg>`;
};

/** The labels a narrow graph keeps. */
const MAJOR = new Set([100, 1000, 10_000]);

/** The graph's scale, in HTML so its text does not stretch with the SVG. */
export const graphLabels = () =>
  GRID_FREQUENCIES.filter(f => f !== 20 && f !== 20_000).map(
    f =>
      html`<span
        class="graph-label ${MAJOR.has(f) ? '' : 'minor'}"
        style="inset-inline-start: ${((x(f) / WIDTH) * 100).toFixed(2)}%"
        >${formatFrequency(f).replace(' ', '')}</span
      >`,
  );
