// Strips the CSS in Lit's css`` templates for the build. To a minifier such a
// template is a string like any other, so its comments and indentation would
// go to everyone who opens the app.
import MagicString from 'magic-string';

const SPACE = /\s/;

/**
 * The texts of one template, between its expressions, without comments and
 * needless white space. Null when an expression is inside a comment: such a
 * template stays as it is.
 */
export const minifyCssTexts = texts => {
  let quote = '';
  const result = [];
  for (const [index, text] of texts.entries()) {
    let out = '';
    let space = false;
    // white space here means nothing: at the start, or after one of these
    const endsClosed = () => (out ? '{};,:'.includes(out.at(-1)) : index === 0);
    const add = characters => {
      if (space && !endsClosed() && !'{};'.includes(characters)) out += ' ';
      space = false;
      // the last declaration of a rule needs no semicolon
      if (characters === '}' && out.endsWith(';')) out = out.slice(0, -1);
      out += characters;
    };
    for (let i = 0; i < text.length; i++) {
      const character = text[i];
      if (character === '\\') {
        add(character + (text[++i] ?? ''));
      } else if (quote) {
        out += character;
        if (character === quote) quote = '';
      } else if (text.startsWith('/*', i)) {
        const end = text.indexOf('*/', i + 2);
        if (end === -1) return null;
        // a comment separates what is around it, as white space does
        space = true;
        i = end + 1;
      } else if (SPACE.test(character)) {
        space = true;
      } else {
        add(character);
        if (character === '"' || character === "'") quote = character;
      }
    }
    // before an expression, or the end
    if (space && !endsClosed()) out += ' ';
    result.push(out);
  }
  return result;
};

/** Calls `visit` for every css`` template in a syntax tree. */
const eachCssTemplate = (node, visit) => {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) eachCssTemplate(child, visit);
    return;
  }
  if (
    node.type === 'TaggedTemplateExpression' &&
    node.tag.type === 'Identifier' &&
    node.tag.name === 'css'
  ) {
    visit(node.quasi);
  }
  for (const child of Object.values(node)) eachCssTemplate(child, visit);
};

/** The Vite plugin; the dev server and the tests keep the CSS as written. */
export const minifyCssTemplates = () => ({
  name: 'minify-css-templates',
  apply: 'build',
  // once TypeScript is JavaScript
  enforce: 'post',
  transform(code, id) {
    if (!code.includes('css`') || id.includes('/node_modules/')) return null;
    const edited = new MagicString(code);
    eachCssTemplate(this.parse(code), ({ quasis }) => {
      // as written in the source: escapes stay escapes
      const texts = minifyCssTexts(quasis.map(({ value }) => value.raw));
      texts?.forEach((text, i) => {
        const { start, end } = quasis[i];
        if (start !== end) edited.update(start, end, text);
      });
    });
    if (!edited.hasChanged()) return null;
    return {
      code: edited.toString(),
      map: edited.generateMap({ hires: true }),
    };
  },
});
