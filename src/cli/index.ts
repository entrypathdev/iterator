#!/usr/bin/env node
/**
 * iterator validate [dir]   Check every playlist in .iterator (or dir).
 * iterator status [dir]     List playlists and whether feedback has come back.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { feedbackFile, listEntries, summarise } from '../node/store.ts';

const [cmd = 'help', target = '.iterator'] = process.argv.slice(2);
const dir = path.resolve(target);
const rel = (f: string) => path.relative(process.cwd(), f) || '.';

async function validate(): Promise<number> {
  if (!existsSync(dir)) { console.error(`No ${rel(dir)} folder here.`); return 1; }
  const entries = await listEntries(dir);
  if (!entries.length) { console.error(`No playlists in ${rel(dir)}. Write one as ${rel(dir)}/<id>.json.`); return 1; }
  let bad = 0;
  for (const e of entries) {
    if (e.playlist) {
      console.log(`✓ ${e.id}  rev ${e.playlist.version.rev} · ${e.playlist.steps.length} ${e.playlist.steps.length === 1 ? 'step' : 'steps'}`);
    } else {
      bad += 1;
      console.log(`✗ ${e.id}  ${rel(e.file)}`);
      for (const m of e.errors) console.log(`    - ${m}`);
    }
    for (const w of e.warnings) console.log(`    ! ${w}`);
  }
  return bad ? 1 : 0;
}

async function status(): Promise<number> {
  const entries = await listEntries(dir);
  if (!entries.length) { console.log(`No playlists in ${rel(dir)}.`); return 0; }
  const width = Math.max(...entries.map((e) => e.id.length));
  for (const e of entries) {
    const s = summarise(dir, e);
    const state = !s.valid ? 'invalid: run iterator validate'
      : s.pending ? 'waiting for review'
        : `feedback in ${rel(feedbackFile(dir, s.id, s.rev!, 'md'))}`;
    console.log(`${e.id.padEnd(width)}  ${s.valid ? `rev ${s.rev}`.padEnd(6) : '      '}  ${state}`);
  }
  return 0;
}

const commands: Record<string, () => Promise<number>> = { validate, status };
if (!commands[cmd]) {
  console.log('Usage:\n  iterator validate [dir]   Check playlists (default .iterator)\n  iterator status [dir]     List playlists and their feedback');
  process.exit(cmd === 'help' || cmd === '--help' ? 0 : 1);
}
process.exit(await commands[cmd]());
