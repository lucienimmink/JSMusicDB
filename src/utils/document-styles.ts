/**
 * Document-wide stylesheets managed through `document.adoptedStyleSheets`.
 *
 * Adopted sheets cascade after the document's own `<link>`/`<style>` sheets.
 * Slots keep a fixed order among themselves, so the dynamic accent colour
 * always overrides the theme, whichever was set last.
 */
const SLOT_ORDER = ['theme', 'accent'] as const;
export type DocumentStyleSlot = (typeof SLOT_ORDER)[number];

const slots = new Map<DocumentStyleSlot, CSSStyleSheet>();

export const setDocumentStyles = (
  slot: DocumentStyleSlot,
  styles: CSSStyleSheet | string | undefined,
) => {
  const managed = new Set(slots.values());
  if (styles === undefined) {
    slots.delete(slot);
  } else if (typeof styles === 'string') {
    const sheet = slots.get(slot) ?? new CSSStyleSheet();
    sheet.replaceSync(styles);
    slots.set(slot, sheet);
  } else {
    slots.set(slot, styles);
  }

  const foreign = document.adoptedStyleSheets.filter(
    sheet => !managed.has(sheet),
  );
  const ordered = SLOT_ORDER.flatMap(name => {
    const sheet = slots.get(name);
    return sheet ? [sheet] : [];
  });
  document.adoptedStyleSheets = [...foreign, ...ordered];
};
