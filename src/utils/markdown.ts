/** A piece of a Markdown text; what is in an item is Markdown of its own. */
export type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: Block[][] };

export type Inline =
  | { kind: 'text' | 'code'; text: string }
  | { kind: 'strong' | 'em'; content: Inline[] }
  | { kind: 'link'; href: string; content: Inline[] };

/** Addresses the text gives apart, as `[5.14.0]: https://…`, by their name. */
export type References = ReadonlyMap<string, string>;

const REFERENCE = /^\[([^\]]+)\]:\s+(\S+)$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const ITEM = /^- /;

/**
 * Reads the Markdown the changelog is written in: headings, paragraphs and
 * (nested) lists with dashes. Not a full Markdown parser: anything else is
 * read as text.
 */
export const parseBlocks = (lines: readonly string[]) => {
  const blocks: Block[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const heading = HEADING.exec(line);
    if (!line.trim() || REFERENCE.test(line)) {
      index++;
    } else if (heading) {
      blocks.push({
        kind: 'heading',
        level: heading[1].length,
        text: heading[2],
      });
      index++;
    } else if (ITEM.test(line)) {
      // what is indented under an item, or blank before more of it, is in it
      const item = [line.slice(2)];
      index++;
      while (
        index < lines.length &&
        (lines[index].startsWith('  ') || !lines[index].trim())
      ) {
        item.push(lines[index].slice(2));
        index++;
      }
      const last = blocks.at(-1);
      if (last?.kind === 'list') last.items.push(parseBlocks(item));
      else blocks.push({ kind: 'list', items: [parseBlocks(item)] });
    } else {
      const text = [line.trim()];
      index++;
      while (
        index < lines.length &&
        lines[index].trim() &&
        !HEADING.test(lines[index]) &&
        !ITEM.test(lines[index])
      ) {
        text.push(lines[index].trim());
        index++;
      }
      blocks.push({ kind: 'paragraph', text: text.join(' ') });
    }
  }
  return blocks;
};

export const parseReferences = (lines: readonly string[]): References =>
  new Map(
    lines.flatMap(line => {
      const reference = REFERENCE.exec(line);
      return reference ? [[reference[1], reference[2]] as const] : [];
    }),
  );

/** Code, bold, italic, a link, or the name of a reference in brackets. */
const INLINE =
  /`([^`]+)`|\*\*(.+?)\*\*|(?<!\w)_(.+?)_(?!\w)|\[([^\]]+)\](?:\(([^)\s]+)\))?/g;

/** Reads what is in a line of text. */
export const parseInline = (
  text: string,
  references: References = new Map(),
): Inline[] => {
  const parts: Inline[] = [];
  let end = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, code, strong, em, label, address] = match;
    const href = address ?? references.get(label);
    // brackets that are no link stay as they are
    if (label && !href) continue;
    if (match.index > end) {
      parts.push({ kind: 'text', text: text.slice(end, match.index) });
    }
    end = match.index + whole.length;
    if (code) parts.push({ kind: 'code', text: code });
    else if (strong) {
      parts.push({ kind: 'strong', content: parseInline(strong, references) });
    } else if (em) {
      parts.push({ kind: 'em', content: parseInline(em, references) });
    } else if (href) {
      parts.push({ kind: 'link', href, content: parseInline(label) });
    }
  }
  if (end < text.length) parts.push({ kind: 'text', text: text.slice(end) });
  return parts;
};
