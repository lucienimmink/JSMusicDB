import { describe, expect, it, vi } from 'vitest';
import { ListboxKeys, findByPrefix, type ListboxModel } from './listbox';

// '#A' and '#B' are headings; the rest are options
const items = ['#A', 'ABBA', 'AC/DC', 'Adele', '#B', 'Beck', 'Blur'];
const model: ListboxModel = {
  length: items.length,
  isOption: index => !items[index].startsWith('#'),
  labelAt: index => items[index],
};
const key = (k: string, modifiers: { ctrlKey?: boolean } = {}) => ({
  key: k,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  ...modifiers,
});

describe('listbox keys', () => {
  it('moves between options, skipping headings', () => {
    const keys = new ListboxKeys();
    expect(keys.action(key('ArrowDown'), model, -1)).toEqual({
      type: 'move',
      index: 1,
    });
    expect(keys.action(key('ArrowDown'), model, 3)).toEqual({
      type: 'move',
      index: 5,
    });
    expect(keys.action(key('ArrowUp'), model, 5)).toEqual({
      type: 'move',
      index: 3,
    });
    expect(keys.action(key('ArrowUp'), model, 1)).toBeUndefined();
    expect(keys.action(key('End'), model, 1)).toEqual({
      type: 'move',
      index: 6,
    });
    expect(keys.action(key('Home'), model, 6)).toEqual({
      type: 'move',
      index: 1,
    });
  });

  it('activates with Enter or Space, and moves between columns', () => {
    const keys = new ListboxKeys();
    expect(keys.action(key('Enter'), model, 2)).toEqual({
      type: 'activate',
      index: 2,
    });
    expect(keys.action(key(' '), model, 2)).toEqual({
      type: 'activate',
      index: 2,
    });
    expect(keys.action(key('ArrowRight'), model, 2)).toEqual({ type: 'next' });
    expect(keys.action(key('ArrowLeft'), model, 2)).toEqual({
      type: 'previous',
    });
  });

  it('finds an option by typing the start of its name', () => {
    vi.useFakeTimers();
    const keys = new ListboxKeys();
    expect(keys.action(key('b'), model, 1)).toEqual({ type: 'move', index: 5 });
    vi.advanceTimersByTime(100);
    expect(keys.action(key('l'), model, 5)).toEqual({ type: 'move', index: 6 });
    vi.advanceTimersByTime(1000);
    expect(keys.action(key('a'), model, 6)).toEqual({ type: 'move', index: 1 });
    vi.useRealTimers();
  });

  it('ignores shortcuts with modifier keys', () => {
    expect(
      new ListboxKeys().action(key('a', { ctrlKey: true }), model, 1),
    ).toBeUndefined();
  });

  it('wraps around when finding by prefix', () => {
    expect(findByPrefix(model, 'ab', 5)).toBe(1);
    expect(findByPrefix(model, 'x', 1)).toBe(-1);
  });
});
