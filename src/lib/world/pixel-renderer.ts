import { dissolve, DOTS } from "@/lib/world/dots";
import { MARKS, marking } from "@/lib/world/elements";
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { buildLookup, createTones, PALETTE, PALETTE_SIZE, PALETTE_WOOD, TONES } from "@/lib/world/palette";
import { bendGlsl } from "@/lib/world/road";
import type { Rect } from "@/lib/phone";
import type { Skies } from "@/lib/world/weather";

/**
 * 3D pixel art. The scene is drawn into a small image, about 550 by 345, and the browser enlarges
 * it with hard edges, so one drawn pixel becomes one visible block. At that size it also gets:
 *
 *  - a one-pixel dark outline round every object
 *  - a one-pixel light line along the edges of built things (spider, benches, containers, cabins)
 *  - contact shade (ambient occlusion) in three flat tones, to go with the cel light (see cel.ts)
 *  - the fixed palette, dithered in the sky and distance
 *  - flat, hand-drawn looking reflections in the lake and in puddles
 */

/** Roughly how many art pixels fill the window. Lower means chunkier. */
const ART_PIXELS = 190_000;
/** The longest wait for the shaders, in ms. After that the first picture has to wait for them itself. */
const PATIENCE = 8000;
/** How dark outlines are, 0 to 1. */
const OUTLINE = 0.92;
/** How much edges catch the light, 0 to 1. */
const EDGE_LIGHT = 0.3;
/** How much built surfaces are pushed apart from their own neighbours, so paint and lettering stay readable in shade. */
const CLARITY = 0.55;
/** Reach of the dither pattern. 0 turns it off. */
const DITHER = 0.034;
/** Reach of the dither on things nearby, kept low so cel tones stay flat. Sky and distance get the full amount. */
const DITHER_NEAR = 0.0;

/** Objects on this layer get edge lines as well as outlines. */
export const BUILT = 1;

const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

/** Reads the resolved picture: which way each art pixel faces, and how far away it is. */
const shared = /* glsl */ `
varying vec2 vUv;
uniform highp sampler2D tSurface;
uniform vec2 uTexel;
vec4 surface(ivec2 at) { return texelFetch(tSurface, clamp(at, ivec2(0), textureSize(tSurface, 0) - 1), 0); }
float zAt(ivec2 at) { vec4 s = surface(at); return -(s.z + s.w); }
`;

/**
 * Boils each 2x2 group of drawn pixels down to one art pixel. The nearest of the four decides what
 * the pixel is, so thin things keep their shape as they move. Its colour is averaged only with
 * neighbours on the same surface, which steadies fine detail without softening edges.
 */
const resolveFragment = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outSurface;
uniform highp sampler2D tColor, tDepth, tNormal, tNormalDepth;
uniform float uNear, uFar;
float toZ(float d) { return (uNear * uFar) / (uFar - (uFar - uNear) * d); }
bool sane(vec3 c) { return c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0 && c.r + c.g + c.b < 1000.0; }
void main() {
  ivec2 base = ivec2(gl_FragCoord.xy) * 2;
  float dist[4];
  int pick = 0;
  for (int i = 0; i < 4; i++) {
    dist[i] = toZ(texelFetch(tDepth, base + ivec2(i & 1, i >> 1), 0).r);
    if (dist[i] < dist[pick]) pick = i;
  }
  float d = dist[pick];
  vec4 own = texelFetch(tColor, base + ivec2(pick & 1, pick >> 1), 0);
  bool ground = own.a > 0.42 && own.a < 0.6, pool = own.a > 0.03 && own.a < 0.08;
  vec3 sum = vec3(0.0);
  float n = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 c = texelFetch(tColor, base + ivec2(i & 1, i >> 1), 0).rgb;
    // Ground tones never blend into each other: grass and path would mix to a stray yellow
    if (ground && distance(c, own.rgb) > 0.12 * (own.r + own.g + own.b)) continue;
    float other = texelFetch(tColor, base + ivec2(i & 1, i >> 1), 0).a;
    if ((other > 0.03 && other < 0.08) != pool) continue;
    // Skipping bad values here stops one broken pixel from ever showing as a dark block
    if (dist[i] - d < 0.06 + d * 0.03 && sane(c)) {
      sum += min(c, vec3(8.0));
      n += 1.0;
    }
  }
  ivec2 at = base + ivec2(pick & 1, pick >> 1);
  outColor = vec4(n > 0.0 ? sum / n : vec3(0.2), texelFetch(tColor, at, 0).a);
  vec4 f = texelFetch(tNormal, at, 0);
  // What is drawn as land is land, however close under it something built may lie
  float kind = texelFetch(tColor, at, 0).a;
  bool built = f.a > 0.5 && (kind > 0.9 || (kind > 0.57 && kind < 0.6)) && abs(toZ(texelFetch(tNormalDepth, at, 0).r) - d) < 0.03 + d * 0.004;
  vec3 nv = normalize(f.xyz * 2.0 - 1.0);
  // Distance is split into whole and part so it survives a half-precision texture
  outSurface = vec4(built ? nv.xy : vec2(4.0), floor(d), fract(d));
}`;

const shadeFragment = /* glsl */ `
${shared}
uniform vec2 uHalfFov;
uniform sampler2D tColor;
// Everything is read by pixel number, never by a rounded position. Reading by position once put whole
// rows on the border between two pixels, and some graphics cards turned those rows dark.
vec3 viewPos(ivec2 at) {
  ivec2 size = textureSize(tSurface, 0);
  at = clamp(at, ivec2(0), size - 1);
  float z = zAt(at);
  vec2 uv = (vec2(at) + 0.5) / vec2(size);
  return vec3((uv * 2.0 - 1.0) * uHalfFov * -z, z);
}
float kindAt(ivec2 at) { return texelFetch(tColor, clamp(at, ivec2(0), textureSize(tColor, 0) - 1), 0).a; }
// How open a point is, from 0 in a tight corner to 1 in the open, judged by what lies within radius metres
float closed(ivec2 here, vec3 p, vec3 n, float dist, float bias, float spin, float start, int count, float radius, float strength) {
  vec2 full = vec2(textureSize(tSurface, 0));
  float sum = 0.0;
  for (int i = 0; i < count; i++) {
    float t = (float(i) + start) / float(count);
    float a = float(i) * 2.3999632 + spin;
    vec2 off = vec2(cos(a), sin(a)) * (t * t * 0.9 + 0.1) * radius / dist / uHalfFov * 0.5;
    ivec2 at = here + ivec2(round(off * full));
    // Blades of grass are too thin to cast any
    float kind = kindAt(at);
    if (kind > 0.25 && kind < 0.42) continue;
    vec3 v = viewPos(at) - p;
    float vv = dot(v, v);
    float f = max(radius * radius - vv, 0.0) / (radius * radius);
    sum += f * f * max((dot(v, n) - bias) / sqrt(vv + 0.0004), 0.0);
  }
  return clamp(1.0 - strength * sum / float(count), 0.0, 1.0);
}
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy);
  vec3 p = viewPos(here);
  float dist = -p.z;
  if (dist > 60.0) { gl_FragColor = vec4(1.0); return; }
  vec3 r = viewPos(here + ivec2(1, 0)) - p;
  vec3 l = p - viewPos(here - ivec2(1, 0));
  vec3 u = viewPos(here + ivec2(0, 1)) - p;
  vec3 d = p - viewPos(here - ivec2(0, 1));
  vec3 c = cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d);
  float len = length(c);
  if (!(len > 0.0)) { gl_FragColor = vec4(1.0); return; }
  vec3 n = c / len;
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  float spin = (cell.x + cell.y * 4.0) * 2.7488936;
  float start = fract((cell.x * 4.0 + cell.y) * 0.618034);
  float bias = 0.02 + dist * 0.004;
  float ao = closed(here, p, n, dist, bias, spin, start, 16, 1.25, 8.5);
  // The ground looks further around, so that whatever stands on it gets a pool of shade. On things it would
  // only leave smudges
  if (kindAt(here) < 0.9) ao *= closed(here, p, n, dist, bias, spin + 1.0, start, 28, 2.3, 5.0);
  gl_FragColor = vec4(vec3(mix(ao, 1.0, smoothstep(20.0, 55.0, dist))), 1.0);
}`;

/** What the last two passes share. */
const finalHead = /* glsl */ `
${shared}
uniform sampler2D tColor, tShade;
float kindAt(ivec2 at) { return texelFetch(tColor, clamp(at, ivec2(0), textureSize(tColor, 0) - 1), 0).a; }
uniform highp sampler3D tPalette, tWoodPalette;
uniform float uFog, uNight, uMist, uTime;
uniform vec3 uLand[${TONES}], uBuilt[${TONES}], uPlant[${TONES}], uSnow[${TONES}], uAir[${TONES}];
uniform vec3 uMistColor, uEye;
uniform vec2 uHalfFov;
uniform mat3 uTurn;
uniform vec2 uSides;
uniform vec3 uSunward;
uniform float uGloss;
uniform float uHaar, uReach, uCalm, uDrift;
uniform float uRain, uSnowfall, uSlant, uFlash, uClock;
uniform vec2 uShift[3];
uniform vec3 uDrop, uFlake;

float mistHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
${bendGlsl}
float mistNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mistHash(i), mistHash(i + vec2(1, 0)), f.x), mix(mistHash(i + vec2(0, 1)), mistHash(i + vec2(1, 1)), f.x), f.y);
}
// Fog lying in a low layer: walks the part of the view that passes through it and adds up what is
// there. It gathers behind the stops, so whatever you are meant to look at stays clear.
float mistAlong(float dist) {
  const float LOW = -0.6, HIGH = 6.0;
  vec3 ray = uTurn * vec3((vUv * 2.0 - 1.0) * uHalfFov, -1.0);
  float a = (LOW - uEye.y) / ray.y, b = (HIGH - uEye.y) / ray.y;
  float from = max(min(a, b), 3.0), to = min(max(a, b), min(dist, 80.0));
  if (to <= from) return 0.0;
  float sum = 0.0;
  const int STEPS = 14;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = uEye + ray * mix(from, to, (float(i) + 0.5) / float(STEPS));
    vec2 q = p.xz * vec2(0.085, 0.15) + vec2(uTime * 0.045 + uDrift * 0.3 * uHaar, 0.0);
    float bank = mistNoise(q) * 0.65 + mistNoise(q * 2.3 - uTime * 0.03) * 0.35;
    // Follow the rise of the tea hills, so fog fills the folds instead of hiding under them
    float back = p.z - bend(p.x);
    float lift = (1.0 - smoothstep(18.0, 31.0, p.x)) * smoothstep(-5.0, -20.0, back) * 2.4;
    float top = lift + 0.4 + bank * 2.8 + uHaar * 0.9;
    float behind = mix(0.05, 1.0, smoothstep(-2.2, -8.0, back));
    sum += smoothstep(0.40, 0.60, bank + uHaar * 0.22) * (1.0 - smoothstep(top * 0.55, top, p.y)) * behind;
  }
  return 1.0 - exp(-sum / float(STEPS) * (to - from) * 0.16 * uMist);
}

// Foggy weather, on top of that: it swallows the distance, and comes closer the thicker it is. Drawn in a few flat steps, so
// hills and trees stand behind one another as paler and paler cut-outs. The sky goes from the horizon up
float veilAt(float dist) {
  vec3 ray = uTurn * vec3((vUv * 2.0 - 1.0) * uHalfFov, -1.0);
  float drift = uDrift * 0.5;
  if (dist > 100.0) {
    float el = normalize(ray).y;
    float ragged = (mistNoise(vec2(atan(ray.x, -ray.z) * 5.0 + drift, 3.0)) - 0.5) * 0.10;
    return uHaar * (1.0 - smoothstep(0.02, 0.14 + 0.5 * uHaar, el + ragged));
  }
  vec3 p = uEye + ray * dist;
  float ragged = 0.80 + 0.40 * mistNoise(p.xz * vec2(0.07, 0.11) + vec2(drift, 0.0));
  // Thinner higher up, so treetops and peaks rise out of light fog
  float height = mix(0.10, 0.0, uHaar) * max(p.y - 2.0, 0.0);
  return clamp(uHaar * 2.2, 0.0, 1.0) * smoothstep(mix(26.0, 9.0, uHaar), mix(80.0, 34.0, uHaar), dist * ragged / uReach) * exp(-height);
}

float shadeAt(ivec2 at, float z) {
  float sum = 0.0, w = 0.0;
  for (int y = -2; y < 2; y++)
    for (int x = -2; x < 2; x++) {
      ivec2 o = clamp(at + ivec2(x, y), ivec2(0), textureSize(tShade, 0) - 1);
      float k = 1.0 / (0.004 - z * 0.004 + abs(zAt(o) - z));
      sum += texelFetch(tShade, o, 0).r * k;
      w += k;
    }
  float s = sum / w;
  // Corners get three flat tones of shade, to match the cel light. After dark there is less light to lose
  float tone = 0.40 + 0.20 * smoothstep(0.27, 0.36, s) + 0.20 * smoothstep(0.49, 0.58, s) + 0.20 * smoothstep(0.68, 0.78, s);
  return mix(tone, 1.0, 0.3 * uNight);
}

// Facing of a built surface, or zero for land, plants and sky
vec3 facing(ivec2 at) {
  vec2 n = surface(at).xy;
  return n.x > 2.0 ? vec3(0.0) : vec3(n, sqrt(max(0.0, 1.0 - dot(n, n))));
}

// Khronos neutral tone curve: keeps colours true until they are very bright
vec3 neutral(vec3 c) {
  float x = min(c.r, min(c.g, c.b));
  float o = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= o;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) return c;
  float d = 0.24;
  float np = 1.0 - d * d / (peak + d - 0.76);
  c *= np / peak;
  float g = 1.0 - 1.0 / (0.15 * (peak - np) + 1.0);
  return mix(c, vec3(np), g);
}

