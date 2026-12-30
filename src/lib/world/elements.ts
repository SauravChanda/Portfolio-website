import * as THREE from "three";
/**
 * What the weather has done to the world by now, as opposed to what is falling (see weather.ts). Ground,
 * plants, water and buildings all read the same values, so they change together.
 */
export const elements = {
  /** How much snow lies, 0 to 1. */
  uSettled: { value: 0 },
  /** How wet everything is, 0 to 1. It dries more slowly than it gets wet. */
  uWet: { value: 0 },
  /** How much of the sky is under cloud. */
  uCover: { value: 0 },
  /** What is falling right now, and the wind. */
  uRaining: { value: 0 },
  uWind: { value: 0.2 },
  /** Seconds, in steps. */
  uBeat: { value: 0 },
  /** How far the lamps are on, 0 to 1. */
  uLit: { value: 0 },
  /** How bright the small lamps along the way are (see lamps.ts). */
  uLamps: { value: 0 },
  /** The headlight on the ground: where the spider stands, x and z, which way it faces, and how bright. */
  uBeam: { value: new THREE.Vector4() },
  /** Which way on the picture the sun or the moon stands: right, up. */
  uGleam: { value: new THREE.Vector3(0.6, 0.8, 0) },
  /** Light from the sky that catches on edges turned away from the eye. */
  uRim: { value: new THREE.Color() },
};

/** What marks.ts draws is on a layer of its own, which goes over the finished picture. */
export const MARKS = 2;
export const marking = {
  /** The picture's depth, how much night it is, how much of the ground is white by day, and the picture's height. */
  uniforms: { tSurface: { value: null as THREE.Texture | null }, uNight: { value: 0 }, uPale: { value: 0 }, uTall: { value: 1 } },
  all: new Set<THREE.Mesh>(),
};

/** Declares the values above, for shaders that use them. */
export const elementsGlsl = /* glsl */ `
uniform float uSettled, uCover, uWet, uRaining, uWind, uBeat;
float eHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1137, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z * 7.31); }
float eNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(eHash(i), eHash(i + vec3(1, 0, 0)), f.x), mix(eHash(i + vec3(0, 1, 0)), eHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(eHash(i + vec3(0, 0, 1)), eHash(i + vec3(1, 0, 1)), f.x), mix(eHash(i + vec3(0, 1, 1)), eHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// The colour that marks something as snow for the painting pass: pale and a little blue
const vec3 SNOW = vec3(0.80, 0.86, 0.90);
`;
