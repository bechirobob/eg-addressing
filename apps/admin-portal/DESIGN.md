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
- green links and active navigation on a white frame, with no decorative flag band across the top of the page;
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

Wherever a location code is shown large, its parts keep fixed colours: the region in green (`--green`), the area in flag red (`--route`), the spot in water blue (`--water`), and grey dashes (`--ink-3`). Code parts are never faded or tinted pale. On a plate the code sits on a white field, as on an enamel plate, so every part keeps its colour against the green; a code is never set white. Where the homepage story reads the spot's two halves one at a time, the row digits take berry (`--berry`, `#b4126a`) and the column digits teal (`--teal-ink`), the colours of their bands on the map and of their marks in the story's text. No dull or near-black colour stands for a code part. The homepage explains the parts in the same colours, and marks drawn on photos use the spot colour, because a mark stands for one 5 m spot.

## Homepage

- The hero is the service itself, and it is the one band that leaves the content column: the map runs to the right edge, so on wide screens the text keeps close to the left edge (at most 6vw in) and the homepage header and staging notice follow the same inset, so the logo stands over the headline. Every other section stays on the content column.
- The hero is the service itself: the address code field and the readout on white, beside a live map of the national grid. On load it plays a short tour of the example code `BI-CNZA-6847`, flying from its region to its 500 m area to its 5 m square, with a note on each part. Visitors can type a code, tap the map for the square under their finger, or follow their phone's location, and the readout asks the public register whether that square has a published address.
- A "How it works" button in the hero leads to the plate showcase.
- Below the hero, in order: why the country needs codes (named streets against all streets, from the OpenStreetMap figures in the research notes, over a photo of an unnamed junction), what a code changes (a two-column table, today against with a code, stacked into labelled rows on phones), how it works (the plate showcase), how a code is read (a map that stays in view while six steps scroll past, each lighting its part of the code), the neighbours scene (three gates, each with its own code), and how a location becomes official (annotated photos of capture and review, then the buttons to register a location and track a request).
- The plate showcase puts the address plate early, beside a map that never needs scrolling out: buttons for the whole country and its three regions, a button for each town, and the plate for the town picked. Every town on it has a real code checked against its place name: Malabo `BI-CPGY-5586`, Bata `RM-PEVD-1357`, Ebebiyín `RM-SJVJ-1181`, Mongomo `RM-KSEG-2376`, Evinayong `RM-HPGN-9398`, San Antonio de Palé `AN-AHVV-5969`. On phones the plate comes before the map, so the code is the first thing seen.
- A region or town button flies the map to the plate's town. While it flies, the plate reads the code of the 5 m square under the sight in the middle of the map, frame by frame, and lands on the town's square with its town and province; over open sea it shows empty slots and "Outside the grids". The QR code waits for the landing. The plate changes only when someone picks; it never turns on a timer.
- The plate copies the issued plate: dark green, the coat of arms, the flag, the country's name in Spanish, the code with its spot set largest, the town and province, and a QR code that opens the public check for that square. Pressing it turns it over to a back that reads the code part by part. It keeps one 3:4 shape for every town, so it never changes height.
- Region colours from the flag mark the three grids in the showcase only (its region buttons and the grid outlines on its map): Bioko water blue, Río Muni green, Annobón route red. The whole country is ink. Towns carry no colour mark and the map has no town pins; the town on the plate is framed in ink.
- The homepage has no staff sign-in link; staff open `/login` directly.
- The homepage talks to the reader the way a person would explain it: "you", contractions, short sentences, and "we" where the company speaks. Every sentence states something the service does today, and no sentence repeats another section's.
- The footer is white: a picture of Malabo's waterfront under Pico Basilé, with the cathedral's twin spires, that rises out of the footer's rule; then the palms along the waterfront are planted one by one (trunk grows, crown opens) and sway, each at its own pace. The picture is built in layers on the white page: the mountain, clouds, the town, then the palms. The clouds are a WebGL drawing cut to the mountain's outline, so they show as white mist drifting across its green slopes and vanish into the white sky; the mountain is a clear green (#92DAA9) so the mist reads. The clouds draw at 30 frames a second, only while the footer is on screen, and hold still under reduced motion. The palms are separate drawings over the picture, positioned in fractions of its width and height so they keep their spots at every width. Below it the company speaks: "From BeCoreOps to the people and Government of Equatorial Guinea", with what residents and the Government each get. Then the coat of arms over the national motto in the flag's colours (Unidad green, Paz blue, Justicia red), the public services and sources, the company signature, and the company's name set across the full content width at the very bottom.
- In the readout, parts the tour has not reached keep their key colour; only their sentence steps back to grey.

## Maps

- Every map uses `createBaseMap` and `CodeDrawing` from `components/map-kit.ts`, so the homepage, the code story, register a location and check a code draw codes the same way.
- Tiles are OpenStreetMap at reduced saturation, so the code's own colours lead, loaded from `tile.openstreetmap.org` as its tile policy asks and cached by the browser from the server's headers. The attribution keeps a plain Leaflet prefix.
- Zoom stops at 19 (`CLOSE_UP_ZOOM`), the deepest level OpenStreetMap draws, and snaps to whole and half levels. A half level shows the next level's tiles shrunk, which stays sharp; deeper or quarter levels would show tiles enlarged and blurred. A 5 m square is about 17 px across at zoom 19.
- Each layer of a code has its own colour, drawn the same on every map: the region green and dashed, the 500 m area red and unfilled, the row band navy, the column band teal, the 5 m square water blue, and the 5 m grid lines neutral grey.
- Every map box is moved back by less than a device pixel so it starts on a whole one; a box that starts part-way through a pixel shows a faint line along every tile edge.
- A page scroll never zooms a map; the zoom buttons and pinch do. Maps go no wider than zoom 5, which still fits all three grids on a phone.
- Each drawn part carries a short note in its own colour: the region's grid, the 500 m area, the row and column the digits count, and the 5 m square. After every move `arrangeNotes` places each note in its first spot that stays inside the map and clear of the square, the map's controls and the notes placed before it, the square's note first. The area's and the region's notes hide when no spot is clear, because the code beside the map still names them.
- Every flight goes through `CodeDrawing.fly`: the drawing and its notes are hidden while the map flies and fade in once it lands, because Leaflet stretches vector layers mid-flight instead of redrawing them. As a flight starts, the tiles of its landing view are requested, and nothing beyond it: the tile policy allows short look-ahead and forbids prefetching.
- The code story moves its map only for the step the reader stops on, and leaves it still between steps that share a view.
- A story step is read when its text reaches the reading line (the middle of the window from 1024px, below the pinned map on smaller screens), coming from either direction; between two texts the last one read holds the map.
- The story draws each part the way the code is read. The 500 m lines run across Malabo from the south-west corner, then the nine areas around CNZA show their own four-letter names, read from the grid. The area shows all hundred rows and columns of 5 m squares. The row band climbs from the area's south edge and its note counts 00 to 68; the column band crosses from the west edge, 00 to 47. With reduced motion each step draws its finished state at once.
- Every story step stays in full ink; nothing is greyed out. Each step's key words (BI, RM, AN; the four-letter name; CNZA; 68; 47; the whole code) take their part's colour when the map finishes drawing that part, together with the underline in the code under the map.
- The dense 5 m grid is drawn only after a flight lands.

## Locator pages

Register a location (`/geotag`) and check a code (`/issue`) share one layout, the `locator-*` classes: the map and its readout beside the page's sections from 1024px, the map above them on smaller screens. The readout shows the square's code in its part colours, then the latitude, longitude and the page's own fact (the reading's accuracy on register a location, the register's status on check a code). Sections are split by one hairline each, and disclosures inside them carry no rules.

- Register a location: tap the map, drag the pin, or follow the phone's location; the pin and its 5 m square move together and the readout follows.
- Check a code: any valid code draws its square and area on the map, whether or not an address has been published for it. A published record shows its details and the square its entrance sits in; a code that does not decode gets an explanation of the three parts. Tapping the map checks the square under the finger, and the toggle on the map switches between the 500 m area and the 5 m square up close.

## Motion

- Motion explains, it does not decorate: the emblem's stars arrive once on load, the hero map tours the example code, the story map moves with its steps, and photo notes and the street figures appear as they scroll into view.
- Each kind of button moves its own way: homepage actions (`HomeActionLink`, `HomeActionButton`) fill from the left on hover and give a little on press, and the "How it works" chevron nods downward; the showcase's region colour slides from button to button and the ink frame slides to the town picked; the plate's code rises into its slots the first time it is seen and then follows the map live; pressing the plate turns it over.
- CSS keyframes and the `motion` package (`motion/react`) with the easing curves in `lib/motion.ts`. No CSS transitions and no translate motion in the stylesheet; the geometry guard checks both.
- The resting state of every animated element is its finished frame. With reduced motion, maps jump straight to their final view and every scroll-revealed element shows at once.

## Imagery

- Photographs show well-kept homes and streets in Equatorial Guinea, with no damage, clutter or legible signs.
- Every place on the site gets its own picture; never reuse one image in two places.
- Objects in a photo carry no brown: a terracotta pot or a leather bag is recoloured grey or black before the picture is used. People's skin and hair are never edited.
- Notes on a photo are a small ring on the point it names, with a thin line that runs out below the photo to its label. Labels sit in columns under the image, never over it and never numbered; on narrow photos only their headings show. The notes draw once most of the photo is on screen, left to right: the label appears, its line climbs to the point, and the ring lands. Every ring sits on the thing its label names, and a person in a photo looks at or points to what the section is about.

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

QR codes come from `lib/qr.ts`. After any change to it, decode a generated code with a real reader (a phone, or the browser's `BarcodeDetector`) before shipping; the guards check the markup, not whether it scans.

For live/deployed work, also verify representative public and protected routes in the browser, check console output, and clean temporary smoke data.
