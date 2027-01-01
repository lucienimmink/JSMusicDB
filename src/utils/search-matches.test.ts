import { describe, expect, it } from 'vitest';
import { searchMatches } from './search-matches';

const marked = (text: string, query: string) =>
  searchMatches(text, query).map(([start, end]) => text.slice(start, end));

describe('searchMatches', () => {
  it.each([
    ['The Source', 'sour', ['Sour']],
    ['The Source', 'source the', ['The', 'Source']],
    ['Motörhead', 'motorh', ['Motörh']],
    ['Moto\u0308rhead', 'moto', ['Moto\u0308']],
    ['Røyksopp', 'roy', ['Røy']],
    ['Æon', 'aeon', ['Æon']],
    ["Don't Stop", 'dont', ["Don't"]],
    ['AC/DC', 'ac/dc', ['AC', 'DC']],
    ['Simon & Garfunkel', 'and', ['&']],
    ['東京事変', '東京', ['東京']],
  ])('finds in %s what %s is about', (text, query, expected) => {
    expect(marked(text, query)).toEqual(expected);
  });

  it('marks the start of words, and inside them only when none starts so', () => {
    expect(marked('Another Anthem, Banana', 'an')).toEqual(['An', 'An']);
    expect(marked('Banana', 'nana')).toEqual(['nana']);
  });

  it('marks nothing for a typo, nor without letters', () => {
    expect(marked('Metallica', 'metalica')).toEqual([]);
    expect(marked('!!!', '!!!')).toEqual([]);
    expect(marked('Metallica', '')).toEqual([]);
  });
});
