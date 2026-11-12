---
name: port-house-ui
description: Port Luis's house UI (the visual system for all his B2B work, including prospect landings, proof reports and his consoles) into a product. Copies the kit (tokens, components, behaviour, WebGL effects, cell row), installs the visual contract at docs/design/design.md, assigns a surface (light, paper, field, dark) to every page, and verifies with the accessibility and mobile audit. Use when asked to apply the house design, the house UI, "my B2B design", "the Northline look", or to restyle a B2B landing, report or console in Luis's design. Not for products that need their own identity (use the design-contract playbook).
---

# port-house-ui: the house UI kit

You are copying Luis's house UI into the current product. The kit in `reference/kit/` is a snapshot of
`~/playbook-runs/house-ui/kit` (version in `reference/kit/KIT_VERSION`). **The port is a copy**: after porting, the
product owns its files; later kit changes do not reach it unless someone ports again.

`reference/kit/design.md` is the visual contract. Read it fully before touching any page; it is authoritative over
your taste. The reference images are in `reference/kit/reference/`, and the live examples are in `reference/kit/examples/`
(landing, proof report, console; open them in a browser).

## What the kit is

| File | What it does | Port it |
|---|---|---|
| `tokens.css` | Palette, tint scales, type, space, shape, motion, and the four surfaces (`.h-light`, `.h-paper`, `.h-field`, `.h-dark`) | Always |
| `components.css` | Every component: buttons and glyph, links, nav, tabs, forms, tags, tables and row markers, cards, stats, the cell pattern (steps, progress, loader, pins, pages), report evidence, header and footer, mobile menu, app tab bar and sheets, demo window, print | Always |
| `fonts.css` | Switzer from the Fontshare CDN | Always (no font files are copied, by licence) |
| `kit.js` | Header hairline, reveals, button label roll, tabs and their cells, progress and stat cells, footer word fit, mobile menu, bottom sheets, scripted demos | Always |
| `effects.js` | WebGL: hero halftone, dark-stage light field, footer glass lens, with tuned defaults | Marketing pages and report covers only |
| `cells.js` | The interactive cell row (one square per site or page) | Where a cell row is used |
| `tuner.html` | Live controls for effect values | Keep in the repo's design folder, not shipped |

## Invariants (do not break these while adapting)

1. **Components read surface tokens only.** Never hard-code colours in product CSS. Put a surface class on a section and
   let components follow. A new component must work in all four surfaces.
2. **One filled colour per view:** the cobalt `.h-btn--primary`. Every other action is `--secondary` or `--quiet`.
   The 2×2 `.h-glyph` goes only on selected main CTAs.
3. **Light surfaces for prospects, dark for Luis's tools.** Choose per page; never add a theme toggle.
4. **Effect values are approved.** Keep the defaults in `effects.js` and `cells.js`. A change needs `tuner.html` and
   Luis's approval. Apps get no decorative effects. Never place a cell row over a halftone field.
5. **The accessibility floor:** text at least 14px, AA contrast at minimum, no horizontal scroll at 390px, 24px touch
   targets, reduced motion respected, and status shown with a word, not colour alone. The audit must pass.
6. **Switzer licence:** load it from Fontshare as `fonts.css` does. Do not copy, subset, convert or modify the font files.

## Porting steps

1. **Survey the target.**
   - Framework (static, Astro, Vue SPA) and where global CSS and static JS live.
   - Existing design files. If `docs/design/design.md` exists for another identity, stop and ask Luis.
   - Which pages are prospect-facing (light) and which are Luis-facing (dark).
2. **Copy the files.**
   - Put `tokens.css`, `components.css` and `fonts.css` into the global styles, in this order.
   - Put `kit.js`, plus `effects.js` and `cells.js` if needed, into static scripts loaded with `defer`.
   - Put `design.md` and `reference/` at `docs/design/`, and `tuner.html` beside them.
   - Keep the file names, so a later re-port can diff them.
3. **Assign surfaces.**
   - Set `class="h-light"` (or `h-dark` for tools) on `<html>`.
   - Give each section its surface class. Use `.h-stage` for inset rounded panels.
   - Marketing pages follow the landing structure: header, hero stage, sections, `.h-field` CTA band, bleeding dark footer.
   - Reports follow `examples/report.html`. Apps follow `examples/console.html`, the pawalist shell.
4. **Build pages from the examples' markup,** not from scratch. Copy the pattern you need, such as the two-voice heading,
   `.h-head`, the stats or the window demo, and change the content.
5. **Assets.** The hero render (`assets/hero.jpg`) and the example images are placeholders. Final imagery per
   product is an open decision (`design.md`, Uncertainty). Tell Luis which placeholders remain.
6. **SPAs:** `kit.js`, `effects.js` and `cells.js` wire the DOM once, on load. In a client-routed app, either render
   these parts server-side, or wrap each script's body in an init function and call it after each route renders.
   Keep the selectors and data attributes unchanged.
7. **Verify** (next section) and report.

## Verification

- **Audit** (axe WCAG 2.2 AA, the 14px floor, overflow at 390px):
  `python3 reference/kit/tools/bundle.py <page.html> <out-dir>`, then
  `bun ~/dev/playbooks/design-contract/tools/audit.ts <out-dir>` (run `bun` from that tools directory).
  The bundler inlines deferred scripts as modules, so the JS-built parts are audited too.
  For a framework app, audit the built HTML or run the same checks against the dev server with Playwright.
- **Look at it rendered** at 1440, 1920 and 390 px wide, with the cursor over the hero, the dark stages and the footer.
- **Visual QA** is the checklist at the end of `design.md`. "Judge the rendered interface, not the source code."

## Updating the skill

The kit's source of truth is `~/playbook-runs/house-ui/kit` (git). After a kit change, run
`bash ~/playbook-runs/house-ui/kit/tools/sync-skill.sh`. It refreshes `reference/kit/` and `KIT_VERSION`.
