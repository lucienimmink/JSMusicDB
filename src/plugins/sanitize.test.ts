// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { sanitize } from './sanitize';

describe('sanitize', () => {
  it('keeps paragraphs, emphasis, lists and line breaks', () => {
    expect(
      sanitize(
        '<p>One <em>two</em><br><strong>three</strong></p><ul><li>x</li></ul>',
      ),
    ).toBe(
      '<p>One <em>two</em><br><strong>three</strong></p><ul><li>x</li></ul>',
    );
  });

  it('drops scripts, styles and their contents', () => {
    expect(
      sanitize('<p>Hi</p><script>alert(1)</script><style>p{}</style>'),
    ).toBe('<p>Hi</p>');
  });

  it('drops other tags and every attribute, keeping the text', () => {
    expect(
      sanitize(
        '<div class="x" onclick="alert(1)"><span style="color:red">Hello</span> <img src=x onerror=alert(1)></div>',
      ),
    ).toBe('Hello ');
  });

  it('keeps http(s) links, opening in a new tab', () => {
    expect(
      sanitize('<a href="https://www.last.fm/music/X" title="t">X</a>'),
    ).toBe(
      '<a href="https://www.last.fm/music/X" target="_blank" rel="noopener noreferrer">X</a>',
    );
  });

  it('turns other links into text', () => {
    expect(sanitize('<a href="javascript:alert(1)">click</a>')).toBe('click');
    expect(sanitize('<a href="/relative">here</a>')).toBe('here');
  });

  it('escapes text', () => {
    expect(sanitize('a &lt;b&gt; &amp; c')).toBe('a &lt;b&gt; &amp; c');
  });
});
