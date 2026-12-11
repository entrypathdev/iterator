import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrival, keepClear, type Rect, type Viewport } from '../src/runtime/placement.ts';

const vp: Viewport = { width: 1440, height: 900, scrollUp: 0, scrollDown: 2000 };
const rect = (left: number, top: number, width: number, height: number): Rect => ({ left, right: left + width, top, bottom: top + height, height });
const W = 372;
const H = 627;

test('the card stays put while it is clear of the target', () => {
  assert.equal(keepClear('br', W, H, rect(300, 120, 600, 40), vp), null);
});

test('the card moves only to a corner that is fully clear', () => {
  // A badge in the card's bottom-right patch: top right is clear and nearest.
  assert.equal(keepClear('br', W, H, rect(1280, 740, 60, 24), vp), 'tr');
  // A tall column down the right edge: only the left side is clear.
  assert.equal(keepClear('br', W, H, rect(1200, 0, 120, 900), vp), 'bl');
  // A target spanning the whole page: no clear corner, so stay.
  assert.equal(keepClear('br', W, H, rect(0, 0, 1440, 900), vp), null);
});

test('arrival picks a side clear of the target sideways', () => {
  // Badge on the right: the card goes left.
  const a = arrival('br', W, H, rect(1270, 740, 64, 26), vp);
  assert.equal(a.corner[1], 'l');
  // Filter on the left: the card can stay right.
  const b = arrival('br', W, H, rect(284, 112, 612, 44), vp);
  assert.equal(b.corner[1], 'r');
  assert.equal(b.dy, 0);
});

test('a target as wide as the page is scrolled beside the card', () => {
  const r = rect(284, 700, 1100, 60);
  const { corner, dy } = arrival('br', W, H, r, vp);
  assert.equal(corner[1], 'r');
  // After the scroll the target sits clear of the card's row.
  const top = r.top - dy;
  const cardTop = corner[0] === 'b' ? vp.height - 16 - H : 16;
  const cardBottom = cardTop + H;
  assert.ok(top + r.height <= cardTop - 14 || top >= cardBottom + 14, `target ${top} vs card ${cardTop}-${cardBottom}`);
});

test('never scrolls past the ends of the page', () => {
  const { dy } = arrival('br', W, H, rect(284, 60, 1100, 60), { ...vp, scrollUp: 0, scrollDown: 0 });
  assert.equal(dy, 0);
});

test('targets are kept below a sticky header', () => {
  // A wide target 20px from the top, under a 64px header, with the page able to scroll up.
  const r = rect(284, 20, 1100, 40);
  const { dy } = arrival('br', W, H, r, { ...vp, scrollUp: 500, top: 64 });
  assert.ok(r.top - dy >= 64 + 16, `target top ${r.top - dy} is under the header`);
  // Without a header the same target is already in view.
  assert.equal(arrival('br', W, H, r, { ...vp, scrollUp: 500 }).dy, 0);
});
