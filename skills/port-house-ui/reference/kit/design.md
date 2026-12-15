# Design Contract

The house UI: one visual system for all of Luis's B2B work, including prospect landings, proof reports sent to prospects, and his own consoles and tools. Products that use it copy the kit (the `port-house-ui` skill) and keep this file at `docs/design/design.md`.

- **Code is the reference implementation.** `tokens.css`, `components.css`, `kit.js`, `effects.js`, `cells.js` and `fonts.css` sit beside this file. Build from them; do not restyle components.
- **Reference images** are in `reference/`:
  - `landing-desktop.png`, `landing-desktop-full.jpg` and `landing-mobile.png`
  - `report-desktop.png`
  - `console-desktop.png` and `console-mobile.png`
  - `components.png`: every component in all four surfaces
- **Live references** are in `examples/`: `landing.html`, `report.html` and `console.html`. The kit docs are `index.html`, and tuned effect values come from `tuner.html`.
- **Order of authority:** explicit rules in this document first, then the kit code, then the reference images (only to settle tone or an ambiguity).
- **When something is unspecified,** extend the nearest existing component. Do not invent a new motif.
- **Effect settings are not free variables.** Every effect value here was tuned by eye and approved, so keep them unless Luis changes them.

# Design DNA

1. **One pair of colours does the work.**
   - The dark `#00225A` is ink: text, rules, outlines.
   - The light `#59EDED` means "this one": selected, current, lit, needs you.
   - The cobalt `#2346FF` is the one action: the main button.
   - Red, amber and green appear only on status words.
