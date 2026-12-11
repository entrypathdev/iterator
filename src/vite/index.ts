/**
 * Vite plugin. In `vite dev` only, it:
 * - loads the Iterator runtime on every page, by riding along with Vite's own
 *   client, so it works for index.html apps and backend-rendered ones
 *   (Laravel, Rails, Django) alike;
 * - serves the playlists in `.iterator/` under `/__iterator`;
 * - writes the reviewer's feedback back to `.iterator/feedback/`, and says so
 *   in the terminal where the agent can see it;
 * - tells open pages when a playlist changes, so a new rev shows up live.
 *
 * Nothing here runs in `vite build`, so nothing ships.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin, ViteDevServer } from 'vite';
import { isFeedback, summaryLine } from '../shared/feedback.ts';
import { ID_PATTERN } from '../shared/playlist.ts';
import { inside, listEntries, readEntry, summarise, writeFeedback } from '../node/store.ts';

export interface IteratorOptions {
  /** Where playlists live, relative to the Vite root. Default `.iterator`. */
  dir?: string;
  /**
   * Load Iterator on every dev page. Default true. Turn off to load it
   * yourself with `if (import.meta.env.DEV) import('virtual:iterator')`.
   */
  inject?: boolean;
  /**
   * Where the app's pages are served, for the review links printed in the
   * terminal. Defaults to the Vite server; set it when a backend serves the
   * pages, e.g. `process.env.APP_URL`.
   */
  appUrl?: string;
}

export const ENDPOINT = '/__iterator';
const VIRTUAL = 'virtual:iterator';
const RESOLVED = '\0' + VIRTUAL;
const IMAGES: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
};
const MAX_BODY = 1024 * 1024;

// The runtime sits beside this file: .ts when run from source, .js when built.
const here = import.meta.url;
const runtimeEntry = fileURLToPath(new URL(`../runtime/index${here.endsWith('.ts') ? '.ts' : '.js'}`, here));

