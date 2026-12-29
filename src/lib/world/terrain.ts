import * as THREE from "three";
import type { Skies } from "@/lib/world/weather";
import { BlockSet, Build, roughen } from "@/lib/world/blocks";
import { EARTH_ALPHA, softEdges } from "@/lib/world/pixel-renderer";
import { createWater } from "@/lib/world/water";
import { STOPS, stopX, type Light } from "@/lib/world/journey";
import { fbm, hash2, lerp, noise2, onSteps, seeded, smoothstep } from "@/lib/world/kit";

export const WATER_Y = -0.42;
/** Size of a ground facet. */
const CELL = 0.9;

/** Water fills the middle of the walk, behind the quay and the plateau. */
const fjordMask = (x: number) => smoothstep(21, 26.5, x) * (1 - smoothstep(51, 55, x));
const shoreZ = (x: number) =>
  2.3 + smoothstep(38, 43, x) * 1.7 + (noise2(x * 0.6, 4) - 0.5) * 1.2 * smoothstep(37, 41, x);
const snowMask = (x: number, z: number) =>
  smoothstep(52.5, 59.5, x + Math.sin(z * 0.5 + 0.6) * 1.9 + (noise2(x * 0.13, z * 0.13) - 0.5) * 6 + (noise2(x * 0.5, z * 0.5) - 0.5) * 1.2);
const onHeath = (x: number, z: number) => x + Math.sin(z * 0.62) * 1.5 + (noise2(x * 0.4, z * 0.4) - 0.5) * 3 > 41;
const trackZ = (x: number) => 1.05 + Math.sin(x * 0.42) * 0.45;

