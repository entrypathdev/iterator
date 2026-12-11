import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFeedback, feedbackMarkdown, isFeedback } from '../src/shared/feedback.ts';
import type { Playlist } from '../src/shared/playlist.ts';

const playlist: Playlist = {
  id: 'order-dispatch',
  title: 'Order dispatch improvements',
  version: { rev: 3, commit: 'a1c9e4f', branch: 'feat/order-dispatch' },
  steps: [
    { id: 'orders.status-filter', title: 'Filter orders by status', route: '/orders', target: '[data-testid="status-filter"]', instructions: ['Click'], expected: 'Narrows' },
    { id: 'orders.bulk-dispatch', title: 'Dispatch several orders at once', route: '/orders', instructions: ['Tick'], expected: 'Undo for six seconds' },
    { id: 'settings.gift-wrap', title: 'Gift wrap option at checkout', route: '/settings/checkout', target: '[data-testid="gift-wrap-toggle"]', instructions: ['Turn on'], expected: 'Fee appears' },
    { id: 'stock.low-stock-badge', title: 'Low-stock badge', instructions: ['Hover'], expected: 'Amber badge' },
  ],
};

const verdicts = {
  'orders.status-filter': { verdict: 'approved' as const, targetFound: true },
  'orders.bulk-dispatch': { verdict: 'changes' as const, note: 'Undo leaves after two seconds.\nShould be six.', targetFound: null },
  'settings.gift-wrap': { verdict: 'skipped' as const, targetFound: false },
};

test('feedback is keyed by step ID and rev, with every step accounted for', () => {
  const f = buildFeedback(playlist, verdicts, '2026-12-11T14:31:00Z');
  assert.equal(f.format, 'iterator.feedback/v1');
  assert.deepEqual(f.version, { rev: 3, commit: 'a1c9e4f', branch: 'feat/order-dispatch' });
  assert.deepEqual(f.summary, { approved: 1, changesRequested: 1, skipped: 1, notReviewed: 1 });
  assert.deepEqual(f.steps.map((s) => [s.id, s.verdict]), [
    ['orders.status-filter', 'approved'],
    ['orders.bulk-dispatch', 'changes_requested'],
    ['settings.gift-wrap', 'skipped'],
    ['stock.low-stock-badge', 'not_reviewed'],
  ]);
  assert.deepEqual(f.steps[2].target, { selector: '[data-testid="gift-wrap-toggle"]', route: '/settings/checkout', found: false });
  assert.equal(f.steps[0].target, undefined);
  assert.equal(isFeedback(f), true);
});

test('Markdown quotes notes line by line and flags missing targets', () => {
  const md = feedbackMarkdown(buildFeedback(playlist, verdicts, '2026-12-11T14:31:00Z'));
  assert.match(md, /^## Iterator feedback: Order dispatch improvements$/m);
  assert.match(md, /^Playlist `order-dispatch`, rev 3 \(`a1c9e4f` on `feat\/order-dispatch`\)\. Reviewed /m);
  assert.match(md, /^1 approved, 1 changes requested, 1 skipped, 1 not reviewed\.$/m);
  assert.match(md, /^### 2\. `orders\.bulk-dispatch`: Changes requested$/m);
  assert.match(md, /^> Undo leaves after two seconds\.\n> Should be six\.$/m);
  assert.match(md, /^Target `\[data-testid="gift-wrap-toggle"\]` was not found on the page\.$/m);
  assert.match(md, /^### 4\. `stock\.low-stock-badge`: Not reviewed\nLow-stock badge\.$/m);
  assert.ok(md.endsWith('\n') && !md.endsWith('\n\n'));
});

test('isFeedback turns away look-alikes', () => {
  const f = buildFeedback(playlist, verdicts, null);
  assert.equal(isFeedback({ ...f, format: 'nope' }), false);
  assert.equal(isFeedback({ ...f, version: { rev: '3' } }), false);
  assert.equal(isFeedback({ ...f, steps: [{ id: 'x', verdict: 'maybe' }] }), false);
  assert.equal(isFeedback(null), false);
});