float bayer4(vec2 p) {
  ivec2 i = ivec2(mod(p, 4.0));
  int x = i.x ^ i.y;
  int v = ((x & 1) << 3) | ((i.y & 1) << 2) | (x & 2) | ((i.y & 2) >> 1);
  return (float(v) + 0.5) / 16.0 - 0.5;
}
`;

/** Paints the scene in its final colours. */
const paintFragment = /* glsl */ `
${finalHead}
float clearAt(float dist) { return exp(-pow(dist * uFog, 2.0) * 1.6); }
// Fog in front of something that already has its colour, in the tone that the fog itself has beside it
vec3 misted(vec3 paint, float mist, float grain) {
  vec3 m = clamp(neutral(uMistColor), 0.0, 1.0);
  m = mix(m * 12.92, 1.055 * pow(max(m, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, m));
  float t = clamp(floor(dot(m, vec3(0.30, 0.55, 0.15)) * ${((TONES - 1) * 2).toFixed(1)} + 0.5) * 0.5, 0.0, ${(TONES - 1).toFixed(1)});
  int k = int(t);
  return mix(paint, mix(uAir[k], uAir[min(k + 1, ${TONES - 1})], fract(t)), clamp(floor(mist * 9.0 + 0.5 + grain * 0.5) / 9.0, 0.0, 1.0));
}
// Whether the surface there faces another way
float other(vec3 n, ivec2 at) { return step(dot(n, facing(at)), 0.998); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  const ivec2 dx = ivec2(1, 0), dy = ivec2(0, 1);
  float z = zAt(at);
  float dist = -z;
  vec4 drawn = texelFetch(tColor, at, 0);
  vec3 c = drawn.rgb;
  float rim = 0.0, gleam = 0.0;
  float zr = zAt(at + dx), zl = zAt(at - dx), zu = zAt(at + dy), zd = zAt(at - dy);
  if (dist < 200.0) {
    // Little of it on grass, and on what shines by itself: screens, lamps and the pilot
    bool spared = (drawn.a > 0.25 && drawn.a < 0.42) || (drawn.a > 0.915 && drawn.a < 0.965);
    c *= mix(vec3(0.12, 0.13, 0.20), vec3(1.0), mix(1.0, shadeAt(at, z), spared ? 0.3 : 1.0));

    // Outline: this pixel is the near side of a jump in depth. Comparing both sides ignores slopes.
    float gx = max(z - zr, z - zl), gy = max(z - zu, z - zd);
    float bx = (z - zr) + (z - zl), by = (z - zu) + (z - zd);
    float limit = 0.10 + dist * 0.022;
    // Land only gets a line at a real ridge, plants a lighter one, and water none (see softEdges)
    bool land = drawn.a < 0.6;
    bool plant = drawn.a > 0.6 && drawn.a < 0.9;
    limit *= land ? 7.0 : plant ? 1.15 : 1.0;
    // The pilot is a drawn figure, so close by there is a line round each part of him as well
    if (drawn.a > 0.915 && drawn.a < 0.965) limit *= mix(0.26, 1.0, smoothstep(3.5, 7.0, dist));
    // The line fades in over a range rather than snapping on, so it doesn't blink as things move
    float jump = max(min(gx, bx), min(gy, by));
    float line = step(0.25, drawn.a) * smoothstep(limit * 0.8, limit * 1.5, jump);
    if (plant) line *= 0.9 * (1.0 - smoothstep(16.0, 34.0, dist));

    // Built things also get a line where they meet the ground, and light along their edges
    vec3 n = facing(at);
    float lit = 0.0;
    // A railing broken up into dots (see dots.ts) would be all outline
    bool loose = drawn.a > 0.983 && drawn.a < 0.99;
    if (loose) line = 0.0;
    if (dot(n, n) > 0.5 && !loose) {
      vec3 nr = facing(at + dx), nl = facing(at - dx), nu = facing(at + dy), nd = facing(at - dy);
      if (dot(nd, nd) < 0.5 || dot(nr, nr) < 0.5 || dot(nl, nl) < 0.5) line = max(line, 0.85);
      // Draw on one side of a crease only, so the line stays one pixel wide
      vec3 key = vec3(0.35, 1.0, 0.55);
      vec3 around[4];
      around[0] = nr; around[1] = nl; around[2] = nu; around[3] = nd;
      for (int i = 0; i < 4; i++) {
        vec3 m = around[i];
        if (dot(m, m) > 0.5 && dot(n - m, key) > 0.0) lit = max(lit, 1.0 - smoothstep(0.76, 0.88, dot(n, m)));
      }
    }
    // Compare with neighbours on the same face, before the palette can merge the two
    if (dot(n, n) > 0.5) {
      const vec3 grey = vec3(0.3, 0.6, 0.1);
      float own = dot(drawn.rgb, grey) + 0.004, sum = own, count = 1.0;
      for (int i = 0; i < 8; i++) {
        ivec2 o = at + ivec2(i < 3 ? i - 1 : i < 5 ? (i == 3 ? -1 : 1) : i - 6, i < 3 ? -1 : i < 5 ? 0 : 1);
        if (dot(facing(o), n) > 0.985 && abs(zAt(o) - z) < 0.12 + dist * 0.02) {
          sum += dot(texelFetch(tColor, o, 0).rgb, grey) + 0.004;
          count += 1.0;
        }
      }
      c *= clamp(pow(own * count / sum, ${CLARITY.toFixed(2)}), 0.68, 1.5);
    }
    float clear = clearAt(dist);
    c = mix(c, c * (1.0 + ${EDGE_LIGHT.toFixed(2)} * 2.2) + 0.02 * (1.0 - uNight), lit * (1.0 - line) * clear * step(dist, 26.0) * (spared ? 0.0 : 1.0));
    // Fresnel, the way a cartoon has it: one flat band of sky along the edge, with a hard border and nothing in between. It is
    // laid on last, or the palette would make green of olive under a blue sky.
    // A round shape turns away at its edge, but a box never does, so there the last pixels before its outline stand in for it:
    // above, and on the side the sun or the moon is not on. One pixel is enough
    if ((dot(n, n) > 0.5 || plant) && !spared && !loose && dist < 34.0) {
      float far = limit * 2.2 + 0.25;
      // A wall seen almost edge-on falls away just as steeply without ending, so its slope does not count
      float top = step(far, z - zAt(at + dy * 2) - 2.0 * max(zd - z, 0.0));
      float right = step(far, z - zAt(at + dx * 2) - 2.0 * max(zl - z, 0.0)), left = step(far, z - zAt(at - dx * 2) - 2.0 * max(zr - z, 0.0));
      rim = max(top, max(right * step(0.5, uSides.x), left * step(0.5, uSides.y))) * step(line, 0.3) * step(dist, 26.0);
    }
    if (dot(n, n) > 0.5 && !spared && dist < 60.0) {
      vec3 eye = normalize(vec3((vUv * 2.0 - 1.0) * uHalfFov, -1.0));
      float away = 1.0 + dot(n, eye);
      float up = dot(n, vec3(uTurn[0].y, uTurn[1].y, uTurn[2].y));
      // Only what is round, or a narrow facet of something round. A whole wall or deck would change colour at once
      float round = max(max(other(n, at + dx), other(n, at - dx)), max(other(n, at + dy), other(n, at - dy)));
      round = max(round * step(0.86, min(min(dot(n, facing(at + dx)), dot(n, facing(at - dx))), 1.0)), other(n, at + dx * 5) * other(n, at - dx * 5));
      // For the band it has to bend for certain, on both sides. The panels on the long side of a boat only look like it
      float curved = max(other(n, at + dx) * other(n, at - dx), other(n, at + dy) * other(n, at - dy)) * step(0.9, min(dot(n, facing(at + dx)), dot(n, facing(at - dx)))) * step(0.9, min(dot(n, facing(at + dy)), dot(n, facing(at - dy))));
      rim = max(rim, step(0.70, away) * step(away, 0.90) * step(-0.2, up) * step(up, 0.93) * step(line, 0.3) * step(dist, 40.0) * curved);
      // And the light itself: a hard spot where it is thrown straight back, larger on what is wet
      vec3 sunward = uSunward * uTurn;
      float back = dot(n, normalize(sunward - eye));
      gleam = step(mix(0.988, 0.972, uGloss), back) * step(line, 0.3) * step(dist, 30.0) * step(0.02, uGloss) * round;
    }
    // Weathered boards hardly shine, and a whole deck seen from low down would take on the sky at once
    if (drawn.a > 0.97 && drawn.a < 0.99) rim *= dot(n, n) > 0.5 && dot(n, vec3(uTurn[0].y, uTurn[1].y, uTurn[2].y)) > 0.8 ? 0.0 : 0.4;
    vec3 ink = c * 0.16 + vec3(0.006, 0.007, 0.010);
    c = mix(c, ink, line * clear * ${OUTLINE.toFixed(2)});
  }

  bool thing = drawn.a > 0.9 && dist < 100.0;
  float mist = mistAlong(dist) * 0.86;
  if (uHaar > 0.01) {
    mist = 1.0 - (1.0 - mist) * (1.0 - veilAt(dist));
    // What you are meant to look at stays readable. What stands behind it, or further along the road, goes under with the
    // ground it stands on, and so do the sky and the boards of the bridge, which are ground themselves
    vec3 spot = uEye + uTurn * vec3((vUv * 2.0 - 1.0) * uHalfFov, -1.0) * dist;
    float deep = spot.z - bend(spot.x);
    if (thing && (drawn.a < 0.97 || drawn.a > 0.99)) mist = min(mist, max(1.0 - smoothstep(-8.5, -5.0, deep), smoothstep(16.0, 26.0, dist / uReach)));
  }
  // Laid on in flat sheets, like the rest of the paint, with a little dither where they meet. Things people made are painted
  // in their own colours first and get it afterwards: half fogged, they would only find the nearest wrong colour
  if (!thing) c = mix(c, uMistColor, clamp(floor(mist * 6.0 + 0.5 + bayer4(floor(gl_FragCoord.xy)) * mix(0.34, 0.1, clamp(uNight * 2.4, 0.0, 1.0))) / 6.0, 0.0, mix(0.84, 1.0, min(uHaar * 2.0, 1.0))));

  c = clamp(neutral(max(c, 0.0)), 0.0, 1.0);
  vec3 s = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float grain = bayer4(floor(gl_FragCoord.xy));

  // Background: only how light it is counts. It takes one of seven tones, from the land, plant or snow set close by
  // and from the sky set with distance, over water and in fog.
  vec3 face = facing(at);
  if (drawn.a > 0.03 && drawn.a < 0.08) {
    // A puddle says how light it is itself. The sky in it is darker by night, but the light on it stays
    float t = drawn.r > 0.92 ? mix(${(TONES - 1).toFixed(1)}, 4.4, uNight) : floor(drawn.r * mix(1.0, 1.04, uNight) * ${((TONES - 1) * 2).toFixed(1)} + 0.5) * 0.5;
    int k = int(t);
    vec3 water = mix(uAir[k], uAir[min(k + 1, ${TONES - 1})], fract(t));
    // Clear water leans to blue. Grey, it would be metal
    if (drawn.r < 0.92) water *= mix(vec3(0.80, 0.99, 1.10), vec3(0.72, 0.98, 1.12), uNight);
    // The ground below, in the tone it has beside the puddle
    float g = clamp(floor(drawn.g * ${((TONES - 1) * 2).toFixed(1)} + 0.5) * 0.5, 0.0, ${(TONES - 1).toFixed(1)});
    int j = int(g);
    vec3 under = mix(uLand[j], uLand[min(j + 1, ${TONES - 1})], fract(g));
    gl_FragColor = vec4(misted(mix(under, water, drawn.b), mist, grain), 1.0);
    return;
  }
  if (drawn.a > 0.1 && drawn.a < 0.14) {
    // Water with a light in it has its own few flat tones
    vec3 own = clamp(drawn.rgb, 0.0, 1.0);
    own = mix(own * 12.92, 1.055 * pow(max(own, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, own));
    gl_FragColor = vec4(misted(own, mist, grain), 1.0);
    return;
  }
  // Snow is snow wherever it lies. On things it would otherwise get their colours, and be cream by day and lilac at night
  bool white = (drawn.a > 0.53 && drawn.a < 0.59) || (drawn.a > 0.63 && drawn.a < 0.69);
  float back = white || dot(face, face) < 0.5 ? 1.0 : step(0.5, smoothstep(62.0, 78.0, dist) + grain * 0.1);
  if (back > 0.5) {
    float tone = dot(s, vec3(0.30, 0.55, 0.15)) * ${(TONES - 1).toFixed(1)} + uFlash * 0.9;
    float water = 1.0 - step(0.2, drawn.a);
    // Dither blends pale daytime tones, but between dark ones it only looks like dirt
    float dusk = clamp(uNight * 2.4, 0.0, 1.0);
    float airy = max(max(water, smoothstep(26.0, 58.0, dist)), mist * 1.3) + grain * mix(0.16, 0.06, dusk);
    vec3 paint;
    if (airy > 0.5) {
      // Sky and water get the steps between the tones as well, so they can blend with little dither
      float soft = mix(0.8, 0.3, max(dusk, uCalm)) * smoothstep(24.0, 70.0, dist);
      float t = clamp(floor(tone * 2.0 + 0.5 + grain * soft) * 0.5, 0.0, ${(TONES - 1).toFixed(1)});
      int k = int(t);
      paint = mix(uAir[k], uAir[min(k + 1, ${TONES - 1})], fract(t));
    } else {
      // Open ground also gets the steps between the tones, for quieter patches
      bool snow = (drawn.a > 0.53 && drawn.a < 0.59) || (drawn.a > 0.63 && drawn.a < 0.69);
      bool fine = snow || (drawn.a > 0.43 && drawn.a < 0.48);
      float t = clamp(fine ? floor(tone * 2.0 + 0.5) * 0.5 : floor(tone + 0.5), 0.0, ${(TONES - 1).toFixed(1)});
      // At night the lightest tones are lamplight. A pale stone in the moonlight does not get that far
      if (uNight > 0.5 && c.r < c.b * 1.15) t = min(t, 4.0);
      // Halfway between moonlight and lamplight there is only grey. The one goes over into the other in dots instead
      if (uNight > 0.5 && tone > 3.9 && tone < 5.0 && c.r > c.b * 1.05) t = 4.0 + step(0.5 - grain * 0.9, tone - 4.0);
      int k = int(t);
      // Huts and the cabin are land too, but snow does not turn their walls white
      paint = drawn.a > 0.9 ? uBuilt[k] : snow ? mix(uSnow[k], uSnow[min(k + 1, ${TONES - 1})], fract(t)) : drawn.a > 0.6 && drawn.a < 0.9 ? uPlant[k] : mix(uLand[k], uLand[min(k + 1, ${TONES - 1})], fract(t));
    }
    paint = mix(paint, max(paint, uAir[uNight > 0.5 ? 4 : 6]), rim * mix(0.3, 0.42, uNight));
    gl_FragColor = vec4(thing ? misted(paint, mist, grain) : paint, 1.0);
    return;
  }
  s *= 1.0 + uFlash * 0.45;
  s = clamp(s + grain * mix(${DITHER_NEAR.toFixed(3)}, ${DITHER.toFixed(3)}, smoothstep(26.0, 70.0, dist)) * mix(1.0, 0.2, uNight * smoothstep(20.0, 30.0, dist)), 0.0, 1.0);
  vec3 at3 = (s * ${(PALETTE_SIZE - 1).toFixed(1)} + 0.5) / ${PALETTE_SIZE.toFixed(1)};
  bool wood = drawn.a > 0.97 && drawn.a < 0.99;
  vec3 own = wood ? texture(tWoodPalette, at3).rgb : texture(tPalette, at3).rgb;
  own = mix(own, max(own, uAir[uNight > 0.5 ? 5 : 6]), rim * mix(0.42, 0.56, uNight));
  own = mix(own, max(own, uAir[6]), gleam * mix(0.9, 0.7, uNight));
  gl_FragColor = vec4(misted(own, mist, grain), 1.0);
}`;

/** Adds what needs the finished picture: reflections, and rain or snow in front of everything. */
/** What shines, and how much: everything that is brighter than light alone could make it. In its own colour as painted. */
const shiningFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tColor, tPainted;
uniform float uNight, uLit;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) * 2;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    ivec2 o = min(at + ivec2(i & 1, i >> 1), textureSize(tColor, 0) - 1);
    vec4 c = texelFetch(tColor, o, 0);
    float m = max(c.r, max(c.g, c.b));
    bool shines = c.a > 0.915 && c.a < 0.965;
    float k = shines ? smoothstep(mix(1.7, 0.55, uLit), mix(3.0, 1.2, uLit), m) : smoothstep(mix(2.4, 0.74, uNight), mix(4.0, 1.25, uNight), m) * 0.8;
    sum += pow(texelFetch(tPainted, o, 0).rgb, vec3(2.2)) * k * (m < 1000.0 ? 1.0 : 0.0);
  }
  gl_FragColor = vec4(sum * 0.25, 1.0);
}`;
/** Halves a picture, or spreads it along one axis. */
const spreadFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tFrom;
uniform vec2 uStep;
void main() {
  vec3 c = texture2D(tFrom, vUv).rgb * 0.227;
  c += (texture2D(tFrom, vUv + uStep * 1.3846).rgb + texture2D(tFrom, vUv - uStep * 1.3846).rgb) * 0.316;
  c += (texture2D(tFrom, vUv + uStep * 3.2308).rgb + texture2D(tFrom, vUv - uStep * 3.2308).rgb) * 0.0703;
  gl_FragColor = vec4(c, 1.0);
}`;

const finishFragment = /* glsl */ `
${finalHead}
uniform sampler2D tPainted, tGlow0, tGlow1, tGlow2;
// How much there is in the air for light to catch on: next to nothing on a clear night, some in rain and snow, a lot in fog
uniform float uScatter;
// Light that spills over the edges of what shines. Clear air keeps it close to the lamp, and fog carries it far. It is laid on in steps the size of the picture's own squares, with
// dots between them, so that it looks drawn and not blurred
vec3 glowing(vec3 c) {
  vec3 g = texture2D(tGlow0, vUv).rgb * mix(0.34, 0.6, uScatter) + texture2D(tGlow1, vUv).rgb * uScatter * 0.95 + texture2D(tGlow2, vUv).rgb * uScatter * uScatter * 2.6;
  g = pow(g, vec3(1.0 / 2.2)) * mix(0.42, 0.62, uNight) * mix(0.72, 1.28, uScatter);
  float m = max(g.r, max(g.g, g.b));
  // It ends somewhere, or single dots of it would be strewn over the whole picture
  float shown = max(0.0, m - 0.085) * 1.12;
  if (shown <= 0.0) return c;
  float step1 = floor(shown * 8.0 + 0.5 + bayer4(floor(gl_FragCoord.xy)) * 0.94) / 8.0;
  g *= step1 / m;
  return 1.0 - (1.0 - c) * (1.0 - clamp(g, 0.0, 0.9));
}

vec3 painted(ivec2 at) { return texelFetch(tPainted, clamp(at, ivec2(0), textureSize(tPainted, 0) - 1), 0).rgb; }

// Reflections in pixels: the picture itself, upside down, in its own colours with the water's laid over them. Every pixel of
// it is one that is drawn above, so a hut in the lake is as easy to make out as the hut. Only what stands out on its own is
// in there: huts, boats, the bot and what is near. Woods and hills together would be one dark patch.
// What there is to see is found by following the reflected ray across the picture
// Olive, rust, orange, gold, steel, cream and leaf green
const vec3 CUTOUT[7] = vec3[7](vec3(0.50, 0.49, 0.25), vec3(0.62, 0.27, 0.17), vec3(0.89, 0.34, 0.14), vec3(0.88, 0.64, 0.22), vec3(0.50, 0.53, 0.60), vec3(0.90, 0.85, 0.74), vec3(0.24, 0.42, 0.36));
bool lampAt(float kind, float bright) { return kind > 0.915 && kind < 0.965 && bright > 0.6 || kind < 0.42 || (uNight > 0.4 && bright > 0.82); }
vec3 reflected(vec3 own, vec2 px, float dist, bool pool) {
  vec2 full = vec2(textureSize(tSurface, 0));
  vec3 up = vec3(uTurn[0].y, uTurn[1].y, uTurn[2].y);
  vec3 look = vec3(((px + 0.5) / full * 2.0 - 1.0) * uHalfFov, -1.0);
  float down = dot(look, up);
  // Looking down on it, water shows what is in it and not what stands around it
  if (down > -0.001 || down < -(pool ? 0.80 : 0.34) * length(look)) return own;
  vec3 p = look * dist;
  vec3 ray = reflect(normalize(p), up);

  float reach = ray.z > 0.0 ? min(60.0, (-p.z - 0.3) / ray.z) : 60.0;
  vec3 end = p + ray * reach;
  vec2 from = px + 0.5;
  vec2 span = (end.xy / (-end.z * uHalfFov) * 0.5 + 0.5) * full - from;
  float cut = 1.0;
  if (span.y > 0.0) cut = min(cut, (full.y - 1.0 - from.y) / span.y);
  if (span.x > 0.0) cut = min(cut, (full.x - 1.0 - from.x) / span.x);
  if (span.x < 0.0) cut = min(cut, -from.x / span.x);
  float w0 = -1.0 / p.z, w1 = -1.0 / end.z;
  float stride = 1.75 / max(length(span), 1.0);
  float rough = clamp(uRain * 0.8 + abs(uSlant) * 0.6, 0.0, 1.0);
  for (int i = 1; i <= 92; i++) {
    float t = float(i) * stride;
    if (t > cut) return own;
    vec2 at = from + span * t;
    // It sways a pixel to the side in slow, wide waves, and holds still where the thing meets the water
    float along = at.y - from.y;
    at.x += floor(sin(from.y * 0.33 + uTime * 1.1) * min(along * 0.07, 1.0 + rough * 0.6) + 0.5);
    ivec2 o = ivec2(at);
    float deep = 1.0 / mix(w0, w1, t), there = -zAt(o);
    // Blades of grass and loose dots are too fine to draw
    float kind = kindAt(o);
    if (kind < 0.42 && !(kind > 0.10 && kind < 0.14) || (kind > 0.983 && kind < 0.99) || deep < there + 0.02 || deep - there > 0.35 + there * 0.09) continue;
    if (kind > 0.42 && kind < 0.6 || (kind > 0.6 && kind < 0.9 && there > 30.0)) return own;
    // It goes out in three steps with dots between them, a third of the way up the picture at the latest
    float far = along / full.y - (pool ? 0.30 : 0.0);
    float under = -down / length(look);
    float gone = floor(max(smoothstep(0.12, 0.34, far), pool ? smoothstep(0.55, 0.80, under) : smoothstep(0.20, 0.34, under)) * 3.0 + 0.5 + bayer4(floor(px)) * 0.7) / 3.0;
    if (gone >= 1.0) return own;
    // Back to the very spot where it met the surface. Steps land a pixel too far on every other ray, which would weave a mesh
    float lo = t - stride, hi = t;
    for (int k = 0; k < 5; k++) {
      float mid = (lo + hi) * 0.5;
      if (1.0 / mix(w0, w1, mid) < -zAt(ivec2(from + span * mid + vec2(at.x - from.x - span.x * t, 0.0))) + 0.02) lo = mid;
      else hi = mid;
    }
    ivec2 spot = ivec2(from + span * hi + vec2(at.x - from.x - span.x * t, 0.0));
    // It passed behind something instead of meeting it. What is there cannot be seen from here, so it is left to the sky
    if (1.0 / mix(w0, w1, hi) + zAt(spot) > 0.10 + there * 0.035) continue;
    o = spot;
    vec3 seen = painted(o);
    float bright = max(seen.r, max(seen.g, seen.b));
    // A puddle is too small for all the bolts and lines. It shows what stands in it the way a cartoon would: cut out of flat
    // colour, an olive leg on a red foot, under the ripples and the lip, which stay on top
    if (pool && !lampAt(kind, bright)) {
      const vec3 grey = vec3(0.30, 0.55, 0.15);
      // Everything around has a vote on which of a few solid colours it is, so bolts, labels and highlights are outvoted
      float votes[7];
      for (int k = 0; k < 7; k++) votes[k] = 0.0;
      for (int k = 0; k < 49; k++) {
        ivec2 q = o + ivec2(k % 7 - 3, k / 7 - 3) * 2;
        vec3 c = painted(q);
        float l = dot(c, grey);
        // Outlines and gaps have no colour of their own
        if (l < 0.10 || abs(zAt(q) + there) > 0.6 || kindAt(q) < 0.6) continue;
        int best = 0;
        float least = 9.0;
        for (int m = 0; m < 7; m++) {
          float d = distance(c / l, CUTOUT[m] / dot(CUTOUT[m], grey)) + abs(l - dot(CUTOUT[m], grey)) * 0.5;
          if (d < least) { least = d; best = m; }
        }
        votes[best] += 1.0;
      }
      int won = 0;
      for (int k = 1; k < 7; k++) if (votes[k] > votes[won]) won = k;
      // Mostly gaps: only a shade
      vec3 flat3 = votes[won] < 3.0 ? own * 0.7 : CUTOUT[won];
      // In the blues of the water, lighter or darker, with only a hint of the colour itself. Olive and rust as they are would
      // turn it into mud
      float tone = clamp(0.52 + 0.62 * dot(flat3, grey), 0.6, 1.12);
      vec3 seenIn = mix(own * tone, flat3 * mix(1.0, 0.45, uNight), 0.20);
      return mix(seenIn, own, max(gone, 0.0));
    }
    // Flat, like everything else that is painted here: each colour in three tones, with hard borders between them
    float flatTo = (floor(bright * 3.2 + 0.35) + 0.45) / 3.6;
    if (bright < 0.82) seen *= clamp(flatTo / max(bright, 0.02), 0.6, 1.2);
    // Lamps and lit windows come through nearly as they are, and everything else sinks a little into the water
    bool lamp = lampAt(kind, bright);
    return mix(seen * (pool ? 0.86 : 0.92), own, mix(lamp ? 0.22 : pool ? 0.42 : mix(0.46, 0.34, uNight), 1.0, max(gone, 0.0)));
  }
  return own;
}

float drop1(float n) { return fract(sin(n * 78.233) * 43758.5453); }

// Rain: thin streaks, one pixel wide, in three sheets at different distances. A sheet only shows where
// the scene lies behind it, so near drops pass in front of the spider and far ones behind.
float streaks(vec2 px, int sheet, float amount) {
  float near = 1.0 - float(sheet) * 0.32;
  float wide = floor(mix(7.0, 13.0, near)), tall = floor(mix(40.0, 78.0, near)), len = floor(mix(5.0, 13.0, near));
  vec2 q = floor(vec2(px.x + px.y * uSlant, px.y + uClock * mix(170.0, 380.0, near)) + uShift[sheet]);
  float col = floor(q.x / wide);
  float y = q.y + floor(drop1(col + float(sheet) * 37.0) * tall);
  float row = floor(y / tall);
  float luck = drop1(col * 3.1 + row * 17.7 + float(sheet) * 5.0);
  return step(luck, amount) * step(abs(mod(q.x, wide) - floor(drop1(col * 7.3 + row * 2.9) * wide)), 0.1) * step(mod(y, tall), len);
}

// Snow: large soft flakes close by, plain dots behind them and a fine drizzle of them far off. All of them sway as they come
// down, the large ones most
float flakes(vec2 px, int sheet, float amount) {
  float near = 1.0 - float(sheet) * 0.4;
  float cell = sheet == 0 ? 46.0 : sheet == 1 ? 17.0 : 9.0;
  float size = sheet == 0 ? 3.0 : sheet == 1 ? 2.0 : 1.0;
  vec2 q = floor(px + vec2(px.y * uSlant * 0.5, uClock * mix(9.0, 34.0, near)) + uShift[sheet]);
  vec2 id = floor(q / cell);
  float seed = drop1(id.x * 3.7 + id.y * 19.1 + float(sheet) * 7.0);
  vec2 at = floor(vec2(drop1(seed * 91.0), drop1(seed * 57.0)) * (cell - 8.0)) + 3.0;
  at.x += floor(sin(uClock * 1.4 + seed * 40.0) * (sheet == 0 ? 3.5 : 2.0) + 0.5);
  vec2 d = mod(q, cell) - at;
  // The large ones have no corners, and some are smaller than others
  if (sheet == 0 && fract(seed * 13.0) > 0.35 && abs(d.x - 1.0) + abs(d.y - 1.0) > 1.0) return 0.0;
  if (sheet == 1 && fract(seed * 17.0) > 0.45) size = 1.0;
  return step(seed, amount) * step(0.0, d.x) * step(d.x, size - 1.0) * step(0.0, d.y) * step(d.y, size - 1.0);
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  float dist = -zAt(at);
  vec4 drawn = texelFetch(tColor, at, 0);
  vec3 c = painted(at);
  if (dist < 60.0 && drawn.a < 0.1 && uHaar < 0.6 && !(drawn.a > 0.03 && drawn.r > 0.6)) c = reflected(c, vec2(at), dist, drawn.a > 0.03);
  c = glowing(c);
  gl_FragColor = vec4(c, 1.0);
  if (uRain + uSnowfall < 0.01) return;

  // Drops land: small rings opening on the ground and on the water
  if (uRain > 0.01 && dist < 26.0 && facing(at) == vec3(0.0) && texelFetch(tColor, at, 0).a < 0.6) {
    vec2 spot = (uEye + uTurn * vec3((vUv * 2.0 - 1.0) * uHalfFov * dist, -dist)).xz * 1.5;
    vec2 id = floor(spot);
    float seed = drop1(id.x * 5.3 + id.y * 23.9);
    float beat = uClock * 1.5 + seed * 9.0;
    float age = fract(beat);
    vec2 off = vec2(drop1(seed + floor(beat)), drop1(seed * 3.0 + floor(beat))) * 0.6 - 0.3;
    float ring = abs(length((fract(spot) - 0.5 - off) * vec2(1.0, 1.0)) - age * 0.42);
    if (age < 0.5 && seed < uRain * 0.75 && ring < 0.035 + dist * 0.0022) {
      // On a puddle a drop opens a ring in the tone of its glints
      bool pool = drawn.a > 0.03 && drawn.a < 0.08;
      c = mix(c, pool ? uAir[uNight > 0.5 ? 4 : 6] : uDrop, (pool ? 0.6 : 0.42) * (1.0 - age * 1.4));
    }
  }

  for (int i = 2; i >= 0; i--) {
    float depth = i == 0 ? 3.0 : i == 1 ? 8.5 : 17.0;
    if (dist < depth) continue;
    float near = 1.0 - float(i) * 0.3;
    if (uRain > 0.01) c = mix(c, uDrop, streaks(gl_FragCoord.xy, i, uRain * 0.66) * mix(0.3, 0.72, near));
    if (uSnowfall > 0.01) c = mix(c, uFlake, flakes(gl_FragCoord.xy, i, uSnowfall * 0.9) * (i == 0 ? 0.96 : i == 1 ? 0.85 : mix(0.75, 0.42, uNight)));
  }
  gl_FragColor.rgb = c;
}`;

const white1 = new THREE.Vector3(1, 1, 1);
/** Same channel: land that also gets the steps between the tones. */
export const EARTH_ALPHA = 0.46;
/** Same channel: a puddle. Its colour is not a colour but a tone, from 0 to 1. */
export const PUDDLE_ALPHA = "0.05";

/** Marks a surface as plants (light outlines), land (few), blades of grass (few, and little contact shade), water (none), mountains (none, and always in the colours of the air) or things that shine by themselves (little contact shade, which would put them out). It travels in the unused alpha channel. */
export function softEdges(m: THREE.Material, kind: "plant" | "land" | "blade" | "water" | "lit" | "boards" | "far" | "snow") {
  const code = { plant: "0.75", land: "0.5", blade: "0.35", water: "0.0", lit: "0.94", boards: "0.98", far: "0.16", snow: "0.58" }[kind];
  // Snow is whatever is pale and a little blue. It keeps the outlines of what it lies on
  const snow = { plant: "0.66", land: "0.56", blade: null, water: null, lit: null, boards: null, far: null, snow: null }[kind];
  const mark = snow
    ? `bool isSnow = diffuseColor.b > diffuseColor.g && diffuseColor.g > diffuseColor.r && diffuseColor.g > 0.42;\ngl_FragColor.a = isSnow ? ${snow} : ${code};`
    : `gl_FragColor.a = ${code};`;
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>\n${mark}`);
  };
  m.customProgramCacheKey = () => `soft-${kind}-${key}`;
}

