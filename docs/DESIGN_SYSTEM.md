# Design system

Tokens live in `src/app/globals.css`; components use semantic names only (`bg-surface`, `text-ink-2`, `border-rule`, `text-accent`).

## Colour
| Role | Dark | Light | Use |
| --- | --- | --- | --- |
| canvas | #0d1522 ink navy | #f4f6f9 cool paper | page background |
| surface / raised | #121b29 / #171f2c graphite | #ffffff | inputs, cards that hold decisions |
| sunken | #0a111c | #eceff4 | hovers, quiet fills |
| ink / ink-2 / ink-3 | #e7ecf3 / #b4bfcf / #7f8ba0 | #0f1a2b / #3a4658 / #66718a | text hierarchy |
| rule / rule-strong | #223044 / #2f3f56 | #dde2ea / #c3cad6 | hairlines, input borders |
| accent | #46c2da refined cyan | #0a7e95 | primary actions, requirement marks, focus |
| ok / warn / danger | soft and strong pairs | | status only |

Cyan is rationed: primary button, focus ring, the current stage, things that need the person, requirement marks. Nothing decorative.

## Type
- **Newsreader** (variable, optical sizes) for titles, the understood objective and the prompt title. Editorial and calm.
- **IBM Plex Sans** for the interface. Technical, legible at 13–15 px.
- **IBM Plex Mono** only where text *is* technical content: the prompt body, requirement IDs, model IDs, env var names.
Scale: 12 / 13 / 15 (base) / 18 / 21.6 / 26 / 37 px. Sentence case throughout; no all-caps labels.

## Layout
Desktop: sidebar 252 px | session column (max 46 rem, centred) | details 368–400 px. Both side panels collapse. Mobile: drawer navigation and a Session / Details switch. Hairlines separate regions; no card grids. Radii: 3 px controls, 6 px inputs and buttons, 10 px for the single decision card.

## The signature: the manuscript
The finished prompt is shown as a numbered manuscript in Plex Mono with a margin column. Each requirement the coverage check found is pinned as a cyan `R-00n` mark next to the line that satisfies it; hovering shows the requirement. On mobile the marks fold inline. It makes traceability something you can see rather than a claim.

## Motion
One entrance (`animate-settle`, 280 ms) when a new stage's output appears; a pulse on the active stage; a caret while streaming. All disabled under `prefers-reduced-motion`.

## Accessibility
Visible 2 px focus rings, keyboard reachable controls, radio groups for options, `role="switch"` toggles, `aria-live` status line, labelled meters and stage dots, 40 px+ touch targets on mobile, contrast checked for both themes.

## Reviewing layouts without a database
In development only, `/dev/specimen/interview`, `/dev/specimen/approval` and `/dev/specimen/complete` render the real Studio components with a clearly fictional fixture (`tests/fixtures/turf-session.ts`). Production builds return 404 for these routes.

## This product's style is not imposed on user prompts
The creative direction OFFSCRIPT writes into a user's prompt comes from that user's requirements, never from these tokens.
