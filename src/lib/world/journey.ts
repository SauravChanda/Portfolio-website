import * as THREE from "three";
import { lerp, smoothstep } from "@/lib/world/kit";
import { PLACES } from "@/lib/world/road";

/** Where a stop is in the world (see road.ts). Everything else is placed relative to it. */
export const stopX = (i: number) => PLACES[i][0];
export const stopZ = (i: number) => PLACES[i][1];

type V3 = [number, number, number];

/** The stops by name. */
export const STOP = { start: 0, jboxai: 1, agents: 2, specc: 3, clinic: 4, robots: 5, mcp: 6 } as const;

export interface Shot {
  cam: V3;
  look: V3;
  /** Vertical field of view: small flattens like a long lens, large exaggerates depth. */
  fov: number;
}
export interface Stop extends Shot {
  mobile: Shot;
  /** For a phone on its side: the subject on its own, in a frame of about 4 by 3. */
  flat: Shot;
  walker: [number, number];
  walkerMobile: [number, number];
  heading: number;
}

/** Positions are relative to the stop. Every stop is framed differently on purpose. */
export const STOPS: Stop[] = [
  {
    // The opening shot, from above the yard: open ground in front, and the road ahead behind the spider
    cam: [-7.4, 3.3, 3.5],
    look: [0.2, 1.85, -0.98],
    fov: 43,
    mobile: { cam: [-7.4, 3.6, 6.4], look: [-0.1, 2.9, -0.4], fov: 46 },
    flat: { cam: [-7.4, 3.0, 3.9], look: [0.95, 1.5, 0.1], fov: 27 },
    walker: [0.95, 0.1],
    walkerMobile: [0.1, 0.2],
    heading: -1.0,
  },
  {
    // High three-quarter view across the bench
    cam: [7.6, 3.1, 7.9],
    look: [-0.75, 2.3, -0.5],
    fov: 34,
    mobile: { cam: [7.2, 3.4, 13.9], look: [0.35, 4.0, -0.4], fov: 41 },
    flat: { cam: [7.6, 3.1, 7.9], look: [0.15, 1.75, 0], fov: 35 },
    walker: [-2.15, 0.55],
    walkerMobile: [-0.4, 3.4],
    heading: 1.2,
  },
  {
    // From out on the water, looking at the dock as the containers leave
    cam: [-3.3, 1.3, 8.8],
    look: [0.2, 2.85, -1.0],
    fov: 51,
    mobile: { cam: [-2.15, 0.95, 11.2], look: [-0.4, 4.1, -0.8], fov: 60 },
    flat: { cam: [-3.3, 1.3, 8.8], look: [0.35, 2.55, -0.6], fov: 50 },
    walker: [-3.4, -0.1],
    walkerMobile: [-3.0, 1.7],
    heading: 0.9,
  },
  {
    // Over the railway, from in front
    cam: [5.4, 3.35, 9.5],
    look: [-0.08, 2.05, -0.7],
    fov: 36,
    mobile: { cam: [9.7, 5.2, 11.2], look: [0.78, 3.4, -0.5], fov: 50 },
    flat: { cam: [5.4, 3.35, 9.5], look: [0.85, 1.75, -0.3], fov: 39 },
    walker: [-2.8, 0.5],
    walkerMobile: [-2.4, 0.9],
    heading: 1.25,
  },
  {
    // Low, with plenty of sky for whoever is dropping in
    cam: [-3.6, 1.7, 10.4],
    look: [0.35, 2.75, -0.6],
    fov: 42,
    mobile: { cam: [-1.6, 1.9, 12.6], look: [0.15, 3.9, -0.6], fov: 50 },
    flat: { cam: [-3.6, 1.7, 10.4], look: [-0.05, 2.1, -0.3], fov: 38 },
    walker: [-3.3, 0.3],
    walkerMobile: [-2.5, 1.0],
    heading: 1.15,
  },
  {
    // Bird's eye over the map, with the map clear of the headline
    cam: [-3.7, 10.8, 8.8],
    look: [-2.15, 0.2, -0.25],
    fov: 36,
    mobile: { cam: [-1.0, 15.6, 11.5], look: [0.6, 0.4, -1.5], fov: 39 },
    flat: { cam: [-3.7, 10.8, 8.8], look: [-0.55, 0.2, -0.2], fov: 33 },
    walker: [-3.25, 1.2],
    walkerMobile: [0.3, 2.9],
    heading: 1.45,
  },
  {
    // Low and square on: the whole spider on the left, reading the whole screen on the right
    cam: [-1.0, 1.85, 10.6],
    look: [-0.8, 2.2, 0],
    fov: 38,
    mobile: { cam: [0, 3.2, 13], look: [0.05, 2.15, 0], fov: 43 },
    flat: { cam: [-1.0, 1.85, 10.6], look: [-0.45, 1.75, 0], fov: 35 },
    walker: [-3.05, 0.1],
    walkerMobile: [-1.0, 3.1],
    heading: 1.45,
  },
];

