# Iterator: reviewer experience mock-up

A static mock-up of the review overlay, running on top of a fictional host app (Larkspur, a bookshop back office). Plain HTML, CSS and vanilla JavaScript, with no dependencies and no build step.

- `index.html` is the live demo. Follow the playlist from the intro card.
- `states.html` shows every state side by side at desktop and phone widths.
- `index.html?state=<name>` opens one staged state: `intro`, `step`, `changes`, `list`, `collapsed`, `offroute`, `missing`, `recap` or `finished`.

Run it with `python3 serve.py [port] [bind]` (static files, caching off) or any static server.

## Files

| File | What it is |
| --- | --- |
| `js/playlist.js` | The agent-authored playlist: stable step IDs, route, target selector, instructions, expected behaviour, optional before screenshot. |
| `js/iterator.js` | The overlay runtime: routing to steps, finding and ringing targets, card placement, verdicts, persistence and export. |
| `css/iterator.css` | Overlay styles, prefixed `.itr-`. The real runtime would use a shadow root instead. |
| `js/host.js`, `js/fixtures.js`, `css/host.css` | The fictional host app and its data. Iterator only reads its DOM and follows its routes. |
| `shots/` | "Before" screenshots, captured from the host app with `?before=1`. |
| `screenshots/` | Captures of each state at 1440×900 and 390×844. |

## Design choices

- **Ring, not spotlight.** The target gets a two-tone ring (a white hairline inside ink, so it reads on light and dark pages) and a numbered tag. Nothing is dimmed and the ring ignores the pointer, so the change stays fully usable.
- **The card never covers the target, and it barely moves.** It docks in a corner and picks its side once, when a step opens. It takes the side the target isn't on, so scrolling (which only moves the page up and down) never makes it hop. It also stays out of the target's row, so the label next to the target stays readable. A target too wide to dodge sideways, such as a toolbar across the table, keeps the card on its side, and the page scrolls the target into the gap above or below it. While you scroll, the card moves only if it would actually touch the target, and only to a fully clear corner, up or down before across. If no corner is clear, it stays put. On a short screen the card caps its height so there is always a gap for the target. On phones it becomes a bottom sheet and scrolls the target into the space above it.
- **Visibly not the app.** Ink and paper with system type, and colour kept for the verdicts, so overlay and change never blur together. The mark is two finished steps and a tick, cut out of a tile; it turns green when the review is done.
- **No thumb on the scale.** Approve and Request changes carry equal visual weight. Skip is quieter. After a verdict the card waits a beat, then moves to the next step without one.
- **Feedback, never a merge.** Nothing in the overlay can change the code. Export is Markdown or JSON keyed by step ID, playlist and rev.
- **Opened, collapsed, finished.** The card tucks into a pill that keeps your place, and the finished state is a small receipt with copy-again. On phones, touching the page tucks the sheet; drag the handle down or the pill up.
- **Graceful when the target isn't there.** It says what it looked for, where and for how long, offers to tell the agent with a prefilled note, and still lets you review by hand. Wandering to another page shows the way back.

Keyboard: `[` and `]` move between steps (not while typing), `Esc` tucks the card away, and Ctrl or ⌘ + Enter saves a note.

## Simulated or out of scope

- The playlist is a global from a script tag. There is no dev-server plugin, file loading or HMR.
- Routing is hash-based in the mock host. A real runtime would follow the History API.
- Progress is kept in `sessionStorage` per playlist and rev, so it survives reloads in one tab. **Start over** in the step list clears it.
- Copy uses the Clipboard API on HTTPS and falls back to `execCommand` on plain HTTP. Nothing is sent anywhere.
- Before screenshots were captured by hand for two steps. An agent would capture these itself.
- The overlay is not in a shadow root, and there's no dark-mode host, no playlist update mid-review and no multi-reviewer story yet.
