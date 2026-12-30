import { HOUSES } from "@/lib/world/hamlets";
import { STOP, stopX, stopZ } from "@/lib/world/journey";
import { onRoad } from "@/lib/world/road";
import { groundHeight, SHADE_TREES } from "@/lib/world/terrain";

/**
 * Shadows for what stands too far off for the shadow map, which only reaches about eleven metres round
 * the camera's subject. A map large enough for the whole road would cost far more than it shows. Instead each
 * stop is stood in for by a few boxes and balls, and a spot is in shade when one of them is between it and the
 * sun. Close by, the shadow map takes over.
 */

/** Middle and half size in metres, from the root of the stop, and how far it is turned. */
type Box = { at: [number, number, number]; half: [number, number, number]; turn?: number };
type Ball = { at: [number, number, number]; r: number };

const GROUPS: { x: number; z: number; turn: number; boxes: Box[]; balls?: Ball[] }[] = [
  {
    // The bench: its top, the board, the tank and the screen
    x: stopX(1) + 1.75, z: stopZ(1) - 0.35, turn: -0.1,
    boxes: [
      { at: [0, 0.6, 0], half: [2.5, 0.14, 1.16] },
      { at: [-1.95, 1.4, 0], half: [0.4, 0.62, 0.08] },
      { at: [0.25, 1.35, 0], half: [0.48, 0.6, 0.48] },
      { at: [1.58, 1.72, 0.05], half: [0.97, 0.69, 0.13], turn: -0.16 },
    ],
  },
  {
    // The boards, the barge with its containers, and the sign
    x: stopX(2) + 1.6, z: stopZ(2) - 0.5, turn: 0,
    boxes: [
      { at: [-6.4, 0.04, 1.1], half: [3.5, 0.1, 3.9] },
      { at: [0.7, -0.1, -0.4], half: [3.5, 0.46, 2.3] },
      { at: [0.85, 2.1, -0.5], half: [1.8, 1.75, 1.85], turn: -0.42 },
      { at: [3.35, 1.25, 1.35], half: [0.72, 0.75, 0.08], turn: -0.3 },
    ],
  },
  {
    // The two machines at Specc
    x: stopX(STOP.specc) + 1.5, z: stopZ(STOP.specc) - 0.45, turn: 0.06,
    boxes: [
      { at: [-0.8, 1.2, -0.82], half: [0.8, 1.2, 0.54] },
      { at: [2.75, 1.2, -0.82], half: [0.8, 1.2, 0.54] },
    ],
  },
  {
    // The clinic, its sign and its board
    x: stopX(STOP.clinic) + 1.45, z: stopZ(STOP.clinic) - 0.75, turn: 0,
    boxes: [
      { at: [1.35, 1.05, -1.5], half: [1.9, 1.05, 1.2] },
      { at: [0.35, 3.0, -0.8], half: [0.51, 0.51, 0.08] },
      { at: [-1.5, 1.36, -0.75], half: [0.68, 0.62, 0.07] },
    ],
  },
  { x: stopX(STOP.robots) + 0.95, z: stopZ(STOP.robots) - 0.15, turn: 0, boxes: [{ at: [0, 0.1, 0], half: [2.9, 0.12, 2.1] }, { at: [0.3, 0.3, -0.6], half: [1.9, 0.22, 0.7] }] },
  {
    // The field computer and the cabin
    x: stopX(STOP.mcp) + 1.55, z: stopZ(STOP.mcp) - 0.35, turn: -0.2,
    boxes: [{ at: [0, 1.4, -0.3], half: [1.2, 0.95, 0.55] }, { at: [0, 0.16, 0.1], half: [1.85, 0.1, 1.3] }, { at: [3.9, 1.6, -4.6], half: [1.15, 1.3, 0.95], turn: 0.2 }],
  },
  // The houses in the country
  ...HOUSES.map(({ x: u, z: v, turn, size: [w, h, d, rise] }) => {
    const [x, z] = onRoad(u, v);
    const y = groundHeight(x, z);
    return { x, z, turn, boxes: [{ at: [0, y + h / 2, 0] as Box["at"], half: [w / 2, h / 2, d / 2] as Box["half"] }, { at: [0, y + h + rise * 0.3, 0] as Box["at"], half: [w / 2, rise * 0.4, d * 0.28] as Box["half"] }] };
  }),
  // Shade trees
  ...SHADE_TREES.map(([u, v, h]) => [...onRoad(u, v), h] as const).map(([x, z, h]) => ({ x, z, turn: 0, boxes: [], balls: [{ at: [0, groundHeight(x, z) + h + 0.2, 0] as Ball["at"], r: 1.25 }] })),
];

const f = (n: number) => n.toFixed(3);
const v3 = (v: readonly number[]) => `vec3(${v.map(f).join(", ")})`;
const turned = (a: number) => `vec2(${f(Math.cos(a))}, ${f(Math.sin(a))})`;

/** Declares `farSun(p, d)`: 0 where something stands between the point p and the sun in direction d, else 1. */
export const farShadows = /* glsl */ `
vec3 farTurn(vec3 v, vec2 cs) { return vec3(v.x * cs.x - v.z * cs.y, v.y, v.x * cs.y + v.z * cs.x); }
// Only what is met on the way counts: a point inside a stand-in is on the thing itself
bool farBox(vec3 p, vec3 d, vec3 at, vec3 size, vec2 cs) {
  vec3 o = farTurn(p - at, cs);
  vec3 r = farTurn(d, cs);
  r = mix(vec3(1e-4), r, step(1e-4, abs(r)));
  vec3 a = (-size - o) / r, b = (size - o) / r;
  vec3 lo = min(a, b), hi = max(a, b);
  float enter = max(lo.x, max(lo.y, lo.z));
  return enter > 0.04 && enter < min(hi.x, min(hi.y, hi.z));
}
bool farBall(vec3 p, vec3 d, vec3 at, float r) {
  vec3 o = at - p;
  float along = dot(o, d);
  return along > r && dot(o, o) - along * along < r * r;
}
float farSun(vec3 p, vec3 d) {
${GROUPS.map((g) => {
  const tests = [
    ...g.boxes.map((b) => `farBox(q, e, ${v3(b.at)}, ${v3(b.half)}, ${turned(b.turn ?? 0)})`),
    ...(g.balls ?? []).map((b) => `farBall(q, e, ${v3(b.at)}, ${f(b.r)})`),
  ].join(" || ");
  return `  if (abs(p.x - ${f(g.x)}) < 9.0 && abs(p.z - ${f(g.z)}) < 9.0) {
    vec3 q = farTurn(p - vec3(${f(g.x)}, 0.0, ${f(g.z)}), ${turned(g.turn)}), e = farTurn(d, ${turned(g.turn)});
    if (${tests}) return 0.0;
  }`;
}).join("\n")}
  return 1.0;
}
`;
