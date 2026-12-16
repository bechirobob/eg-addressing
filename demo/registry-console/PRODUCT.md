# Product

Registry console demonstration for the Equatorial Guinea national addressing platform, the first service on the National Location Infrastructure. It runs against a simulated register so officials can see what a government-grade address registry backend could look like before the real one exists.

## Platform

web

## Stack

Next.js 16 App Router, React 19, Tailwind CSS 4, radix-ui primitives, motion, lucide-react icons, Leaflet on canvas for maps, node-postgres against PostgreSQL 16 with PostGIS. Deployed as a standalone build in Docker on a single host behind Caddy, read-only at the public edge.

## Users

- Ministry officials, programme leadership and the System Design Authority evaluating whether the national register is worth building and how it would be run. They look over the whole country at once and want to know where things stand and where they are heading. (Owner, 2026-12-15.)
- Registry supervisors who would run the desk, field and review queues day to day. (Inferred from the work modules already built: requests, field, review, corrections, releases.)

## Product Purpose

Give an oversight view of the national address register: what has been registered, where coverage is thin, where work is piling up, what is happening right now, and where the trend is going. Every record, request, field visit and release opens to its full history. (Owner: "something that feels like you can look over things, see things, and see where things are going.")

## Positioning

A government system, so it must be trustworthy and plain to read, and it must still look good. It is its own product with its own identity. It must not reuse the EG Census console's shell, layout, assets or overview composition. (Owner, 2026-12-15.)

## Operating Context

Shown on laptops and large office displays in ministry and registry offices, in daylight. Demonstrations are often driven by one person while others watch. (Inferred.) Bilingual: Spanish and English across every workflow.

## Capabilities and Constraints

- All data is simulated and labelled as simulated on every screen. Never connected to a registry authority.
- Publication, certificates and signage stay locked until the institutional authority is recorded.
- The public edge is read-only (GET and HEAD only).
- Location code grammar `{AN|BI|RM}-{4 letters}-{4 digits}`: 500 m areas, 5 m squares. Not to be changed here.
- Live updates arrive by polling every 4 seconds.
- No new dependencies without the owner's approval.

## Brand Commitments

- No pill shapes: small corners only; circles only for dots and avatars.
- No brown or brownish colour in any role (amber, mustard, olive, rust, beige, cream included).
- No purple or indigo gradients, glows or other stock "AI" palettes.
- Logos and illustrations come from the image tool, never hand-drawn SVG.
- Restrained, human-designed interface: no decorative dashboard patterns, unnecessary cards, gradients, shadows or glass.

## Evidence on Hand

A live simulation on the demonstration host: about 38,500 address records across Bioko, Río Muni and Annobón, with intake requests, field visits, evidence reviews, corrections and weekly releases accruing in real time.

## Product Principles

- Look over the whole, then open any part. Every number leads to the rows behind it.
- Show direction, not only state: trends and projections sit next to the current figure.
- Plain language over registry jargon; a newcomer should understand each screen without a briefing.
- It is a demonstration: keep it light and isolated, never present it as production.

## Accessibility & Inclusion

WCAG 2.2 AA contrast. Full keyboard use. Colour is never the only signal for state. Reduced motion respected. Works from phone width to wide monitors and at browser zoom.