/** How much the air scatters light, from 0 when it is clear to 1 in thick fog. */
export const scatterIn = (sky: Skies) => Math.min(1, sky.fog * 1.25 + sky.rain * 0.42 + sky.snow * 0.38 + sky.storm * 0.1);

export interface Air {
  /** Distance haze, matching the scene's own fog. */
  haze: number;
  /** Low drifting fog, 0 to 1. */
  mist: number;
  mistColor: THREE.Color;
  night: number;
  /** How wet everything is. */
  wet: number;
  /** Where the sun or the moon stands. */
  sun: THREE.Vector3;
  /** How far the lamps are on, 0 to 1. */
  lit: number;
  time: number;
  /** Where we are in the day, 0 to 5. */
  day: number;
  sky: Skies;
  /** How much snow lies on the ground. */
  settled: number;
  flash: number;
  /** How far the wind has carried the clouds and the fog. */
  drift: number;
  /** How much further back the camera stands than on a wide screen. */
  reach: number;
  /** Seconds, for whatever falls. */
  clock: number;
}

export interface PixelRenderer {
  /** The size of the picture, and the part of it that is in the window. Nothing else is drawn. */
  setSize: (w: number, h: number, seen: Rect) => void;
  /** Builds and loads all that is visible in the scene now, without showing it. `along` hears at each fifth how far it is. */
  warm: (along?: (share: number) => void) => Promise<void>;
  /** The colour along the top of what is in the window. Only right after a picture was drawn. */
  topColour: () => string;
  render: (air: Air) => void;
  dispose: () => void;
}

