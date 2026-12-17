import { describe, expect, it } from 'vitest';
import { foldText, matchesFilter } from './text-filter';

describe('text filter', () => {
  it('folds case and accents away', () => {
    expect(foldText('Beyoncé ÅRE')).toBe('beyonce are');
  });

  it('matches any part of the text, ignoring case and accents', () => {
    expect(matchesFilter('Beyoncé', 'YONCE')).toBe(true);
    expect(matchesFilter('Motörhead', 'otörh')).toBe(true);
    expect(matchesFilter('ABBA', 'queen')).toBe(false);
  });

  it('matches everything with an empty filter', () => {
    expect(matchesFilter('anything', '')).toBe(true);
  });
});
