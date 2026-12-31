import * as THREE from "three";
import { BlockSet, Build, roughen } from "@/lib/world/blocks";
import { drift } from "@/lib/world/drifts";
import { EARTH_ALPHA, PUDDLE_ALPHA, softEdges } from "@/lib/world/pixel-renderer";
import { elements, elementsGlsl } from "@/lib/world/elements";
import { lampsGlsl, lampsLit, lampsLitGrass, lampsLitGround, underLamp } from "@/lib/world/lamps";
import { createWater } from "@/lib/world/water";
import { STOP, STOPS, stopX, stopZ, type Light } from "@/lib/world/journey";
import { boardsAt, DECK_Y, LANDING, PIER, pierHalf, pierLine, pierTop } from "@/lib/world/pier";
import { buildCountry } from "@/lib/world/country";
import { laneGlsl } from "@/lib/world/hamlets";
import { underWords } from "@/lib/world/words";
import { bend, onRoad, PLAN_GAP, planX, roadX, slant } from "@/lib/world/road";
import { fbm, hash2, lerp, noise2, onSteps, seeded, smoothstep } from "@/lib/world/kit";

export const WATER_Y = -0.42;
/** Size of a ground facet. */
const CELL = 0.6;
/** How much of its slope the ground shows in the light, where 1 is all of it. */
const SLOPE = 0.35;

/** The greater and the lesser of two, run together with a round corner about `k` wide. */
const over = (a: number, b: number, k: number) => {
  const t = Math.max(0, Math.min(1, 0.5 + (a - b) / (2 * k)));
  return lerp(b, a, t) + k * t * (1 - t);
};
const under = (a: number, b: number, k: number) => -over(-a, -b, k);

/**
 * Two stops lie along the straight shore between the pond and the map. The land there goes on as it is at the first
 * of them, and only then becomes the heath, the hills and the pines. This says how far along that is.
 */
const SHORE = { from: 46.5, long: 2 * PLAN_GAP };
const lie = (x: number) => (x < SHORE.from ? x : Math.max(SHORE.from, x - SHORE.long));
/** Everything beyond it was laid out before it was there. */
const beyond = SHORE.long;

/** Where the boards come ashore on either side, on the plan. */
const WEST = planX(LANDING.from + 1.9);
const EAST = planX(PIER.to - 1.9);
/**
 * How far a place on the plan is from the edge of the pond: metres of dry land, or less than zero out in the water. The
 * pond lies behind the walk, and an arm of it reaches across the road. All its corners are round and its banks wander, so
 * the shore is one easy line all the way about.
 */
