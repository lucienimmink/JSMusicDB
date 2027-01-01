// the theme is in base.css; a skin goes over it, and so does the accent,
// from the album art
const SLOT_ORDER = ['skin', 'accent'] as const;
export type DocumentStyleSlot = (typeof SLOT_ORDER)[number];

const slots = new Map<DocumentStyleSlot, CSSStyleSheet>();

/** Says `change` when the skin or the accent is another one. */
export const documentStyleEvents = new EventTarget();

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
  documentStyleEvents.dispatchEvent(new Event('change'));
};
