import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildFeedback } from '../src/shared/feedback.ts';
import { listEntries, readEntry, summarise, writeFeedback } from '../src/node/store.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'iterator-'));
after(() => rmSync(dir, { recursive: true, force: true }));
cpSync(fileURLToPath(new URL('../examples/larkspur/.iterator', import.meta.url)), dir, { recursive: true, filter: (f) => !f.includes('feedback') });

test('reads playlists and checks their screenshots exist', async () => {
  const e = await readEntry(dir, 'order-dispatch');
  assert.ok(e?.playlist, e?.errors.join('\n'));
  const p = JSON.parse(readFileSync(path.join(dir, 'order-dispatch.json'), 'utf8'));
  p.id = 'shots-missing';
  p.steps[0].before = 'shots/nope.png';
  p.steps[2].before = '../../etc/passwd';
  writeFileSync(path.join(dir, 'shots-missing.json'), JSON.stringify(p));
  const bad = await readEntry(dir, 'shots-missing');
  assert.equal(bad?.playlist, undefined);
  assert.deepEqual(bad?.errors, [
    "steps[0].before points at shots/nope.png, which doesn't exist",
    'steps[2].before must stay inside the .iterator folder',
  ]);
});

test('the file name and the id must agree', async () => {
  const p = JSON.parse(readFileSync(path.join(dir, 'order-dispatch.json'), 'utf8'));
  writeFileSync(path.join(dir, 'renamed.json'), JSON.stringify(p));
  const e = await readEntry(dir, 'renamed');
  assert.match(e?.errors[0] ?? '', /id is "order-dispatch" but the file is renamed\.json/);
});

test('ids that could escape the folder are refused', async () => {
  assert.equal(await readEntry(dir, '../secrets'), null);
});

test('a playlist is pending until feedback for its rev arrives', async () => {
  const e = (await readEntry(dir, 'order-dispatch'))!;
  assert.equal(summarise(dir, e).pending, true);
  const out = await writeFeedback(dir, buildFeedback(e.playlist!, {}, null));
  assert.equal(path.relative(dir, out.markdown), `feedback/order-dispatch.rev-${e.playlist!.version.rev}.md`);
  assert.equal(summarise(dir, e).pending, false);
  const listed = await listEntries(dir);
  assert.ok(listed.some((x) => x.id === 'order-dispatch'));
});
