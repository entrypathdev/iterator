/**
 * Where the card sits. Pure geometry, so it can be tested without a browser.
 *
 * The card docks in a corner, never covers the target, and moves as little
 * as it can:
 * - It picks its side once, when a step opens. Scrolling only moves the page
 *   up and down, so a side that is clear of the target sideways stays clear
 *   however far the reviewer scrolls.
 * - It also keeps out of the target's row, so whatever labels it is readable.
 * - A target too wide to avoid sideways (a toolbar across the table) keeps the
 *   card on its side, and the page scrolls the target into the space above or
 *   below the card.
 * - While the reviewer scrolls, it moves only if it would actually touch the
 *   target, and only to a corner that is fully clear, nearest first. If no
 *   corner is clear, it stays put rather than hop across the screen.
 */
export type Corner = 'tl' | 'tr' | 'bl' | 'br';

export interface Rect { left: number; right: number; top: number; bottom: number; height: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface Viewport {
  width: number;
  height: number;
  /** How far the page can scroll up (scrollTop) and down from here. */
  scrollUp: number;
  scrollDown: number;
  /** Height covered by the app's sticky header (--iterator-offset-top). */
  top?: number;
}

export const EDGE = 16;  // gap between the card and the viewport edge
export const ROOM = 14;  // clearance kept around the target when choosing a spot
export const TOUCH = 2;  // how close the target can get before the card moves

export const spot = (k: Corner, w: number, h: number, vp: Viewport): Box =>
  ({ x: k[1] === 'r' ? vp.width - EDGE - w : EDGE, y: k[0] === 'b' ? vp.height - EDGE - h : EDGE, w, h });
export const shift = (r: Rect, dy: number): Rect =>
  ({ left: r.left, right: r.right, top: r.top - dy, bottom: r.bottom - dy, height: r.height });
export const flipV = (k: Corner): Corner => `${k[0] === 'b' ? 't' : 'b'}${k[1]}` as Corner;
export const flipH = (k: Corner): Corner => `${k[0]}${k[1] === 'r' ? 'l' : 'r'}` as Corner;

/** Overlap area between a box and a rect grown by pad; 0 when apart. */
export function hits(a: Box, r: Rect, pad: number): number {
  const ix = Math.min(a.x + a.w, r.right + pad) - Math.max(a.x, r.left - pad);
  const iy = Math.min(a.y + a.h, r.bottom + pad) - Math.max(a.y, r.top - pad);
  return ix > 0 && iy > 0 ? ix * iy : 0;
}
export const clearSideways = (a: Box, r: Rect) => a.x + a.w <= r.left - ROOM || a.x >= r.right + ROOM;
export const clearOfRow = (a: Box, r: Rect) => a.y + a.h <= r.top - ROOM || a.y >= r.bottom + ROOM;

/** How far to scroll so the rect sits inside [lo, hi], as far as the page allows. */
export function scrollDelta(r: Rect, lo: number, hi: number, vp: Viewport, force = false): number {
  if (!force && r.top >= lo && r.bottom <= hi) return 0;
  const room = hi - lo;
  const want = r.height > room ? r.top - lo : r.top + r.height / 2 - (lo + room / 2);
  return Math.max(-vp.scrollUp, Math.min(vp.scrollDown, want));
}

/**
 * After a scroll or resize: the corner to move to, or null to stay. Only moves
 * when the card would touch the target, and only to a fully clear corner.
 */
export function keepClear(current: Corner, w: number, h: number, r: Rect, vp: Viewport): Corner | null {
  const here = spot(current, w, h, vp);
  if (!hits(here, r, TOUCH)) return null;
  const dest = [flipV(current), flipH(current), flipV(flipH(current))]
    .map((k) => { const a = spot(k, w, h, vp); return { k, room: hits(a, r, ROOM), touch: hits(a, r, TOUCH), dist: Math.abs(a.x - here.x) + Math.abs(a.y - here.y) }; })
    .filter((c) => !c.touch)
    .sort((a, b) => a.room - b.room || a.dist - b.dist)[0];
  return dest ? dest.k : null;
}

/**
 * When a step's target turns up: the corner for the step, and how far to
 * scroll so the target sits in the space beside the card.
 */
export function arrival(current: Corner, w: number, h: number, r0: Rect, vp: Viewport, force = false): { corner: Corner; dy: number } {
  // A side clear of the target sideways stays clear however far the page
  // scrolls. Without one (a target spanning the page), stay on this side.
  const side = [current, flipH(current)].find((k) => clearSideways(spot(k, w, h, vp), r0)) || current;
  // Then above or below: whichever keeps the card out of the target's row for
  // the shortest scroll, with the target in the space beside the card.
  const top = (vp.top ?? 0) + EDGE; // targets stay below a sticky header
  let best: { corner: Corner; dy: number } | null = null;
  for (const c of [side, flipV(side)]) {
    const a = spot(c, w, h, vp);
    const lo = c[0] === 't' ? Math.max(a.y + a.h + ROOM, top) : top;
    const hi = c[0] === 'b' ? a.y - ROOM : vp.height - EDGE;
    if (hi - lo < r0.height) continue;
    const dy = scrollDelta(r0, lo, hi, vp, force);
    if (clearOfRow(a, shift(r0, dy)) && (!best || Math.abs(dy) < Math.abs(best.dy))) best = { corner: c, dy };
  }
  if (best) return best;
  // No room for both: the target matters more than its row.
  const dy = scrollDelta(r0, top, vp.height - EDGE, vp, force);
  const r = shift(r0, dy);
  const corner = [side, flipV(side), flipH(side), flipV(flipH(side))]
    .map((c): [Corner, number] => [c, hits(spot(c, w, h, vp), r, ROOM)])
    .sort((p, q) => p[1] - q[1])[0][0];
  return { corner, dy };
}