const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: number) => (s: string) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const [bold, dim, green, yellow, cyan] = [paint(1), paint(2), paint(32), paint(33), paint(36)];

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export default function iterator(options: IteratorOptions = {}): Plugin {
  let root = process.cwd();
  let dir = path.resolve(root, options.dir ?? '.iterator');
  let server: ViteDevServer | undefined;
  const rel = (file: string) => path.relative(root, file) || '.';

  function reviewLink(id: string, route?: string) {
    const base = options.appUrl ?? server?.resolvedUrls?.local[0] ?? server?.resolvedUrls?.network[0];
    if (!base) return null;
    const url = new URL(route && route.startsWith('/') ? route : '/', base);
    url.searchParams.set('iterator', id);
    if (route?.startsWith('#')) url.hash = route;
    return url.href;
  }

  async function report(id: string) {
    const log = server!.config.logger;
    const e = await readEntry(dir, id);
    if (!e) return;
    if (!e.playlist) {
      log.warn(`  ${yellow('➜')}  ${bold('Iterator')}: ${rel(e.file)} can't run yet\n${e.errors.map((m) => `       - ${m}`).join('\n')}`);
      return;
    }
    const link = reviewLink(e.id, e.playlist.steps[0].route);
    log.info(`  ${green('➜')}  ${bold('Iterator')}: ${e.id} rev ${e.playlist.version.rev} is ready to review${link ? `: ${cyan(link)}` : ''}`);
    for (const w of e.warnings) log.warn(`       ${dim(w)}`);
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url || '/', 'http://iterator.local');
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const method = req.method || 'GET';

    if (method === 'GET' && parts[0] === 'playlists' && parts.length === 1) {
      const entries = await listEntries(dir);
      return json(res, 200, { playlists: entries.map((e) => summarise(dir, e)) });
    }

    if (method === 'GET' && parts[0] === 'playlists' && parts.length === 2) {
      const id = parts[1];
      const e = await readEntry(dir, id);
      if (!e) {
        const available = (await listEntries(dir)).filter((x) => x.playlist).map((x) => x.id);
        const file = ID_PATTERN.test(id) ? rel(path.join(dir, `${id}.json`)) : undefined;
        return json(res, 404, { error: 'not_found', file, available });
      }
      if (!e.playlist) return json(res, 422, { error: 'invalid', file: rel(e.file), errors: e.errors, warnings: e.warnings });
      return json(res, 200, e.playlist);
    }

    if (method === 'GET' && parts[0] === 'files' && parts.length > 1) {
      const file = path.resolve(dir, ...parts.slice(1));
      const type = IMAGES[path.extname(file).toLowerCase()];
      const ok = type && inside(dir, file) && (await stat(file).then((s) => s.isFile(), () => false));
      if (!ok) return json(res, 404, { error: 'not_found' });
      res.setHeader('content-type', type);
      res.setHeader('cache-control', 'no-store');
      res.setHeader('x-content-type-options', 'nosniff');
      createReadStream(file).pipe(res);
      return;
    }

    if (method === 'POST' && parts[0] === 'feedback' && parts.length === 2) {
      const id = parts[1];
      // JSON only: a cross-site form can't send it without a CORS preflight,
      // which Vite's own CORS settings answer.
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'json_only' });
      let body: unknown;
      try { body = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: 'bad_json' }); }
      if (!ID_PATTERN.test(id) || !isFeedback(body) || body.playlist !== id) return json(res, 400, { error: 'bad_feedback' });
      const out = await writeFeedback(dir, body);
      const log = server!.config.logger;
      log.info(`  ${green('➜')}  ${bold('Iterator')}: feedback on ${id} rev ${body.version.rev}: ${summaryLine(body)}\n       ${cyan(rel(out.markdown))}`);
      return json(res, 201, { json: rel(out.json), markdown: rel(out.markdown) });
    }

    return json(res, 404, { error: 'not_found' });
  }

  return {
    name: 'iterator',
    apply: 'serve',

    configResolved(config) {
      root = config.root;
      dir = path.resolve(root, options.dir ?? '.iterator');
    },

    resolveId(id) {
      if (id === VIRTUAL) return RESOLVED;
    },

    load(id) {
      if (id !== RESOLVED) return;
      // import.meta.url is this module on the Vite server, so the endpoint
      // resolves there even when a backend serves the page. (Not the
      // new URL(path, import.meta.url) form: Vite rewrites that as an asset.)
      return [
        `import { start } from ${JSON.stringify(runtimeEntry)};`,
        `start({ endpoint: new URL(import.meta.url).origin + ${JSON.stringify(ENDPOINT)}, hot: import.meta.hot });`,
      ].join('\n');
    },

    transform(code, id) {
      // Ride along with Vite's client, which every dev page loads. A dynamic
      // import, so the client has finished setting up before Iterator starts.
      if (options.inject === false || !id.replace(/\\/g, '/').split('?')[0].endsWith('/vite/dist/client/client.mjs')) return;
      return { code: `${code}\nimport(${JSON.stringify(VIRTUAL)});\n`, map: null };
    },

    configureServer(s) {
      server = s;
      s.watcher.add(dir);
      // Writing a file can fire add and change together; tell pages once.
      const pending = new Map<string, ReturnType<typeof setTimeout>>();
      const changed = (file: string, gone = false) => {
        if (path.dirname(file) !== dir || !file.endsWith('.json')) return;
        const id = path.basename(file, '.json');
        clearTimeout(pending.get(id));
        pending.set(id, setTimeout(() => {
          pending.delete(id);
          s.ws.send('iterator:update', { id });
          if (!gone) void report(id);
        }, 80));
      };
      s.watcher.on('add', (f) => changed(f));
      s.watcher.on('change', (f) => changed(f));
      s.watcher.on('unlink', (f) => changed(f, true));

      s.middlewares.use(ENDPOINT, (req, res) => {
        handle(req, res).catch((e: Error) => {
          s.config.logger.error(`  Iterator: ${e.message}`);
          if (!res.headersSent) json(res, 500, { error: 'server_error' });
        });
      });

      // Once the URLs are known, point at anything waiting for review.
      s.httpServer?.once('listening', () => {
        setTimeout(async () => {
          for (const e of await listEntries(dir)) {
            if (!e.playlist || summarise(dir, e).pending) await report(e.id);
          }
        }, 0);
      });
    },
  };
}
