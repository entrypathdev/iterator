<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/logo-dark.svg">
    <img src=".github/logo-light.svg" alt="" width="72" height="72">
  </picture>
</p>

<h1 align="center">Iterator</h1>

<p align="center">Review playlists that run inside your app on the dev server.</p>

Even when you're happy letting a coding agent write the code, sometimes you want to check what it changed yourself, in the browser. Normally that's a bit of a faff. You have to work out what it touched and hunt around the app to test it, then describe whatever's broken back in chat, stuff like "the button on the orders page disappears too fast".

Iterator does that prep for you. Alongside its change, the agent writes a playlist of steps: a page, an element, what to try and what should happen, plus a before screenshot if it took one. You walk through them in the app and approve each step or ask for changes with a note. Hit send and the agent gets one Markdown and JSON report with every verdict and note, so it can fix what you flagged and bump the revision.

<p align="center">
  <img src="screenshots/desktop-step1.png" alt="A step in progress: the status filter is ringed in the app, and the card shows what to try, what to expect, and a before screenshot" width="100%">
</p>

## Setup

Tell your agent:

```text
Set up Iterator in this project: https://raw.githubusercontent.com/entrypathdev/iterator/main/skills/iterator/setup.md
```

It installs the package, adds the Vite plugin, hooks Iterator into your router and installs the Iterator skill.

To do it by hand instead, you need Node 22.18+ and Vite 6+.

```sh
npm install -D @entrypath/iterator
```

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import iterator from '@entrypath/iterator/vite';

export default defineConfig({
  plugins: [iterator()],
});
```

Add `.iterator/` to `.gitignore`, then give your agent the skill:

```sh
npx skills add entrypathdev/iterator
```

### Plugin options

| Option | Default | Description |
| --- | --- | --- |
| `dir` | `.iterator` | Playlist folder, relative to the Vite root. |
| `inject` | `true` | Loads Iterator via Vite's dev client on every page. Set `false` to load it yourself with `if (import.meta.env.DEV) import('virtual:iterator')`. |
| `appUrl` | Vite server URL | Base URL for review links printed in the terminal. Set this to your app URL, such as `process.env.APP_URL`, when a backend serves the pages. |

### Backend-rendered apps

The plugin hooks into Vite's dev client, so it loads on any page that includes `@vite/client`, including pages rendered by Laravel, Rails, or Django.

Iterator fetches playlists and posts feedback to `/__iterator` on the Vite server origin. Add the page's origin to Vite's `server.cors`. Recent versions of `laravel-vite-plugin` allow `APP_URL` by default.

## How a review runs

1. The agent writes `.iterator/<id>.json` and checks it with `npx iterator validate`.
2. The dev server logs a review link, such as `http://localhost:5173/orders?iterator=order-dispatch`. Open pages also show a "steps to review" pill until feedback for that `rev` is sent.
3. For each step, Iterator navigates to its route and rings the target element. The card shows the instructions and expected outcome; the reviewer chooses **Approve**, **Request changes** with a note, or **Skip**.
4. **Send to agent** posts the review to the dev server. It writes `.iterator/feedback/<id>.rev-<n>.md` and `.json` and logs a one-line summary in the terminal. Both formats can also be copied from the recap.
5. After making fixes, the agent bumps `version.rev` in the playlist. Open pages receive the update over Vite's WebSocket and switch to the new rev without a reload.

<p align="center">
  <img src="screenshots/desktop-sent.png" alt="The recap after sending: each step's verdict, the reviewer's notes, and the Markdown preview" width="75%">
  <img src="screenshots/phone-step.png" alt="The same step on a phone, shown as a bottom sheet" width="21.7%">
</p>

Iterator mounts the overlay only when one of these holds:

- The URL includes `?iterator=<id>`. The parameter is removed on load with `history.replaceState`.
- The tab has a review in progress in `sessionStorage`.
- The dev server has a valid playlist with no feedback for its current `rev`, and the reviewer has not dismissed that `rev`.
- The page provides an inline playlist.

## Writing playlists

An agent writes a playlist to `.iterator/<id>.json`, where `<id>` matches the `id` field inside the file.

```json
{
  "$schema": "../node_modules/@entrypath/iterator/schema/playlist.v1.json",
  "format": "iterator.playlist/v1",
  "id": "order-dispatch",
  "title": "Order dispatch improvements",
  "version": {
    "rev": 1,
    "commit": "a1c9e4f",
    "branch": "feat/order-dispatch",
    "preparedAt": "2026-12-11T14:02:00Z"
  },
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
      "before": "shots/orders.bulk-dispatch.png",
      "files": ["src/orders/OrdersToolbar.tsx", "src/orders/actions/dispatch.ts"]
    }
  ]
}
```

Rules:

