import { stopX, stopZ } from "@/lib/world/journey";
import { lerp, smoothstep } from "@/lib/world/kit";
import { bend, slant } from "@/lib/world/road";

/**
 * The boards over the pond, laid without a break from one shore to the other: a square landing, then a pier that passes the
 * barge, widens a little, and rises and bends with the road to the other side.
 */

/** Height of the boards where they lie level. */
export const DECK_Y = 0.13;
const X = stopX(2);
export const LANDING = { from: X - 8.3, to: X - 1.3, near: stopZ(2) + 4.57, far: stopZ(2) - 3.3 };
export const PIER = { from: X - 1.3, widens: X + 6.1, to: X + 15.2 };

/** Its middle line. */
export const pierLine = (x: number) => bend(x) + 3.07;
/** Half its width, measured square to that line. */
export const pierHalf = (x: number) => lerp(1.5, 2.02, smoothstep(PIER.widens - 2.6, PIER.widens + 1.4, x));
/** Height of its boards. */
export const pierTop = (x: number) =>
  DECK_Y + 0.5 * smoothstep(PIER.widens, PIER.widens + 4, x) * (1 - smoothstep(PIER.to - 4.4, PIER.to, x));

/** Height of the boards at a place in the world, or null where there are none. */
export function boardsAt(x: number, z: number): number | null {
  if (x > LANDING.from && x < LANDING.to && z < LANDING.near && z > LANDING.far) return DECK_Y;
  if (x < PIER.from || x > PIER.to) return null;
  return Math.abs(z - pierLine(x)) < pierHalf(x) / Math.cos(slant(x)) ? pierTop(x) : null;
}

// ── Walking on it ──────────────────────────────────────────────────────────
/** How far from the edge the middle of the spider stays. */
const CLEAR = 0.78;
/** How far off the middle of the boards one may be. Before and after the pier that opens up again, like a funnel. */
const room = (x: number) => {
  const past = x < PIER.from ? PIER.from - x : Math.max(0, x - PIER.to);
  return pierHalf(x) - CLEAR + past * 1.25;
};
const over = (x: number) => x > LANDING.from - 0.6 && x < PIER.to + 0.6;

/** The nearest place to walk on: the same one, unless it is over the water or too close to it. */
export function keepToBoards(x: number, z: number): number {
  if (!over(x)) return z;
  const line = pierLine(x);
  const most = Math.min(line + room(x), x < PIER.from ? LANDING.near - CLEAR : Infinity);
  const least = Math.max(line - room(x), x < PIER.from ? LANDING.far + CLEAR : -Infinity);
  return Math.min(most, Math.max(least, z));
}

/** The same for one foot, which may stand right up to the kerb. `x` and `z` say where, `body` where the spider is. */
export function footing(x: number, z: number, body: number): number {
  if (x < LANDING.from || x > PIER.to || body < LANDING.from || body > PIER.to) return z;
  if (x < PIER.from) return Math.min(LANDING.near - 0.24, Math.max(LANDING.far + 0.24, z));
  const half = pierHalf(x) - 0.24;
  return Math.min(pierLine(x) + half, Math.max(pierLine(x) - half, z));
}

/** Places to make for on the way over, from one shore to the other. */
const STONES: [number, number][] = [
  [LANDING.from - 0.4, LANDING.near - 2.6],
  [LANDING.from + 3.4, LANDING.near - 2.2],
  ...Array.from({ length: 10 }, (_, i) => {
    const x = lerp(PIER.from + 0.3, PIER.to + 0.4, i / 9);
    return [x, pierLine(x)] as [number, number];
  }),
];
const dry = (ax: number, az: number, bx: number, bz: number) => {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6);
  for (let i = 1; i <= steps; i++) {
    const x = lerp(ax, bx, i / steps);
    const z = lerp(az, bz, i / steps);
    if (Math.abs(keepToBoards(x, z) - z) > 0.12) return false;
  }
  return true;
};

/** Where to head first to get from one place to another without leaving the boards, or null if the straight way is fine. */
export function wayOver(ax: number, az: number, bx: number, bz: number): [number, number] | null {
  if (Math.max(ax, bx) < LANDING.from - 0.6 || Math.min(ax, bx) > PIER.to + 0.6 || dry(ax, az, bx, bz)) return null;
  const on = Math.sign(bx - ax) || 1;
  const between = STONES.filter(([x]) => (x - ax) * on > 0.25 && (bx - x) * on > 0);
  if (on > 0) between.reverse();
  // The furthest one that can be reached in a straight line, or else the nearest
  return between.find(([x, z]) => dry(ax, az, x, z)) ?? between[between.length - 1] ?? null;
}
