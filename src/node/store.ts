/**
 * The `.iterator` folder: playlists the agent writes, screenshots beside them,
 * and the feedback that comes back.
 *
 *   .iterator/
 *     order-dispatch.json                 playlist, file name = its id
 *     shots/orders.status-filter.png      anything a playlist points at
 *     feedback/order-dispatch.rev-3.json  written when the reviewer sends
 *     feedback/order-dispatch.rev-3.md
 */
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { feedbackMarkdown, type Feedback } from '../shared/feedback.ts';
import { ID_PATTERN, isAbsoluteRef, validatePlaylist, type Playlist, type PlaylistSummary } from '../shared/playlist.ts';

export interface Entry {
  id: string;
  file: string;
  updatedAt: number;
  playlist?: Playlist;
  errors: string[];
  warnings: string[];
}

export const feedbackFile = (dir: string, id: string, rev: number, ext: 'json' | 'md') =>
  path.join(dir, 'feedback', `${id}.rev-${rev}.${ext}`);

/** Read and check one playlist file, including that its screenshots exist. */
export async function readEntry(dir: string, id: string): Promise<Entry | null> {
  if (!ID_PATTERN.test(id)) return null;
  const file = path.join(dir, `${id}.json`);
  let raw: string;
  let updatedAt: number;
  try {
    [raw, updatedAt] = await Promise.all([readFile(file, 'utf8'), stat(file).then((s) => s.mtimeMs)]);
  } catch {
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    return { id, file, updatedAt, errors: [`Not valid JSON: ${(e as Error).message}`], warnings: [] };
  }
  const v = validatePlaylist(data);
  if (!v.ok) return { id, file, updatedAt, errors: v.errors, warnings: v.warnings };
  const errors: string[] = [];
  if (v.playlist.id !== id) errors.push(`id is "${v.playlist.id}" but the file is ${id}.json; they must match`);
  v.playlist.steps.forEach((s, i) => {
    if (!s.before || isAbsoluteRef(s.before)) return;
    const shot = path.resolve(dir, s.before);
    if (!inside(dir, shot)) errors.push(`steps[${i}].before must stay inside the .iterator folder`);
    else if (!existsSync(shot)) errors.push(`steps[${i}].before points at ${s.before}, which doesn't exist`);
  });
  return errors.length
    ? { id, file, updatedAt, errors, warnings: v.warnings }
    : { id, file, updatedAt, playlist: v.playlist, errors, warnings: v.warnings };
}

export async function listEntries(dir: string): Promise<Entry[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const ids = names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).filter((id) => ID_PATTERN.test(id));
  const entries = await Promise.all(ids.map((id) => readEntry(dir, id)));
  return entries.filter((e): e is Entry => !!e).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function summarise(dir: string, e: Entry): PlaylistSummary {
  const p = e.playlist;
  return {
    id: e.id,
    title: p?.title,
    rev: p?.version.rev,
    steps: p?.steps.length,
    preparedAt: p?.version.preparedAt,
    updatedAt: Math.round(e.updatedAt),
    valid: !!p,
    pending: !!p && !existsSync(feedbackFile(dir, p.id, p.version.rev, 'json')),
  };
}

/** Write feedback as JSON and Markdown. Returns the two paths. */
export async function writeFeedback(dir: string, f: Feedback): Promise<{ json: string; markdown: string }> {
  const json = feedbackFile(dir, f.playlist, f.version.rev, 'json');
  const markdown = feedbackFile(dir, f.playlist, f.version.rev, 'md');
  await mkdir(path.dirname(json), { recursive: true });
  await Promise.all([
    writeFile(json, JSON.stringify(f, null, 2) + '\n'),
    writeFile(markdown, feedbackMarkdown(f)),
  ]);
  return { json, markdown };
}

export function inside(dir: string, file: string): boolean {
  const rel = path.relative(dir, file);
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}
