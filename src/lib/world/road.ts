/**
 * The lie of the road. Everything is laid out on a straight plan first, with a stop every sixteen metres, and the plan is
 * then drawn out and bent to fit the land: each stop has a place of its own, and the ground, the
 * shore, the trees and the path all follow. Round a stop the plan is only moved, never bent, so what stands
 * there keeps its shape.
 */

/** Between stops on the plan. */
export const PLAN_GAP = 16;
/** Where each stop really is, x and z: by the fields, down at the lake, along its shore, and in among the pines. */
export const PLACES = [[0, 0], [21, 1.5], [42, -5], [63, -1], [84, 2], [105, -1], [126, -7.5]] as const;

/** Half of the ground round a stop that is only moved, as a share of the way to the next. */
const REST = 0.2;

/** 0 to 1 with a level start and end. */
const ease = (t: number) => {
  const k = Math.max(0, Math.min(1, (t - REST) / (1 - 2 * REST)));
  return k * k * (3 - 2 * k);
};

/** From the plan to the world, along the road. */
export function roadX(u: number): number {
  let x = u;
  for (let i = 0; i < PLACES.length - 1; i++) x += (PLACES[i + 1][0] - PLACES[i][0] - PLAN_GAP) * ease(u / PLAN_GAP - i);
  return x;
}

/** And back. */
export function planX(x: number): number {
  let lo = x - PLACES[PLACES.length - 1][0] - 1;
  let hi = x + 1;
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    if (roadX(mid) < x) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** How far the road lies to the side at a place in the world. */
export function bend(x: number): number {
  let z = PLACES[0][1] as number;
  for (let i = 0; i < PLACES.length - 1; i++) z += (PLACES[i + 1][1] - PLACES[i][1]) * ease((x - PLACES[i][0]) / (PLACES[i + 1][0] - PLACES[i][0]));
  return z;
}

/** A place on the plan, out in the world, as x and z. */
export const onRoad = (u: number, v: number): [number, number] => {
  const x = roadX(u);
  return [x, v + bend(x)];
};

/** Which way the road runs there: 0 straight on, more to the right of the picture and towards the viewer. */
export const slant = (x: number) => Math.atan2(bend(x + 0.5) - bend(x - 0.5), 1);

const f = (n: number) => n.toFixed(4);
/** The same as `bend`, for shaders. */
export const bendGlsl = /* glsl */ `
float bendEase(float t) { float k = clamp((t - ${f(REST)}) * ${f(1 / (1 - 2 * REST))}, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
float bend(float x) {
  return ${f(PLACES[0][1])}${PLACES.slice(1)
    .map((p, i) => ` + ${f(p[1] - PLACES[i][1])} * bendEase((x - ${f(PLACES[i][0])}) * ${f(1 / (p[0] - PLACES[i][0]))})`)
    .join("")};
}
`;
