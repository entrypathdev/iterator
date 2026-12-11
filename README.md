<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/logo-dark.svg">
    <img src=".github/logo-light.svg" alt="" width="72" height="72">
  </picture>
</p>

<h1 align="center">Iterator</h1>

<p align="center">Review playlists that run inside your app on the dev server.</p>

A coding agent writes a playlist beside its change. Iterator walks the
reviewer through each step in the real app, rings the thing to look at, and
sends their verdicts back to the agent as a file.

It only shows up when there's something to review, it never ships in a build,
and it has no runtime dependencies.

<p align="center">
  <img src="screenshots/desktop-step1.png" alt="A step in progress: the status filter is ringed in the app, and the card says what to try, what to expect, and how it looked before" width="100%">
</p>

<p align="center">
  <img src="screenshots/desktop-sent.png" alt="The recap after sending: each step's verdict, the reviewer's notes, and the Markdown the agent receives" width="75%">
  <img src="screenshots/phone-step.png" alt="The same step on a phone, as a bottom sheet" width="21.7%">
</p>

## Set up

```sh
bun add -d iterator   # name to be decided before publishing
```

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import iterator from 'iterator/vite';

export default defineConfig({
  plugins: [iterator()],
});
```

Then point your agent at [`docs/agents.md`](docs/agents.md) from `AGENTS.md`
or `CLAUDE.md`, and add `.iterator/` to `.gitignore`.

That's all. The plugin loads Iterator on every page the dev server serves,
including pages rendered by a backend (Laravel, Rails, Django) that only pull
in Vite's client. Options:

| Option | Default | |
| --- | --- | --- |
| `dir` | `.iterator` | Where playlists live, relative to the Vite root. |
| `inject` | `true` | Set `false` to load it yourself with `if (import.meta.env.DEV) import('virtual:iterator')`. |
| `appUrl` | the Vite URL | Where your pages are served, for the review links printed in the terminal. Set it to `process.env.APP_URL` when a backend serves the pages. |

When a backend serves the pages, Iterator talks to the Vite server across
origins, the same way Vite's own client does, so the page's origin needs to be
in `server.cors`. Recent versions of `laravel-vite-plugin` already allow
`APP_URL`.

## How a review runs

1. The agent writes `.iterator/<id>.json` ([format](docs/agents.md#1-write-the-playlist),
   [schema](schema/playlist.v1.json)) and checks it with `npx iterator validate`.
2. The dev server prints a link: `http://localhost:5173/orders?iterator=<id>`.
   Any page also shows a "steps to review" pill until feedback for that rev
   comes in.
3. The reviewer approves, requests changes with a note, or skips each step.
   Iterator takes them to each step's route and rings its target.
4. **Send to agent** writes `.iterator/feedback/<id>.rev-<n>.md` and `.json`
   and logs a summary in the dev server's terminal. Copy is there too.
5. The agent fixes, bumps `rev`, and open pages pick up the new rev at once.

Iterator puts something on the page only when the URL asks for a playlist,
when the reviewer is part-way through one in that tab, or when the dev server
has one awaiting review. Otherwise it adds no DOM at all.

## Routing

Iterator moves between steps by firing a cancellable `iterator:navigate`
event on `window`. If nothing cancels it, it sets the hash (for `#/` routes) or
loads the page, which suits server-rendered apps. Single-page apps should hand
it to their router so the page doesn't reload:

```ts
// Vue Router
window.addEventListener('iterator:navigate', (e) => { e.preventDefault(); router.push(e.detail.route); });

// Inertia
window.addEventListener('iterator:navigate', (e) => { e.preventDefault(); router.visit(e.detail.route); });

// React Router (data routers)
window.addEventListener('iterator:navigate', (e) => { e.preventDefault(); router.navigate(e.detail.route); });
```

Iterator notices client-side route changes on its own; there's nothing to
wire up in the other direction.

If your app has a sticky header, set `--iterator-offset-top` on `:root` to its
height so targets aren't scrolled underneath it.

## Without Vite

The runtime works anywhere as a plain ES module. Put a playlist on the page
and load the auto entry; feedback is copied rather than sent.

```html
<script type="application/json" id="iterator-playlist">{ …playlist… }</script>
<script type="module" src="/node_modules/iterator/dist/runtime/auto.js"></script>
```

Or call it yourself: `import { start } from 'iterator'; start({ playlist })`.

## CLI

```sh
npx iterator validate [dir]   # check every playlist; non-zero exit on problems
npx iterator status [dir]     # which playlists are waiting, which have feedback
```

## Working on Iterator

```sh
bun install
bun run example     # the Larkspur demo shop with a playlist ready to review
bun run check       # typecheck, unit tests, validate the example playlist
bun run build       # emit dist/ with types
```

Source is TypeScript that Node and Vite run directly (type stripping), so
there's no build step while developing.

```
src/runtime/   the overlay: activation, views, placement, routing (browser)
src/shared/    playlist validation and the feedback format (browser + Node)
src/node/      reading playlists and writing feedback (.iterator folder)
src/vite/      the dev-server plugin
src/cli/       iterator validate / status
schema/        JSON Schema for playlists
docs/          instructions for agents
examples/      Larkspur, the demo app
screenshots/   the library running Larkspur, desktop and phone
mockup/        the original static design mock-up, kept for reference
```