export function createPixelRenderer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera
): PixelRenderer {
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the palette is already in screen colours
  renderer.setPixelRatio(1);
  const canvas = renderer.domElement;
  canvas.style.imageRendering = "pixelated";
  canvas.style.display = "block";

  const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
  const withDepth = (type: THREE.TextureDataType) => {
    const t = new THREE.WebGLRenderTarget(4, 4, { ...nearest, type });
    t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    return t;
  };
  // Drawn at twice the art size, then resolved down
  const color = withDepth(THREE.HalfFloatType);
  const normals = withDepth(THREE.UnsignedByteType);
  const art = new THREE.WebGLRenderTarget(4, 4, { ...nearest, type: THREE.HalfFloatType, count: 2, depthBuffer: false });
  const shade = new THREE.WebGLRenderTarget(4, 4, { ...nearest, depthBuffer: false });
  const painted = new THREE.WebGLRenderTarget(4, 4, { ...nearest, depthBuffer: false });

  // Three sizes of glow, each half as fine as the last
  const glows = [0, 1, 2].map(() => [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, depthBuffer: false })));

  const palette = buildLookup(PALETTE);
  const woodPalette = buildLookup(PALETTE_WOOD);
  const tones = createTones();
  const texel = { value: new THREE.Vector2() };
  /** The top row of what is in the window, and where that begins and ends. */
  let windowTop = 0;
  let windowFrom = 0;
  let windowTo = 1;
  const flat = { depthTest: false, depthWrite: false } as const;
  const material = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
    new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader,
      uniforms: { tSurface: { value: art.textures[1] }, uTexel: texel, ...uniforms },
      ...flat,
    });
  const resolveMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: "void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }",
    fragmentShader: resolveFragment,
    uniforms: {
      tColor: { value: color.texture },
      tDepth: { value: color.depthTexture },
      tNormal: { value: normals.texture },
      tNormalDepth: { value: normals.depthTexture },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
    },
    ...flat,
  });
  const shadeMat = material(shadeFragment, { tColor: { value: art.textures[0] }, uHalfFov: { value: new THREE.Vector2() } });
  const last = {
    tPainted: { value: painted.texture },
    tColor: { value: art.textures[0] },
    tShade: { value: shade.texture },
    tGlow0: { value: glows[0][0].texture },
    tGlow1: { value: glows[1][0].texture },
    tGlow2: { value: glows[2][0].texture },
    tPalette: { value: palette },
    tWoodPalette: { value: woodPalette },
    uFog: { value: 0.01 },
    uNight: { value: 0 },
    uLand: { value: tones.land },
    uBuilt: { value: tones.built },
    uPlant: { value: tones.plant },
    uSnow: { value: tones.snow },
    uAir: { value: tones.air },
    uMist: { value: 0 },
    uMistColor: { value: new THREE.Color() },
    uTime: { value: 0 },
    uHaar: { value: 0 },
    uScatter: { value: 0 },
    uLit: { value: 0 },
    uReach: { value: 1 },
    uCalm: { value: 0 },
    uDrift: { value: 0 },
    uRain: { value: 0 },
    uSnowfall: { value: 0 },
    uSlant: { value: 0 },
    uFlash: { value: 0 },
    uClock: { value: 0 },
    uShift: { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] },
    uDrop: { value: new THREE.Vector3() },
    uFlake: { value: new THREE.Vector3() },
    uEye: { value: new THREE.Vector3() },
    uTurn: { value: new THREE.Matrix3() },
    /** How much of the sky's light falls on the right and on the left edge of things. */
    uSunward: { value: new THREE.Vector3(0, 1, 0) },
    /** How much things shine in it: some in the sun, more when wet. */
    uGloss: { value: 0 },
    uSides: { value: new THREE.Vector2(1, 0) },
    uHalfFov: { value: new THREE.Vector2() },
  };
  const paintMat = material(paintFragment, last);
  const finishMat = material(finishFragment, last);
  const shiningMat = material(shiningFragment, last);
  const spreadMat = material(spreadFragment, { tFrom: { value: null }, uStep: { value: new THREE.Vector2() } });
  const quad = new FullScreenQuad(resolveMat);
  const ahead = new THREE.Vector3();
  const stood = new THREE.Vector3();
  let yaw = 0;
  let sideways = 0;
  const normalMat = new THREE.MeshNormalMaterial({ flatShading: true });
  /** The same, with the same holes in it as the thing itself, so that what shows through them keeps its edges. */
  const normalDots = normalMat.clone();
  dissolve(normalDots, true);
  const clear = new THREE.Color(0x000000);

  /** The scene itself: what colour everything is, and which way it faces. */
  const surfaces = () => {
    renderer.setRenderTarget(color);
    renderer.render(scene, camera);

    // Facing of built objects only, for the edge lines
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    scene.overrideMaterial = normalMat;
    const { background, fog } = scene;
    scene.background = null;
    scene.fog = null;
    camera.layers.set(BUILT);
    renderer.setRenderTarget(normals);
    renderer.setClearColor(clear, 0);
    renderer.clear();
    renderer.render(scene, camera);
    scene.overrideMaterial = normalDots;
    camera.layers.set(DOTS);
    renderer.autoClear = false;
    renderer.render(scene, camera);
    renderer.autoClear = true;
    camera.layers.set(0);
    scene.overrideMaterial = null;
    scene.background = background;
    scene.fog = fog;
    renderer.shadowMap.autoUpdate = auto;
  };

  /** Marks go straight onto the painting, see-through. */
  const marks = () => {
    if (![...marking.all].some((m) => m.visible)) return;
    const { background, fog } = scene;
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    scene.background = scene.fog = null;
    camera.layers.set(MARKS);
    renderer.autoClear = false;
    renderer.setRenderTarget(painted);
    renderer.render(scene, camera);
    renderer.autoClear = true;
    camera.layers.set(0);
    scene.background = background;
    scene.fog = fog;
    renderer.shadowMap.autoUpdate = auto;
  };
  marking.uniforms.tSurface.value = art.textures[1];

  return {
    setSize(w, h, seen) {
      // Whole device pixels per art pixel, so every block is exactly the same size
      const dpr = window.devicePixelRatio || 1;
      const block = Math.max(2, Math.round(Math.sqrt((seen.w * seen.h * dpr * dpr) / ART_PIXELS)));
      const size = block / dpr;
      const aw = Math.ceil(w / size);
      const ah = Math.ceil(h / size);
      renderer.setSize(aw, ah, false);
      canvas.style.width = `${aw * size}px`;
      canvas.style.height = `${ah * size}px`;
      color.setSize(aw * 2, ah * 2);
      normals.setSize(aw * 2, ah * 2);
      art.setSize(aw, ah);
      shade.setSize(aw, ah);
      painted.setSize(aw, ah);
      glows.forEach((pair, i) => pair.forEach((g) => g.setSize(Math.ceil(aw / 2 ** (i + 1)), Math.ceil(ah / 2 ** (i + 1)))));
      const [left, right] = [Math.floor(seen.x / size), Math.ceil((seen.x + seen.w) / size)];
      const [low, high] = [ah - Math.ceil((seen.y + seen.h) / size), ah - Math.floor(seen.y / size)];
      const only = (target: THREE.WebGLRenderTarget, scale: number) => {
        // A little over the edge, for what the light spreads and the outlines look at
        const over = 4;
        const x = Math.max(0, Math.floor((left - over) * scale));
        const y = Math.max(0, Math.floor((low - over) * scale));
        target.scissorTest = true;
        target.scissor.set(x, y, Math.min(target.width, Math.ceil((right + over) * scale)) - x, Math.min(target.height, Math.ceil((high + over) * scale)) - y);
      };
      [color, normals].forEach((t) => only(t, 2));
      [art, shade, painted].forEach((t) => only(t, 1));
      glows.forEach((pair, i) => pair.forEach((g) => only(g, 1 / 2 ** (i + 1))));
      windowTop = Math.max(0, Math.min(ah, high) - 2);
      [windowFrom, windowTo] = [Math.max(0, left), Math.min(aw, right)];
      renderer.setScissorTest(true);
      renderer.setScissor(Math.max(0, left), Math.max(0, low), Math.min(aw, right) - Math.max(0, left), Math.min(ah, high) - Math.max(0, low));
      texel.value.set(1 / aw, 1 / ah);
      camera.aspect = aw / ah;
      camera.updateProjectionMatrix();
    },
    topColour() {
      const gl = renderer.getContext();
      const [wide, row] = [renderer.domElement.width, new Uint8Array(4 * renderer.domElement.width)];
      renderer.setRenderTarget(null);
      gl.readPixels(0, windowTop, wide, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
      const [r, g, b] = [0, 1, 2].map((c) => {
        let sum = 0;
        for (let x = windowFrom; x < windowTo; x++) sum += row[x * 4 + c];
        return Math.round(sum / Math.max(1, windowTo - windowFrom));
      });
      return `rgb(${r}, ${g}, ${b})`;
    },
    async warm(along) {
      // Browsers that can will do the slow part, the shaders, side by side and without holding up the page. The passes
      // over the whole picture are the longest of them, so they start along with the rest
      renderer.setRenderTarget(color);
      renderer.compile(scene, camera);
      // Shaped like the quad that draws them, or each would be made a second time
      const sheet = new THREE.PlaneGeometry(2, 2).deleteAttribute("normal");
      const passes = new THREE.Mesh(sheet, [resolveMat, shadeMat, paintMat, shiningMat, spreadMat, finishMat]);
      renderer.setRenderTarget(art);
      renderer.compile(passes, camera);
      renderer.setRenderTarget(null);
      // Some phones never say that they are done, so this does not wait for ever
      const until = performance.now() + PATIENCE;
      const programs = (renderer.info.programs ?? []) as unknown as { isReady: () => boolean }[];
      let told = 0;
      while (performance.now() < until) {
        const share = programs.filter((p) => p.isReady()).length / Math.max(1, programs.length);
        if (share === 1) break;
        if (share >= told + 0.2) along?.((told = share));
        await new Promise((r) => setTimeout(r, 25));
      }
      // Shadows are drawn with a version for whatever was drawn last, so both orders have to come by
      surfaces();
      surfaces();
      marks();
      surfaces();
      renderer.setRenderTarget(null);
    },
    render(air) {
      surfaces();

      quad.material = resolveMat;
      renderer.setRenderTarget(art);
      quad.render(renderer);

      const t = Math.tan((camera.fov * Math.PI) / 360);
      shadeMat.uniforms.uHalfFov.value.set(t * camera.aspect, t);
      quad.material = shadeMat;
      renderer.setRenderTarget(shade);
      quad.render(renderer);

      const u = last;
      // Snow on the ground has colours of its own. Of the land only what sticks out of it is left: straw, reeds and stones
      tones.sample(air.day, air.sky, air.settled * 0.18, air.settled * 0.12, air.settled);
      u.uFog.value = air.haze;
      u.uNight.value = air.night;
      u.uMist.value = air.mist;
      u.uMistColor.value.copy(air.mistColor);
      u.uTime.value = air.time;
      u.uEye.value.copy(camera.position);
      u.uTurn.value.setFromMatrix4(camera.matrixWorld);
      const m = camera.matrixWorld.elements;
      const right = Math.min(1, Math.max(0, 0.5 - 2 * (m[0] * air.sun.x + m[1] * air.sun.y + m[2] * air.sun.z)));
      u.uSides.value.set(right, 1 - right);
      u.uSunward.value.copy(air.sun).normalize();
      u.uGloss.value = Math.max(air.wet, (1 - air.sky.grey) * (1 - air.sky.fog) * 0.5);
      u.uHalfFov.value.copy(shadeMat.uniforms.uHalfFov.value);
      u.uHaar.value = Math.min(1, air.sky.fog);
      u.uReach.value = air.reach;
      u.uLit.value = air.lit;
      u.uScatter.value = scatterIn(air.sky);
      u.uCalm.value = Math.min(1, air.sky.clouds * 1.3);
      u.uDrift.value = air.drift;
      u.uRain.value = air.sky.rain;
      u.uSnowfall.value = air.sky.snow;
      u.uSlant.value = air.sky.wind * 0.42;
      u.uFlash.value = air.flash;
      u.uClock.value = air.clock % 600;
      u.uDrop.value.copy(tones.air[5]).lerp(tones.air[4], air.night * 0.5);
      u.uFlake.value.copy(tones.snow[6]).lerp(tones.snow[4], air.night * 0.8).lerp(white1, air.night * 0.25);
      // Rain and snow stay in the world as the camera turns and travels, instead of sticking to the glass
      camera.getWorldDirection(ahead);
      const focal = art.height / (2 * t);
      const heading = Math.atan2(ahead.x, -ahead.z);
      const turned = heading - yaw;
      yaw += turned - Math.round(turned / (Math.PI * 2)) * Math.PI * 2;
      // Added up step by step: turning on the spot must not count as travelling
      sideways += (camera.position.x - stood.x) * Math.cos(yaw) + (camera.position.z - stood.z) * Math.sin(yaw);
      stood.copy(camera.position);
      u.uShift.value.forEach((v, i) => {
        const depth = [4.5, 11, 24][i];
        v.set(yaw * focal + (sideways * focal) / depth, Math.asin(ahead.y) * focal + (camera.position.y * focal) / depth);
      });
      quad.material = paintMat;
      renderer.setRenderTarget(painted);
      quad.render(renderer);
      quad.material = shiningMat;
      renderer.setRenderTarget(glows[0][0]);
      quad.render(renderer);
      quad.material = spreadMat;
      const spread = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, x: number, y: number) => {
        spreadMat.uniforms.tFrom.value = from.texture;
        spreadMat.uniforms.uStep.value.set(x / from.width, y / from.height);
        renderer.setRenderTarget(to);
        quad.render(renderer);
      };
      glows.forEach(([a, b], i) => {
        if (i) spread(glows[i - 1][0], a, 0.35, 0.35);
        spread(a, b, 1, 0);
        spread(b, a, 0, 1);
      });
      marking.uniforms.uNight.value = air.night;
      marking.uniforms.uTall.value = art.height;
      marking.uniforms.uPale.value = Math.max(0, air.settled * 1.5 - 0.5) * (1 - air.night);
      marks();
      quad.material = finishMat;
      renderer.setRenderTarget(null);
      quad.render(renderer);
    },
    dispose() {
      [color, normals, art, shade, painted, ...glows.flat()].forEach((t) => t.dispose());
      [resolveMat, shadeMat, paintMat, shiningMat, spreadMat, finishMat, normalMat, normalDots].forEach((m) => m.dispose());
      palette.dispose();
      woodPalette.dispose();
      quad.dispose();
    },
  };
}
