import { describe, expect, it } from 'vitest';
import { parseBlocks, parseInline, parseReferences } from './markdown';

const text = (value: string) => ({ kind: 'text', text: value });

describe('parseBlocks', () => {
  it('reads headings, and joins the lines of a paragraph', () => {
    expect(
      parseBlocks(['## One', '', 'A line', 'and more.', '### Two']),
    ).toEqual([
      { kind: 'heading', level: 2, text: 'One' },
      { kind: 'paragraph', text: 'A line and more.' },
      { kind: 'heading', level: 3, text: 'Two' },
    ]);
  });

  it('reads a list in a list, and text after it', () => {
    const paragraph = (value: string) => ({ kind: 'paragraph', text: value });
    expect(
      parseBlocks([
        '- One',
        '  goes on:',
        '  - in',
        '    it',
        '  - two',
        '- Two',
        'After',
      ]),
    ).toEqual([
      {
        kind: 'list',
        items: [
          [
            paragraph('One goes on:'),
            { kind: 'list', items: [[paragraph('in it')], [paragraph('two')]] },
          ],
          [paragraph('Two')],
        ],
      },
      paragraph('After'),
    ]);
  });

  it('leaves out the addresses given apart', () => {
    const lines = ['[1.0.0]: https://example.com/1'];
    expect(parseBlocks(lines)).toEqual([]);
    expect(parseReferences(lines).get('1.0.0')).toBe('https://example.com/1');
  });
});

describe('parseInline', () => {
  it('reads code, bold, italic and links, also in each other', () => {
    expect(parseInline('Use `a_b_c`, **_now_** or [_here_](x.md).')).toEqual([
      text('Use '),
      { kind: 'code', text: 'a_b_c' },
      text(', '),
      { kind: 'strong', content: [{ kind: 'em', content: [text('now')] }] },
      text(' or '),
      {
        kind: 'link',
        href: 'x.md',
        content: [{ kind: 'em', content: [text('here')] }],
      },
      text('.'),
    ]);
  });

  it('leaves underscores in a word, and brackets that are no link', () => {
    expect(parseInline('snake_case_name [sic]')).toEqual([
      text('snake_case_name [sic]'),
    ]);
  });
});
