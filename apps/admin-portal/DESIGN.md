# National Addressing Platform UI Contract

This is the frozen design-system contract for the Equatorial Guinea National Addressing Platform admin portal.

## Status

Phase 0 freeze: this contract is the baseline for all future phases. It was revised in December 2026 so the portal shares the EG Census design system; the rules below describe the revised system.

## Product posture

The platform is a controlled institutional pilot and implementation-planning system, not a final national production service until production hardening and government publication authority are complete.

## Visual direction

The portal uses the EG Census design system:

- white canvas and surfaces, with a light grey sheet for grouped areas;
- the system font stack (`--font-sans`) and sentence-case headings;
- near-black ink for headings and dark grey for body text;
- hairline borders and row dividers instead of shadows;
- small corners only: 8px for panels, 4.8px for controls, 3.2px for tags, and no fully rounded pill shapes;
- flag-green primary buttons and outlined secondary buttons;
- the flag's green owns the frame: a green, white and red band across the top of every page, green links and active navigation, and a deep green (`--green-ink`) hero and footer;
- colour that carries meaning: green for done or approved, water blue for waiting, in progress and notices, route red for problems, slate for neutral detail;
- tables or row lists for records and queues;
- practical forms with visible labels;
- secondary technical detail behind disclosures;
- no shadows, glows or gradients on surfaces, and no brown, amber, beige, purple or indigo tones.

## Shared tokens

The census tokens in `app/globals.css` are the source for new work: type sizes (`--text-*`), colours (`--paper`, `--sheet`, `--ink`, `--ink-2`, `--ink-3`, `--line`, `--green`, `--water`, `--route`, `--slate` with their soft and ink variants), radii (`--radius-*`) and layout (`--content-width`, `--gutter`, `--rail-width`, `--bar-height`).

The older shared names stay as aliases onto those roles, because existing components and the guard scripts read them:

- `--gov-bg`: page background
- `--gov-surface`: panel surface
- `--gov-surface-raised`: grey sheet
- `--gov-ink`: body text
- `--gov-ink-strong`: headings
- `--gov-muted`: secondary text
- `--gov-line`: hairline border
- `--gov-blue`: water blue
- `--gov-green`: green
- `--gov-gold`: slate (the old gold accent is retired)
- `--gov-red`: route red
- `--gov-radius`: panel corner
- `--gov-radius-sm`: control corner
- `--gov-control-height`: control height
- `--gov-shadow`: none

Do not introduce a second visual token system for a new module unless this file is intentionally revised.

## Address codes

Wherever a location code is shown large, its parts keep fixed colours: the region in green (`--green`), the area in slate (`--slate`), the spot in water blue (`--water`), and muted dashes. The homepage explains the three parts in the same colours, and marks drawn on photos use the spot colour, because a mark stands for one 5 m spot.

## Homepage

- The hero leads with the code check: the title, the address code field and its button, then one sentence on what the service does.
- The homepage has no staff sign-in link; staff open `/login` directly.
- The hero photo shows three neighbouring homes, each with its own gate marked with a rectangle in the spot colour and its real code. From 1280px the scene sits behind the title; below 1280px it is a band under the code check, so the motion is never hidden behind text.
- The "how to read" block sits on a pale green panel (`--field-soft`), the palest tint on which the region, area and spot colours all keep 4.5:1.
- White text over the photo keeps at least 4.5:1 contrast (3:1 for the title) at every width. The scrim is tuned to the current photo; measure again whenever the photo changes.

## Motion

- Motion explains, it does not decorate: the emblem's stars arrive once on load, and the homepage scene draws each entrance's mark and then shows its code, on a slow loop.
- CSS keyframes only. No interaction transitions and no translate motion; the geometry guard checks both.
- The resting state of every animated element is its finished frame, so when reduced motion turns animation off the content still shows.

## Imagery

- Photographs show well-kept homes and streets in Equatorial Guinea, with no damage, clutter or legible signs.
- Every place on the site gets its own picture; never reuse one image in two places.
- Text sits on a photo only over a measured scrim, never on a card floating over the image.

## Page rule

Every page must have:

1. one clear purpose;
2. one primary action or primary workflow;
3. clear data fields;
4. public/private data boundaries;
5. readable empty/loading/error states.

Do not add a dashboard block unless the user can act on it.

## Language rule

Use plain official service language:

- register;
- check;
- track;
- review;
- verify;
- publish;
- export;
- approve;
- reject;
- return for correction.

Avoid hype and vague automation language. Do not use:

- AI dashboard;
- command center;
- mission control;
- smart civic platform;
- autonomous platform;
- futuristic admin panel.

## Component rule

Prefer these reusable patterns:

- `page-shell` for page bounds;
- section headings with `section-label` only when useful;
- `public-task-panel` for official work panels;
- tables for records and queues;
- compact rows for mobile records;
- `details` / disclosure blocks for advanced or secondary work;
- text-first status with colour as secondary support.

Avoid these anti-patterns:

- decorative card walls;
- pill clouds;
- fake widgets;
- emoji controls;
- raw payload-style UI;
- repeated platform overview grids inside staff pages;
- exposing operator-only fields on public routes.

## Public/staff boundary

Public routes are for citizens and public verification:

- `/`
- `/geotag`
- `/track`
- `/issue`
- `/code/[code]`

Protected routes are for staff/operator workflows:

- `/field`
- `/registry`
- `/signage`
- `/reports`
- `/territories`
- `/exports`
- `/verify`

Public routes must not expose private contact data, raw evidence files, internal reviewer notes, full D.I.P. data, or operator-only status details.

## Verification rule

Before reporting a UI phase complete, run:

```bash
npx tsc --noEmit --pretty false
npm run test:quality
npm run build
```

For live/deployed work, also verify representative public and protected routes in the browser, check console output, and clean temporary smoke data.
