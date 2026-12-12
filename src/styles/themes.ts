import { css } from 'lit';

export const light = css`
  :root {
    color-scheme: light;

    --primary: var(--dynamic-primary, #1a5fb4);
    --dynamic-primary: oklch(
      from var(--dynamic-accent) min(l, 0.46) min(c, 0.2) h
    );

    --progress: var(--lighten);
    --progress-background: rgb(0 0 6 / 15%);
    --letter-background-hover: var(--darken);
    --letter-background-active: var(--darken30);

    --background: #fafafb;
    --background2: #ebebed;
    --background3: #ffffff;
    /* libadwaita's bar colours: header and bottom bars, and the sidebars */
    --headerbar-bg: #ffffff;
    --headerbar-shade: rgb(0 0 6 / 12%);
    --headerbar-soft-shade: rgb(0 0 6 / 5%);
    --sidebar-bg: #ebebed;
    --secondary-sidebar-bg: #f3f3f5;
    --sidebar-shade: rgb(0 0 6 / 7%);
    --text-color: rgb(0 0 6 / 80%);
    --border-colour: rgb(0 0 6 / 15%);

    --card-shadow:
      0 0 0 1px rgb(0 0 6 / 3%), 0 1px 3px 1px rgb(0 0 6 / 7%),
      0 2px 6px 2px rgb(0 0 6 / 3%);
    --dialog-shadow:
      0 1px 3px 1px rgb(0 0 6 / 9%), 0 2px 14px 5px rgb(0 0 6 / 15%);

    --error-bg: #e01b24;
    --error-color: #c30000;

    --primary-hover: var(--darken);
    --loved-track-color: oklab(from #e01b24 min(l, 0.5) a b);
  }
`;

export const dark = css`
  :root {
    color-scheme: dark;

    --primary: var(--dynamic-primary, #78aeed);
    --dynamic-primary: oklch(
      from var(--dynamic-accent) max(l, 0.78) min(c, 0.2) h
    );

    --progress: var(--darken);
    --progress-background: rgb(255 255 255 / 15%);
    --letter-background-hover: var(--lighten);
    --letter-background-active: var(--lighten30);

    --background: #222226;
    --background2: #2e2e32;
    --background3: #36363a;
    /* libadwaita's bar colours: header and bottom bars, and the sidebars */
    --headerbar-bg: #2e2e32;
    --headerbar-shade: rgb(0 0 6 / 36%);
    --headerbar-soft-shade: rgb(0 0 6 / 20%);
    --sidebar-bg: #2e2e32;
    --secondary-sidebar-bg: #28282c;
    --sidebar-shade: rgb(0 0 6 / 25%);
    --text-color: #ffffff;
    --border-colour: rgb(255 255 255 / 15%);

    --card-shadow:
      0 0 0 1px rgb(0 0 6 / 9%), 0 1px 3px 1px rgb(0 0 6 / 18%),
      0 2px 6px 2px rgb(0 0 6 / 9%);
    --dialog-shadow:
      0 1px 3px 1px rgb(0 0 6 / 36%), 0 2px 14px 5px rgb(0 0 6 / 40%);

    --error-bg: #c01c28;
    --error-color: #ff938c;

    --primary-hover: var(--lighten);
    --loved-track-color: oklab(from #c01c28 max(l, 0.85) a b);
  }
`;
