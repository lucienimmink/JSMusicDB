/**
 * Keyboard handling for a listbox whose items are not all options, such as a
 * list with letter or disc headings. It only works out what a key means; the
 * caller keeps the active index and focus.
 */
export interface ListboxModel {
  /** Every item of the list, options and headings. */
  readonly length: number;
  isOption(index: number): boolean;
  /** The text type-to-find matches against. */
  labelAt(index: number): string;
}

export type ListboxAction =
  | { type: 'move'; index: number }
  | { type: 'activate'; index: number }
  | { type: 'next' }
  | { type: 'previous' };

const step = (model: ListboxModel, from: number, by: 1 | -1) => {
  for (let i = from + by; i >= 0 && i < model.length; i += by) {
    if (model.isOption(i)) return i;
  }
  return -1;
};

export const firstOption = (model: ListboxModel) => step(model, -1, 1);
const lastOption = (model: ListboxModel) => step(model, model.length, -1);

/** Finds the next option, after `from`, whose label starts with `query`. */
export const findByPrefix = (
  model: ListboxModel,
  query: string,
  from: number,
) => {
  const prefix = query.toLocaleLowerCase();
  for (let offset = 1; offset <= model.length; offset++) {
    const index = (from + offset + model.length) % model.length;
    if (
      model.isOption(index) &&
      model.labelAt(index).toLocaleLowerCase().startsWith(prefix)
    ) {
      return index;
    }
  }
  return -1;
};

const TYPE_AHEAD_RESET = 700;

/** Turns key presses into listbox actions, with type-to-find. */
export class ListboxKeys {
  private query = '';
  private lastKey = 0;

  action(
    event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'>,
    model: ListboxModel,
    active: number,
  ): ListboxAction | undefined {
    if (event.altKey || event.ctrlKey || event.metaKey) return undefined;
    const current =
      active >= 0 && active < model.length && model.isOption(active)
        ? active
        : -1;
    const move = (index: number): ListboxAction | undefined =>
      index === -1 ? undefined : { type: 'move', index };
    switch (event.key) {
      case 'ArrowDown':
        return move(
          current === -1 ? firstOption(model) : step(model, current, 1),
        );
      case 'ArrowUp':
        return move(
          current === -1 ? lastOption(model) : step(model, current, -1),
        );
      case 'Home':
        return move(firstOption(model));
      case 'End':
        return move(lastOption(model));
      case 'PageDown':
        return move(this.page(model, current, 1));
      case 'PageUp':
        return move(this.page(model, current, -1));
      case 'Enter':
      case ' ':
        if (event.key === ' ' && this.typing())
          return this.find(model, ' ', current);
        return current === -1
          ? undefined
          : { type: 'activate', index: current };
      case 'ArrowRight':
        return { type: 'next' };
      case 'ArrowLeft':
        return { type: 'previous' };
    }
    if (event.key.length === 1) return this.find(model, event.key, current);
    return undefined;
  }

  private typing() {
    return this.query !== '' && Date.now() - this.lastKey < TYPE_AHEAD_RESET;
  }

  private find(model: ListboxModel, key: string, current: number) {
    const now = Date.now();
    this.query = now - this.lastKey < TYPE_AHEAD_RESET ? this.query + key : key;
    this.lastKey = now;
    // keep the current match while it still fits, as in native lists
    const from = this.query.length > 1 ? current - 1 : current;
    const index = findByPrefix(model, this.query, from);
    return index === -1 ? undefined : ({ type: 'move', index } as const);
  }

  private page(model: ListboxModel, from: number, by: 1 | -1) {
    let index = from === -1 ? firstOption(model) : from;
    for (let i = 0; i < 10; i++) {
      const next = step(model, index, by);
      if (next === -1) break;
      index = next;
    }
    return index;
  }
}
