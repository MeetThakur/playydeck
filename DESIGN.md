# Playdeck design

**Idea:** every game is a table. Friends sit around it, you sit at the bottom, and things physically happen on it.
Scene: friends on a call at 10pm, laptop or phone, a lamp on. Loud, warm, tactile. Never a dashboard of cards.

Reference implementation: `client/src/screens/dibs/` (screen, reveal choreography) and `client/src/ui/`.

## Material
- `data-table="<game>"` on an ancestor dresses everything. Use only the variables/utilities it sets: `bg-table`, `bg-table-deep`, `bg-table-lite`, `text-on-table`, `text-on-table-soft`, `bg-tray`, `bg-tray-2`, `border-line`, `bg-accent`/`text-on-accent`, `bg-yes`/`bg-no`/`bg-maybe`. Both themes come free via `light-dark()`. No `dark:` classes, no hard-coded greys.
- The cloth is one saturated colour across the whole screen (`.cloth`). Game objects sit on it directly with soft offset shadows (lamp overhead). The one panel is the tray at the bottom.
- Objects are lacquered toys: rounded, a lip along the bottom edge (`inset 0 -4px 0 rgb(0 0 0/.18)`), one highlight top-left. Drawn as SVG/CSS. Outlined details use `#1d1320`.
- Buttons: `btn-primary` (one per screen), `btn-secondary`, `btn-danger`, `btn-ghost`, `btn-lg`. Inputs: `field`, `label`.
- Type: `font-display` (Bagel Fat One) for names, numbers and headlines at 20px or larger. Onest for everything else, 14px minimum. Sentence case.

## Refused
Bordered white cards in a grid, black outlines around panels, hard zero-blur shadows, emoji as artwork, tiny uppercase letter-spaced labels, eyebrow text above headings, gradient text, glass blur, a coloured bar down one side of a box, "Turn #4" style metadata nobody needs.

## Layout
- In-game screens use `<Stage s info tray menu>`: rivals along the top, game in the middle, you + one `<Prompt>` + your controls in the tray. It fills the viewport and never scrolls; the game object is as large as the space allows. Must work from 360x640 to 1920x1080 without overlap or clipping.
- Lobbies use `<LobbyStage>`; endings use `<Finale>`. Do not build your own.
- Targets are at least 44px on touch. On coarse pointers, tap aims and a button in the tray confirms anything irreversible.

## People
- A player is always `<Piece color mood look bot crown>`, never an initial in a circle. Moods react to what just happened. `[data-seat="<playerId>"]` is on every seat, for launching effects from a person.

## Motion and sound
- `motion/react`, with `SPRING` and `BOUNCE` from `ui/controls`. Things travel from where they were to where they are; nothing teleports or fades in from nowhere. Animate transform and opacity.
- Events first, then state: `client.onEvent(name, fn)` fires just before the snapshot that includes it. Use it (or a diff of the snapshot) to stage the moment, then settle.
- Every meaningful action has a sound from `play()` and, where something breaks or lands, `burst()`/`burstFrom()`/`shake()`. Use the existing names; one hero moment per turn.
- `<TurnCue when text>` announces your turn. Anyone waiting still gets something to watch.
- Reduced motion is handled globally; don't make information depend on animation.

## Voice
Short, plain, a little cheeky. Say what happened and what to do. "Waiting for Leo to aim", not "Please wait for the active player".