function dry(x: number, z: number): number {
  const sway = (noise2(z * 0.12 + 40, 3) - 0.5) * 2 + (noise2(z * 0.3 + 9, 17) - 0.5) * 0.7;
  const far = smoothstep(5, 11, -z);
  const lake = over(
    over(22.6 + sway * 0.9 * far - x, lie(x) - 53.4 - sway * 1.9 * far, 3),
    z + 3.0 + smoothstep(38, 43, x) * 1.7 + (noise2(x * 0.42, 4) - 0.5) * 1.5 * smoothstep(37, 41, x),
    3.5
  );
  // Its banks keep still where the boards rest on them
  const free = smoothstep(5, 9, z);
  const w = (noise2(z * 0.3 + 5, 29) - 0.5) * 3.4 * free;
  const e = (noise2(z * 0.3 + 60, 31) - 0.5) * 3.4 * free;
  const arm = over(over(WEST + w - x, x - EAST - e, 2), z - 14.5 - (noise2(x * 0.3, 21) - 0.5) * 2.4, 6);
  return under(lake, arm, 4);
}
/** From the water's edge the ground rises as a beach, and it goes on down under water at the same easy slope. */
const BEACH = 2.4;
const WATER_BED = -1.65;
function shored(land: number, d: number): number {
  if (d <= 0) return WATER_Y + (WATER_BED - WATER_Y) * (1 - Math.exp(d / 2.8));
  const t = Math.min(1, d / BEACH);
  return lerp(WATER_Y, land, t * (2 - t));
}
/** The banks are made up with earth where the boards begin, so that they rest on the land and do not hang over it. */
function footing(x: number, z: number): number {
  if ((x < WEST - 7 || x > WEST + 4) && (x < EAST - 4 || x > EAST + 7)) return 0;
  const wx = roadX(x);
  const wz = z + bend(wx);
  const from = (ax: number, az: number, bx: number, bz: number) => {
    const t = Math.max(0, Math.min(1, ((wx - ax) * (bx - ax) + (wz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    return Math.hypot(wx - ax - (bx - ax) * t, wz - az - (bz - az) * t);
  };
  const a = slant(PIER.to);
  const h = pierHalf(PIER.to) - 0.3;
  const x1 = PIER.to + 0.1;
  const z1 = pierLine(PIER.to);
  const d = Math.min(
    from(LANDING.from - 0.1, LANDING.far + 0.4, LANDING.from - 0.1, LANDING.near - 0.4),
    from(x1 + Math.sin(a) * h, z1 - Math.cos(a) * h, x1 - Math.sin(a) * h, z1 + Math.cos(a) * h)
  );
  return 1 - smoothstep(0.7, 3.2, d + (noise2(wx * 0.8, wz * 0.8 + 30) - 0.5) * 1.6);
}
const onHeath = (x: number, z: number) => x + Math.sin(z * 0.62) * 1.5 + (noise2(x * 0.4, z * 0.4) - 0.5) * 3 > 41;
/** Where the boards begin, on the plan, and the middle of them. */
const DOCK = { x: planX(LANDING.from), z: (LANDING.near + LANDING.far) / 2 - bend(LANDING.from), half: (LANDING.near - LANDING.far) / 2 };
/** The path is a footpath until it nears the pond. There it swings in to the middle of the boards and opens out to their width. */
const opening = (x: number) => smoothstep(DOCK.x - 10.5, DOCK.x + 0.3, x) * (1 - smoothstep(DOCK.x + 2, DOCK.x + 8, x));
const trackZ = (x: number) => lerp(1.05 + Math.sin(x * 0.42) * 0.45, DOCK.z, opening(x));
const trackHalf = (x: number) => 0.8 + (DOCK.half - 1.2) * Math.pow(opening(x), 1.35);

/** `bumps` adds the small unevenness. Without it this is the lie of the land, which is what the light goes by. */
function shape(x: number, z: number, bumps = true): number {
  let near = 99;
  for (let i = 0; i < STOPS.length; i++) near = Math.min(near, Math.abs(x - i * PLAN_GAP));
  const rolling = smoothstep(4.8, 7.2, near);
  let h = (noise2(x * 0.42 + 3, z * 0.42) - 0.4) * 0.75 * rolling;
  const back = smoothstep(4.2, 20, -z);
  const d = dry(x, z);
  const teaHills = 1 - smoothstep(14, 24, x);
  h +=
    (fbm(x * 0.085 + 11, z * 0.085) * 4.3 * teaHills +
      fbm(x * 0.07 + 40, z * 0.09) * 2.7 * smoothstep(50, 57, lie(x))) *
    back *
    // Hills keep their distance from the water
    smoothstep(0.5, 11, d);
  // Small bumps so open ground is never one flat sheet
  if (bumps) h += (hash2(Math.round(x / CELL), Math.round(z / CELL)) - 0.5) * 0.16 * Math.max(rolling, smoothstep(2.8, 4.5, Math.abs(z - 0.4))) * smoothstep(0.8, 3, d);
  h = shored(h - smoothstep(4.4, 11, z) * 0.16, d);
  return lerp(h, DECK_Y - 0.045, footing(x, z));
}

/** Every other column sits half a facet further back, so no edge runs dead straight. */
const stagger = (i: number) => (i & 1) * 0.5;
const corner = (i: number, k: number) => shape(i * CELL, (k + stagger(i)) * CELL);

/** Height of the ground at a place on the plan. Everything in this file is laid out on the plan (see road.ts). */
function planHeight(x: number, z: number): number {
  const i = Math.floor(x / CELL);
  const u = x / CELL - i;
  const row = z / CELL - lerp(stagger(i), stagger(i + 1), u);
  const k = Math.floor(row);
  const v = row - k;
  const a = corner(i, k);
  const b = corner(i + 1, k);
  const c = corner(i, k + 1);
  const d = corner(i + 1, k + 1);
  if ((i + k) % 2 === 0) return u > v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u;
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

/** Round the land that is walked on lies a wider one, in large facets, which rises into low hills and closes off the view. */
const FINE = { x0: -57 * CELL, x1: (222 - 57) * CELL + beyond, z0: -57 * CELL, z1: (111 - 57) * CELL };
const WIDE = 2.4;
const swell = (x: number, z: number) => {
  const out = Math.max(z - FINE.z1 - 1, FINE.x0 - x - 1, x - FINE.x1 - 1, 0);
  return out <= 0 ? 0 : smoothstep(0, 34, out) * (1.4 + fbm(x * 0.035 + 70, z * 0.04 + 20) * 12);
};
const countryHeight = (x: number, z: number) => (z < FINE.z1 - 1 && x > FINE.x0 + 1 && x < FINE.x1 - 1 ? planHeight(x, z) : shape(x, z, false) + swell(x, z));

/** Would something as high as a knee stand in front of the lens there? The cameras go round their stops in a circle. */
const inTheWay = (u: number, v: number) => {
  const [x, z] = onRoad(u, v);
  return STOPS.some((s, i) =>
    ([[s, 1], [s.mobile, 1.42]] as const).some(([shot, back]) => {
      const [dx, dz] = [(shot.cam[0] - shot.look[0]) * back, (shot.cam[2] - shot.look[2]) * back];
      return shot.cam[1] < 5 && Math.abs(Math.hypot(x - stopX(i) - shot.look[0], z - stopZ(i) - shot.look[2]) - Math.hypot(dx, dz)) < 2.3;
    })
  );
};

/** Height of the land itself at a place in the world. */
const landHeight = (x: number, z: number) => planHeight(planX(x), z - bend(x));
/** What there is to stand on at a place in the world, boards included, so the spider's feet land exactly on it. */
export function groundHeight(x: number, z: number): number {
  return Math.max(landHeight(x, z), boardsAt(x, z) ?? -Infinity);
}

/** Where the shade trees stand and how tall they are. None of them is behind the first headline. */
export const SHADE_TREES = [[-27, -9, 2.6], [10.2, -9.0, 2.2], [-24, -5, 2.3], [22.6, -9.4, 2.4], [20.4, -14, 2.6], [18.2, -18, 2.3], [60.2, -2.7, 1.35], [72.4, -2.6, 2.5]] as const;

/** The open ground at the start ends here, where the tea begins. It goes back furthest under the headline. */
export const yardEnd = (x: number) => -3.9 - 3.6 * (1 - smoothstep(1.5, 8, x)) - 5 * (1 - smoothstep(-5, 3.5, x));

const col = (h: number) => new THREE.Color(h);
// Hue is replaced later (see palette.ts): what matters here is how light each thing is
const GRASS = [col(0x869060), col(0x98a272)];
const HEATH = [col(0x7e7460), col(0x8c826e)];

/** Where people have stood and worked, apart from the map: x, z, and how far the bare earth reaches. */
const CLEARINGS = [
  [0.4, 0.5, 2.3, 1.2],
  [16.0, 0.9, 3.4, 1.5],
  [30.6, 1.1, 2.6, 0.9],
  // Along the shore, and at the cabin
  [48.6, 0.8, 4.4, 1.9],
  [64.6, 0.9, 4.2, 2.0],
  [64.0 + beyond, 0.7, 4.8, 2.0],
  // Where the bridge comes ashore
  [planX(PIER.to + 0.6), 3.0, 2.2, 1.7],
] as const;

/**
 * The ground is painted by position, not facet by facet: bare earth along the path and round the stops,
 * grass and heath in drifts beside it, all with curved edges, with puddles or snow on top. When every facet had its own
 * tone and took its own light, open ground broke up into triangles, which is not how pixel art looks.
 */
const paint = {
  pars: /* glsl */ `
varying vec3 vSpot;
varying float vDry;
float pHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
float pNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pHash(i), pHash(i + vec2(1, 0)), f.x), mix(pHash(i + vec2(0, 1)), pHash(i + vec2(1, 1)), f.x), f.y);
}
// Two distances to an edge, run together with a round corner
float melt(float a, float b, float r) {
  float k = clamp(0.5 + 0.5 * (a - b) / r, 0.0, 1.0);
  return mix(a, b, k) - r * k * (1.0 - k);
}
// How far the path has opened out towards the boards
float opening(float x) { return smoothstep(${(DOCK.x - 10.5).toFixed(3)}, ${(DOCK.x + 0.3).toFixed(3)}, x) * (1.0 - smoothstep(${(DOCK.x + 2).toFixed(3)}, ${(DOCK.x + 8).toFixed(3)}, x)); }
// Distance to the edge of the worn earth, less than zero inside it
float worn(vec2 p) {
  float open = opening(p.x);
  float path = abs(p.y - mix(1.05 + sin(p.x * 0.42) * 0.45, ${DOCK.z.toFixed(3)}, open)) - 0.8 - ${(DOCK.half - 1.2).toFixed(3)} * pow(open, 1.35);
  vec2 q = abs(p - vec2(${(48.9 + beyond).toFixed(1)}, 0.55)) - vec2(3.0, 2.6);
  float d = melt(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 1.1, path, 1.4);
${CLEARINGS.map(
  ([x, z, w, h]) => `  q = (p - vec2(${x.toFixed(2)}, ${z.toFixed(2)})) / vec2(${w.toFixed(2)}, ${h.toFixed(2)});
  d = melt(d, (length(q) - 1.0) * ${h.toFixed(2)}, 1.2);
`
).join("")}  // The lane past the houses, and the tracks from the map to the depot
  d = melt(d, abs(p.y - ${laneGlsl}) - 0.75, 1.2);
  return d + (pNoise(p * 0.9 + 4.0) - 0.5) * 1.1 + (pNoise(p * 4.0) - 0.5) * 0.22;
}
// A puddle is a thin film, not a thick drop: clear water with the ground showing through towards the edge, a few quiet
// ripples, and here and there a short glint. A bright rim all the way round is what quicksilver has.
// The result is a tone from 0 to 1, for the renderer to find a colour for, and how much of the ground the water hides
uniform vec3 uGleam;
vec2 puddleTone(float pool, float edge, float thin, vec2 inward, vec2 p) {
  float fine = 1.0 - smoothstep(12.0, 20.0, length(vViewPosition));
  float waver = pNoise(p * 2.2 + vec2(uBeat * 0.10, 5.0));
  // Two flat steps from the edge inwards
  float deep = pool - 0.03 + 0.035 * (waver - 0.5);
  vec2 look = deep > 0.075 ? vec2(0.44, 0.88) : deep > 0.022 ? vec2(0.50, 0.70) : vec2(0.54, 0.40);
  // Far off there is only room for one of them
  if (thin > 0.5) return vec2(0.48, 0.55);
  float n = pNoise(p * vec2(0.5, 1.9) + vec2(uBeat * 0.09, uBeat * 0.05)) * 0.7 + pNoise(p * vec2(1.2, 4.0) + 7.0) * 0.3;
  if (deep > 0.03 && abs(n - 0.50) < max(0.012, fwidth(n) * 0.7) * fine) look = vec2(0.66, 0.85);
  // Glints: short, on the side the light falls on, a little way in
  float where = pNoise(p * 1.5 + 23.0);
  if (dot(inward, uGleam.xy) > 0.55 && edge > 4.0 && edge < 6.2 && where > 0.58 && fine > 0.5) look = vec2(1.0, 1.0);
  return look;
}
// The second value is 1 close by and 0 far away, where small marks would only flicker
float puddle = 0.0;
vec2 film = vec2(0.0);
vec3 groundPaint(vec3 at, float near) {
  vec2 p = at.xz;
  float d = worn(p);
  float rough = (pNoise(p * 3.1) - 0.5) * 0.16 * near;
  float west = 1.0 - smoothstep(37.0, 43.5, p.x + (pNoise(p * vec2(0.42, 0.6) + 7.0) - 0.5) * 3.0);
  // Worn earth, a slightly darker rim where it meets the grass, then grass or heath in broad soft drifts
  float drift = pNoise(p * vec2(0.42, 0.6) + 7.0) + rough;
  float t = d < -0.30 ? 0.60 : d < 0.0 ? 0.47 : drift > 0.575 ? 0.29 : 0.35;
  // Scuffs along the way people walk
  if (d < -0.45 && pNoise(p * vec2(1.1, 5.0) + 20.0) + rough > 0.74) t = 0.53;
  // Tracks, where the path is wide: long and broken, all leading to the boards
  float wide = opening(p.x);
  if (d < -0.55 && wide > 0.12) {
    float lane = (p.y - mix(1.05, ${DOCK.z.toFixed(3)}, wide)) / (0.8 + 2.6 * wide);
    if (pNoise(vec2(p.x * 0.45 + 52.0, lane * 5.0 + 40.0)) + rough * 0.5 > 0.62) t = 0.27;
  }
  // Pebbles: lit on one side, dark on the other
  vec2 grid = p * 1.9;
  vec2 cell = floor(grid);
  float luck = pHash(cell + 0.5);
  if (luck > 0.88 && near > 0.5) {
    vec2 o = fract(grid) - 0.5 - (vec2(pHash(cell + 3.0), pHash(cell + 9.0)) - 0.5) * 0.5;
    float size = 0.10 + (luck - 0.88) * 0.8;
    if (length(o * vec2(1.0, 1.35)) < size) t *= o.x + o.y * 0.4 < size * 0.25 ? 1.45 : 0.62;
  }
  // Wheels have gone to and fro between the map and the depot
  if (p.x > ${(STOP.robots * PLAN_GAP + 1.5).toFixed(1)} && p.x < ${(STOP.robots * PLAN_GAP + 12).toFixed(1)} && p.y > 1.4 && p.y < 17.0) {
    float mid = ${(STOP.robots * PLAN_GAP + 4.4).toFixed(1)} + 5.4 * smoothstep(2.0, 15.0, p.y) + 0.35 * sin(p.y * 0.6);
    float off = abs(abs(p.x - mid) - 0.42);
    if (off < 0.13 && pNoise(vec2(p.x * 3.0, p.y * 1.7) + 9.0) > 0.3) t *= 0.74;
  }
  // Towards the start the ground is sunlit: the bare earth most of all, so that the path shows
  t *= mix(1.0, d < 0.0 ? 1.45 : 1.02, west);
  // Sand along the water: a dry, bare strip, damp towards the edge and wet at it
  if (vDry < 2.2) {
    float edge = vDry + (pNoise(p * 0.9 + 3.0) - 0.5) * 0.7 + (pNoise(p * 3.7) - 0.5) * 0.14;
    t = edge < 0.34 ? 0.45 * mix(1.0, 1.2, west) : edge < 1.0 ? 0.53 * mix(1.0, 1.3, west) : t;
  }
  vec3 c = vec3(1.0, 0.90, 0.78) * t;

  // Rain stands in the worn places. A puddle shows the sky, so it is painted like water
  // Bent a little first, or it would have the corners of the grid the noise is made on
  vec2 bent = p + 0.30 * vec2(sin(p.y * 1.9 + 1.0), sin(p.x * 1.5)) + 0.10 * vec2(sin(p.y * 4.7), sin(p.x * 4.1 + 2.0));
  float dip = pNoise(bent * vec2(0.75, 1.25) + 3.0) * 0.82 + pNoise(bent * 1.7 + 40.0) * 0.18 - smoothstep(-0.2, 0.5, d) * 0.22;
  float pool = dip - (0.98 - 0.36 * uWet);
  puddle = pool > -0.015 && at.y > -0.25 ? (pool > 0.03 ? 1.0 : 0.5) : 0.0;
  // How far it is to the edge as one sees it, in pixels, and towards which side the edge lies
  vec2 slope = vec2(dFdx(pool), dFdy(pool));
  // Too far to be more than a speck
  if (length(slope) > 0.045) puddle = min(puddle, 0.5);
  if (puddle > 0.75) film = puddleTone(pool, (pool - 0.03) / max(length(slope), 1e-5), smoothstep(0.008, 0.016, length(slope)), normalize(slope + 1e-6), p);
  // The ground under it is wet, and so is a little of it all round
  if (puddle > 0.0) c *= 0.84;

  // Snow settles in patches, on the grass first and on the trodden path last, until it is all one sheet
  float hold = pNoise(p * 0.55 + 11.0) * 0.55 + pNoise(p * 2.7) * 0.22 + smoothstep(0.4, -0.6, d) * 0.12;
  if (uSettled > 0.02 && hold < uSettled * 1.02) {
    puddle = 0.0;
    // Drifts, as the wind leaves them: a bright back that ends in a sharp crest, and blue shade right behind it
    vec2 blown = p + 0.5 * vec2(sin(p.y * 0.8 + 1.0), sin(p.x * 0.35)) + rough * 0.6;
    float wave = fract(blown.y * 0.16 + pNoise(blown * vec2(0.14, 0.4) + 11.0) * 1.5);
    float strong = pNoise(p * vec2(0.10, 0.22) + 40.0);
    c = vec3(0.655, 0.725, 0.775);
    if (wave > 0.62) c = SNOW;
    if (wave < 0.10 * smoothstep(0.35, 0.6, strong) + 0.03) c = vec3(0.50, 0.58, 0.645);
    // Trodden down where people walk: lower than the rest, with a lit bank along either side
    float way = d + rough * 0.4;
    if (way < -0.10) c = pNoise(p * vec2(1.4, 3.2) + 30.0) > 0.60 ? vec3(0.55, 0.625, 0.685) : vec3(0.615, 0.685, 0.74);
    else if (way < 0.02) c = vec3(0.47, 0.55, 0.62);
    else if (way < 0.30) c = SNOW;
    // Crystals that catch the light, close by
    if (near > 0.5 && pHash(floor(p * 21.0)) > 0.9965) c = vec3(0.93, 0.98, 1.02);
  }
  return c;
}`,
  apply(m: THREE.Material) {
    const before = m.onBeforeCompile.bind(m);
    m.onBeforeCompile = (s, r) => {
      before(s, r);
      Object.assign(s.uniforms, elements);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 aPlan;\nattribute float aDry;\nvarying vec3 vSpot;\nvarying float vDry;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = aPlan;\nvDry = aDry;");
      s.fragmentShader = s.fragmentShader
        // The light eases over the ground where it steps on everything else. Open ground lies almost flat, so under a
        // low sun all of it is close to a step at once, and would break up into patches
        .replace("#include <common>", `#include <common>\nfloat groundLight(float x) { return smoothstep(0.02, 0.56, x); }\n#define celLight groundLight\n${elementsGlsl}\n${lampsGlsl}\n${paint.pars}`)
        // The light from behind is there for the edges of the spider. It would pick out every slight slope, so the ground takes
        // it as if it were level
        .replace(
          "#include <lights_fragment_begin>",
          THREE.ShaderChunk.lights_fragment_begin.replace(
            /(#if \( NUM_DIR_LIGHTS > 0 \)[\s\S]*?RE_Direct\( directLight, geometryPosition, )geometryNormal/,
            "$1( UNROLLED_LOOP_INDEX > 0 ? ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz : geometryNormal )"
          )
        )
        .replace("#include <color_fragment>", "diffuseColor.rgb = groundPaint(vSpot, 1.0 - smoothstep(13.0, 24.0, length(vViewPosition)));")
        // Less sky light reaches the shade, so a cast shadow is always darker than any patch of ground
        .replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 0.5;\nreflectedLight.directDiffuse *= 1.22;\n// Earth does not shine\nreflectedLight.directSpecular = vec3(0.0);\n${lampsLitGround}`
        )
        .replace("0.56 : 0.5;", `0.56 : ${EARTH_ALPHA};
// Under the open sky by day all snow is far brighter than anything else. A few steps down, its shape shows again
if (isSnow) { float sunny = 1.0 - smoothstep(0.82, 1.0, uLamps); gl_FragColor.rgb *= mix(1.0, (0.70 - 0.13 * (1.0 - uCover)) * mix(1.0, clamp(diffuseColor.g / 0.74, 0.62, 1.12), 0.85), sunny); }
if (puddle > 0.75) gl_FragColor = vec4(film.x, pow(max(dot(gl_FragColor.rgb, vec3(0.30, 0.55, 0.15)), 0.0), 0.4545), film.y, ${PUDDLE_ALPHA});`);
    };
    m.customProgramCacheKey = () => "painted-ground";
  },
};

/** Distance to the edge of the worn earth, as in the shader above but without its fine wobble. */
function wornEdge(x: number, z: number) {
  const path = Math.abs(z - trackZ(x)) - trackHalf(x);
  const qx = Math.abs(x - 48.9 - beyond) - 3;
  const qz = Math.abs(z - 0.55) - 2.6;
  const yard = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 1.1;
  return Math.min(path, yard);
}

/** Flat-shaded surface with one colour per facet. */
function facets(
  nx: number,
  nz: number,
  at: (i: number, k: number) => [number, number, number],
  tone: (x: number, y: number, z: number, up: number, r: number, out: THREE.Color) => void
) {
  const pos = new Float32Array(nx * nz * 18);
  const color = new Float32Array(nx * nz * 18);
  const c = new THREE.Color();
  const n = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const rand = seeded(77);
  let o = 0;
  const grid: [number, number, number][] = [];
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) grid.push(at(i, k));
  const P = (i: number, k: number) => grid[k * (nx + 1) + i];
  const tri = (a: number[], b: number[], d: number[]) => {
    e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    e2.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    n.crossVectors(e1, e2).normalize();
    tone((a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, (a[2] + b[2] + d[2]) / 3, n.y, rand(), c);
    [a, b, d].forEach((v) => {
      pos.set(v, o);
      color[o] = c.r;
      color[o + 1] = c.g;
      color[o + 2] = c.b;
      o += 3;
    });
  };
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const a = P(i, k), b = P(i + 1, k), d = P(i, k + 1), e = P(i + 1, k + 1);
      if ((i + k) % 2 === 0) {
        tri(a, e, b);
        tri(a, d, e);
      } else {
        tri(a, d, b);
        tri(b, d, e);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

interface Spot {
  p: THREE.Vector3;
  s: THREE.Vector3;
  r: number;
  c?: THREE.Color;
  /** Already where it belongs in the world, not on the plan. */
  placed?: boolean;
}

export function createTerrain(scene: THREE.Scene, blocks: BlockSet, quality: "high" | "low") {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(d: T) => (trash.push(d), d);
  const time = { value: 0 };
  const rand = seeded(4211);
  const dummy = new THREE.Object3D();
  const flat = (o: THREE.MeshStandardMaterialParameters = {}) =>
    keep(new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9, ...o }));

  const at = ({ x, y, z }: THREE.Vector3): [number, number, number] => {
    const [wx, wz] = onRoad(x, z);
    return [wx, y, wz];
  };
  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, spots: Spot[], cast = true) => {
    // From the plan to where it is in the world
    spots.forEach((sp) => !sp.placed && sp.p.set(...at(sp.p)));
    const m = new THREE.InstancedMesh(geo, mat, spots.length);
    spots.forEach((sp, i) => {
      dummy.position.copy(sp.p);
      dummy.scale.copy(sp.s);
      dummy.rotation.set(0, sp.r, 0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (sp.c) m.setColorAt(i, sp.c);
    });
    m.castShadow = cast;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    trash.push(m);
    scene.add(m);
    return m;
  };

  /** Shade a plant's underside in its own geometry, so it holds up without the AO pass too. */
  const shaded = (g: THREE.BufferGeometry, from: number, to: number, low = 0.6) => {
    const f = g.index ? g.toNonIndexed() : g;
    const p = f.attributes.position;
    const c = new Float32Array(p.count * 3);
    const top = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      top[i] = smoothstep(from, to, p.getY(i));
      c.fill(low + (1 - low) * top[i], i * 3, i * 3 + 3);
    }
    f.setAttribute("color", new THREE.BufferAttribute(c, 3));
    f.setAttribute("aTop", new THREE.BufferAttribute(top, 1));
    f.deleteAttribute("uv");
    f.computeVertexNormals();
    return keep(f);
  };
  /**
   * Paint for plants and rocks. Snow gathers on their tops as it settles, rain darkens them and sparkles on the
   * leaves, and wind bends them: `bend` is how far each point moves in a gale, in metres.
   */
  const growing = (name: string, bend: string) => {
    const m = flat({ vertexColors: true });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, elements);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aTop;\nvarying float vTop;\nvarying vec3 vSpot;\nuniform float uWind, uBeat;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vTop = aTop;
          mat3 own = mat3(instanceMatrix);
          vec3 root = instanceMatrix[3].xyz;
          vSpot = own * position + root;
          {
            // Gusts travel across the land from left to right
            float gust = 0.55 + 0.45 * sin(uBeat * 0.9 - root.x * 0.16);
            float push = (gust + 0.4 * sin(uBeat * (2.2 + 2.4 * uWind) - root.x * 0.7 - root.z * 0.4)) * uWind * uWind * 1.3 + 0.03 * sin(uBeat * 1.3 + root.x);
            vec3 off = vec3(1.0, -0.12, 0.25) * push * (${bend});
            transformed += (off * own) / vec3(dot(own[0], own[0]), dot(own[1], own[1]), dot(own[2], own[2]));
          }`
        );
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying float vTop;\nvarying vec3 vSpot;\nuniform vec3 uRim;\n${elementsGlsl}\n${lampsGlsl}`)
        .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${lampsLit}\nreflectedLight.indirectDiffuse += uRim * smoothstep(0.30, 0.42, pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0)) * (0.35 + 0.65 * max(upward, 0.0)) * 0.16;`)
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
float upward = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
diffuseColor.rgb *= 1.0 - 0.26 * uWet;
float held = vTop * 0.62 + upward * 0.50 + (eNoise(vSpot * 2.6) - 0.5) * 0.55;
if (uSettled > 0.02 && held > 1.28 - 0.72 * uSettled) diffuseColor.rgb = SNOW;
// Drops on the leaves: here and there, never twice in the same place
else if (uRaining > 0.02 && upward > 0.2 && eHash(floor(vSpot * 7.0) + floor(uBeat * 3.5)) > 1.0 - 0.055 * uRaining) diffuseColor.rgb *= 2.4;`
        );
    };
    m.customProgramCacheKey = () => `growing-${name}`;
    softEdges(m, "plant");
    return m;
  };
  const hedgeMat = growing("hedge", "0.10 * aTop");
  const crownMat = growing("crown", "0.42 + 0.12 * position.y");
  const pineMat = growing("pine", "0.085 * position.y * position.y");
  const stoneMat = growing("stone", "0.0");

  // ── Ground ────────────────────────────────────────────────────────────────
  const surface = flat({ vertexColors: true, roughness: 0.95 });
  softEdges(surface, "land");
  const I0 = -57;
  const K0 = -57;
  const ground = keep(
    facets(222 + Math.round(beyond / CELL), 111, (i, k) => [(I0 + i) * CELL, corner(I0 + i, K0 + k), (K0 + k + stagger(I0 + i)) * CELL], () => undefined)
  );
  {
    // Light goes by the lie of the land and not by the facets. A gentler slope than the real one: the ground
    // should turn towards shade in a few wide sweeps
    const p = ground.attributes.position;
    const n = ground.attributes.normal;
    const up = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      up.set(shape(x - 1, z, false) - shape(x + 1, z, false), 2 / SLOPE, shape(x, z - 1, false) - shape(x, z + 1, false)).normalize();
      n.setXYZ(i, up.x, up.y, up.z);
    }
    ground.deleteAttribute("color");
    // The paint is laid out on the plan too, so that it follows the road
    ground.setAttribute("aPlan", p.clone());
    ground.setAttribute("aDry", new THREE.BufferAttribute(Float32Array.from({ length: p.count }, (_, i) => Math.min(9, dry(p.getX(i), p.getZ(i)))), 1));
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...at(new THREE.Vector3().fromBufferAttribute(p, i)));
    ground.computeBoundingSphere();
  }
  const groundMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.95 }));
  softEdges(groundMat, "land");
  paint.apply(groundMat);
  const groundMesh = new THREE.Mesh(ground, groundMat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  {
    const nx = Math.ceil((FINE.x1 - FINE.x0 + 152) / WIDE);
    const nz = Math.ceil(98 / WIDE);
    const at0 = (i: number, k: number): [number, number] => [FINE.x0 - 74 + i * WIDE, FINE.z0 + 1 + k * WIDE];
    const plan: number[] = [];
    const index: number[] = [];
    // Tucked in under the edge of the fine land, so that no gap shows
    const tuck = (x: number, z: number) => (x > FINE.x0 + 0.3 && x < FINE.x1 - 0.3 && z < FINE.z1 - 0.3 ? 0.25 : 0);
    for (let k = 0; k <= nz + 24; k++)
      for (let i = 0; i <= nx; i++) {
        const [x, z] = at0(i, k);
        plan.push(x, shape(x, z, false) + swell(x, z) - tuck(x, z), z);
        if (i === nx || k === nz + 24) continue;
        const inside = x > FINE.x0 + 0.2 && x + WIDE < FINE.x1 - 0.2 && z + WIDE < FINE.z1 - 0.2;
        const a = k * (nx + 1) + i;
        if (!inside) index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
    const g = keep(new THREE.BufferGeometry());
    const n = plan.length / 3;
    const pos = new Float32Array(plan.length);
    const normals = new Float32Array(plan.length);
    const dries = new Float32Array(n);
    const up = new THREE.Vector3();
    const h = (x: number, z: number) => shape(x, z, false) + swell(x, z);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [plan[i * 3], plan[i * 3 + 1], plan[i * 3 + 2]];
      pos.set(at(new THREE.Vector3(x, y, z)), i * 3);
      up.set(h(x - 1, z) - h(x + 1, z), 2 / SLOPE, h(x, z - 1) - h(x, z + 1)).normalize();
      normals.set([up.x, up.y, up.z], i * 3);
      dries[i] = Math.min(9, dry(x, z));
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    g.setAttribute("aPlan", new THREE.Float32BufferAttribute(plan, 3));
    g.setAttribute("aDry", new THREE.BufferAttribute(dries, 1));
    g.setIndex(index);
    const wide = new THREE.Mesh(g, groundMat);
    wide.receiveShadow = true;
    scene.add(wide);
  }

  // Sand has drifted over the first boards at either end, further in some places than in others. It is laid finer than
  // the ground, for the sake of its edge, and painted the same
  const sand = (reach: number, half: number, where: (inward: number, across: number) => [x: number, top: number, z: number], seed: number) => {
    const STEP = 0.14;
    const nu = Math.round(4.6 / STEP);
    const nv = Math.round((half * 2 + 1.2) / STEP);
    const g = keep(
      facets(nu, nv, (i, k) => {
        const inward = -1.8 + i * STEP;
        // On the boards it stays between their edges, where the beams hide what lies underneath
        const wide = (k / nv - 0.5) * (half * 2 + 1.2);
        const across = inward > -0.1 ? Math.max(0.08 - half, Math.min(half - 0.08, wide)) : wide;
        const [x, top, z] = where(inward, across);
        const tongue = (noise2(across * 0.62 + seed, seed) - 0.36) * 2.7 + (noise2(across * 1.9, seed + 5) - 0.5) * 0.65 + (noise2(across * 5.1, seed + 9) - 0.5) * 0.16;
        // It gathers in the corners, against the posts
        const lee = 0.7 * smoothstep(half - 1.1, half, Math.abs(across));
        const deep = (reach + tongue + lee - inward) * 0.1;
        const heap = Math.min(0.055 + 0.03 * noise2(x * 1.3, z * 1.3), deep) - Math.max(0, -inward) * 0.13;
        return [x, top + Math.max(-0.2, heap) - Math.max(0, Math.abs(across) - half) * 0.8, z];
      }, () => undefined)
    );
    const p = g.attributes.position;
    const plan = new Float32Array(p.count * 3);
    const dries = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const u = planX(p.getX(i));
      const v = p.getZ(i) - bend(p.getX(i));
      plan.set([u, p.getY(i), v], i * 3);
      dries[i] = 9;
      g.attributes.normal.setXYZ(i, 0, 1, 0);
    }
    g.setAttribute("aPlan", new THREE.BufferAttribute(plan, 3));
    g.setAttribute("aDry", new THREE.BufferAttribute(dries, 1));
    g.deleteAttribute("color");
    const m = new THREE.Mesh(g, groundMat);
    m.receiveShadow = true;
    scene.add(m);
  };
  const landingMid = (LANDING.near + LANDING.far) / 2;
  sand(0.75, (LANDING.near - LANDING.far) / 2, (inward, across) => [LANDING.from + inward, DECK_Y, landingMid + across], 3.7);
  sand(0.6, pierHalf(PIER.to), (inward, across) => {
    const x = PIER.to - inward;
    const a = slant(x);
    // Turned right round, so that its upper side stays up
    return [x + Math.sin(a) * across, pierTop(Math.min(x, PIER.to)), pierLine(x) - Math.cos(a) * across];
  }, 12.3);

  // ── Hills and mountains across the water. Everything further off is in the cube map (see backdrop.ts) ──
  // A fine mesh with smooth light, painted by height and slope: snow lies on the gentle parts and runs down the gullies, and
  // no edge follows a triangle
  const peaks = (low: number, high: number, height: number, cap: number) => {
    const m = keep(new THREE.MeshStandardMaterial({ roughness: 1 }));
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, elements, { uLow: { value: col(low) }, uHigh: { value: col(high) } });
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nvarying vec3 vFace;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;\nvFace = normal;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vSpot, vFace;\nuniform vec3 uLow, uHigh;\nuniform float uLamps;\nfloat moonlit = 1.0, clouded = 1.0;\n${elementsGlsl}`)
        .replace(
          "#include <color_fragment>",
          `{
  float rough = eNoise(vec3(vSpot.x * 0.55, vSpot.y * 0.22, vSpot.z * 0.55)) - 0.5;
  float up = vSpot.y / ${height.toFixed(1)};
  diffuseColor.rgb = mix(uLow, uHigh, smoothstep(0.0, 0.6, up)) * (up + rough * 0.5 > 0.30 ? 1.06 : 0.94);
  float line = mix(${cap.toFixed(1)}, 0.4, uSettled);
  // The higher it is, the less bare rock shows through
  float snow = vSpot.y - line;
  bool snowy = snow + max(0.0, snow) * 0.9 + (normalize(vFace).y - 0.72) * 7.0 + rough * 3.2 > 0.0;
  // One side of every ridge catches the moon
  float side = smoothstep(-0.12, 0.12, dot(normalize(vFace), vec3(-0.98, 0.0, 0.10)) + rough * 0.35);
  // No moon through the clouds that rain and snow come from
  float dull = smoothstep(0.08, 0.45, uCover) * (1.0 - uSettled);
  side = mix(side, 0.5, 0.85 * max(uSettled * 0.55 * smoothstep(0.1, 0.6, uCover), max(uWet, dull)));
  // Nor any sun: snow and all they are a good step darker than the sky then, or a peak could be a cloud
  clouded = 1.0 - (snowy ? 0.56 : 0.46) * dull * (1.0 - 0.55 * uLamps);
  // All white, a mountain only has its light and its shade to show its shape by
  clouded *= mix(1.0, snowy ? mix(0.58, 0.98, side) : 0.52, uSettled * (1.0 - uLamps));
  moonlit = snowy ? mix(0.56, 1.12, side) * (1.0 - 0.24 * uSettled) : mix(0.38, 0.56, side) * (1.0 - 0.15 * uSettled);
  if (snowy) {
    diffuseColor.rgb = mix(vec3(0.90, 0.93, 0.95), mix(uHigh, vec3(0.55, 0.62, 0.68), 0.55), uLamps * (1.0 - uSettled));
  }
}`
        )
        // At night the rock is darker than the glow behind it, or it would melt into it
        .replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.rgb *= mix(1.0, moonlit, uLamps) * clouded;");
    };
    m.customProgramCacheKey = () => `peaks-${height}-${cap}`;
    softEdges(m, "far");
    return m;
  };
  const range = (
    x0: number, x1: number, z0: number, z1: number, height: number, cap: number, low: number, high: number, seed: number, soft: boolean
  ) => {
    const cell = 0.8;
    const nx = Math.round((x1 - x0) / cell);
    const nz = Math.round((z1 - z0) / cell);
    const heightAt = (x: number, z: number) => {
      const across = Math.sin(Math.min(1, Math.max(0, (z1 - z) / (z1 - z0))) * Math.PI * 0.6);
      const ends = smoothstep(x0, x0 + 16, x) * (1 - smoothstep(x1 - 16, x1, x));
      const crest = (n: number) => 1 - Math.abs(n * 2 - 1);
      const n = soft
        ? fbm(x * 0.045 + seed, z * 0.05 + seed)
        : 0.56 * crest(noise2(x * 0.07 + seed, z * 0.05 + seed)) + 0.24 * noise2(x * 0.26 + seed, z * 0.22) + 0.14 * crest(noise2(x * 0.34 + seed, z * 0.3 + 7)) + 0.06 * crest(noise2(x * 0.9 + seed, z * 0.8));
      return -2 + across * ends * height * (0.22 + 0.78 * Math.pow(n, 1.3));
    };
    const pos: number[] = [];
    const index: number[] = [];
    for (let k = 0; k <= nz; k++)
      for (let i = 0; i <= nx; i++) {
        const x = x0 + (i + (k & 1) * 0.5) * cell;
        const z = z0 + k * cell;
        pos.push(roadX(x), heightAt(x, z), z);
        if (i === nx || k === nz) continue;
        const a = k * (nx + 1) + i;
        index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, peaks(low, high, height, cap)));
    return (x: number, z: number) => (x > x0 + 6 && x < x1 - 6 && z > z0 && z < z1 ? heightAt(x, z) : null);
  };
  const slopes = [
  range(-80, 34, -60, -35, 11, 99, 0x74965a, 0x98b06c, 3.1, true),
  range(14, 64 + beyond, -66, -39, 20, 9, 0x646f62, 0x868b82, 5.5, false),
  range(50 + beyond, 134 + beyond, -62, -36, 14, 5, 0x657078, 0x8a9299, 12.7, false),
  ];

  // ── Water ─────────────────────────────────────────────────────────────────
  const water = keep(createWater(scene, WATER_Y, landHeight, time));

  // ── Tea: rounded hedges in rows along the slope ───────────────────────────
  const bush = roughen(new THREE.IcosahedronGeometry(0.5, 1), 0.14, 4);
  {
    const p = bush.attributes.position;
    // Clipped level on top, the way plucked tea grows
    for (let i = 0; i < p.count; i++) p.setY(i, Math.min(0.27, p.getY(i)));
  }
  const bushGeo = shaded(bush, -0.3, 0.26, 0.5);
  const hedges: Spot[] = [];
  const teaDark = col(0x4c8a45);
  const teaLight = col(0x9cc354);
  for (let row = 0; row < 24; row++) {
    const zRow = -4.3 - row * 1.08;
    for (let x = -30; x < 14.5; x += 0.86) {
      const z = zRow + Math.sin(x * 0.17 + 1.2) * 1.1 + Math.sin(x * 0.05) * 1.6;
      if (z > -3.9) continue;
      if (noise2(x * 0.13 + 50, row * 0.21) > 0.78) continue;
      if (x > 7 && rand() < (x - 7) / 7) continue;
      const jx = x + (rand() - 0.5) * 0.14;
      const s = 0.95 + rand() * 0.2;
      const spot = {
        p: new THREE.Vector3(jx, planHeight(jx, z) + 0.2, z),
        s: new THREE.Vector3(s * 1.16, s * (0.95 + rand() * 0.2), s * 0.86),
        r: Math.floor(rand() * 2) * Math.PI + (rand() - 0.5) * 0.3,
        // Three greens, in drifts
        c: teaDark.clone().lerp(teaLight, [0.3, 0.52, 0.74][Math.min(2, Math.floor(noise2(x * 0.22, row * 0.7) * 2.2 + rand() * 0.8))]),
      };
      // The hedges stand back from the start, which leaves open ground to send agents to
      if (z < yardEnd(x)) hedges.push(spot);
    }
  }
  instanced(bushGeo, hedgeMat, hedges, quality === "high");

  // ── Shade trees ───────────────────────────────────────────────────────────
  const trunkGeo = keep(new Build(blocks).prism(0.07, 0.15, 1, 6, "bark", [0, 0.5, 0]).merge());
  const crownGeo = shaded(roughen(new THREE.IcosahedronGeometry(1, 1), 0.22, 9), -0.9, 0.5, 0.55);
  const trunks: Spot[] = [];
  const crowns: Spot[] = [];
  SHADE_TREES.forEach(([u, v, h]) => {
    const y = planHeight(u, v);
    const [x, z] = onRoad(u, v);
    trunks.push({ p: new THREE.Vector3(x, y - 0.1, z), s: new THREE.Vector3(1.1, h + 0.3, 1.1), r: rand() * 3, placed: true });
    const tint = col(0x5f9142).lerp(col(0xa3bd55), rand());
    (
      [[0, 0.3, 0, 1.25, 0.72], [-0.85, 0.0, 0.3, 0.78, 0.5], [0.9, 0.08, 0.2, 0.8, 0.52], [0.1, 0.72, -0.15, 0.78, 0.5]] as const
    ).forEach(([px, py, pz, r, ry], i) =>
      crowns.push({
        p: new THREE.Vector3(x + px, y + h + py, z + pz),
        s: new THREE.Vector3(r, ry, r * 0.92),
        r: rand() * 6.28,
        c: tint.clone().multiplyScalar(0.92 + i * 0.05),
        placed: true,
      })
    );
  });
  instanced(trunkGeo, blocks.base, trunks);
  instanced(crownGeo, crownMat, crowns);

  // ── Pines ─────────────────────────────────────────────────────────────────
  const tiers = 4;
  const cone = (r: number, h: number, y: number, turn: number) => {
    const g = new THREE.ConeGeometry(r, h, 7).toNonIndexed();
    g.rotateY(turn);
    g.translate(0, y, 0);
    return g;
  };
  const stackCones = (low: number) => {
    const parts = Array.from({ length: tiers }, (_, i) =>
      shaded(cone(0.72 - i * 0.145, 0.86 - i * 0.07, 0.68 + i * 0.47, i * 0.7), 0.3 + i * 0.47, 0.95 + i * 0.47, low)
    );
    const count = parts.reduce((n, g) => n + g.attributes.position.count, 0);
    const out = new THREE.BufferGeometry();
    (["position", "normal", "color", "aTop"] as const).forEach((name) => {
      const size = name === "aTop" ? 1 : 3;
      const a = new Float32Array(count * size);
      let o = 0;
      parts.forEach((g) => {
        a.set(g.attributes[name].array as Float32Array, o);
        o += g.attributes[name].count * size;
      });
      out.setAttribute(name, new THREE.BufferAttribute(a, size));
    });
    return keep(out);
  };
  const pineGeo = stackCones(0.5);
  const pines: Spot[] = [];
  const pineTrunks: Spot[] = [];
  const addPine = (before: number, z: number, s: number) => {
    const x = before + beyond;
    const y = planHeight(x, z);
    if (y < -0.3) return;
    const spot = { p: new THREE.Vector3(x, y - 0.06, z), s: new THREE.Vector3(s, s * (0.95 + rand() * 0.25), s), r: rand() * 6.28 };
    pines.push({ ...spot, c: col(0x3c6650).lerp(col(0x5f8a58), rand()) });
    pineTrunks.push({ p: spot.p.clone(), s: new THREE.Vector3(s, s * 0.6, s), r: spot.r });
  };
  for (let i = 0; i < 250; i++) {
    const x = 51 + rand() * 36;
    const z = -5.5 - rand() * 20;
    if (x < 56 && z < -11) continue;
    if (Math.abs(x - 65.5) < 5 && z > -9.5) continue;
    if (noise2(x * 0.22, z * 0.22) < 0.42) continue;
    // Leave a gap in the trees where the last headline sits
    if (x > 53.5 && x < 63.5 && z > -17) continue;
    addPine(x, z, 0.95 + rand() * 0.9);
  }
  (
    [[54.2, -4.0, 1.2], [71.3, -4.4, 1.65], [72.8, -3.6, 1.25], [73.6, -6.0, 1.95], [63.2, -9.8, 1.7]] as const
  ).forEach(([x, z, s]) => addPine(x, z, s));
  instanced(pineGeo, pineMat, pines);
  instanced(trunkGeo, blocks.base, pineTrunks, false);

  // ── Boulders ──────────────────────────────────────────────────────────────
  const stoneGeo = shaded(roughen(new THREE.IcosahedronGeometry(0.5, 1), 0.34, 6), -0.3, 0.25, 0.6);
  const stones: Spot[] = [];
  const addStone = (x: number, z: number, s: number) =>
    stones.push({
      p: new THREE.Vector3(x, planHeight(x, z) + s * 0.1, z),
      s: new THREE.Vector3(s * 1.35, s * 0.85, s * 1.1),
      r: rand() * 6.28,
      c: col(0x868981).lerp(col(0xb3b3a8), rand()),
    });
  for (let i = 0; i < 150; i++) {
    const x = 9 + rand() * (78 + beyond);
    const nearStop = STOPS.some((_, k) => Math.abs(x - k * PLAN_GAP - 0.8) < 4.9);
    // Kept clear for the headline at the map
    if ([44.6, 62.5, 44.6 + beyond].some((u) => Math.abs(x - u) < 3.6)) continue;
    addStone(x, nearStop ? -4.4 - rand() * 5 : -3 - rand() * 9, 0.3 + Math.pow(rand(), 2) * 1.1);
  }
  // In groups along the water's edge, some of them standing in it, and none where the boards or the view need room
  for (let x = 20; x < 58 + beyond; x += 0.5)
    for (let z = -26; z < 17; z += 0.5) {
      const px = x + (rand() - 0.5) * 0.5;
      const pz = z + (rand() - 0.5) * 0.5;
      const luck = rand();
      const size = rand();
      const d = dry(px, pz);
      if (d < -0.8 || d > 0.55 || noise2(px * 0.36 + 70, pz * 0.36) < 0.57 || luck > 0.5) continue;
      if ([44.6, 44.6 + beyond].some((u) => Math.abs(px - u) < 3.2) && pz < 0) continue;
      if (pz > -4.5 && pz < 5.2 && (Math.abs(px - WEST) < 4 || Math.abs(px - EAST) < 4)) continue;
      // Tall windows look across the arm from its near end
      if (pz > 6 && Math.abs(px - 32) < 5) continue;
      addStone(px, pz, 0.28 + size * size * 0.75);
    }
  // Heaped against the ends of the boards, where they meet the land
  (
    [
      [PIER.to - 0.5, pierLine(PIER.to) + pierHalf(PIER.to) + 0.75, 0.75], [PIER.to + 0.3, pierLine(PIER.to) + pierHalf(PIER.to) + 0.55, 0.42],
      [PIER.to - 0.9, pierLine(PIER.to) - pierHalf(PIER.to) - 0.7, 0.6], [PIER.to - 0.1, pierLine(PIER.to) - pierHalf(PIER.to) - 0.6, 0.8],
      [LANDING.from + 0.2, LANDING.near + 0.7, 0.7], [LANDING.from + 1.0, LANDING.near + 0.55, 0.45], [LANDING.from + 0.3, LANDING.far - 0.6, 0.65],
    ] as const
  ).forEach(([x, z, s]) => addStone(planX(x), z - bend(x), s));
  // A few by hand, round the edge of the clearing at the map
  (
    [[54.1 + beyond, 2.5, 0.66], [54.7 + beyond, 1.8, 0.4], [41.3, 2.9, 0.5], [50.2 + beyond, 5.0, 0.42], [53.6, 3.6, 0.5], [57.4, -2.2, 0.62], [58.1, -1.6, 0.36], [70.4, 3.1, 0.55]] as const
  ).forEach(([x, z, s], i) =>
    stones.push({
      p: new THREE.Vector3(x, planHeight(x, z) + s * 0.1, z),
      s: new THREE.Vector3(s * 1.35, s * 0.85, s * 1.1),
      r: i * 1.9,
      c: col(0x9a9a90),
    })
  );
  instanced(stoneGeo, stoneMat, stones.filter((s) => !underWords(...onRoad(s.p.x, s.p.z)) && (s.s.y < 0.2 || !inTheWay(s.p.x, s.p.z))));

  // ── Tufts: a few broad blades each, swaying ───────────────────────────────
  const tuft = new THREE.BufferGeometry();
  {
    const P: number[] = [];
    const N: number[] = [];
    const C: number[] = [];
    const r = seeded(12);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.28 + r();
      const w = 0.062 + r() * 0.03;
      const h = 0.2 + r() * 0.22;
      const lean = 0.08 + r() * 0.12;
      const ox = Math.cos(a) * 0.06;
      const oz = Math.sin(a) * 0.06;
      P.push(ox - Math.sin(a) * w, 0, oz + Math.cos(a) * w, ox + Math.sin(a) * w, 0, oz - Math.cos(a) * w, ox + Math.cos(a) * lean, h, oz + Math.sin(a) * lean);
      for (let k = 0; k < 3; k++) N.push(0, 1, 0);
      C.push(0.84, 0.84, 0.84, 0.84, 0.84, 0.84, 1.18, 1.18, 1.18);
    }
    tuft.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    tuft.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    tuft.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  }
  keep(tuft);
  const tuftMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }));
  tuftMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.uniforms.uLamps = elements.uLamps;
    s.uniforms.uBeam = elements.uBeam;
    s.uniforms.uSettled = elements.uSettled;
    // Light both faces like the ground beneath them
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${lampsGlsl}`)
      .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);")
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${lampsLitGrass}`);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime, uSettled;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          vec2 o = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          // Snow buries most of it. Of the rest only the tips look out
          float luck = fract(sin(dot(o, vec2(12.98, 78.23))) * 43758.5);
          transformed.y -= uSettled * (luck < 0.72 ? 2.0 : 0.10 + 0.10 * luck);
          transformed.x += (sin(uTime * 1.6 + o.x * 0.8 + o.y * 0.6) + 0.5 * sin(uTime * 2.9 + o.x * 2.3)) * 0.18 * position.y;
        }`
      );
  };
  softEdges(tuftMat, "blade");
  const tufts: Spot[] = [];
  for (let i = 0; i < (quality === "high" ? 3700 : 1480); i++) {
    const x = -10 + rand() * (85 + beyond);
    const z = -4.0 + rand() * 9;
    if (rand() > smoothstep(0.3, 0.7, noise2(x * 0.7, z * 0.7)) + 0.06) continue;
    if (Math.abs(z - trackZ(x)) < trackHalf(x) + 0.25 + rand() * 0.4) continue;
    if (Math.abs(x - 65.4 - beyond) < 2.6 && z > -1.8 && z < 1.6) continue;
    if ([-0.5, 0, 0.5].some((o) => boardsAt(...onRoad(x + o, z)) !== null)) continue;
    if (Math.abs(x - 48.9 - beyond) < 3.3 && z > -2.6 && z < 2.6) continue;
    // The machines at Specc, and the clinic with the ground in front of it
    if (Math.abs(x - STOP.specc * PLAN_GAP - 2.4) < 3.3 && z > -3.0 && z < 1.4) continue;
    if (Math.abs(x - STOP.clinic * PLAN_GAP - 2.2) < 3.1 && z > -3.6 && z < 1.75) continue;
    const h = planHeight(x, z);
    if (h < -0.16) continue;
    const s = (0.7 + rand() * 0.6) * (z > 2.2 ? 0.62 : 1);
    const dry = onHeath(x, z);
    const c = (dry ? HEATH[1] : GRASS[0]).clone().lerp(col(dry ? 0xf0c080 : 0xb9cc66), dry ? 0.35 + rand() * 0.6 : rand() * 0.7);
    const turn = rand() * 6.28;
    // At the map, grass keeps off the worn earth and gathers along its edge
    if (x > 40.5) {
      const edge = wornEdge(x, z);
      if (edge < 0.35 || hash2(i, 31) > 1.15 - edge * 0.5) continue;
    }
    tufts.push({ p: new THREE.Vector3(x, h - 0.01, z), s: new THREE.Vector3(s, s, s), r: turn, c });
  }
  // Grass coming up through the sand where the boards end
  const sprout = (x: number, z: number) => {
    if (underLamp(x, z)) return;
    const s = 0.55 + rand() * 0.6;
    const u = planX(x);
    tufts.push({ p: new THREE.Vector3(u, DECK_Y - 0.02, z - bend(x)), s: new THREE.Vector3(s, s, s), r: rand() * 6.28, c: GRASS[0].clone().lerp(col(0xb9cc66), rand() * 0.7) });
  };
  for (let i = 0; i < 17; i++) {
    const side = rand() < 0.5 ? 0.02 + rand() * 0.24 : 0.74 + rand() * 0.24;
    if (i < 10) sprout(LANDING.from - 0.55 + rand() * 0.85, lerp(LANDING.far, LANDING.near, side));
    else {
      const across = (side * 2 - 1) * pierHalf(PIER.to);
      sprout(PIER.to + 0.5 - rand() * 0.8 - Math.sin(slant(PIER.to)) * across, pierLine(PIER.to) + across);
    }
  }
  instanced(tuft, tuftMat, tufts.filter((t) => !underWords(...onRoad(t.p.x, t.p.z))), false);

  const country = buildCountry({
    scene, blocks, high: quality === "high", height: countryHeight, dry, inTheWay, shaded, keep,
    slopes: (x, z) => slopes.reduce<number | null>((most, of) => {
      const y = of(x, z);
      return y === null ? most : Math.max(most ?? -9, y);
    }, null),
    plants: { crown: crownMat, pine: pineMat, hedge: hedgeMat, stone: stoneMat, tuft: tuftMat, tuftShape: tuft },
  });

  // ── Red cabins across the water ───────────────────────────────────────────
  (
    [[24.4, -20.4, 1.05, 0.35], [27.6, -19.4, 1.15, 0.12], [30.9, -20.6, 1.0, -0.12]] as const
  ).forEach(([x, z, s, ry]) => {
    const b = new Build(blocks);
    buildCabin(b, false);
    const g = b.build(false);
    g.add(cabinSnow(blocks));
    g.position.set(...at(new THREE.Vector3(x, -0.32, z)));
    g.scale.setScalar(s);
    g.rotation.y = ry;
    scene.add(g);
  });
  const islet = new Build(blocks)
    .rock([6.2, 0.7, 2.7], "stone", [0, -0.75, -20.7], 2, 0.2, 3)
    .rock([1.4, 0.8, 1.1], "stone", [-5.2, -0.4, -20.2], 1, 0.3, 5)
    .build(false);
  islet.position.set(...at(new THREE.Vector3(27.6, 0, 0)));
  scene.add(islet);

  return {
    update(elapsed: number, light: Light, open: number) {
      time.value = onSteps(elapsed, 7);
      water.update(light, open);
      country.update(elapsed, light, elements.uWind.value);
    },
    dispose() {
      country.dispose();
      trash.forEach((d) => d.dispose());
    },
  };
}