- `id` and each step `id` use lowercase letters, digits, `.`, `-`, and `_`, starting with a letter or digit. Feedback is keyed by step `id`, so keep step IDs stable across revisions.
- `id`, `title`, `version.rev` (whole number, 1 or more), and `steps` are required. Each step requires `id`, `title`, `instructions`, and `expected`.
- `route` starts with `/`, or `#/` for hash routers. Omit it if the step applies on any page.
- `instructions` and `expected` support `**bold**`, `*italic*`, and `` `code` ``. HTML is escaped.
- `before` is a path relative to `.iterator/` (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, or `.avif`, served at `/__iterator/files/`), an absolute URL, or a rooted path. `beforeFocus` sets CSS `object-position` on the thumbnail; the default is `left top`.

The agent's instructions are the Iterator skill in [`skills/iterator/SKILL.md`](skills/iterator/SKILL.md). The JSON Schema is in [`schema/playlist.v1.json`](schema/playlist.v1.json).

### Feedback format

Sending a review writes `.iterator/feedback/<id>.rev-<n>.md`:

```markdown
## Iterator feedback: Order dispatch improvements

Playlist `order-dispatch`, rev 1 (`a1c9e4f` on `feat/order-dispatch`). Reviewed 11 Dec 2026, 14:31.
1 approved, 1 changes requested, 0 skipped.

### 1. `orders.status-filter`: Approved
Filter orders by status, on `/orders`.

### 2. `orders.bulk-dispatch`: Changes requested
Dispatch several orders at once, on `/orders`.

> The Undo confirmation leaves after about two seconds, not six.
```

A matching `.json` file (`format: "iterator.feedback/v1"`) is written beside it. It holds per-step verdicts (`approved`, `changes_requested`, `skipped`, `not_reviewed`), notes, and a `target` entry with `found: false` when a step's selector was not found on the page.

## Routing

When moving to a step on another route, Iterator dispatches a cancellable `iterator:navigate` `CustomEvent` on `window` with `detail: { route, step }`. If nothing calls `preventDefault()`, it sets `location.hash` for `#` routes or calls `location.assign` for path routes.

Single-page apps can cancel the event and pass `e.detail.route` to their router:

```ts
// Vue Router
window.addEventListener('iterator:navigate', (e) => {
  e.preventDefault();
  router.push(e.detail.route);
});

// Inertia
window.addEventListener('iterator:navigate', (e) => {
  e.preventDefault();
  router.visit(e.detail.route);
});

// React Router (data routers)
window.addEventListener('iterator:navigate', (e) => {
  e.preventDefault();
  router.navigate(e.detail.route);
});
```

Iterator tracks route changes via `popstate`, `hashchange`, and `location.href` checks. Path comparisons ignore trailing slashes and query strings.

If your app has a sticky top bar, set `--iterator-offset-top` on `:root` to its pixel height, such as `64px`. Iterator reads this value when placing the step tag near the top edge and checking whether a target has scrolled above the viewport. On narrow viewports it also adds this clearance when scrolling a target into view.

## CLI

```sh
npx iterator validate [dir]   # validate playlists and before screenshots (default .iterator)
npx iterator status [dir]     # list each playlist's rev and feedback state (default .iterator)
```

`validate` checks JSON syntax, required fields, that each file name matches its `id`, and that relative `before` screenshots exist inside the playlist folder. It exits non-zero on errors; unknown fields print as warnings and do not fail the check.

## Without Vite

The runtime works without the Vite plugin as an ES module. Without a dev-server endpoint, the recap offers **Copy** instead of **Send to agent**, and `before` paths are used as-is in `<img src>`.

Put a playlist in the page and load the auto entry:

```html
<script type="application/json" id="iterator-playlist">{ ... }</script>
<script type="module" src="/node_modules/@entrypath/iterator/dist/runtime/auto.js"></script>
```

With a bundler, import `@entrypath/iterator/auto` instead. You can also assign the playlist to `window.ITERATOR_PLAYLIST`, or call `start` and `stop` yourself:

```ts
import { start, stop } from '@entrypath/iterator';

start({ playlist });
```

## Working on Iterator

```sh
bun install
bun run example     # run the Larkspur demo shop with a playlist ready to review
bun run check       # typecheck, unit tests, and validate the example playlist
bun run build       # emit dist/ with type declarations
```

Node 22.18+ and Vite run the TypeScript source directly via type stripping, without a build step.

```text
src/runtime/   Shadow DOM overlay: activation, views, placement, routing (browser)
src/shared/    playlist validation and feedback formatting (browser and Node)
src/node/      reading playlists and writing feedback in .iterator/
src/vite/      dev-server Vite plugin and /__iterator middleware
src/cli/       iterator validate and status commands
test/          unit tests (node --test)
schema/        JSON Schema for playlists
skills/        the Iterator agent skill and its setup steps
examples/      Larkspur demo app
screenshots/   desktop and phone captures of Larkspur
mockup/        original static design mock-up, kept for reference
```

### Releasing

```sh
npm version minor          # or patch, major, prerelease --preid beta
git push --follow-tags
```

The tag triggers the Release workflow, which checks, builds and publishes to npm, then creates a GitHub release with generated notes. Tags with a pre-release suffix such as `v0.2.0-beta.0` publish under the `next` dist-tag.

## Licence

[MIT](LICENSE)
