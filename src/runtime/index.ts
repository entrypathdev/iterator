/**
 * Iterator runtime. Loads in every dev page and stays out of the way: it only
 * puts anything on the page when there is a playlist to run.
 *
 * A playlist runs when:
 * - the URL asks for it: `?iterator=<id>` opens it (and is stripped from the URL);
 * - the reviewer is part-way through it in this tab, so it resumes;
 * - the dev server has one nobody has reviewed at its current rev, which shows
 *   as a small pill the reviewer can open or put off;
 * - the page carries one inline (`window.ITERATOR_PLAYLIST`, or a
 *   `<script type="application/json" id="iterator-playlist">`).
 */
import { isAbsoluteRef, validatePlaylist, type Playlist, type PlaylistSummary } from '../shared/playlist.ts';
import { esc } from './markdown.ts';
import { mountOverlay, mountProblem, savedState, type Overlay } from './overlay.ts';

export type { Playlist, PlaylistSummary, Step, PlaylistVersion } from '../shared/playlist.ts';
export type { Feedback, StepFeedback, Verdict } from '../shared/feedback.ts';
export type { NavigateDetail } from './route.ts';
export { validatePlaylist } from '../shared/playlist.ts';

export interface HotChannel {
  on(event: string, cb: (data: any) => void): void;
}

export interface StartOptions {
  /** The dev-server plugin's endpoint, e.g. `http://localhost:5173/__iterator`. */
  endpoint?: string;
  /** A playlist to run, instead of looking for one. */
  playlist?: unknown;
  /** Vite's `import.meta.hot`, so a revised playlist shows up without a reload. */
  hot?: HotChannel;
}

declare global {
  interface Window { ITERATOR_PLAYLIST?: unknown }
  interface WindowEventMap { 'iterator:navigate': CustomEvent<import('./route.ts').NavigateDetail> }
}

const ACTIVE = 'iterator:active';
const DISMISSED = 'iterator:dismissed';

let started = false;
let endpoint = '';
let overlay: Overlay | null = null;
let problem: { destroy(): void } | null = null;
/** A playlist the reviewer asked for that couldn't run yet; tried again when files change. */
let wanted: string | null = null;

const session = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { sessionStorage.removeItem(k); } catch { /* private mode */ } },
};
function dismissed(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(DISMISSED) || '{}') || {}; } catch { return {}; }
}
function dismiss(p: Playlist) {
  try { localStorage.setItem(DISMISSED, JSON.stringify({ ...dismissed(), [p.id]: p.version.rev })); } catch { /* private mode */ }
}

/** Read and strip `?iterator=<id>`, so reloads and shared links don't carry it. */
function takeRequest(): string | null {
  const url = new URL(location.href);
  const id = url.searchParams.get('iterator');
  if (id === null) return null;
  url.searchParams.delete('iterator');
  history.replaceState(history.state, '', url.href);
  return id.trim() || null;
}

function readInline(): unknown {
  if (window.ITERATOR_PLAYLIST !== undefined) return window.ITERATOR_PLAYLIST;
  const el = document.getElementById('iterator-playlist');
  if (!el) return undefined;
  try { return JSON.parse(el.textContent || ''); } catch (e) { return { __unparsable: String(e) }; }
}

const ready = () => (document.readyState === 'loading'
  ? new Promise<void>((r) => document.addEventListener('DOMContentLoaded', () => r(), { once: true }))
  : Promise.resolve());

function asset(path: string) {
  if (!endpoint || isAbsoluteRef(path)) return path;
  return `${endpoint}/files/${path.split('/').map(encodeURIComponent).join('/')}`;
}

function clear() {
  overlay?.destroy();
  problem?.destroy();
  overlay = null;
  problem = null;
}

function show(p: Playlist, { open = false, pending = false } = {}) {
  if (overlay && overlay.playlist.id === p.id && overlay.playlist.version.rev === p.version.rev && !open) return;
  clear();
  overlay = mountOverlay(p, {
    endpoint: endpoint || undefined,
    collapsed: pending,
    open,
    asset,
    onOpen: () => session.set(ACTIVE, p.id),
    onClose: () => { overlay = null; dismiss(p); session.del(ACTIVE); },
  });
}

