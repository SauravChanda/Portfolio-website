import * as THREE from "three";
import { lerp, smoothstep } from "@/lib/world/kit";

/** The five stops are 16 units apart along x. Everything else is placed relative to them. */
export const STOP_GAP = 16;
export const stopX = (i: number) => i * STOP_GAP;

type V3 = [number, number, number];

export interface Shot {
  cam: V3;
  look: V3;
  /** Vertical field of view: small flattens like a long lens, large exaggerates depth. */
  fov: number;
}
export interface Stop extends Shot {
  mobile: Shot;
  walker: [number, number];
  walkerMobile: [number, number];
  heading: number;
}

/** Positions are relative to the stop. Every stop is framed differently on purpose. */
export const STOPS: Stop[] = [
  {
    // Ground level, looking up at the spider
    cam: [-2.0, 0.5, 4.5],
    look: [-0.72, 1.72, 0],
    fov: 50,
    mobile: { cam: [-1.6, 0.7, 8.6], look: [0, 2.75, 0], fov: 42 },
    walker: [0.95, 0.1],
    walkerMobile: [0.1, 0.6],
    heading: -0.75,
  },
  {
    // High three-quarter view across the bench
    cam: [7.6, 3.1, 7.9],
    look: [-0.75, 2.3, -0.5],
    fov: 34,
    mobile: { cam: [7.2, 3.4, 13.9], look: [0.35, 4.0, -0.4], fov: 41 },
    walker: [-3.3, 0.6],
    walkerMobile: [-0.4, 3.4],
    heading: 1.2,
  },
  {
    // On the quay, looking up as the containers leave
    cam: [-3.2, 0.75, 6.2],
    look: [0.35, 3.1, -1.0],
    fov: 52,
    mobile: { cam: [-1.8, 0.9, 11.4], look: [0.15, 4.1, -0.8], fov: 54 },
    walker: [-3.4, -0.1],
    walkerMobile: [-3.0, 1.7],
    heading: 0.9,
  },
  {
    // Bird's eye over the map, with the map clear of the headline
    cam: [-3.7, 10.8, 8.8],
    look: [-2.15, 0.2, -0.25],
    fov: 36,
    mobile: { cam: [-1.0, 15.6, 11.5], look: [0.6, 0.4, -0.55], fov: 38 },
    walker: [-3.0, 1.75],
    walkerMobile: [0.3, 2.9],
    heading: 1.1,
  },
  {
    // Low and square on: the whole spider on the left, reading the whole screen on the right
    cam: [-1.0, 1.85, 10.6],
    look: [-0.8, 2.2, 0],
    fov: 38,
    mobile: { cam: [0, 3.2, 13], look: [0.05, 2.15, 0], fov: 43 },
    walker: [-3.05, 0.9],
    walkerMobile: [-1.0, 3.1],
    heading: 1.2,
  },
];

/** The shot taken halfway along each walk, relative to the spider itself. */
export const TRACKING: Shot[] = [
  // Low and ahead, spider striding toward the lens
  { cam: [4.6, 0.55, 4.3], look: [0.2, 1.25, 0], fov: 46 },
  // Crane shot from high above
  { cam: [-4.2, 7.4, 7.6], look: [1.2, 0.4, -1.2], fov: 38 },
  // Chasing from behind
  { cam: [-6.0, 2.3, 4.4], look: [2.6, 1.0, -1.4], fov: 48 },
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
    // Northern lights
    top: c(0x040b22), horizon: c(0x1a4a6c), ground: c(0x1a2f4c),
    sun: c(0x9cc4ff), sunPower: 1.05, sunDir: new THREE.Vector3(-4.5, 7, 5),
    hemi: 0.5, env: 0.16, fog: 0.015, mist: 1.25, stars: 1, aurora: 1, lamps: 2.6, glow: 0,
  },
];

/** `flurries` is the light snowfall that belongs to the last stop on a clear night, whatever the weather. */
export type Light = (typeof DAY)[number] & { flurries: number };

export function makeLight(): Light {
  const a = DAY[0];
  return {
    ...a,
    flurries: 0,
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

/** Each stop holds still for part of the scroll, so there is time to read before moving on. */
export function holdAtStops(f: number, stops = STOPS.length) {
  const i = Math.min(stops - 2, Math.floor(f));
  return i + smoothstep(0.2, 0.8, f - i);
}