2. **One filled colour per view.** The cobalt main CTA is the only filled colourful button in view. Every other action is an outline (`.h-btn--secondary`) or quiet (`.h-btn--quiet`) button.
3. **Two type voices in one line.** Switzer Black (800) states the claim and Switzer Thin (200) continues it, as in "**Know what changed** before your customer does."
4. **The cell is the unit of interaction.** A cell is a rounded square (radius 22% of its size). On interaction cells grow and turn toward 45° (the glass block's rhombus). Most cells are blue and at most a few are lit cyan; sometimes the cyan appears only on interaction.
5. **Light surfaces are for prospects; dark surfaces are for Luis.** This is chosen per surface, never as a theme toggle. Light pages use `.h-light` and `.h-paper`, with `.h-field` (the dark as a full-width band) for emphasis. Tools use `.h-dark` (black).
6. **Bold through scale and space, not noise.** Bold means big type, full-bleed headers, heroes and footers with generous gutters, and sections drawn as inset rounded stages. It never means more colour, more borders or more effects.
7. **Motion is slow, eased and earned.**
   - Interactions use long-tailed easing (`--h-ease-out`, 0.5–0.9 s).
   - Cursor effects follow through a critically damped ease and reach wide and flat (a Gaussian), never a tight spotlight.
   - Nothing animates on scroll except a one-time reveal.
8. **Subtle beats concept.** Identity comes in small, quiet doses: a halftone that reacts, one lit cell, a glyph that turns. A proposal that put the object everywhere was rejected as "too in the face, slightly goofy".
9. **Function first.** Boldness never costs readability. Text is 14px minimum, contrast is AA everywhere and AAA where possible, and the 390px mobile layout has no horizontal scroll.

# Tokens

All values are in `tokens.css`. Components read the **surface tokens** (`--fg`, `--bg`, `--action-bg`, `--cell-lit`…), never raw colours. A surface class sets them.

## Colors

| Role | Token | Value | Use |
|---|---|---|---|
| Ink (the dark) | `--h-c-dark` = `--h-blue-950` | `#00225A` | Text on light, outlines, the field band. 15.3:1 on white |
| Lit (the light) | `--h-c-light` = `--h-cyan-300` | `#59EDED` | "This one": lit cells, current nav, the CTA on navy, accent text on dark. 14.8:1 on black, 10.7:1 with the dark |
| Lit edge | `--cell-lit-edge` = `--h-cyan-600` | `#0B9D9D` | 1px edge around lit cells on light surfaces (cyan alone is too faint on white). None on dark. Never navy or black |
| Main action | `--h-blue-600` | `#2346FF` | The main CTA fill (white label, 6.2:1), checked controls, the cell "on" state |
| Cell at rest | `--h-blue-500` | `#3E6DFE` | Resting cells |
| Paper | `--h-c-ice` | `#EDF4FD` | Hero and stage tone, `--bg-2` on light |
| Black | `--h-c-black` | `#000000` | Dark surface (tools) |
| Dark surface / raised | `--h-c-d-surface`, `--h-c-d-raised` | `#0B1220`, `#13203A` | Cards on black (by tint only, no border); fills inside cards |
| Text 2 / muted (light) | `--h-c-ink-2`, `--h-c-muted` | `#1B3360`, `#3D4F73` | Ledes; secondary text (7.4:1 on paper) |
| Muted (dark, field) | `--h-c-d-muted`, `--h-c-f-muted` | `#A3AEC4`, `#B7C6E4` | Secondary text on black, on navy |
| Lines | `--h-c-line`, `--h-c-line-strong` | `#D2DBEA`, `#9AA9C4` | Dividers; input borders, muted link underline |
| Status | `--h-c-bad`, `--h-c-warn`, `--h-c-ok` (+ washes, + `-d-` versions for dark) | `#C21F3A`, `#8A5A00`, `#0B7A5C` | Only on status words (tags) and diff marks |
| Spectrum (light only) | `--h-c-cobalt`, `--h-c-violet`, gradient D pink `#F0529C`, magenta `#B8237A` | | Button hover gradient, the dark-stage field, rim fringes. Never text, never a flat UI fill |

**Tint scales** (OKLCH, `tools/scales.py`):
- `--h-blue-50…950` is the primary: 600 is the cobalt and 950 is the dark. White text passes AA from 600 and AAA from 700.
- `--h-cyan-50…950` is the accent: 300 is the light. Dark text passes AAA from 50 to 400.

The dark and the cobalt are one hue (OKLCH 260 and 266); cyan (195) is separate.

**Gradient D** is the only gradient family:
- Primary hover on light: `linear-gradient(90deg in oklab, #2346FF, #4A41FF 16%, #6A3DFF 32%, #8F2FC4 44%, #B8237A 52%, #8F2FC4 60%, #6A3DFF 72%, #4A41FF 86%, #2346FF)` with a white label, at least 5.6:1 on every stop.
- On the navy field: the light tints `#59EDED → #8BA6FF → #B9A6FF → #FFB3D6`, with a navy label.

It flows on a 9 s period and is blurred 10px, so no band edges show.

**Text selection** is white on `--h-blue-600`.

## Typography

**Switzer** (Fontshare, ITF Free Font License) is **self-hosted** from `fonts/`, never loaded from the Fontshare CDN. A CDN request sends every visitor's IP address to a third party, which EU courts have treated as a GDPR breach without consent (LG Munich I, 2022, over Google Fonts). Use the official WOFF2 files exactly as supplied: no modification, subsetting or format conversion. Keep them out of public repositories and anywhere else they could be downloaded as fonts; serving them to your own pages is what the licence allows.

| Role | Class | Size | Weight / leading / tracking |
|---|---|---|---|
| Display | `.h-display` | `clamp(52px, 6.4vw, 136px)` | Claim 800, continuation 200; 1.0; −0.025em. One per page |
| H1 | `.h-h1` | `clamp(42px, 5.8vw, 96px)` | Two voices; 1.02 |
| H2 | `.h-h2` | `clamp(34px, 4.2vw, 64px)` | Two voices; 1.06; −0.015em |
| H3 | `.h-h3` | 26px | 800; 1.15 |
| H4 | `.h-h4` | 20px | 700 |
| Lede | `.h-lede` | `clamp(19px, 1.6vw, 23px)`; 19–24px in the hero foot | 400; 1.5; max 34ch |
| Body | body | 16px | 400; 1.55; max 62ch |
| Small | `--h-t-small` | 15px | Controls, table cells |
| Meta | `.h-meta` | **14px (floor)** | Nothing visible is ever smaller |
| Stat | `.h-stat__value` | `clamp(56px, 7vw, 120px)` | 800; the label sits above and states what is measured |

Two voices in markup: `<h2 class="h-h2"><b>The claim.</b> <span>Its continuation.</span></h2>`. Add `.h-stack` to put each voice on its own line.

## Spacing

- The base unit is 4px: `--h-s-1…10` = 4, 8, 12, 16, 24, 32, 48, 64, 96, 136.
- Section padding is `clamp(80px, 10vw, 144px)`.
- Body sections sit in `--h-wrap` (1360px) with a `clamp(16px, 3.4vw, 48px)` gutter.
- Header, hero and footer use `--h-wrap-wide`, which is full bleed with a `clamp(16px, 4.6vw, 112px)` gutter.
- Stages are inset `clamp(8px, 1.3vw, 28px)` from the viewport edge.

## Shape

| Element | Radius |
|---|---|
| Buttons, tabs, tags, counts (pressable) | Pill (`--h-r-ctl`) |
| Inputs, notices, small fills | `--h-radius` (10px) |
| Cards, windows, captures | `--h-r-md` (16px) |
| Stages, large media | `--h-r-lg` (28px) |
| Cells | 22% of the cell size |
| Checkbox, switch track and knob | 5px, 7px and 4px. These are cells, not pills |

- **Borders** are 1px. On black, cards have no border and stand out by tint alone.
- **Shadows** are used only for the demo window, page captures, the card hover layer, bottom sheets and the CTA glow on hover.

## Icons

There is no icon set. Icons appear only in the app tab bar: 22px outline icons at 1.5px stroke, with round caps and joins, drawn in the current text colour. The current destination is drawn in the lit colour. Arrows (`→`) and the 2×2 glyph are the only marks inside buttons.

# Surfaces

A surface class on a section sets every token inside it. The same component markup is correct in all four (see `reference/components.png`).

| Class | Background | Use |
|---|---|---|
| `.h-light` | White | Prospect pages, reports, the default |
| `.h-paper` | `#EDF4FD` | The hero stage, report cover, quiet emphasis |
| `.h-field` | `#00225A` | A full-width dark band on a light page (digest demo, CTA band). The CTA is cyan here |
| `.h-dark` | `#000000` | Luis's tools; the footer of light pages |

Light pages end on a dark footer that bleeds to the viewport edges, with no panel around it.

# Layout Grammar

**Marketing pages**, from top to bottom:
1. **Header:** sticky, full bleed, `clamp(72px, 4.4vw, 96px)` tall. The brand is left, the nav is centred on the screen, and the actions are right. A hairline appears once the page scrolls.
2. **Hero stage:** paper, inset, rounded. It fills the first screen (640–1240px tall). The display headline spans the stage; below it are the lede, the actions and a proof line at bottom left, with the object at lower right.
3. **Body sections:** inside the 1360px wrap. Dark sections (`.h-field`, `.h-dark`) are inset rounded stages; light sections are plain.
4. **CTA band:** `.h-field`, with the moving field behind it.
5. **Footer:** the bold dark footer, bleeding to the edges.

Section heads (`.h-head`) are 7fr + 5fr: the two-voice heading on the left and a short paragraph on the right, aligned to the bottom.

**Reports** are a single 1180px column:
1. Cover stage with the review steps.
2. One-minute summary: stats with cells, then tabs between "needs a decision" and a map of every page.
3. One section per finding: text at 5fr, sticky evidence at 6fr.
4. Method and limits.
5. Next-step band.

Print gives one finding per A4 page.

**Apps (consoles, tools)** use the shell from `~/dev/pawalist`:
- **Wide:** a 240px sidebar and a sticky top bar (search, run status, actions).
- **Content:** greeting, then KPI cards, then work (table at 1fr + detail rail at 380px), then secondary cards.
- **Density** is higher than marketing: 14–16px text and 12–18px gaps.
- **No decorative effects.** A work tool stays calm.

# Hierarchy and Composition

- **Rank comes from voice and scale.** The Black claim leads; the Thin continuation, the lede and the meta follow. Colour does not rank text.
- **One focal action per view:** the cobalt CTA. Everything else recedes into outline, quiet or link.
- **Numbers are huge and answer a label above them.** A number never stands alone.
- **The lit cell is read first in any group of cells,** so it is reserved for the one thing that needs attention.
- **Containment by tint before borders.** Paper or a surface tint separates; lines divide rows, not boxes.

# Component Grammar

All classes are in `components.css`, and behaviour is in `kit.js` unless noted.

**Buttons** (`.h-btn`):
- Variants:
  - `--primary`: cobalt with a white label. On hover gradient D flows across it with a glow.
  - `--secondary`: an outline that fills with ink on hover.
  - `--quiet`: text only.
- Sizes: `--sm` 36px, base 44px, `--lg` 52px, `--xl` 60–72px (19–22px bold = large text).
- On hover the label rolls up and is replaced by a copy (kit.js wraps the label), and the arrow slides 5px.
- `data-attention` goes on the page's one main CTA. It turns the glyph every 6 s, or nudges the arrow.

**Button glyph** (`.h-glyph`): a 2×2 cell mark in place of the arrow, **on selected main CTAs only**. On hover it turns 45°, grows 1.2× and one cell lights.

**Links:**
- `.h-link` is for links inside running text. It has a muted underline that takes the link colour on hover.
- `.h-link-line` is for standalone links. It has no line at rest; on hover a 2px line draws in from left to right.
- The link colour is cobalt on light and cyan on dark.

**Nav** (`.h-nav`): the current page is one lit cell; hovering another item turns a cobalt cell in from 45°. The same marker appears in the app sidebar, the mobile menu and the bottom tab bar.

**Tabs** (`.h-tabs`/`.h-tab`): the selected tab sits on three 5px cells with the middle one lit. Other tabs grow their cells in on hover, staggered by 50ms. kit.js adds the cells.

**Forms:**
- Inputs and selects are 44px high with a 1.5px border that turns ink on hover. Focus is a ring.
- The checkbox is a cell: checking it fills it cobalt and turns a cyan cell in from 90°.
- The switch has a cell knob that turns 90° as it travels and lights when on.

**Tags and counts:**
- `.h-tag` is a pill that carries a status word: `--bad`, `--warn` or `--ok`. Colour is never the only signal.
- `.h-count` is a lit badge.

**Tables** (`.h-table`):
- Headers are 14px. The rule is strong under the header and light between rows; there are no vertical rules or zebra stripes.
- `.h-rowmark`: a leading quiet cell in each row. Hover grows and turns it. A selected row (`aria-selected`) or a marked row (`tr.is-lit`) lights it.

**Cards** (`.h-card`): 16px radius, with media over a body. On hover a link card rises 5px, its shadow layer fades in and the image zooms (0.9–1.6 s).
- `.h-card__cluster`: an optional 3×3 cell "open" cue. On hover it turns into a rhombus at 1.1× and one cell lights.

**Stats** (`.h-stat`):
- A rule draws in on reveal, then come the label and the number.
- `.h-stat__cells`: an optional row of cells showing the count. Hovering the stat lights the one that matters.

**The cell pattern, standalone pieces:**
- `.h-steps`: done steps are blue, the current step is lit and 1.25×, and the next step is quiet.
- `.h-progress[data-progress="n/total"]`: done cells are blue and the current cell is lit and 1.3×.
- `.h-loader`: four turning cells, with the lit cell moving round them.
- `.h-pages`: pagination cells, each with a 24px hit area.
- `.h-pin`: evidence on a capture. A lit cell with a 24px hit area; hover turns it and shows its label.

**Cell row** (`cells.js`, `[data-cell-row]`): one square per site or page.
- Settings: blue-500 at rest (0.85), one or more lit cyan, and near the cursor 1.3× scale, 20° turn and blue-600 (reach is 4 cells).
- A sweep brings the row in left to right once.

**Report evidence:**
- `.h-capture`: a browser frame with the URL and capture time, holding a real screenshot or faithful markup. Pins sit on it.
- `.h-capture--phone` and `.h-fold`: a phone frame, with a dashed lit-edge line marking the bottom of the first screen.
- `.h-sources`: the sources line under a finding.
- `.h-change`: the FDA change bar, with `del` in red and `ins` in green underlined.

**Lit card** (`.h-litcard[data-litcard]`): the card that holds an offer (price, scope, terms, the one CTA). Approved 2026-11-12 (sample F, on the field).
- At rest a short arc of light travels round the 1.5px border, one lap in 14 s.
- With the cursor over it, the arc fades out and the border lights in the spectrum around the cursor (a 300px radial), the card tilts toward it (2° at most), and a faint white sheen (6%) follows. On leave the arc returns.
- The follow is a critically damped spring (frequency 7), never 1:1. Touch screens and reduced motion keep the arc (still under reduced motion).
- The spectrum is the light tints of gradient D on `.h-field` and `.h-dark` (`--rim-1…4` in `tokens.css`), and gradient D itself on light surfaces.
- One per view, for the offer only. It is not a general card.

**Demo window** (`.h-window`, `[data-demo]`): a scripted product replica that plays when it comes into view, with a Replay button. It always uses light tokens, even inside a dark stage.

**Header and footer:**
- `.h-header`: sticky, full bleed, with the nav centred.
- The footer has three parts:
  1. A top with a two-voice claim and outline/quiet actions.
  2. Four link columns at 19–24px.
  3. A base line.

  The brand wordmark (`.h-footer__word[data-fit="0.88"]`) is set huge at the bottom and fills 88% of the width, centred.

**Mobile menu** (`.h-burger[data-menu]` + `.h-menu`), below 761px:
- The burger's two lines turn into an X.
- The menu is full screen. Its links are 25px regular weight, rising in one after another with cell markers, and the CTAs sit at the bottom.
- Below 481px the header CTA moves into the menu.

**App narrow shell**, below 900px:
- `.h-tabbar`: a fixed bottom bar with five destinations; the fifth, "More", opens a sheet.
- A 52px top bar with the title and at most two actions.
- `.h-sheet` over `.h-scrim` for detail views and "More" (`[data-sheet]`, `window.hOpenSheet`).

# Motion and Effects

**Timing:**
- Easing is `--h-ease-out` `cubic-bezier(.16,1,.3,1)` for hovers and `--h-ease` for small transitions.
- Cells and controls take 0.55 s, cards 0.9 s, images 1.6 s, and the gradient flow 9 s.
- `[data-reveal]` fades up 24px once, on entering the viewport. Nothing is tied to scroll position.
- The hero intro: headline lines rise with a 120ms stagger, the foot follows at 300ms, the object fades and scales in, then drifts ±14px over 22 s.

**Effects** (`effects.js`, plain WebGL). Each one follows its cursor through a critically damped ease, draws only while something moves, pauses offscreen and in hidden tabs, caps DPR at 2, and falls back to CSS without WebGL or under reduced motion.

| Effect | Where | Tuned values (approved) |
|---|---|---|
| Halftone field `data-fx="halftone"` (`canvas.h-fx-halftone` on any section) | Hero stage, report cover | `cell 14, sigma 185, baseAlpha .16, minSize .22, maxSize .46, maxAlpha .26, rot 45, swirl 30, cyanShare .03, cyanMaxSize .55, cyanAlpha .40, cyanRot −45, cyanSwirl −70, follow 4.4, fade 1.6`. Squares fade from the top left; near the cursor they grow, turn and take cobalt, and 3% turn cyan with the opposite swirl |
| Light field `data-fx="field"` | `.h-field` and `.h-dark` stages (digest, dark split, CTA band) | Navy or black base; gradient D light (cobalt, violet, pink) on domain-warped noise, slow (minutes), kept right and high away from text; the cursor bends it gently over about 1 s; grain against banding |

**Effect rules:**
- Never put a cell row on top of a halftone field. The two patterns clutter each other.
- No cursor spotlight or glow that follows 1:1.
- Effects go only on marketing surfaces and report covers; apps have none.

# Media and Artwork

- **The object** is a square glass block with a gently domed top lying on a square halftone print. It is always seen three-quarter and elevated, turned 45° so the top reads as a rhombus. The print under the glass is cobalt with cyan cells, and the paper around it carries fine grey dots.
- **Renders** come from Blender: `objects/blender/scene_c2.py` and `scene_c3.py` (`scene_c3.py` adds print, size, camera shift and distance arguments).
- **On a light stage,** the render is masked to the block so the halftone field becomes its paper.
- **Placeholders:** the card and dark-section images in the examples are image-model sketches. Final imagery for a product is still open; see Uncertainty.
- **Never imitate the object or its lighting with CSS.** Gradients exist only as gradient D in its listed places.

# Responsive Rules

- **Marketing:**
  - Below 1000px, multi-column grids become one column.
  - Below 761px, the burger menu appears and the hero art moves above the headline, so the object is on the first screen.
  - At 390px nothing scrolls sideways.
- **Apps:** one breakpoint at 900px.
  - Below it the shell switches to the tab bar, a single column and bottom sheets.
  - Tables drop low-priority columns and move those values under the main cell.
  - KPI cards go two across.
- **Wide screens:** header, hero and footer grow with the screen through clamps (header 96px, display 136px, gutters 112px at most). Body sections stay at 1360px.
- **Targets:** every touch target is at least 24px.

# Accessibility Floor

- **Contrast:** WCAG 2.2 AA on every text pairing, and AAA wherever the palette allows. Measured (`tools/oklch.py`): every text pairing in Colors meets AAA except two:
  - the status tags on light surfaces, which are AA (bad 4.9, warn 5.2, ok 4.6:1, on their washes);
  - white on the cobalt CTA (6.2:1), which is AAA only as large text, the xl size.

  Raising the tags to AAA is open.
- **Text size:** visible text is at least 14px, including inside mock captures.
- **Mobile:** no horizontal scroll at 390px.
- **Status** always carries a word, never colour alone.
- **Focus:** keyboard focus is always visible.
- **Reduced motion** shows final states and stops all loops and effects.
- **Audit:** `~/dev/playbooks/design-contract/tools/audit.ts`, run on a bundle made by `tools/bundle.py`. A page ships only when it passes.

# Extension Rules

1. Reuse surface tokens and the existing component families. A new component reads `--fg`, `--bg`, `--line`, `--cell*` and `--action*`, and works in all four surfaces.
2. Something singular and small that can be selected, current or attention-worthy is a **cell**: grow and turn on interaction, lit when it is "the one".
3. Something pressable is a pill button, at most one filled cobalt per view.
4. Add no new hue, gradient, glow, texture, radius or typeface. Gradient D is the only gradient, and only in its listed places.
5. A new effect needs a tuning page with live controls first (as in `tuner.html`), and Luis's approval of the values.
6. Do not build a recreation of a reference site. Take mechanisms (scale, full bleed, motion quality), never layouts or signatures.
7. If uncertain, choose the quieter option.

# Anti-Patterns

- **Left accent bars** on rounded cards. This is an AI tell.
- **Literal copies of reference sites:** Stripe's vertical guide lines, Notion's buttons, Tillman's layouts.
- **Cyan text on blue** at body sizes.
- **Navy or black outlines on cyan cells.** Use the darker cyan edge.
- **Two filled colours competing,** for example a violet or cyan "colour button" next to the cobalt CTA.
- **Boldness by enlargement only.** Scaling every size up with the screen without breathing room reads as "not designed".
- **Showing the object everywhere:** cell walls, tile backgrounds, a loupe on everything, a slab mark.
- **Glass-cell or tile backgrounds** in dark stages. The moving gradient field is the approved background.
- **Cheap cursor effects:** spotlights, fast glows, anything 1:1.
- **Scroll-scrubbed animation,** loading counters, fast hover transitions (under 0.3 s on large surfaces), and gradients with visible bands.
- **A cell row over a halftone field.**
- **Boxed footers on light pages.** The footer bleeds.
- **Decorative effects in apps.** Tools stay calm.
- **Text under 14px,** anywhere.

# Visual QA

A generated interface conforms only if:

- the two type voices and the size hierarchy match the type table;
- the pair keeps its jobs (ink, "this one", the one action), status colours appear only on status words, and the spectrum appears only as light;
- there is one filled colour per view;
- small selectable things behave as cells (grow, turn, one lit);
- radii, borders, tints and shadows follow Shape;
- motion uses the listed timings and eases, cursor effects are wide, flat and eased, and nothing is tied to scroll;
- every gradient, glow and texture traces to gradient D, the field or the halftone;
- light pages end on a bleeding dark footer, and apps carry no decorative effect;
- the audit passes on desktop and at 390px.

Judge the rendered interface, not the source code.

# Uncertainty

## Directly observed (approved by Luis)

- The colour pair, the cobalt CTA, gradient D, both tint scales and blue text selection.
- Round corners, the bold scale, the halftone motif and rich-but-subtle motion (2026-11-11).
- The full-bleed header, hero and footer with calmer sizes and wider gutters (2026-11-12).
- The hero halftone values and the cell row values, both from `tuner.html`.
- The cell pattern in components: all study ideas except a cell underline for links.
- The landing, report (design approved; its content structure is Luis's to change per report) and console (desktop and mobile).
- Borderless console cards.
- No glass lens (2026-11-17). Over the hero headline or a page it read as an annoying animation, and over the footer wordmark it looked ugly; the footer wordmark is plain type. A live, cursor-tilted 3D block in the hero was also set aside as clunky.

## Inferred

- The lit card on light surfaces (gradient D colours): only the field version was seen and approved.

- The report's single 1180px column and A4 print layout.
- The app's KPI card and detail rail widths (they live in the console page, not yet in the kit).
- The mobile menu breakpoints (761px and 481px).

## Unspecified (open)

- **Final imagery:** the example cards use image-model placeholders, and block renders over new prints were tried but not approved.
- **Icon set:** apps beyond the five tab icons.
- **App shell as kit components:** the sidebar layout and KPI card, extracted once a second tool uses them.
- **Typeface:** Switzer stays unless something better appears.
- **The mark:** the solid isometric cube (cyan top). It stays; a slab version was rejected with the cohesion proposal.
