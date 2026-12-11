# Set up Iterator

These steps add Iterator to a project so a person can review your UI changes in
the running app. Work through them in order. Report what you changed, and
anything you skipped, at the end.

## 1. Check the project

Iterator needs a Vite 6+ dev server and Node 22.18+. Find the Vite config
(`vite.config.ts`, `.js` or `.mjs`). If the project doesn't use Vite, stop and
tell the user. Iterator can run without Vite, but feedback is then copied by
hand instead of written to a file, which is a choice for them to make.

## 2. Install the package

Use the package manager the lockfile points to:

```sh
npm install -D @entrypath/iterator
pnpm add -D @entrypath/iterator
yarn add -D @entrypath/iterator
bun add -d @entrypath/iterator
```

## 3. Add the Vite plugin

Add `iterator()` to the existing plugins. Leave the rest of the config alone.

```ts
import iterator from '@entrypath/iterator/vite';

export default defineConfig({
  plugins: [
    // existing plugins
    iterator(),
  ],
});
```

The plugin only runs on the dev server and loads itself on every page, so
there's nothing to add to the app's entry or templates.

If a backend serves the pages (Laravel, Rails, Django and so on), set `appUrl`
so the review links in the terminal point at the app rather than at Vite. Use
whatever the config already uses for the app's URL:

```ts
iterator({ appUrl: process.env.APP_URL })
```

The page also fetches from the Vite origin, so the app's origin has to be
allowed by `server.cors`. Recent versions of `laravel-vite-plugin` already
allow `APP_URL`. For other backends, check the config and add the origin if
it's missing.

## 4. Ignore the review files

Add `.iterator/` to `.gitignore`. Playlists and feedback are part of the dev
loop, not the codebase.

## 5. Route steps through the app's router

When a step is on another page, Iterator fires a cancellable
`iterator:navigate` event on `window`. If nothing cancels it, Iterator sets
`location.hash` for `#/` routes and loads the page for anything else, which is
right for server-rendered apps and hash routers. If the app has a client-side
router, cancel the event and push the route through the router instead. Put
the listener next to where the router is created, and keep it dev-only:

```ts
// Vue Router
if (import.meta.env.DEV) {
  window.addEventListener('iterator:navigate', (e) => {
    e.preventDefault();
    router.push(e.detail.route);
  });
}

// React Router (data routers, from createBrowserRouter)
if (import.meta.env.DEV) {
  window.addEventListener('iterator:navigate', (e) => {
    e.preventDefault();
    router.navigate(e.detail.route);
  });
}

// Inertia (import { router } from '@inertiajs/vue3' or '@inertiajs/react')
if (import.meta.env.DEV) {
  window.addEventListener('iterator:navigate', (e) => {
    e.preventDefault();
    router.visit(e.detail.route);
  });
}
```

For another router, call its equivalent of "go to this path". In TypeScript,
add `import type {} from '@entrypath/iterator';` to the file to type
`e.detail`.

## 6. Clear a sticky header

If the app has a fixed or sticky top bar, set its height on `:root` in the
app's global CSS so Iterator keeps its labels clear of it:

```css
:root { --iterator-offset-top: 64px; }
```

## 7. Install the skill

If you're reading this from the web rather than as an installed skill, install
it so you have the playlist instructions next time. Pass your own agent's name
to `-a` (`claude-code`, `codex`, `gemini-cli`, `opencode`, `cursor` and so on):

```sh
npx skills add entrypathdev/iterator --skill iterator -a claude-code -y
```

## 8. Check it

Run `npx iterator status`. It should print `No playlists in .iterator.` Then
tell the user Iterator is set up, and that it shows up on the dev server the
next time you hand them a change to review. If the dev server was already
running, it needs a restart to load the plugin.
