import * as THREE from "three";
import { BlockSet, Build, roughen } from "@/lib/world/blocks";
import { EARTH_ALPHA, softEdges } from "@/lib/world/pixel-renderer";
import { elements, elementsGlsl } from "@/lib/world/elements";
import { createWater } from "@/lib/world/water";
import { STOPS, stopX, type Light } from "@/lib/world/journey";
import { fbm, hash2, lerp, noise2, onSteps, seeded, smoothstep } from "@/lib/world/kit";

export const WATER_Y = -0.42;
/** Size of a ground facet. */
const CELL = 0.9;
/** How much of its slope the ground shows in the light, where 1 is all of it. */
const SLOPE = 0.35;

/** Water fills the middle of the walk, behind the quay and the plateau. */
const fjordMask = (x: number) => smoothstep(21, 26.5, x) * (1 - smoothstep(51, 55, x));
const shoreZ = (x: number) =>
  2.3 + smoothstep(38, 43, x) * 1.7 + (noise2(x * 0.6, 4) - 0.5) * 1.2 * smoothstep(37, 41, x);
const onHeath = (x: number, z: number) => x + Math.sin(z * 0.62) * 1.5 + (noise2(x * 0.4, z * 0.4) - 0.5) * 3 > 41;
const trackZ = (x: number) => 1.05 + Math.sin(x * 0.42) * 0.45;

/** `bumps` adds the small unevenness. Without it this is the lie of the land, which is what the light goes by. */
function shape(x: number, z: number, bumps = true): number {
  let near = 99;
  for (let i = 0; i < STOPS.length; i++) near = Math.min(near, Math.abs(x - stopX(i)));
  const rolling = smoothstep(4.8, 7.2, near);
  let h = (noise2(x * 0.42 + 3, z * 0.42) - 0.4) * 0.75 * rolling;
  const back = smoothstep(4.2, 20, -z);
  const f = fjordMask(x);
  const teaHills = 1 - smoothstep(14, 24, x);
  h +=
    (fbm(x * 0.085 + 11, z * 0.085) * 4.3 * teaHills +
      fbm(x * 0.07 + 40, z * 0.09) * 2.7 * smoothstep(50, 57, x)) *
    back *
    (1 - f);
  // Small bumps so open ground is never one flat sheet
  if (bumps) h += (hash2(Math.round(x / CELL), Math.round(z / CELL)) - 0.5) * 0.16 * Math.max(rolling, smoothstep(2.8, 4.5, Math.abs(z - 0.4)));
  const shore = shoreZ(x);
  h = lerp(h, -1.6, f * smoothstep(shore, shore + 2.3, -z));
  h -= smoothstep(4.4, 11, z) * 0.9;
  return h;
}

/** Every other column sits half a facet further back, so no edge runs dead straight. */
const stagger = (i: number) => (i & 1) * 0.5;
const corner = (i: number, k: number) => shape(i * CELL, (k + stagger(i)) * CELL);

