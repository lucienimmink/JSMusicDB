// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { findStickyHeader, groupEdges } from './virtual-scroll';

type Item = { header: string } | { name: string };
const isHeader = (item: Item) => 'header' in item;

const items: Item[] = [
  { header: 'A' },
  { name: 'a1' },
  { name: 'a2' },
  { name: 'a3' },
  { header: 'B' },
  { name: 'b1' },
  { name: 'b2' },
  { name: 'b3' },
  { header: 'C' },
  { name: 'c1' },
];

const rect = (top: number) => ({ top }) as DOMRect;

const setup = (rows: [number, number][], pinnedTop = 100, height = 60) => {
  const virtualizer = document.createElement('div');
  for (const [index, top] of rows) {
    const row = document.createElement('li');
    row.dataset.index = String(index);
    if (isHeader(items[index])) row.classList.add('header');
    row.getBoundingClientRect = () => rect(top);
    virtualizer.append(row);
  }
  const pinned = document.createElement('li');
  pinned.getBoundingClientRect = () => rect(pinnedTop);
  const inner = document.createElement('div');
  inner.className = 'header';
  Object.defineProperty(inner, 'offsetHeight', { value: height });
  pinned.append(inner);
  return { virtualizer, pinned };
};

describe('findStickyHeader', () => {
  it('pins the last header that scrolled past the pinned slot', () => {
    const { virtualizer, pinned } = setup([
      [3, -40],
      [4, 30],
      [5, 90],
      [6, 160],
      [7, 230],
      [8, 300],
    ]);
    expect(findStickyHeader(virtualizer, pinned, items, isHeader)).toEqual({
      index: 4,
      offset: 0,
    });
  });

  it('walks back through the data when the owning header is not rendered', () => {
    const { virtualizer, pinned } = setup([
      [5, -50],
      [6, 20],
      [7, 90],
      [8, 300],
    ]);
    expect(findStickyHeader(virtualizer, pinned, items, isHeader).index).toBe(
      4,
    );
  });

  it('lets the next header push the pinned one up', () => {
    const { virtualizer, pinned } = setup([
      [6, 20],
      [7, 90],
      [8, 140],
    ]);
    expect(findStickyHeader(virtualizer, pinned, items, isHeader)).toEqual({
      index: 4,
      offset: -20,
    });
  });

  it('shows the first header while the list has not scrolled yet', () => {
    const { virtualizer, pinned } = setup(
      [
        [0, 150],
        [1, 210],
      ],
      150,
    );
    expect(findStickyHeader(virtualizer, pinned, items, isHeader)).toEqual({
      index: 0,
      offset: 0,
    });
  });

  it('returns nothing without a virtualizer or pinned slot', () => {
    expect(findStickyHeader(undefined, undefined, items, isHeader)).toEqual({
      index: undefined,
      offset: 0,
    });
  });
});

describe('groupEdges', () => {
  it('marks the first and last row under each heading', () => {
    expect(groupEdges(items, 1, isHeader)).toBe('first');
    expect(groupEdges(items, 2, isHeader)).toBe('');
    expect(groupEdges(items, 3, isHeader)).toBe('last');
    // the only row of the last group is both
    expect(groupEdges(items, 9, isHeader)).toBe('first last');
  });
});
