import { STOP, stopX, stopZ } from "@/lib/world/journey";
import { LANDING, PIER, pierHalf, pierLine, pierTop, DECK_Y } from "@/lib/world/pier";
import { slant } from "@/lib/world/road";

/**
 * Light from the small lamps along the way: on the bridge and at the corners of the map. Real lights would each make
 * every material in the world dearer, so what stands near them works it out for itself from this short list.
 */
const LAST = PIER.to - 0.2;
const end = (s: number) => {
  const out = s * (pierHalf(LAST) + 0.09);
  const a = slant(LAST);
  return [LAST - Math.sin(a) * out, pierTop(LAST) + 1.27, pierLine(LAST) + Math.cos(a) * out, 2.35];
};
const corner = (x: number, z: number) => [stopX(STOP.robots) + 0.95 + x, 0.8, stopZ(STOP.robots) - 0.15 + z, 1.7];

/** On a post of the railing at the back, a fifth of the way over (see harbour.ts). */
const midway = () => {
  const x = PIER.widens + (LAST - PIER.widens) / 5;
  const out = -pierHalf(x) - 0.09;
  return [x - Math.sin(slant(x)) * out, pierTop(x) + 1.41, pierLine(x) + Math.cos(slant(x)) * out, 2.5];
};

/** x, y, z, and how far each one reaches, in metres. */
const LAMPS = [
  [LANDING.from + 0.12, DECK_Y + 1.27, LANDING.near + 0.09, 2.35],
  [LANDING.from + 0.12, DECK_Y + 1.27, LANDING.far - 0.09, 2.35],
  end(1),
  end(-1),
  midway(),
  // At the wheelhouse of the barge
  [stopX(STOP.agents) + 0.43, 1.32, stopZ(STOP.agents) - 2.01, 2.7],
  // The lamp over the name of either machine at Specc
  [stopX(STOP.specc) + 0.72, 1.42, stopZ(STOP.specc) - 0.12, 2.45],
  [stopX(STOP.specc) + 4.26, 1.42, stopZ(STOP.specc) - 0.33, 2.45],
  // The lanterns on either side of the clinic's door, and the doctor on the screen
  [stopX(STOP.clinic) + 1.12, 1.35, stopZ(STOP.clinic) - 0.98, 1.95],
  [stopX(STOP.clinic) + 2.48, 1.35, stopZ(STOP.clinic) - 0.98, 1.95],
  // The map is 5.3 by 3.68
  corner(-2.77, -1.96),
  corner(2.77, -1.96),
  corner(-2.77, 1.96),
  corner(2.77, 1.96),
];

/** Is this right under a lamp? Sand there is trodden bare. */
export const underLamp = (x: number, z: number) => LAMPS.some((l) => Math.hypot(l[0] - x, l[2] - z) < 0.9);

/** Declares `lampLight(p, n)`: what reaches a surface at p in the world that faces n. `lampSoft` says how it falls off. */
export const lampsGlsl = /* glsl */ `
uniform float uLamps;
uniform vec4 uBeam;
// On things people made the light falls off in two flat rings. Open ground is painted in dots, and gets it evenly
float lampSoft = 0.0;
float lampAt(vec3 p, vec3 n, vec4 lamp) {
  vec3 to = lamp.xyz - p;
  float far = length(to) / lamp.w;
  if (far > 1.0) return 0.0;
  float facing = smoothstep(-0.05, 0.2, dot(n, to / max(length(to), 0.01)));
  if (lampSoft > 0.5) return facing * (1.0 - smoothstep(0.42, 1.0, far));
  return facing * (0.36 * (1.0 - smoothstep(0.9, 1.0, far)) + 0.64 * (1.0 - smoothstep(0.62, 0.68, far)));
}
// Where the headlight lands: from the feet of the spider outwards, wider and weaker the further it goes. A real beam would
// break up over every change of tone
float beamAt(vec3 p, vec3 n) {
  if (uBeam.w < 0.01 || n.y < 0.7 || p.y > 0.75) return 0.0;
  vec2 to = p.xz - uBeam.xy;
  vec2 way = vec2(sin(uBeam.z), cos(uBeam.z));
  float ahead = dot(to, way);
  if (ahead < 1.0 || ahead > 6.2) return 0.0;
  float aside = abs(dot(to, vec2(way.y, -way.x))) / (0.10 + 0.30 * ahead);
  float far = length(vec2(aside, max(0.0, ahead - 3.0) / 2.7)) + 0.5 * (1.0 - smoothstep(1.0, 1.9, ahead));
  if (lampSoft > 0.5) return uBeam.w * (1.0 - smoothstep(0.25, 1.0, far));
  return uBeam.w * (0.36 * (1.0 - smoothstep(0.92, 1.0, far)) + 0.64 * (1.0 - smoothstep(0.64, 0.72, far)));
}
vec3 lampLight(vec3 p, vec3 n) {
  float beam = beamAt(p, n);
  if (uLamps < 0.01 || p.x < ${(LANDING.from - 3).toFixed(1)} || p.x > ${(stopX(STOP.robots) + 6).toFixed(1)}) return vec3(1.0, 0.66, 0.34) * beam;
  float sum = 0.0;
${LAMPS.map((l) => `  sum = max(sum, lampAt(p, n, vec4(${l.map((v) => v.toFixed(3)).join(", ")})));`).join("\n")}
  return vec3(1.0, 0.66, 0.34) * max(sum * uLamps, beam);
}
`;

/** Adds that light to a material, a little less yellow, or cream would go pink. Goes after three.js has added up its own. */
export const lampsLit = /* glsl */ `
reflectedLight.directDiffuse += material.diffuseColor * vec3(0.96, 1.27, 2.05) * lampLight(cameraPosition + geometryPosition * mat3(viewMatrix), normalize(geometryNormal * mat3(viewMatrix)));
`;
/** The same for grass, which takes the light from above whichever way a blade happens to face. */
export const lampsLitGrass = /* glsl */ `
reflectedLight.directDiffuse += (material.diffuseColor + 0.10) * lampLight(cameraPosition + geometryPosition * mat3(viewMatrix), vec3(0.0, 1.0, 0.0));
`;
/** The same for open ground, where the pools of light keep one tone over path and grass alike. */
export const lampsLitGround = /* glsl */ `
{
  lampSoft = 1.0;
  vec3 lamp = lampLight(cameraPosition + geometryPosition * mat3(viewMatrix), vec3(0.0, 1.0, 0.0));
  float heart = smoothstep(0.2, 0.6, lamp.r);
  // Around it, wet earth gives less back
  vec3 pool = (vec3(0.16) + 0.66 * lamp) * mix(1.0 - 0.45 * uWet, 1.10 + 0.06 * uWet, heart);
  // Light only ever adds: where the moon already makes the path brighter than this, the path stays as it is. The
  // heart of the pool is always warm
  float was = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.33));
  float lit = clamp(lamp.r * 4.0, 0.0, 1.0) * max(step(0.6, heart), step(was, dot(pool, vec3(0.33)) + 0.018));
  reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, pool, lit);
  reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, vec3(0.055), lit);
}
`;