/** Height on the faceted surface itself, so the spider's feet land exactly on it. */
export function groundHeight(x: number, z: number): number {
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

const col = (h: number) => new THREE.Color(h);
// Hue is replaced later (see palette.ts): what matters here is how light each thing is
const GRASS = [col(0x869060), col(0x98a272)];
const HEATH = [col(0x7e7460), col(0x8c826e)];

/** Where people have stood and worked, apart from the map: x, z, and how far the bare earth reaches. */
const CLEARINGS = [
  [0.4, 0.5, 2.3, 1.2],
  [16.0, 0.9, 3.4, 1.5],
  [30.6, 1.1, 2.6, 0.9],
  [64.0, 0.7, 4.8, 2.0],
] as const;

/**
 * The ground is painted by position, not facet by facet: bare earth along the path and round the stops,
 * grass and heath in drifts beside it, all with curved edges, with puddles or snow on top. When every facet had its own
 * tone and took its own light, open ground broke up into triangles, which is not how pixel art looks.
 */
const paint = {
  pars: /* glsl */ `
varying vec3 vSpot;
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
// Distance to the edge of the worn earth, less than zero inside it
float worn(vec2 p) {
  float path = abs(p.y - 1.05 - sin(p.x * 0.42) * 0.45) - 0.8;
  vec2 q = abs(p - vec2(48.9, 0.55)) - vec2(3.0, 2.6);
  float d = melt(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 1.1, path, 1.4);
${CLEARINGS.map(
  ([x, z, w, h]) => `  q = (p - vec2(${x.toFixed(2)}, ${z.toFixed(2)})) / vec2(${w.toFixed(2)}, ${h.toFixed(2)});
  d = melt(d, (length(q) - 1.0) * ${h.toFixed(2)}, 1.2);
`
).join("")}  return d + (pNoise(p * 0.9 + 4.0) - 0.5) * 1.1 + (pNoise(p * 4.0) - 0.5) * 0.22;
}
// The second value is 1 close by and 0 far away, where small marks would only flicker
float puddle = 0.0;
vec3 groundPaint(vec3 at, float near) {
  vec2 p = at.xz;
  float d = worn(p);
  float rough = (pNoise(p * 3.1) - 0.5) * 0.16 * near;
  float west = 1.0 - smoothstep(37.0, 43.5, p.x + (pNoise(p * vec2(0.42, 0.6) + 7.0) - 0.5) * 3.0);
  // Worn earth, a slightly darker rim where it meets the grass, then grass or heath in broad soft drifts
  float drift = pNoise(p * vec2(0.42, 0.6) + 7.0) + rough;
  float t = d < -0.30 ? 0.60 : d < 0.0 ? 0.47 : drift > 0.56 ? 0.29 : 0.35;
  // Scuffs along the way people walk
  if (d < -0.45 && pNoise(p * vec2(1.1, 5.0) + 20.0) + rough > 0.74) t = 0.53;
  // Pebbles: lit on one side, dark on the other
  vec2 grid = p * 1.9;
  vec2 cell = floor(grid);
  float luck = pHash(cell + 0.5);
  if (luck > 0.88 && near > 0.5) {
    vec2 o = fract(grid) - 0.5 - (vec2(pHash(cell + 3.0), pHash(cell + 9.0)) - 0.5) * 0.5;
    float size = 0.10 + (luck - 0.88) * 0.8;
    if (length(o * vec2(1.0, 1.35)) < size) t *= o.x + o.y * 0.4 < size * 0.25 ? 1.45 : 0.62;
  }
  // Towards the start the ground is sunlit: the bare earth most of all, so that the path shows
  t *= mix(1.0, d < 0.0 ? 1.45 : 1.02, west);
  // Dark and wet along the water
  t *= 1.0 - 0.3 * step(at.y + rough * 0.6, -0.27) * step(20.0, p.x) * step(p.y, 1.0);
  vec3 c = vec3(1.0, 0.90, 0.78) * t;

  // Rain stands in the worn places. A puddle shows the sky, so it is painted like water
  float dip = pNoise(p * vec2(0.75, 1.25) + 3.0) * 0.7 + pNoise(p * 2.3 + 40.0) * 0.3 - smoothstep(-0.2, 0.5, d) * 0.22;
  float pool = dip - (0.98 - 0.36 * uWet);
  puddle = pool > 0.0 && at.y > -0.25 ? (pool > 0.03 ? 1.0 : 0.5) : 0.0;
  if (puddle > 0.0) c = puddle > 0.75 ? vec3(0.30, 0.42, 0.48) + 0.16 * step(0.62, pNoise(p * vec2(0.8, 3.0) + uBeat * 0.05)) : c * 0.62;

  // Snow settles in patches, on the grass first and on the trodden path last, until it is all one sheet
  float hold = pNoise(p * 0.55 + 11.0) * 0.55 + pNoise(p * 2.7) * 0.22 + smoothstep(0.4, -0.6, d) * 0.12;
  if (uSettled > 0.02 && hold < uSettled * 1.02) {
    puddle = 0.0;
    // Long low drifts, as the wind leaves them
    float lee = pNoise(p * vec2(0.22, 0.7) + 11.0) + rough * 0.5 + smoothstep(0.1, -0.5, d) * 0.16;
    c = lee > 0.62 ? vec3(0.42, 0.49, 0.55) : lee < 0.34 ? SNOW : vec3(0.62, 0.68, 0.73);
  }
  return c;
}`,
  apply(m: THREE.Material) {
    const before = m.onBeforeCompile.bind(m);
    m.onBeforeCompile = (s, r) => {
      before(s, r);
      Object.assign(s.uniforms, elements);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
      s.fragmentShader = s.fragmentShader
        // The light eases over the ground where it steps on everything else. Open ground lies almost flat, so under a
        // low sun all of it is close to a step at once, and would break up into patches
        .replace("#include <common>", `#include <common>\nfloat groundLight(float x) { return smoothstep(0.02, 0.56, x); }\n#define celLight groundLight\n${elementsGlsl}\n${paint.pars}`)
        .replace("#include <color_fragment>", "diffuseColor.rgb = groundPaint(vSpot, 1.0 - smoothstep(13.0, 24.0, length(vViewPosition)));")
        // Less sky light reaches the shade, so a cast shadow is always darker than any patch of ground
        .replace(
          "#include <lights_fragment_end>",
          "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 0.5;\nreflectedLight.directDiffuse *= 1.22;"
        )
        .replace("0.56 : 0.5;", `0.56 : ${EARTH_ALPHA};\nif (puddle > 0.75) gl_FragColor.a = 0.0;`);
    };
    m.customProgramCacheKey = () => "painted-ground";
  },
};

/** Distance to the edge of the worn earth, as in the shader above but without its fine wobble. */
function wornEdge(x: number, z: number) {
  const path = Math.abs(z - trackZ(x)) - 0.8;
  const qx = Math.abs(x - 48.9) - 3;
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
}

export function createTerrain(scene: THREE.Scene, blocks: BlockSet, quality: "high" | "low") {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(d: T) => (trash.push(d), d);
  const time = { value: 0 };
  const rand = seeded(4211);
  const dummy = new THREE.Object3D();
  const flat = (o: THREE.MeshStandardMaterialParameters = {}) =>
    keep(new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9, ...o }));

  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, spots: Spot[], cast = true) => {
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
        .replace("#include <common>", `#include <common>\nvarying float vTop;\nvarying vec3 vSpot;\n${elementsGlsl}`)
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
  const I0 = -38;
  const K0 = -38;
  const ground = keep(
    facets(148, 74, (i, k) => [(I0 + i) * CELL, corner(I0 + i, K0 + k), (K0 + k + stagger(I0 + i)) * CELL], () => undefined)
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
  }
  const groundMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.95 }));
  softEdges(groundMat, "land");
  paint.apply(groundMat);
  const groundMesh = new THREE.Mesh(ground, groundMat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // ── Hills and mountains across the water. Everything further off is in the cube map (see backdrop.ts) ──
  const range = (
    x0: number, x1: number, z0: number, z1: number, height: number, cap: number, low: number, high: number, seed: number, soft: boolean, cell = 2.6
  ) => {
    const lo = col(low);
    const hi = col(high);
    const white = col(0xf3f7fb);
    const nx = Math.round((x1 - x0) / cell);
    const nz = Math.round((z1 - z0) / cell);
    const heightAt = (x: number, z: number) => {
      const across = Math.sin(Math.min(1, Math.max(0, (z1 - z) / (z1 - z0))) * Math.PI * 0.6);
      const ends = smoothstep(x0, x0 + 16, x) * (1 - smoothstep(x1 - 16, x1, x));
      const n = soft
        ? fbm(x * 0.045 + seed, z * 0.05 + seed)
        : 0.66 * (1 - Math.abs(noise2(x * 0.07 + seed, z * 0.05 + seed) * 2 - 1)) + 0.34 * noise2(x * 0.26 + seed, z * 0.22);
      return -2 + across * ends * height * (0.22 + 0.78 * Math.pow(n, 1.3));
    };
    const g = keep(
      facets(nx, nz, (i, k) => {
        const jx = k === nz ? 0 : (hash2(i + seed, k) - 0.5) * cell * 0.7;
        const jz = k === nz ? 0 : (hash2(k, i + seed) - 0.5) * cell * 0.7;
        const x = x0 + i * cell + jx;
        const z = z0 + k * cell + jz;
        return [x, heightAt(x, z) + (soft ? 0 : (hash2(i, k + seed) - 0.5) * cell * 0.7), z];
      }, (x, y, z, _up, r, out) => {
        out.copy(lo).lerp(hi, smoothstep(0, height * 0.6, y)).multiplyScalar(0.92 + r * 0.16);
        if (y > cap + (noise2(x * 0.25, z * 0.25) - 0.5) * 4) out.copy(white).multiplyScalar(0.95 + r * 0.05);
      })
    );
    scene.add(new THREE.Mesh(g, surface));
  };
  range(-80, 34, -60, -35, 11, 99, 0x74965a, 0x98b06c, 3.1, true);
  range(14, 64, -66, -39, 20, 9, 0x646f62, 0x868b82, 5.5, false);
  range(50, 134, -62, -36, 14, 5, 0x657078, 0x8a9299, 12.7, false);

  // ── Water ─────────────────────────────────────────────────────────────────
  const water = keep(createWater(scene, WATER_Y, groundHeight, time));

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
      hedges.push({
        p: new THREE.Vector3(jx, groundHeight(jx, z) + 0.2, z),
        s: new THREE.Vector3(s * 1.16, s * (0.95 + rand() * 0.2), s * 0.86),
        r: Math.floor(rand() * 2) * Math.PI + (rand() - 0.5) * 0.3,
        // Three greens, in drifts
        c: teaDark.clone().lerp(teaLight, [0.3, 0.52, 0.74][Math.min(2, Math.floor(noise2(x * 0.22, row * 0.7) * 2.2 + rand() * 0.8))]),
      });
    }
  }
  instanced(bushGeo, hedgeMat, hedges, quality === "high");

  // ── Shade trees ───────────────────────────────────────────────────────────
  const trunkGeo = keep(new Build(blocks).prism(0.07, 0.15, 1, 6, "bark", [0, 0.5, 0]).merge());
  const crownGeo = shaded(roughen(new THREE.IcosahedronGeometry(1, 1), 0.22, 9), -0.9, 0.5, 0.55);
  const trunks: Spot[] = [];
  const crowns: Spot[] = [];
  (
    [[5.5, -13, 2.6], [8.6, -9.6, 2.2], [0.6, -19, 2.3], [22.6, -9.4, 2.4], [20.4, -14, 2.6], [18.2, -18, 2.3]] as const
  ).forEach(([x, z, h]) => {
    const y = groundHeight(x, z);
    trunks.push({ p: new THREE.Vector3(x, y - 0.1, z), s: new THREE.Vector3(1.1, h + 0.3, 1.1), r: rand() * 3 });
    const tint = col(0x5f9142).lerp(col(0xa3bd55), rand());
    (
      [[0, 0.3, 0, 1.25, 0.72], [-0.85, 0.0, 0.3, 0.78, 0.5], [0.9, 0.08, 0.2, 0.8, 0.52], [0.1, 0.72, -0.15, 0.78, 0.5]] as const
    ).forEach(([px, py, pz, r, ry], i) =>
      crowns.push({
        p: new THREE.Vector3(x + px, y + h + py, z + pz),
        s: new THREE.Vector3(r, ry, r * 0.92),
        r: rand() * 6.28,
        c: tint.clone().multiplyScalar(0.92 + i * 0.05),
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
  const addPine = (x: number, z: number, s: number) => {
    const y = groundHeight(x, z);
    if (y < -0.3) return;
    const spot = { p: new THREE.Vector3(x, y - 0.06, z), s: new THREE.Vector3(s, s * (0.95 + rand() * 0.25), s), r: rand() * 6.28 };
    pines.push({ ...spot, c: col(0x3c6650).lerp(col(0x5f8a58), rand()) });
    pineTrunks.push({ p: spot.p, s: new THREE.Vector3(s, s * 0.6, s), r: spot.r });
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
    [[53.0, -4.6, 1.2], [71.3, -4.4, 1.65], [72.8, -3.6, 1.25], [73.6, -6.0, 1.95], [63.2, -9.8, 1.7]] as const
  ).forEach(([x, z, s]) => addPine(x, z, s));
  instanced(pineGeo, pineMat, pines);
  instanced(trunkGeo, blocks.base, pineTrunks, false);

  // ── Boulders ──────────────────────────────────────────────────────────────
  const stoneGeo = shaded(roughen(new THREE.IcosahedronGeometry(0.5, 1), 0.34, 6), -0.3, 0.25, 0.6);
  const stones: Spot[] = [];
  const addStone = (x: number, z: number, s: number) =>
    stones.push({
      p: new THREE.Vector3(x, groundHeight(x, z) + s * 0.1, z),
      s: new THREE.Vector3(s * 1.35, s * 0.85, s * 1.1),
      r: rand() * 6.28,
      c: col(0x868981).lerp(col(0xb3b3a8), rand()),
    });
  for (let i = 0; i < 110; i++) {
    const x = 9 + rand() * 78;
    const nearStop = STOPS.some((_, k) => Math.abs(x - stopX(k) - 0.8) < 4.9);
    // Kept clear for the headline at the map
    if (Math.abs(x - 44.6) < 3.6) continue;
    addStone(x, nearStop ? -4.4 - rand() * 5 : -3 - rand() * 9, 0.3 + Math.pow(rand(), 2) * 1.1);
  }
  for (let x = 22; x < 52; x += 0.55) {
    if (Math.abs(x - 32.6) < 5.4 || Math.abs(x - 44.6) < 3.2) continue;
    addStone(x, -shoreZ(x) - 0.5 - rand() * 1.0, 0.35 + rand() * 0.6);
  }
  // A few by hand, round the edge of the clearing at the map
  (
    [[54.1, 2.5, 0.66], [54.7, 1.8, 0.4], [41.3, 2.9, 0.5], [50.2, 5.0, 0.42]] as const
  ).forEach(([x, z, s], i) =>
    stones.push({
      p: new THREE.Vector3(x, groundHeight(x, z) + s * 0.1, z),
      s: new THREE.Vector3(s * 1.35, s * 0.85, s * 1.1),
      r: i * 1.9,
      c: col(0x9a9a90),
    })
  );
  instanced(stoneGeo, stoneMat, stones);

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
    // Light both faces like the ground beneath them
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          vec2 o = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          transformed.x += (sin(uTime * 1.6 + o.x * 0.8 + o.y * 0.6) + 0.5 * sin(uTime * 2.9 + o.x * 2.3)) * 0.18 * position.y;
        }`
      );
  };
  softEdges(tuftMat, "blade");
  const tufts: Spot[] = [];
  for (let i = 0; i < (quality === "high" ? 2700 : 1080); i++) {
    const x = -10 + rand() * 85;
    const z = -4.0 + rand() * 9;
    if (rand() > smoothstep(0.3, 0.7, noise2(x * 0.7, z * 0.7)) + 0.06) continue;
    if (Math.abs(z - trackZ(x)) < 1.05 + rand() * 0.4) continue;
    if (Math.abs(x - 65.4) < 2.6 && z > -1.8 && z < 1.6) continue;
    if (Math.abs(x - 33.6) < 4.2 && z < 1.8) continue;
    if (Math.abs(x - 48.9) < 3.3 && z > -2.6 && z < 2.6) continue;
    const h = groundHeight(x, z);
    if (h < -0.3 && z < 0) continue;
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
  instanced(tuft, tuftMat, tufts, false);

  // ── Red cabins across the water ───────────────────────────────────────────
  (
    [[24.4, -20.4, 1.05, 0.35], [27.6, -19.4, 1.15, 0.12], [30.9, -20.6, 1.0, -0.12]] as const
  ).forEach(([x, z, s, ry]) => {
    const b = new Build(blocks);
    buildCabin(b, false);
    const g = b.build(false);
    g.position.set(x, -0.32, z);
    g.scale.setScalar(s);
    g.rotation.y = ry;
    scene.add(g);
  });
  scene.add(
    new Build(blocks)
      .rock([6.2, 0.7, 2.7], "stone", [27.6, -0.75, -20.7], 2, 0.2, 3)
      .rock([1.4, 0.8, 1.1], "stone", [22.4, -0.4, -20.2], 1, 0.3, 5)
      .build(false)
  );

  return {
    update(elapsed: number, light: Light, open: number) {
      time.value = onSteps(elapsed, 7);
      water.update(light, open);
    },
    dispose() {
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
    b.prism(0.06, 0.08, 0.18, 6, "lamp", [1.0, y0 + 1.0, d / 2 + 0.12]);
    b.prism(0.02, 0.12, 0.08, 6, "iron", [1.0, y0 + 1.13, d / 2 + 0.12]);
  }
  ([-1, 0, 1] as const).forEach((sx) =>
    ([-1, 1] as const).forEach((sz) => b.prism(0.06, 0.07, 0.9, 6, "bark", [sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12)]))
  );
}