function shape(x: number, z: number): number {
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
  h += (hash2(Math.round(x / CELL), Math.round(z / CELL)) - 0.5) * 0.16 * Math.max(rolling, smoothstep(2.8, 4.5, Math.abs(z - 0.4)));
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
const EARTH = [col(0xccbfae), col(0xd8ccbc)];
const HEATH = [col(0x7e7460), col(0x8c826e)];
const STONE = [col(0x7f827c), col(0x999a92)];
const SNOW = [col(0xe3ebf2), col(0xf7fafc)];

function groundTone(x: number, z: number, h: number, r: number, out: THREE.Color) {
  // Two flat tones in broad drifts, with a few loose facets at the edges
  const drift = noise2(x * 0.28 + 9, z * 0.4) + (r - 0.5) * 0.12;
  const between = (p: THREE.Color[]) => out.copy(p[drift > 0.5 ? 1 : 0]);
  if (snowMask(x, z) > 0.45) between(SNOW);
  else if (h < -0.12 && fjordMask(x) > 0.3 && z < 0) between(STONE);
  else if (Math.abs(z - trackZ(x)) < 0.85) between(EARTH);
  else if (onHeath(x, z)) between(HEATH);
  else between(GRASS);
}

/**
 * The plateau at the map is painted by position rather than facet by facet: worn earth along the path
 * and round the map, heath outside it, with curved edges. Under a low sun, facets that each take their
 * own light turn open ground into jagged shards, and cast shadows get lost among them.
 */
const plateau = {
  pars: /* glsl */ `
varying vec3 vSpot;
float pHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
float pNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pHash(i), pHash(i + vec2(1, 0)), f.x), mix(pHash(i + vec2(0, 1)), pHash(i + vec2(1, 1)), f.x), f.y);
}
float onPlateau(vec2 p) {
  float x = p.x + (pNoise(p * 0.5) - 0.5) * 3.0;
  return smoothstep(36.5, 38.5, x) * (1.0 - smoothstep(60.0, 62.0, x));
}
// Distance to the edge of the worn earth, less than zero inside it
float worn(vec2 p) {
  float path = abs(p.y - 1.05 - sin(p.x * 0.42) * 0.45) - 0.8;
  vec2 q = abs(p - vec2(48.9, 0.55)) - vec2(3.0, 2.6);
  float yard = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 1.1;
  float k = clamp(0.5 + 0.5 * (yard - path) / 1.4, 0.0, 1.0);
  return mix(yard, path, k) - 1.4 * k * (1.0 - k) + (pNoise(p * 0.9 + 4.0) - 0.5) * 1.1 + (pNoise(p * 4.0) - 0.5) * 0.22;
}
vec3 plateauTone(vec2 p) {
  float d = worn(p);
  float rough = (pNoise(p * 3.1) - 0.5) * 0.16;
  float snow = p.x - 56.6 + sin(p.y * 0.5 + 0.6) * 1.3 + (pNoise(p * 0.45 + 2.0) - 0.5) * 4.0 + rough * 3.0;
  if (snow > 0.0) return vec3(0.80, 0.86, 0.90);
  // Worn earth, a slightly darker rim where it meets the heath, then heath in broad soft drifts
  float drift = pNoise(p * vec2(0.42, 0.6) + 7.0) + rough;
  float t = d < -0.30 ? 0.60 : d < 0.0 ? 0.47 : drift > 0.56 ? 0.29 : 0.35;
  // Scuffs along the way people walk
  if (d < -0.45 && pNoise(p * vec2(1.1, 5.0) + 20.0) + rough > 0.74) t = 0.53;
  // Pebbles: lit on one side, dark on the other
  vec2 grid = p * 1.9;
  vec2 cell = floor(grid);
  float luck = pHash(cell + 0.5);
  if (luck > 0.88) {
    vec2 at = fract(grid) - 0.5 - (vec2(pHash(cell + 3.0), pHash(cell + 9.0)) - 0.5) * 0.5;
    float size = 0.10 + (luck - 0.88) * 0.8;
    if (length(at * vec2(1.0, 1.35)) < size) t *= at.x + at.y * 0.4 < size * 0.25 ? 1.45 : 0.62;
  }
  // Paler towards the quay, where the ground is still sunlit sand
  t *= mix(1.5, 1.0, smoothstep(37.0, 43.5, p.x + (drift - 0.5) * 3.0));
  return vec3(1.0, 0.90, 0.78) * t;
}`,
  apply(m: THREE.Material) {
    const before = m.onBeforeCompile.bind(m);
    m.onBeforeCompile = (s, r) => {
      before(s, r);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\n${plateau.pars}`)
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat flatGround = onPlateau(vSpot.xz);\nif (flatGround > 0.5) diffuseColor.rgb = plateauTone(vSpot.xz);")
        .replace(
          "#include <normal_fragment_maps>",
          "#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), flatGround * 0.9));"
        )
        // Less sky light reaches the shade, so a cast shadow is always darker than any patch of ground
        .replace(
          "#include <lights_fragment_end>",
          "#include <lights_fragment_end>\nif (flatGround > 0.5) { reflectedLight.indirectDiffuse *= 0.5; reflectedLight.directDiffuse *= 1.22; }"
        )
        .replace("0.56 : 0.5;", `0.56 : flatGround > 0.5 ? ${EARTH_ALPHA} : 0.5;`);
    };
    m.customProgramCacheKey = () => "land-plateau";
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
    for (let i = 0; i < p.count; i++) c.fill(low + (1 - low) * smoothstep(from, to, p.getY(i)), i * 3, i * 3 + 3);
    f.setAttribute("color", new THREE.BufferAttribute(c, 3));
    f.deleteAttribute("uv");
    f.computeVertexNormals();
    return keep(f);
  };
  const plantMat = flat({ vertexColors: true });
  softEdges(plantMat, "plant");

  // ── Ground ────────────────────────────────────────────────────────────────
  const surface = flat({ vertexColors: true, roughness: 0.95 });
  softEdges(surface, "land");
  const I0 = -38;
  const K0 = -38;
  const ground = keep(
    facets(148, 74, (i, k) => [(I0 + i) * CELL, corner(I0 + i, K0 + k), (K0 + k + stagger(I0 + i)) * CELL], (x, y, z, _up, r, out) => groundTone(x, z, y, r, out))
  );
  const groundMat = flat({ vertexColors: true, roughness: 0.95 });
  softEdges(groundMat, "land");
  plateau.apply(groundMat);
  const groundMesh = new THREE.Mesh(ground, groundMat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // ── Mountains ─────────────────────────────────────────────────────────────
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
  range(-92, 44, -94, -62, 19, 99, 0x7c9c80, 0xa4bb98, 8.4, true, 3.6);
  range(14, 64, -66, -39, 20, 9, 0x646f62, 0x868b82, 5.5, false);
  range(50, 134, -62, -36, 14, 5, 0x657078, 0x8a9299, 12.7, false);
  range(28, 140, -96, -68, 27, 12, 0x717b84, 0x949ca2, 21.3, false, 3.6);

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
  instanced(bushGeo, plantMat, hedges, quality === "high");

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
  instanced(crownGeo, plantMat, crowns);

  // ── Pines, heavier with snow the further you walk ─────────────────────────
  const tiers = 4;
  const cone = (r: number, h: number, y: number, turn: number) => {
    const g = new THREE.ConeGeometry(r, h, 7).toNonIndexed();
    g.rotateY(turn);
    g.translate(0, y, 0);
    return g;
  };
  const stackCones = (scale: number, lift: number, squash: number, low: number) => {
    const parts = Array.from({ length: tiers }, (_, i) =>
      shaded(cone((0.72 - i * 0.145) * scale, (0.86 - i * 0.07) * squash, 0.68 + i * 0.47 + lift, i * 0.7), 0.3 + i * 0.47, 0.95 + i * 0.47, low)
    );
    const count = parts.reduce((n, g) => n + g.attributes.position.count, 0);
    const out = new THREE.BufferGeometry();
    (["position", "normal", "color"] as const).forEach((name) => {
      const a = new Float32Array(count * 3);
      let o = 0;
      parts.forEach((g) => {
        a.set(g.attributes[name].array as Float32Array, o);
        o += g.attributes[name].count * 3;
      });
      out.setAttribute(name, new THREE.BufferAttribute(a, 3));
    });
    return keep(out);
  };
  const pineGeo = stackCones(1, 0, 1, 0.5);
  const capGeo = stackCones(0.72, 0.15, 0.7, 0.85);
  const pines: Spot[] = [];
  const caps: Spot[] = [];
  const pineTrunks: Spot[] = [];
  const addPine = (x: number, z: number, s: number) => {
    const y = groundHeight(x, z);
    if (y < -0.3) return;
    const spot = { p: new THREE.Vector3(x, y - 0.06, z), s: new THREE.Vector3(s, s * (0.95 + rand() * 0.25), s), r: rand() * 6.28 };
    pines.push({ ...spot, c: col(0x3c6650).lerp(col(0x5f8a58), rand()) });
    if (snowMask(x, z) > 0.45) caps.push({ ...spot, c: col(0xf2f7fb) });
    pineTrunks.push({ p: spot.p, s: new THREE.Vector3(s, s * 0.6, s), r: spot.r });
  };
  for (let i = 0; i < 250; i++) {
    const x = 51 + rand() * 36;
    const z = -5.5 - rand() * 20;
    if (x < 56 && z < -11) continue;
    if (Math.abs(x - 65.5) < 5 && z > -9.5) continue;
    if (noise2(x * 0.22, z * 0.22) < 0.42) continue;
    // Leave a gap in the trees where the last headline sits
    if (x > 56.5 && x < 63 && z > -13) continue;
    addPine(x, z, 0.95 + rand() * 0.9);
  }
  (
    [[53.0, -4.6, 1.2], [54.4, -5.8, 1.15], [55.6, -4.2, 0.8], [71.3, -4.4, 1.65], [72.8, -3.6, 1.25], [73.6, -6.0, 1.95], [63.2, -9.8, 1.7]] as const
  ).forEach(([x, z, s]) => addPine(x, z, s));
  instanced(pineGeo, plantMat, pines);
  instanced(capGeo, plantMat, caps, false);
  instanced(trunkGeo, blocks.base, pineTrunks, false);

  // ── Boulders ──────────────────────────────────────────────────────────────
  const stoneGeo = shaded(roughen(new THREE.IcosahedronGeometry(0.5, 1), 0.34, 6), -0.3, 0.25, 0.6);
  const stones: Spot[] = [];
  const addStone = (x: number, z: number, s: number) =>
    stones.push({
      p: new THREE.Vector3(x, groundHeight(x, z) + s * 0.1, z),
      s: new THREE.Vector3(s * 1.35, s * 0.85, s * 1.1),
      r: rand() * 6.28,
      c: col(0x868981).lerp(col(0xb3b3a8), rand()).lerp(col(0xf0f5f9), snowMask(x, z) * 0.45),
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
  instanced(stoneGeo, plantMat, stones);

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
  for (let i = 0; i < (quality === "high" ? 2000 : 800); i++) {
    const x = -10 + rand() * 63;
    const z = -4.0 + rand() * 9;
    if (rand() > smoothstep(0.3, 0.7, noise2(x * 0.7, z * 0.7)) + 0.06) continue;
    if (Math.abs(z - trackZ(x)) < 1.05 + rand() * 0.4) continue;
    if (snowMask(x, z) > 0.2) continue;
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

  // ── High clouds ───────────────────────────────────────────────────────────
  const cloudMat = keep(blocks.base.clone());
  cloudMat.roughness = 1;
  cloudMat.emissive.setHex(0xffffff);
  const clouds = new THREE.Group();
  (
    [[11, 13.4, -40, 2.0, 1], [20.5, 11.2, -52, 1.7, -1], [24, 16.2, -46, 1.8, 1]] as const
  ).forEach(([x, y, z, s, flip]) => {
    const b = new Build(blocks);
    cloudParts(b, flip);
    const g = b.build(false);
    g.children.forEach((m) => ((m as THREE.Mesh).material = cloudMat));
    g.position.set(x, y, z);
    g.scale.setScalar(s * 1.5);
    clouds.add(g);
  });
  scene.add(clouds);

  return {
    update(elapsed: number, light: Light, cameraX: number, skies: Skies) {
      time.value = onSteps(elapsed, 7);
      water.update(light);
      // Far enough off to travel with you, and always clear of the headline
      clouds.position.x = cameraX * 0.93 + Math.sin(elapsed * 0.02) * 1.5;
      clouds.visible = light.stars < 0.98;
      cloudMat.emissiveIntensity = 0.14 * (1 - light.stars);
      // They swell and darken with the weather, along with the painted ones behind them
      cloudMat.color.setHex(0xffffff).lerp(light.horizon, 0.2 + 0.5 * skies.grey).multiplyScalar((1 - 0.25 * skies.grey) * (1 - 0.45 * skies.storm));
      clouds.children.forEach((g, i) => g.scale.setScalar([3, 2.55, 2.7][i] * (0.9 + skies.clouds * 0.6)));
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

/** Boarded house with a pitched roof. `snowy` adds the parts seen up close at the last stop. */
export function buildCabin(b: Build, snowy: boolean) {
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
    if (snowy) b.box([len * 0.96, 0.17, d + 0.32], "snow", [cx + s * 0.04, cy + 0.18, 0], [0, 0, -s * pitch]);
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
  if (snowy) {
    b.box([0.36, 0.95, 0.36], "stone", [0.58, 2.62, -0.4]);
    b.box([0.46, 0.14, 0.46], "snow", [0.58, 3.14, -0.4]);
    b.box([1.1, 0.1, 0.6], "wood", [0.56, 0.34, d / 2 + 0.32]);
    b.box([0.9, 0.1, 0.36], "wood", [0.56, 0.17, d / 2 + 0.68]);
    b.prism(0.06, 0.08, 0.18, 6, "lamp", [1.0, y0 + 1.0, d / 2 + 0.12]);
    b.prism(0.02, 0.12, 0.08, 6, "iron", [1.0, y0 + 1.13, d / 2 + 0.12]);
  }
  ([-1, 0, 1] as const).forEach((sx) =>
    ([-1, 1] as const).forEach((sz) => b.prism(0.06, 0.07, 0.9, 6, "bark", [sx * (w / 2 - 0.12), 0, sz * (d / 2 - 0.12)]))
  );
}
