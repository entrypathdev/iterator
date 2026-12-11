---
name: iterator
description: Hand a UI change to a person to check in the running app, using an Iterator review playlist, then act on their feedback. Use after finishing a UI change in a project with @entrypath/iterator or a .iterator/ folder, when asked to prepare a review, when new files appear in .iterator/feedback/, or when asked to set Iterator up.
---

# Iterator

When you finish a change that a person should try in the running app, write a
review playlist. The dev server picks it up, walks the reviewer through it step
by step, and writes their verdicts back to a file for you to read.

If the project doesn't have `@entrypath/iterator` installed yet, or you were
asked to set it up, follow [setup.md](setup.md) first.

## 1. Write the playlist

Save it as `.iterator/<id>.json` in the Vite root (next to `vite.config.*`).

```json
{
  "$schema": "../node_modules/@entrypath/iterator/schema/playlist.v1.json",
  "format": "iterator.playlist/v1",
  "id": "order-dispatch",
  "title": "Order dispatch improvements",
  "version": { "rev": 1, "commit": "a1c9e4f", "branch": "feat/order-dispatch", "preparedAt": "2026-12-11T14:02:00Z" },
  "steps": [
    {
      "id": "orders.bulk-dispatch",
      "title": "Dispatch several orders at once",
      "route": "/orders",
      "target": "[data-testid=\"orders-toolbar\"]",
      "instructions": [
        "Tick two orders that are **Awaiting dispatch**.",
        "Press **Mark dispatched** in the bar above the table.",
        "Try **Undo** on the confirmation."
      ],
      "expected": "Both orders switch to **Dispatched** straight away. A confirmation offers **Undo** for six seconds, and Undo puts both orders back.",
      "files": ["src/orders/OrdersToolbar.tsx", "src/orders/actions/dispatch.ts"]
    }
  ]
}
```

- **`id`** names the piece of work and matches the file name. Lower case,
  digits, `.`, `-`, `_`. Keep it for the life of the branch.
- **`version.rev`** starts at 1. Bump it every time you change the playlist
  after a reviewer has seen it. Feedback is filed by rev. Fill `commit`
  (short SHA), `branch` and `preparedAt` (now, ISO 8601) from the working tree.
- **One step per behaviour** the reviewer should check, in the order they'd
  meet them. Three to seven steps is about right.
- **Step `id`s** look like `area.change` and stay the same across revisions.
  Feedback refers to them, so changing one loses the thread.
- **`route`** is the path the step happens on. Iterator takes the reviewer
  there. Use `#/path` if the app uses a hash router. Leave it out only if the
  step can happen on any page.
- **`target`** is a CSS selector for the element to ring. Prefer
  `[data-testid="…"]`, and add one to the component if there isn't one. It must
  be on the page without any interaction: if the thing you changed only appears
  after a click, target the control the reviewer clicks.
- **`instructions`** are imperative, one action each. Name controls by their
  visible label in `**bold**`. Use the app's words, not the code's.
- **`expected`** is concrete and observable: labels, counts, timings, what the
  URL gains. Never "works correctly".
- **`before`** (optional) is a screenshot of how it looked before the change,
  relative to `.iterator/`, e.g. `shots/orders.status-filter.png`. Capture it
  before you change the code. `beforeFocus` sets which part the thumbnail
  shows (`center`, `right top`).
- **`files`** lists the files you changed for that step.

Strings support `**bold**`, `*italic*` and `` `code` `` only. HTML is shown
as text, never rendered.

## 2. Check it

```sh
npx iterator validate
```

It exits non-zero and names each problem by its JSON path
(`steps[2].expected must be a non-empty string`). The dev server prints the
same problems when the file changes. Fix them before handing over.

## 3. Hand it over

Give the reviewer this link, built from the dev server URL and the first
step's route:

```
http://localhost:5173/orders?iterator=order-dispatch
```

The dev server prints it when it sees the playlist. Without the link, any page
on the dev server shows a small "steps to review" pill until the reviewer
sends feedback for the current rev.

## 4. Read the feedback

When the reviewer presses **Send to agent**, the dev server writes

```
.iterator/feedback/<id>.rev-<rev>.md     for you to read
.iterator/feedback/<id>.rev-<rev>.json   the same, structured
```

and prints a one-line summary. `npx iterator status` lists each playlist and
whether its feedback is in. If the reviewer copied the feedback instead, they
will paste the same Markdown to you.

Each step has one verdict:

| Verdict | What to do |
| --- | --- |
| `approved` | Nothing. |
| `changes_requested` | The note says what's wrong. Fix it. |
| `skipped` | The reviewer didn't check it. Don't treat it as approved. |
| `not_reviewed` | They wrapped up before reaching it. |

A step with `"target": { "found": false }` (Markdown: "Target … was not found
on the page") means your selector didn't match on that route. Either the
selector is wrong or the feature isn't rendering there (behind a flag, not
built, wrong route). Find out which.

## 5. Revise

After fixing, update the same file: bump `version.rev`, refresh `commit` and
`preparedAt`, keep the IDs of steps you're asking about again, and add any new
ones. Drop approved steps unless your fix could have changed them. Open pages
pick up the new rev straight away.

## Don'ts

- Don't reuse a rev the reviewer has already seen.
- Don't target elements by generated class names (`.css-1x2y3z`); they change.
- Don't put credentials or customer data in a playlist or screenshot.
- Don't commit `.iterator/` unless the team wants playlists in history; it's
  meant for the dev loop.
