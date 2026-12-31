/** Where the tutorial bubble goes: beside the taught line, never over the HUD or the tools. Pure, unit-tested. */
export interface Box { x: number; y: number; w: number; h: number }

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * `frame` is the highlighted line, `board` the whole board, `hud` everything the bubble must not cover. Spots are
 * tried from "right next to the line" outwards; the least bad one wins, where covering the HUD costs far more
 * than covering the taught line, and that far more than covering the rest of the board.
 */
export function placeBubble(size: { w: number; h: number }, frame: Box, board: Box, hud: readonly Box[], view: { w: number; h: number }, margin = 8): { x: number; y: number } {
  const gap = 12;
  const cx = frame.x + frame.w / 2 - size.w / 2;
  const cy = frame.y + frame.h / 2 - size.h / 2;
  const bcx = board.x + board.w / 2 - size.w / 2;
  const bcy = board.y + board.h / 2 - size.h / 2;
  const spots = [
    { x: cx, y: frame.y + frame.h + gap }, // under the line
    { x: cx, y: frame.y - gap - size.h }, // over it
    { x: board.x + board.w + gap * 2, y: bcy }, // beside the board
    { x: board.x - gap * 2 - size.w, y: bcy },
    { x: board.x + board.w + gap * 2, y: board.y + board.h - size.h },
    { x: board.x - gap * 2 - size.w, y: board.y + board.h - size.h },
    { x: bcx, y: board.y + board.h + gap }, // under / over the board
    { x: bcx, y: board.y - gap - size.h },
    { x: frame.x + frame.w + gap, y: cy }, // on the board, next to the line
    { x: frame.x - gap - size.w, y: cy },
    { x: frame.x + frame.w + gap, y: board.y + board.h - size.h },
    { x: frame.x - gap - size.w, y: board.y + board.h - size.h },
  ];
  let best = { x: margin, y: margin };
  let least = Infinity;
  for (const spot of spots) {
    const x = Math.max(margin, Math.min(view.w - margin - size.w, spot.x));
    const y = Math.max(margin, Math.min(view.h - margin - size.h, spot.y));
    const at = { x, y, ...size };
    const cost = hud.reduce((sum, box) => sum + overlap(at, box) * 100, 0) + overlap(at, frame) * 10 + overlap(at, board) * 0.1;
    if (cost < least - 0.5) [best, least] = [{ x, y }, cost];
  }
  return best;
}
