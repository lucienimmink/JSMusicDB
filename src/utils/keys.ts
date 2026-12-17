/**
 * A keydown listener that does what a click does on Enter and Space, as a
 * button would: for an element with role="button" that is not a <button>.
 */
export const onActivateKey =
  (activate: () => void) => (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    activate();
  };
