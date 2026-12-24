import { describe, expect, it } from 'vitest';
import { minifyCssTemplates, minifyCssTexts } from './minify-css-templates.mjs';

const minify = (...texts) => minifyCssTexts(texts);

describe('the CSS of a template', () => {
  it('loses its comments and needless white space', () => {
    expect(
      minify(`
        /* a card */
        .card,
        .row {
          color: red;
          margin: 0 auto;
        }`),
    ).toEqual(['.card,.row{color:red;margin:0 auto}']);
  });

  it('keeps the white space that means something', () => {
    const css =
      '.a .b :hover{width:calc(1px + 2px)}@media (width > 5px) and (hover){a{b:c}}';
    expect(minify(css)).toEqual([css]);
    expect(minify('a/* or */b{}')).toEqual(['a b{}']);
  });

  it('leaves strings and escapes alone', () => {
    const css = `a{content:'  /* no; } comment */ ';b:"it's  ";c:\\\\201C}`;
    expect(minify(css)).toEqual([css]);
    expect(minify(`a{content:'\\\\'  ';}`)).toHaveLength(1);
  });

  it('keeps a space next to an expression', () => {
    expect(minify('a { margin: 0 ', ' 1px ', '; } ', ' b {}')).toEqual([
      'a{margin:0 ',
      ' 1px ',
      '}',
      ' b{}',
    ]);
    expect(minify(`a{b:"x `, `  y"  c}`)).toEqual([`a{b:"x `, `  y" c}`]);
  });

  it('leaves a template with an expression in a comment', () => {
    expect(minify('/* ', ' */ a { }')).toBeNull();
  });
});

it('changes only css`` templates in the code', async () => {
  const { parseAst } = await import('vite');
  const code = 'const a = css`a { b: c; }`; const b = html`<p>  css  </p>`;';
  const { code: result } = minifyCssTemplates().transform.call(
    { parse: parseAst },
    code,
    '/src/a.ts',
  );
  expect(result).toBe('const a = css`a{b:c}`; const b = html`<p>  css  </p>`;');
});
