/**
 * A sub-page of Preferences, as AdwPreferencesDialog pushes one: the dialog's
 * header shows its title and a back button, and the tabs and the rest of the
 * page make way for it.
 */
export interface Subpage {
  title: string;
  /** Under the title: where the sub-page is, as a plugin's name. */
  subtitle?: string;
  /** 1 for a page opened from a tab, 2 for one opened from that page. */
  depth: number;
  /** One page back. */
  back: () => void;
  /** Back to the tab, as when the dialog opens again. */
  close: () => void;
}

/**
 * What a part of Preferences sends when its sub-page opens, changes or
 * closes (null). Its host has the `subpage` attribute while one is open.
 */
export class SubpageEvent extends Event {
  static readonly eventName = 'preferences-subpage';
  constructor(readonly subpage: Subpage | null) {
    super(SubpageEvent.eventName, { bubbles: true, composed: true });
  }
}

/** Says what is open, once per change: sets the attribute, sends the event. */
export const announceSubpage = (
  host: HTMLElement,
  subpage: Subpage | null,
  last: string | undefined,
) => {
  const key = subpage
    ? `${subpage.depth}\n${subpage.title}\n${subpage.subtitle ?? ''}`
    : undefined;
  if (key === last) return last;
  host.toggleAttribute('subpage', !!subpage);
  host.dispatchEvent(new SubpageEvent(subpage));
  return key;
};

declare global {
  interface HTMLElementEventMap {
    [SubpageEvent.eventName]: SubpageEvent;
  }
}