/** Faceted cloud with a level underside. About 2.4 wide. */
export function cloudParts(b: Build, flip: number = 1) {
  (
    [[0, 0.16, 0, 0.62], [-0.55, 0.05, 0.08, 0.44], [0.58, 0.08, -0.04, 0.48], [-0.18, 0.42, -0.1, 0.42], [0.28, 0.36, 0.12, 0.4], [-0.98, -0.02, 0, 0.27], [1.02, -0.01, 0.04, 0.3], [0.05, 0.02, 0.34, 0.36]] as const
  ).forEach(([x, y, z, r], i) => {
    const g = roughen(new THREE.IcosahedronGeometry(1, 1), 0.12, i + 2);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setY(k, Math.max(p.getY(k), (-0.2 - y) / (r * 0.85)));
    b.geo(g, "cloud", [x * flip, y, z], [0, 0, 0], [r, r * 0.85, r]);
  });
}

/** Winter on the roof of that house. */
export function cabinSnow(set: BlockSet): THREE.Group {
  const g = new THREE.Group();
  const pitch = Math.atan2(0.95, 1.15);
  const len = Math.hypot(0.95, 1.15) + 0.3;
  ([-1, 1] as const).forEach((s) => {
    const m = drift(set, len, 2.32, 0.2, s + 3);
    const a = -s * pitch;
    m.position.set(s * 0.675 - Math.sin(a) * 0.045, 1.7 + 0.475 - 0.01 + Math.cos(a) * 0.045, 0);
    m.rotation.z = a;
    g.add(m);
  });
  return g;
}

