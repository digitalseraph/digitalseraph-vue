# About page portrait - design

Approved by David on 2026-12-28.

## Intent

David wants his profile photo on the website, on the About page only, in every theme.

## Goals

- The photo shows on `/about` in the default, Living type and Departures board themes.
- The photo is content: it is set in `content/about.md` and can be replaced in Studio.
- Each theme frames it in its own style, with one restrained entrance and no caption.

## Non-goals

- No photo on the home page or anywhere else.
- No image pipeline or responsive `srcset` (one file serves every width; see Calls).

## Anti-goals

- A caption or label under the photo.
- Layout shift while the photo loads.
- Motion for visitors who ask for reduced motion.
- The original full-size file in the repo.

## Constraints

- Content is the source of truth (CLAUDE.md): no photo path hard-coded in a view.
- The page loads data once and renders only `<ThemedView>` (`themeBoundaries.test.ts`).
- Colours and type only through each theme's tokens (`noInlineColours.test.ts`).
- Workers cannot run `ipx`/`sharp`, and `ipx` is no longer installed, so images are prepared ahead of time.
- Taste-skill and frontend-design rules bind the theme work: no caption, neutral image outline, one entrance, reduced motion rests.

## Approaches

1. **Portrait field in `about.md`, rendered by each theme (picked).** One source, editable in Studio, each theme owns the look.
2. Nuxt Image module: rejected. It needs `ipx`, which cannot run on Workers.
3. Hard-coded `<img>` in each view: rejected. It breaks the content-first rule and three copies drift.

## Design

- `content/about.md` frontmatter gains `portrait: { src, alt }`; `content.config.ts` adds `portrait: z.object({ src: z.string(), alt: z.string().min(1) }).optional()`.
- The source photo (896x1088) is cropped to 4:5 and saved once as `public/images/portrait.webp`, 800x1000.
- Every theme renders `<img :src :alt width="800" height="1000" decoding="async">` with CSS `aspect-ratio: 4 / 5; object-fit: cover`, so another upload of a different shape still fits the frame. No portrait in content: nothing renders.
- `app/pages/about.vue` JSON-LD `image` becomes the absolute portrait URL when a portrait is set.
- **Default (terminal):** top of the sidebar, under a `$ cat portrait.webp` label styled like `$ cat now.md`, 1px accent border, rounded like the existing cards. Entrance: a one-time top-to-bottom reveal in stepped lines (clip-path, `steps()`), like a terminal printing.
- **Living type:** two columns from `lg`: body left, 4:5 portrait right, top-aligned with the body. Neutral inset outline. Entrance: the shared `m-up` fade-up. On phones it sits under the title, capped in width.
- **Departures board:** the photo in a tile frame (`--db-tile` panel, `--db-line` border, one horizontal seam like the board's tiles). Entrance: horizontal slats in `--db-tile` flip away from top to bottom with a small stagger, like split-flap letters. Above the body on phones.
- Entrances play each time the About view mounts. They do not use `useEntrance`, which tracks the home hero's once-per-load entrance.

## Calls made by the builder (David can override)

- One 800px WebP instead of the 400/800 pair proposed in chat: the frame is at most ~360 CSS px, so 800 covers 2x screens, and a single `src` stays editable in Studio.
- Alt text `David Miller`.

## Left to the builder

- Exact sizes, spacing and timings within each theme's existing scale.
