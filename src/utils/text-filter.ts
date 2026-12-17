/** Text to match a filter against: lower case, without accents. */
export const foldText = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

/**
 * Whether a text contains what was typed in a filter, ignoring case and
 * accents: "beyonce" finds "Beyoncé". An empty filter matches everything.
 */
export const matchesFilter = (text: string, filter: string) =>
  !filter || foldText(text).includes(foldText(filter));
