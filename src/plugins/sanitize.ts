/**
 * host.sanitize(): outside HTML, such as a Last.fm biography, cut down to
 * text, paragraphs, line breaks, lists, emphasis and http(s) links. It is
 * parsed with DOMParser, which runs no scripts and loads nothing, and
 * rebuilt from an allowlist, so every browser the app supports gives the
 * same result, with or without the Sanitizer API.
 */
const KEEP = new Set([
  'P',
  'BR',
  'A',
  'EM',
  'I',
  'STRONG',
  'B',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
]);
/** Left out with everything in them, not only their tags. */
const DROP = new Set([
  'SCRIPT',
  'STYLE',
  'TEMPLATE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'NOSCRIPT',
  'SVG',
  'MATH',
  'HEAD',
  'TITLE',
]);

const safeHref = (href: string | null) => {
  if (!href) return null;
  try {
    const url = new URL(href);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.href
      : null;
  } catch {
    return null;
  }
};

const copy = (from: Node, to: Node, doc: Document) => {
  for (const node of from.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      to.appendChild(doc.createTextNode(node.textContent ?? ''));
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const element = node as Element;
    const tag = element.tagName.toUpperCase();
    if (DROP.has(tag)) continue;
    if (!KEEP.has(tag)) {
      // the tag goes, its text stays
      copy(element, to, doc);
      continue;
    }
    const kept = doc.createElement(tag.toLowerCase());
    if (tag === 'A') {
      const href = safeHref(element.getAttribute('href'));
      if (!href) {
        copy(element, to, doc);
        continue;
      }
      kept.setAttribute('href', href);
      kept.setAttribute('target', '_blank');
      kept.setAttribute('rel', 'noopener noreferrer');
    }
    copy(element, kept, doc);
    to.appendChild(kept);
  }
};

export const sanitize = (html: string): string => {
  const source = new DOMParser().parseFromString(String(html), 'text/html');
  const out = document.implementation.createHTMLDocument('');
  const body = out.body;
  copy(source.body, body, out);
  return body.innerHTML;
};
