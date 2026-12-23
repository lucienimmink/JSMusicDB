// @vitest-environment happy-dom
import { render } from 'lit';
import { describe, expect, it } from 'vitest';
import { compareTable } from './compare-table';

describe('compareTable', () => {
  it('shows both copies per row, and marks and says the better one', () => {
    const root = document.createElement('div');
    render(
      compareTable([
        {
          label: 'Bitrate',
          dropped: '1411 kbps',
          collection: '320 kbps',
          better: 'dropped',
        },
        { label: 'Length', dropped: '4:12', collection: '4:12' },
      ]),
      root,
    );
    const rows = [...root.querySelectorAll('tbody tr')];
    expect(rows.map(row => row.querySelector('th')?.textContent)).toEqual([
      'Bitrate',
      'Length',
    ]);
    const [dropped, collection] = rows[0].querySelectorAll('td');
    expect(dropped.className).toBe('better');
    expect(dropped.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '1411 kbps (better)',
    );
    expect(collection.className).toBe('');
    expect(collection.textContent?.trim()).toBe('320 kbps');
    expect(rows[1].querySelector('.better')).toBeNull();
  });
});