function showProblem(title: string, lead: string, problems: string[] = []) {
  clear();
  problem = mountProblem(title, lead, problems, () => { problem = null; wanted = null; });
}

type Fetched =
  | { kind: 'ok'; playlist: Playlist }
  | { kind: 'missing'; file: string; available: string[] }
  | { kind: 'invalid'; file: string; errors: string[] }
  | { kind: 'offline' };

async function fetchPlaylist(id: string): Promise<Fetched> {
  try {
    const res = await fetch(`${endpoint}/playlists/${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } });
    const body = await res.json();
    if (res.status === 404) return { kind: 'missing', file: body.file ?? `.iterator/${id}.json`, available: body.available ?? [] };
    if (res.status === 422) return { kind: 'invalid', file: body.file ?? `.iterator/${id}.json`, errors: body.errors ?? [] };
    if (!res.ok) return { kind: 'offline' };
    const v = validatePlaylist(body);
    return v.ok ? { kind: 'ok', playlist: v.playlist } : { kind: 'invalid', file: `.iterator/${id}.json`, errors: v.errors };
  } catch {
    return { kind: 'offline' };
  }
}

async function fetchList(): Promise<PlaylistSummary[] | null> {
  try {
    const res = await fetch(`${endpoint}/playlists`, { headers: { accept: 'application/json' } });
    return res.ok ? ((await res.json()).playlists as PlaylistSummary[]) : null;
  } catch {
    return null;
  }
}

/** Work out what, if anything, should be on the page, and put it there. */
async function sync(requested: string | null) {
  const id = requested ?? session.get(ACTIVE);
  if (id) {
    const got = await fetchPlaylist(id);
    if (got.kind === 'offline') return;
    if (got.kind === 'ok') {
      wanted = null;
      const saved = savedState(got.playlist);
      // Sent and put away: that review is over, so don't bring it back.
      if (requested || !(saved?.sentAt && saved.collapsed && saved.phase === 'recap')) {
        show(got.playlist, { open: !!requested });
        if (requested) session.set(ACTIVE, got.playlist.id);
        return;
      }
    } else if (requested) {
      wanted = requested;
      if (got.kind === 'missing') {
        const others = got.available.length ? ` Playlists here: ${got.available.map((a) => `<code>${esc(a)}</code>`).join(', ')}.` : '';
        showProblem(`No playlist called “${id}”`, `There’s no <code>${esc(got.file)}</code> on this dev server.${others}`);
      } else {
        showProblem(`“${id}” can’t run yet`, `<code>${esc(got.file)}</code> needs fixing first. Your agent can run <code>iterator validate</code> to check it.`, got.errors);
      }
      return;
    }
    session.del(ACTIVE);
  }

  const list = await fetchList();
  if (!list) return;
  const off = dismissed();
  const next = list
    .filter((p) => p.valid && p.pending && off[p.id] !== p.rev)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  if (!next) { if (overlay && !session.get(ACTIVE)) clear(); return; }
  const got = await fetchPlaylist(next.id);
  if (got.kind === 'ok') show(got.playlist, { pending: true });
}

function runInline(data: unknown, requested: string | null) {
  const v = validatePlaylist(data);
  if (!v.ok) {
    console.warn('[iterator] The inline playlist has problems:\n- ' + v.errors.join('\n- '));
    showProblem('This playlist can’t run yet', 'The playlist on this page needs fixing first.', v.errors);
    return;
  }
  const p = v.playlist;
  const asked = requested === p.id;
  if (!asked && dismissed()[p.id] === p.version.rev) return;
  show(p, { open: asked });
}

/**
 * Start Iterator on this page. Safe to call more than once; only the first
 * call counts. Does nothing visible unless there is a playlist to run.
 */
export async function start(options: StartOptions = {}): Promise<void> {
  if (started) return;
  started = true;
  const requested = takeRequest();
  await ready();
  const inline = options.playlist ?? readInline();
  if (inline !== undefined) { runInline(inline, requested); return; }
  if (!options.endpoint) return;
  endpoint = options.endpoint.replace(/\/+$/, '');
  await sync(requested);
  // A new or revised playlist: show it now, without a reload.
  options.hot?.on('iterator:update', () => { void sync(wanted); });
}

/** Take Iterator off the page. The review is kept, so it resumes on the next start. */
export function stop(): void {
  clear();
  started = false;
}
