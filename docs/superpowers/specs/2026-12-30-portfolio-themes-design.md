# Four portfolio themes: design and plan

David asked for an extremely professional portfolio theme with micro-animations and no large motion, for hiring managers, recruiters and clients alike. After three rounds of mockups David chose all four layouts of the last one, with drawings of the products and result lines in place of architecture charts. The mockups are in `.superpowers/brainstorm/2026-12-30-portfolio/` (not in git; `6-refined.html` is the last one).

## Intent

Say who David is, what came out of the work, and how to get in touch, at the depth that the reader has time for. Names in the picker: **Portrait**, **Profile**, **One screen**, **Reading** (ids `portrait`, `profile`, `one-screen`, `reading`).

- **Portrait.** A large photo beside the statement. Work and career follow.
- **Profile.** Photo, name, menu and contact stay beside the page while it scrolls, on every page.
- **One screen.** Photo, work, technologies and career on one desktop screen. More time adds sections below.
- **Reading.** A calm page with serif headings, and the projects written out.

All four share three things: "How much time do you have?" (30 seconds, 3 minutes, all of it), a technology filter that lights up the jobs in a timeline, and for each project a drawing and a result line.

## Rules

- Content comes from D1. In code: the statement, and in `portfolio/showcase.ts` a drawing and a result line per project. A project without them shows its technologies.
- A drawing is an illustration of features that the case study names, not a screenshot. It shows no numbers and no internal names.
- Micro-animations only: 90 to 300 ms, as an answer to the visitor. Nothing moves by itself but one short fade on arrival. Reduced motion: none.
- Colours only in each theme's `tokens.css`, text contrast at least 4.5:1 in both modes. Works by keyboard and at 320 px.
- The job search is not mentioned: David's employer reads the site too, and David has not decided on it.

## Structure

- `app/themes/hands-on/` stays the shared shell and inner pages. `app/themes/portfolio/` adds what these four share: engine, state, parts, the work page and `portfolio.css`.
- `app/themes/<id>/`: tokens, fonts, layout, home and error page.
