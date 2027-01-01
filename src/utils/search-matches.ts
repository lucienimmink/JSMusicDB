/** Letters that do not come apart into a base letter and a mark, as the search
 *  of the library reads them (names.ts of MusicDBCore). */
const FOLDED: Record<string, string> = {
  æ: 'ae',
  ð: 'd',
  đ: 'd',
  ħ: 'h',
  ł: 'l',
  ø: 'o',
  œ: 'oe',
  þ: 'th',
  ß: 'ss',
  '&': ' and ',
};
const APOSTROPHE = /['’‘`´]/;
const LETTER = /[\p{L}\p{N}]/u;

/** A character as the search compares it: '' for what it skips over. */
const fold = (character: string) => {
  const lower = character.toLowerCase();
  if (FOLDED[lower]) return FOLDED[lower];
  if (APOSTROPHE.test(lower)) return '';
  const base = lower.normalize('NFD').replace(/\p{M}/gu, '');
  return !base || LETTER.test(base) ? base : ' ';
};

/** The text as the search compares it, and where each of its letters is from. */
const foldText = (text: string) => {
  let folded = '';
  const places: { start: number; end: number }[] = [];
  let at = 0;
  for (const character of text) {
    const end = at + character.length;
    const letters = fold(character);
    const last = places.at(-1);
    // an accent of its own goes with the letter before it
    if (!letters && last) last.end = end;
    for (let i = 0; i < letters.length; i++) places.push({ start: at, end });
    folded += letters;
    at = end;
  }
  return { folded, places };
};

/**
 * Where a text has the words of a query, as [start, end]: at the start of its
 * words, or inside them where none starts with it. Case, accents and
 * punctuation do not count. Nothing for a result found in spite of a typo.
 */
export const searchMatches = (
  text: string,
  query: string,
): [start: number, end: number][] => {
  const { folded, places } = foldText(text);
  const words = new Set(foldText(query).folded.split(' ').filter(Boolean));
  const matches: [number, number][] = [];
  for (const word of words) {
    const found: number[] = [];
    for (
      let at = folded.indexOf(word);
      at >= 0;
      at = folded.indexOf(word, at + word.length)
    )
      found.push(at);
    const starts = found.filter(at => !at || folded[at - 1] === ' ');
    for (const at of starts.length ? starts : found)
      matches.push([places[at].start, places[at + word.length - 1].end]);
  }
  return matches.sort(([a], [b]) => a - b);
};

/** The name in `::highlight()`: see search-match.ts in the styles. */
const NAME = 'search-match';

/**
 * Marks the words of a query in what is on the page, without an element of
 * its own (the CSS Custom Highlight API). A browser without it marks nothing.
 */
export class SearchHighlight {
  private highlight?: Highlight;

  /** Marks the query in these elements, in place of what it marked before. */
  mark(elements: Iterable<Element>, query: string) {
    if (typeof Highlight === 'undefined' || !CSS.highlights) return;
    const highlight = new Highlight();
    for (const element of elements) {
      const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const node = texts.currentNode as Text;
        for (const [start, end] of searchMatches(node.data, query)) {
          const range = document.createRange();
          range.setStart(node, start);
          range.setEnd(node, end);
          highlight.add(range);
        }
      }
    }
    this.highlight = highlight;
    CSS.highlights.set(NAME, highlight);
  }

  clear() {
    // another page of results may have taken over
    if (this.highlight && CSS.highlights.get(NAME) === this.highlight)
      CSS.highlights.delete(NAME);
    this.highlight = undefined;
  }
}
