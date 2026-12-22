---
version: 1
slug: "frontend-src-app-tsx"
primary_target: "frontend/src/App.tsx"
related_targets: ["frontend/src/Home.tsx"]
---

# Surface: whole dashboard (Now, Day by day, Months by year, Year by year)

Scope: every view of the frontend. Mode: Operate. Audience: the owner, on a phone for quick looks and on a desktop for history. Job: see in one second whether the panels produce now; read history calmly. Constraints: no extra API requests, keep the sun/moon arc, light and dark schemes, reduced motion, metric colours fixed per metric.

## Direction contract

**THESIS:** The app wears the sky that is over the panels right now. Refuses the category default of a dark navy energy dashboard with glowing cards, and the white card grid with a yellow accent.

**OWN-WORLD:** A sky band computed from estimated sunrise and sunset and the last reading: night ink, dawn peach under indigo, day blue, golden hour, dusk violet, greyed when output is far below a clear sky. Below it a plain paper sheet (cool white, or night paper in dark mode) with rounded top edge, ink-blue type in one family (Figtree), tabular figures, no cards, no glass. Sun is a pale disc with soft halo rings; the moon shows its real phase.

**STORY:** The owner opens the page, reads the power right now huge on today's sky, sees today's energy as a sentence, and goes to Days, Months or Years. Every view keeps the same sky band as its header, with the page's headline number in it, and the content on paper below.

**FIRST VIEWPORT:** Phone 390x844: header (name, date, status) on the sky; the dotted arc with the sun at its place and sunrise/sunset times; label "Power right now", the number at ~4.75rem; one sentence with today's kWh and when the sun sets. Paper sheet rising from the bottom with this month and capacity rows; bottom tab bar Now / Days / Months / Years. Desktop: same band full width, tabs in the header on the sky.

**FORM:** Pick card "Sky by the hour" (grounded list position 1, user-chosen over the assigned almanac). seed:c77c880cdbf642a7. Signature move: the sky colour follows the real time of day and output, shared across all views and animated between pages with a view transition where the sky band morphs and the sheet slides by page order.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
