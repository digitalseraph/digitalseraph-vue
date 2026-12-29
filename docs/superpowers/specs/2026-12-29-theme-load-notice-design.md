# Theme load notice: design

**Extends:** `2026-12-27-admin-and-themes-design.md`, sections 4.2 and 4.3. Approved by David on 2026-12-29.

## Why

A theme pick closes its menu, and then nothing shows until the theme has loaded, for up to 30 seconds. A failed load says nothing at all. The resume terminal names a failure, but it also says "could not load" when the visitor picked another theme meanwhile.

## What

- **One notice** at the bottom of the page, in the active theme's tokens, for every place that switches a theme: the theme menus, the mobile menus, the command palette and a stored theme that loads slowly at start-up.
  - `Loading Living type...` after 0.4 s, so a quick switch shows nothing.
  - `Living type could not load.` with "Reload and try again" and "Dismiss".
  - Both are announced (`role="status"`). The notice is not printed.
- **Reload, not retry.** After a deploy the old build's files are gone, so an open page can never load them. The button stores the pick and reloads the page.
- **The resume terminal** answers in its own output instead: `theme: loading living-type...`, which then becomes `theme: living-type`, `theme: could not load living-type` or `theme: living-type skipped, a newer pick took over`. A failure after the visitor has left the page shows in the notice.
- **A pick in a mobile menu closes the menu.** It is a modal dialog that would cover the notice.

Known limits: "Reload and try again" stores the pick before it is known to load, so a theme that keeps failing is tried again on each page load until another one is picked. With blocked storage the reload brings the site theme.

Not included: progress in percent, a retry without a reload, and any change to how long a load may take.

## Approaches

| Approach | Trade-off | Outcome |
| --- | --- | --- |
| **One notice outside the themes** | One component, covers every way to pick, survives the layout swap | **Chosen** |
| A message in each theme menu | Built three times, the menu is closed by then, misses the command palette | Rejected |
| Keep the menu open until the theme has loaded | Blocks the page on a slow connection | Rejected |

## How

- `switchTheme` resolves to `"switched"`, `"overtaken"` or `"failed"` instead of a boolean. The store holds `notice` (theme, and loading or failed); a quiet switch (the terminal) sets none.
- `app/components/ThemeNotice.vue`, rendered by `app/app.vue` and `app/error.vue` beside `ThemedView`.
