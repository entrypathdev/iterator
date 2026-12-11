import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validatePlaylist } from '../src/shared/playlist.ts';

const example = () => JSON.parse(readFileSync(new URL('../examples/larkspur/.iterator/order-dispatch.json', import.meta.url), 'utf8'));

test('the example playlist is valid', () => {
  const v = validatePlaylist(example());
  assert.equal(v.ok, true);
  assert.deepEqual(v.warnings, []);
});

test('the smallest useful playlist is valid', () => {
  const v = validatePlaylist({ id: 'tiny', title: 'Tiny', version: { rev: 1 }, steps: [{ id: 'a', title: 'A', instructions: ['Look'], expected: 'Fine' }] });
  assert.equal(v.ok, true);
});

test('errors name the field and say what is wrong', () => {
  const p = example();
  p.id = 'Order Dispatch';
  p.version.rev = 0;
  p.steps[1].id = p.steps[0].id;
  p.steps[2].instructions = [];
  p.steps[3].route = 'customers/c-1042';
  delete p.steps[4].expected;
  const v = validatePlaylist(p);
  assert.equal(v.ok, false);
  if (v.ok) return;
  assert.match(v.errors.join('\n'), /^id must be lower case/m);
  assert.match(v.errors.join('\n'), /^version\.rev must be a whole number/m);
  assert.match(v.errors.join('\n'), /^steps\[1\]\.id "orders\.status-filter" is used by an earlier step/m);
  assert.match(v.errors.join('\n'), /^steps\[2\]\.instructions must be a non-empty array/m);
  assert.match(v.errors.join('\n'), /^steps\[3\]\.route must be a path starting with "\/"/m);
  assert.match(v.errors.join('\n'), /^steps\[4\]\.expected must be a non-empty string/m);
});

test('misspelt keys are warnings, not errors', () => {
  const p = example();
  p.steps[0].instruction = 'typo';
  p.summary = 'old field';
  const v = validatePlaylist(p);
  assert.equal(v.ok, true);
  assert.deepEqual(v.warnings, ['summary is not a playlist field and will be ignored', 'steps[0].instruction is not a playlist field and will be ignored']);
});

test('rejects things that are not playlists at all', () => {
  assert.equal(validatePlaylist(null).ok, false);
  assert.equal(validatePlaylist([]).ok, false);
  assert.equal(validatePlaylist({ ...example(), format: 'iterator.playlist/v2' }).ok, false);
  assert.equal(validatePlaylist({ ...example(), steps: [] }).ok, false);
});
