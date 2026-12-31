import { css, html, LitElement, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import changelog from '../../../docs/CHANGELOG.md?raw';
import { focusRing } from '../../styles/focus-ring';
import headers from '../../styles/headers';
import {
  type Block,
  type Inline,
  parseBlocks,
  parseInline,
  parseReferences,
} from '../../utils/markdown';

/** What the changelog's own links, such as PLUGINS.md, are next to. */
const DOCS = 'https://github.com/lucienimmink/JSMusicDB/blob/main/docs/';
/** A version's heading: "[5.14.0] - 2026-12-30", or "3.x". */
const VERSION = /^\[?([^\]]+?)\]?(?: - (\d{4}-\d{2}-\d{2}))?$/;

interface Release {
  name: string;
  date?: string;
  /** Everything that changed since the version before it. */
  href?: string;
  blocks: Block[];
}

const lines = changelog.split(/\r?\n/);
const references = parseReferences(lines);

/** The versions, the newest first; one without any changes yet is left out. */
const releases = (() => {
  const found: Release[] = [];
  for (const block of parseBlocks(lines)) {
    if (block.kind === 'heading' && block.level <= 2) {
      const [, name = block.text, date] = VERSION.exec(block.text) ?? [];
      // the title at the top, and what is said below it, is about the file
      if (block.level === 2) {
        found.push({ name, date, href: references.get(name), blocks: [] });
      }
    } else {
      found.at(-1)?.blocks.push(block);
    }
  }
  return found.filter(({ blocks }) => blocks.length);
})();

/** A day, in the reader's own format; it is the same day everywhere. */
const day = (date: string) =>
  new Date(date).toLocaleDateString(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  });

const renderInline = (parts: Inline[]): unknown[] =>
  parts.map(part => {
    switch (part.kind) {
      case 'text':
        return part.text;
      case 'code':
        return html`<code>${part.text}</code>`;
      case 'strong':
        return html`<strong>${renderInline(part.content)}</strong>`;
      case 'em':
        return html`<em>${renderInline(part.content)}</em>`;
      case 'link':
        return html`<a
          href=${new URL(part.href, DOCS).href}
          target="_blank"
          rel="noopener"
          >${renderInline(part.content)}</a
        >`;
    }
  });

const renderText = (text: string) =>
  renderInline(parseInline(text, references));

const renderBlock = (block: Block): TemplateResult => {
  switch (block.kind) {
    case 'heading':
      return html`<h4>${renderText(block.text)}</h4>`;
    case 'paragraph':
      return html`<p>${renderText(block.text)}</p>`;
    case 'list':
      return html`<ul>
        ${block.items.map(item => html`<li>${item.map(renderBlock)}</li>`)}
      </ul>`;
  }
};

/**
 * The newest versions of the changelog (docs/CHANGELOG.md), in the look of the
 * app; scripts/recent-changelog.mjs leaves out the others, which are on GitHub.
 * It is part of the build, so it is about the version you have, and there
 * without a connection. Load this module when it is needed.
 */
@customElement('release-notes')
export class ReleaseNotes extends LitElement {
  static styles = [
    headers,
    css`
      :host {
        display: block;
        line-height: var(--text-line-height);
        overflow-wrap: anywhere;
      }
      .releases {
        /* the headings stick to the top of the dialog's content, which has no
           bars over it */
        --app-top: 0px;
        display: grid;
        gap: 1rem;
      }
      /* many versions: only those in view are laid out */
      section {
        content-visibility: auto;
        contain-intrinsic-size: auto 20rem;
      }
      /* the heading of a list, as a letter or a year is; it is as wide as the
         text that goes below it */
      .releases .header {
        margin: 0;
        padding-inline: 0.125rem;
        a {
          color: inherit;
          text-decoration: none;
          &:hover {
            text-decoration: underline;
          }
        }
        time {
          /* after the line a skin can have next to the text */
          order: 2;
          margin-inline-start: auto;
          color: var(--text-color);
          font-size: 0.875rem;
          font-weight: normal;
          opacity: var(--dim-opacity);
        }
      }
      h4,
      p,
      ul {
        margin: 0;
        padding-inline: 0.125rem;
      }
      h4 {
        /* below the version, however small a skin has that */
        margin-block: 1rem 0.375rem;
        font-size: 0.875rem;
        font-weight: var(--strong-weight);
        opacity: var(--dim-opacity);
      }
      section > p,
      .header + ul {
        margin-block-start: 0.75rem;
      }
      ul {
        padding-inline-start: 1.25rem;
      }
      li p {
        padding: 0;
      }
      li + li,
      li > * + * {
        margin-block-start: 0.375rem;
      }
      a {
        color: var(--primary);
        text-decoration-line: var(--link-line);
        /* not below a heading that stays in sight, with the Tab key */
        scroll-margin-block-start: var(--heading-height, 60px);
        &:hover {
          text-decoration-line: underline;
        }
        &:focus-visible {
          ${focusRing}
          border-radius: 0.25rem;
        }
      }
      strong {
        font-weight: var(--strong-weight);
      }
      code {
        padding: 0.0625rem 0.25rem;
        border-radius: var(--code-radius);
        background: var(--code-bg);
        font-family: var(--font-mono);
        font-size: 0.875em;
      }
    `,
  ];

  render() {
    return html`<div class="releases">
      ${releases.map(
        ({ name, date, href, blocks }) =>
          html`<section>
            <h3 class="header">
              ${
                href
                  ? html`<a href=${href} target="_blank" rel="noopener"
                      >${name}</a
                    >`
                  : name
              }
              ${date ? html`<time datetime=${date}>${day(date)}</time>` : ''}
            </h3>
            ${blocks.map(renderBlock)}
          </section>`,
      )}
      <p class="older">
        <a
          href=${new URL('CHANGELOG.md', DOCS).href}
          target="_blank"
          rel="noopener"
          >Older versions on GitHub</a
        >
      </p>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'release-notes': ReleaseNotes;
  }
}
