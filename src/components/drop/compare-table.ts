import { css, html, nothing } from 'lit';
import type { CompareRow } from '../../utils/drop/compare';

type Copy = NonNullable<CompareRow['better']>;

const cell = (row: CompareRow, copy: Copy) =>
  html`<td class=${row.better === copy ? 'better' : ''}>
    ${row[copy]}${
      row.better === copy
        ? html`<span class="sr-only"> (better)</span>`
        : nothing
    }
  </td>`;

/** A dropped file and its copy in the collection side by side, the better
 * value of each row in bold, and said to a screen reader. */
export const compareTable = (rows: CompareRow[]) =>
  html`<table class="compare">
    <thead>
      <tr>
        <td></td>
        <th scope="col">Dropped file</th>
        <th scope="col">Collection</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map(
        row =>
          html`<tr>
            <th scope="row">${row.label}</th>
            ${cell(row, 'dropped')} ${cell(row, 'collection')}
          </tr>`,
      )}
    </tbody>
  </table>`;

/* The table's own layout; where it sits sets its spacing and size. */
export const compareTableStyles = css`
  table.compare {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
    th,
    td {
      text-align: start;
    }
    .better {
      font-weight: var(--strong-weight);
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
`;
