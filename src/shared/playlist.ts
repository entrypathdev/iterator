/**
 * The playlist an agent writes alongside its change, and the checks that run
 * on it before a reviewer ever sees it. Shared by the runtime, the Vite
 * plugin and the CLI, so all three agree on what a valid playlist is.
 */

export const PLAYLIST_FORMAT = 'iterator.playlist/v1';

/** IDs end up in file names and feedback, so keep them boring. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,79}$/;

export interface PlaylistVersion {
  /** Bumped every time the agent revises the playlist. Feedback is keyed by it. */
  rev: number;
  commit?: string;
  branch?: string;
  /** ISO 8601 timestamp. */
  preparedAt?: string;
}

export interface Step {
  /** Stable across revisions, e.g. `orders.bulk-dispatch`. */
  id: string;
  title: string;
  /** Path the step happens on, e.g. `/orders`. Use `#/orders` for hash routers. */
  route?: string;
  /** CSS selector for the thing to ring, e.g. `[data-testid="orders-toolbar"]`. */
  target?: string;
  /** What to do, one action per line. Supports **bold**, *italic* and `code`. */
  instructions: string[];
  /** What should happen. Same inline formatting. */
  expected: string;
  /** Screenshot of how it looked before, relative to the playlist file. */
  before?: string;
  /** CSS object-position for the before thumbnail, e.g. `center`. */
  beforeFocus?: string;
  /** Files the change touched, shown under Technical details. */
  files?: string[];
}

export interface Playlist {
  $schema?: string;
  format?: typeof PLAYLIST_FORMAT;
  id: string;
  title: string;
  version: PlaylistVersion;
  steps: Step[];
}

/** What the dev server says about each playlist, for the runtime to pick from. */
export interface PlaylistSummary {
  id: string;
  title?: string;
  rev?: number;
  steps?: number;
  preparedAt?: string;
  updatedAt: number;
  valid: boolean;
  /** No feedback yet for the current rev. */
  pending: boolean;
}

/** A `before` that is already a URL or a rooted path, rather than relative to the playlist. */
export const isAbsoluteRef = (ref: string) => /^(?:[a-z][a-z\d+.-]*:|\/)/i.test(ref);

export type Validation =
  | { ok: true; playlist: Playlist; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] };

const PLAYLIST_KEYS = new Set(['$schema', 'format', 'id', 'title', 'version', 'steps']);
const VERSION_KEYS = new Set(['rev', 'commit', 'branch', 'preparedAt']);
const STEP_KEYS = new Set(['id', 'title', 'route', 'target', 'instructions', 'expected', 'before', 'beforeFocus', 'files']);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/**
 * Check a parsed playlist. Errors stop it from running; warnings (usually a
 * misspelt key) are worth fixing but don't. Messages name the JSON path so an
 * agent can fix them without guessing.
 */
export function validatePlaylist(data: unknown): Validation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const unknownKeys = (o: Record<string, unknown>, allowed: Set<string>, at: string) => {
    for (const k of Object.keys(o)) if (!allowed.has(k)) warnings.push(`${at}${at ? '.' : ''}${k} is not a playlist field and will be ignored`);
  };

  if (!isObject(data)) return { ok: false, errors: ['The playlist must be a JSON object'], warnings };
  unknownKeys(data, PLAYLIST_KEYS, '');

  if (data.format !== undefined && data.format !== PLAYLIST_FORMAT) errors.push(`format must be "${PLAYLIST_FORMAT}"`);
  if (typeof data.id !== 'string' || !ID_PATTERN.test(data.id)) {
    errors.push('id must be lower case letters, digits, dots, dashes or underscores, starting with a letter or digit (e.g. "order-dispatch")');
  }
  if (!isText(data.title)) errors.push('title must be a non-empty string');

  if (!isObject(data.version)) {
    errors.push('version must be an object with at least { "rev": 1 }');
  } else {
    const v = data.version;
    unknownKeys(v, VERSION_KEYS, 'version');
    if (!Number.isInteger(v.rev) || (v.rev as number) < 1) errors.push('version.rev must be a whole number, 1 or more');
    for (const k of ['commit', 'branch'] as const) if (v[k] !== undefined && !isText(v[k])) errors.push(`version.${k} must be a non-empty string`);
    if (v.preparedAt !== undefined && (typeof v.preparedAt !== 'string' || Number.isNaN(Date.parse(v.preparedAt)))) {
      errors.push('version.preparedAt must be an ISO 8601 date, e.g. "2026-12-11T14:02:00Z"');
    }
  }

  if (!Array.isArray(data.steps) || data.steps.length === 0) {
    errors.push('steps must be a non-empty array');
  } else {
    const seen = new Set<string>();
    data.steps.forEach((s: unknown, i: number) => {
      const at = `steps[${i}]`;
      if (!isObject(s)) { errors.push(`${at} must be an object`); return; }
      unknownKeys(s, STEP_KEYS, at);
      if (typeof s.id !== 'string' || !ID_PATTERN.test(s.id)) {
        errors.push(`${at}.id must be lower case letters, digits, dots, dashes or underscores (e.g. "orders.bulk-dispatch")`);
      } else if (seen.has(s.id)) {
        errors.push(`${at}.id "${s.id}" is used by an earlier step; step IDs must be unique`);
      } else {
        seen.add(s.id);
      }
      if (!isText(s.title)) errors.push(`${at}.title must be a non-empty string`);
      if (s.route !== undefined && (typeof s.route !== 'string' || !/^[/#]/.test(s.route))) {
        errors.push(`${at}.route must be a path starting with "/" (or "#/" for hash routers)`);
      }
      if (s.target !== undefined && !isText(s.target)) errors.push(`${at}.target must be a CSS selector string`);
      if (!Array.isArray(s.instructions) || s.instructions.length === 0 || !s.instructions.every(isText)) {
        errors.push(`${at}.instructions must be a non-empty array of non-empty strings`);
      }
      if (!isText(s.expected)) errors.push(`${at}.expected must be a non-empty string`);
      if (s.before !== undefined && !isText(s.before)) errors.push(`${at}.before must be a path or URL`);
      if (s.beforeFocus !== undefined && !isText(s.beforeFocus)) errors.push(`${at}.beforeFocus must be a CSS object-position, e.g. "center"`);
      if (s.files !== undefined && (!Array.isArray(s.files) || !s.files.every(isText))) errors.push(`${at}.files must be an array of paths`);
    });
  }

  return errors.length ? { ok: false, errors, warnings } : { ok: true, playlist: data as unknown as Playlist, warnings };
}
