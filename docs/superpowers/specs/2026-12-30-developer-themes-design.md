# Four developer themes: design and plan

David picked prototypes 7 to 10 (2026-12-30) and asked for two changes to 7: slower traffic, and a timeline that looks like a git commit history. The prototypes are in `.superpowers/brainstorm/2026-12-30-new-theme/` (not in git).

## Intent

A visitor handles software, not effects: each theme is one thing that behaves the way an engineer's work behaves. Names in the picker: **Live system**, **X-ray**, **Bug hunt**, **Query** (ids `live-system`, `x-ray`, `bug-hunt`, `query`).

- **Live system.** The systems David worked on, drawn simply and simulated. A visitor switches servers off. An early system loses requests, today's does not. The career is a commit log: graph lanes, short hashes, `HEAD` and branch labels, freelance work on its own branch. Picking a commit checks that system out.
- **X-ray.** A page that lifts off and comes apart into page, components, API, data and platform. It can be turned, and a request goes down and back.
- **Bug hunt.** Bugs walk over the page and break it. Squashing one repairs its damage and shows the commit message.
- **Query.** The technologies of every job as tiles that regroup when the query changes.

## Rules

- Content comes from D1. A theme holds only drawings and its own interface words. A new job, project or technology shows up without a code change: Live system draws a plain system for a job that has no drawing.
- Every view of every theme is styled. No terminal parts.
- Works by keyboard and at 320 px. Reduced motion: nothing moves by itself, and every function still works. What moves for more than 5 seconds has a pause button.
- Colours only in each theme's `tokens.css`, text contrast at least 4.5:1 in both modes.
- What is drawn on a canvas or moved by the pointer has a real button or text beside it.
- No employer-internal details in a drawing: the shapes say no more than the published case studies.

## Structure

- `app/themes/hands-on/`: what the four share. Header, menu, picker, footer, rows, article and the inner pages, coloured by the tokens `--hw-*`. A theme's `LayoutView` provides its **mark**: one interactive piece that the inner pages show beside their title.
- `app/themes/<id>/`: tokens, `LayoutView`, `HomeView`, `ErrorView`, the mark, and the engine as plain TypeScript (tested without a browser).
- `registry.ts` points the inner pages of the four themes at the shared views.

## Order

1. Foundation: ids, head script and its CSP hash, registry, shared parts, fonts.
2. Live system. 3. X-ray. 4. Bug hunt. 5. Query.
6. All browser tests that run per theme cover the new ones. Independent review. Pull request.