/** Boarded house with a pitched roof. `close` adds the parts seen up close at the last stop. */
export function buildCabin(b: Build, close: boolean) {
  const w = 2.3;
  const d = 1.9;
  const y0 = 0.4;
  const wall = 1.3;
  const rise = 0.95;
  const top = y0 + wall;
  b.box([w, wall, d], "redBoards", [0, y0 + wall / 2, 0]);
  const gable = new THREE.Shape([new THREE.Vector2(-w / 2 + 0.02, 0), new THREE.Vector2(w / 2 - 0.02, 0), new THREE.Vector2(0, rise)]);
  b.geo(new THREE.ExtrudeGeometry(gable, { depth: d - 0.04, bevelEnabled: false }), "redBoards", [0, top - 0.02, -d / 2 + 0.02]);
  // Board-and-batten front
  for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += 0.21) {
    const h = wall + rise * (1 - Math.abs(x) / (w / 2)) - 0.06;
    b.box([0.035, h, 0.03], "redBoards", [x, y0 + h / 2, d / 2 + 0.005]);
  }
  const pitch = Math.atan2(rise, w / 2);
  const len = Math.hypot(rise, w / 2) + 0.3;
  ([-1, 1] as const).forEach((s) => {
    const cx = s * (w / 4 + 0.1);
    const cy = top + rise / 2 - 0.06;
    b.box([len, 0.09, d + 0.4], "roof", [cx, cy + 0.05, 0], [0, 0, -s * pitch]);
    b.box([0.12, wall, 0.12], "cream", [s * (w / 2 - 0.02), y0 + wall / 2, d / 2 - 0.02]);
  });
  const win = (x: number, y: number, s: number) => {
    b.box([s + 0.14, s + 0.14, 0.07], "cream", [x, y, d / 2 + 0.02], [0, 0, 0], true);
    b.box([s, s, 0.06], "window", [x, y, d / 2 + 0.045]);
    b.box([0.04, s, 0.06], "cream", [x, y, d / 2 + 0.055]);
    b.box([s, 0.04, 0.06], "cream", [x, y, d / 2 + 0.055]);
  };
  win(-0.55, y0 + 0.76, 0.5);
  win(0, top + 0.32, 0.3);
  b.box([0.62, 1.06, 0.07], "cream", [0.56, y0 + 0.54, d / 2 + 0.015], [0, 0, 0], true);
  b.box([0.46, 0.94, 0.07], "teal", [0.56, y0 + 0.5, d / 2 + 0.04]);
  b.box([0.06, 0.06, 0.05], "gold", [0.72, y0 + 0.48, d / 2 + 0.1]);
  if (close) {
    b.box([0.36, 0.95, 0.36], "stone", [0.58, 2.62, -0.4]);
    b.box([0.46, 0.1, 0.46], "roof", [0.58, 3.14, -0.4]);
    b.box([1.1, 0.1, 0.6], "wood", [0.56, 0.34, d / 2 + 0.32]);
    b.box([0.9, 0.1, 0.36], "wood", [0.56, 0.17, d / 2 + 0.68]);
    b.prism(0.06, 0.08, 0.18, 6, "bulb", [1.0, y0 + 1.0, d / 2 + 0.12]);
    b.prism(0.02, 0.12, 0.08, 6, "iron", [1.0, y0 + 1.13, d / 2 + 0.12]);
  }
  ([-1, 0, 1] as const).forEach((sx) =>
    ([-1, 1] as const).forEach((sz) => b.prism(0.06, 0.07, 0.9, 6, "bark", [sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12)]))
  );
}