/** The shot taken halfway along each walk, relative to the spider and to the way the road runs there. */
export const TRACKING: Shot[] = [
  // Low and alongside, spider striding down the road
  { cam: [-0.4, 0.8, 6.4], look: [0.7, 1.35, 0], fov: 44 },
  // Crane shot from high above
  { cam: [-4.2, 7.4, 7.6], look: [1.2, 0.4, -1.2], fov: 38 },
  // Chasing from behind
  { cam: [-6.0, 2.3, 4.4], look: [2.6, 1.0, -1.4], fov: 48 },
  // From ahead, looking back along the shore
  { cam: [4.6, 1.5, 5.4], look: [-0.3, 1.5, -0.3], fov: 44 },
  // Level with it, a good way off, the lake behind
  { cam: [-1.0, 2.2, 8.4], look: [1.2, 1.6, -0.6], fov: 40 },
  // Down among the legs
  { cam: [2.6, 0.45, 4.7], look: [0.1, 1.25, 0], fov: 54 },
];

const c = (hex: number) => new THREE.Color(hex);

/** Light through one day, one row per step of the clock (see clock.ts). `fog` is distance haze, `mist` the low drifting banks. */
export const DAY = [
  {
    // Morning mist over the tea
    top: c(0x62bfe0), horizon: c(0xfff0dc), ground: c(0x6f8f55),
    sun: c(0xffe3b8), sunPower: 3.1, sunDir: new THREE.Vector3(5.5, 5.2, 4.5),
    hemi: 0.95, env: 0.5, fog: 0.021, mist: 1.25, stars: 0, aurora: 0, lamps: 0.25, glow: 0.3,
  },
  {
    // Clear midday
    top: c(0x2b94d8), horizon: c(0xc9ecf0), ground: c(0x7d9a58),
    sun: c(0xfff4dd), sunPower: 3.3, sunDir: new THREE.Vector3(4, 9.5, 5),
    hemi: 1.05, env: 0.55, fog: 0.011, mist: 0.8, stars: 0, aurora: 0, lamps: 0.15, glow: 0.2,
  },
  {
    // Late afternoon on the fjord
    top: c(0x4ba6d2), horizon: c(0xffe3cb), ground: c(0x6d8480),
    sun: c(0xffd09a), sunPower: 3.3, sunDir: new THREE.Vector3(-6.5, 4.6, 5.5),
    hemi: 0.9, env: 0.5, fog: 0.012, mist: 0.45, stars: 0, aurora: 0, lamps: 0.4, glow: 0.35,
  },
  {
    // Dusk on the plateau
    top: c(0x2b2f78), horizon: c(0xe39a86), ground: c(0x4a4780),
    sun: c(0xffb48c), sunPower: 1.7, sunDir: new THREE.Vector3(-7, 6.6, 3.4),
    hemi: 0.95, env: 0.34, fog: 0.015, mist: 0.26, stars: 0.35, aurora: 0, lamps: 1.5, glow: 0.8,
  },
  {
    // Northern lights, and a moon: far off it gets lighter, as it does by day
    top: c(0x061230), horizon: c(0x3f86a0), ground: c(0x1f3a58),
    sun: c(0x9cc4ff), sunPower: 1.45, sunDir: new THREE.Vector3(-4.5, 7, 5),
    hemi: 0.62, env: 0.16, fog: 0.012, mist: 0.55, stars: 1, aurora: 1, lamps: 2.6, glow: 0,
  },
];

export type Light = (typeof DAY)[number];

export function makeLight(): Light {
  const a = DAY[0];
  return {
    ...a,
    top: a.top.clone(),
    horizon: a.horizon.clone(),
    ground: a.ground.clone(),
    sun: a.sun.clone(),
    sunDir: a.sunDir.clone(),
  };
}

export function sampleLight(f: number, out: Light) {
  const i = Math.floor(f) % DAY.length;
  const t = smoothstep(0.1, 0.9, f - Math.floor(f));
  const a = DAY[i];
  const b = DAY[(i + 1) % DAY.length];
  out.top.lerpColors(a.top, b.top, t);
  out.horizon.lerpColors(a.horizon, b.horizon, t);
  out.ground.lerpColors(a.ground, b.ground, t);
  out.sun.lerpColors(a.sun, b.sun, t);
  out.sunDir.lerpVectors(a.sunDir, b.sunDir, t);
  (["sunPower", "hemi", "env", "fog", "mist", "stars", "aurora", "lamps", "glow"] as const).forEach((k) => {
    out[k] = lerp(a[k], b[k], t);
  });
}

/**
 * How far along the walk is for how far the page has been scrolled. It slows down at each stop, but never holds still for
 * long: the very first turn of the wheel should already move something.
 */
export function holdAtStops(f: number, stops = STOPS.length) {
  const i = Math.min(stops - 2, Math.floor(f));
  const t = Math.max(0, Math.min(1, (f - i - 0.02) / 0.96));
  return i + lerp(t, t * t * (3 - 2 * t), 0.55);
}
