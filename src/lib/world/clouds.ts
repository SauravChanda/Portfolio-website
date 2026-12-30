import * as THREE from "three";
import { lerp, seeded } from "@/lib/world/kit";

/**
 * Heaped clouds, the way they are painted for animation: many round puffs piled into uneven towers, each with a light side
 * and a shaded one, on a flat and slightly ragged base, with a few scraps torn off beside it.
 *
 * A handful of shapes are painted once, when the page opens, into one picture with a cell for each. It holds no colours but
 * which way every spot faces, so that the sky (see sky.ts) can light them from wherever the sun is, at any hour.
 *
 *   red, green = which way it faces, sideways and up;  blue = height over the base;  alpha = cloud or not
 */
export const CLOUDS = { across: 4, down: 2, /** Of these the last few are low and long, for the horizon. */ low: 3 };
/** One cell shows this much, in units of half a cloud's width: from -SPAN to SPAN, and from -UNDER to TALL. */
export const CELL = { span: 1.16, under: 0.2, tall: 1.12 };
const MOST = 56;

const paint = /* glsl */ `
varying vec2 vAt;
uniform vec4 uPuffs[${MOST}];
uniform float uSeed, uTop;
float h1(float n) { return fract(sin(n * 127.1 + uSeed) * 43758.5453); }
float n1(float x) { float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
void main() {
  vec2 p = vAt;
  vec4 out4 = vec4(0.5, 0.5, 0.0, 0.0);
  // From the back to the front: whatever comes later lies over what was there
  for (int i = 0; i < ${MOST}; i++) {
    vec4 c = uPuffs[i];
    if (c.z <= 0.0) continue;
    vec2 d = p - c.xy;
    float turn = atan(d.y, d.x);
    // Its outline has bumps of its own, smaller than itself
    float lobes = 3.0 + floor(h1(c.w) * 3.0);
    float bump = abs(sin(turn * lobes * 0.5 + h1(c.w + 3.0) * 6.28));
    float r = c.z * (0.90 + 0.15 * bump);
    float far = length(d) / r;
    if (far > 1.0) continue;
    // Flat below, a little ragged
    float ground = -0.02 - 0.05 * n1(p.x * 5.0 + 9.0) - 0.03 * n1(p.x * 17.0) + 0.10 * p.x * p.x;
    if (p.y < ground) continue;
    vec2 own = d / r + vec2(cos(turn), sin(turn)) * (bump - 0.6) * 0.34 * far;
    // The heap as a whole has a light and a dark side as well
    vec2 whole = vec2(p.x * 0.85, p.y / uTop * 1.7 - 0.85);
    vec2 n = own * 0.72 + whole * 0.40;
    n /= max(1.0, length(n));
    out4 = vec4(n * 0.5 + 0.5, clamp((p.y - ground) / uTop, 0.0, 1.0), 1.0);
  }
  gl_FragColor = out4;
}`;

type Puff = [number, number, number, number];

/** Where the puffs of one cloud are. `low` ones are long and have no towers. */
function heap(seed: number, low: boolean, turned: boolean): { puffs: Puff[]; top: number } {
  const rand = seeded(seed);
  const puffs: Puff[] = [];
  const put = (x: number, y: number, r: number) => puffs.push([x, y, r, rand() * 90]);
  const side = turned ? -1 : 1;
  // One tower that is the highest by far, a second one beside it, and shoulders that run out flat
  const towers: [number, number, number][] = low
    ? [[side * 0.3, 0.20 + rand() * 0.08, 0.17], [-side * 0.32, 0.13 + rand() * 0.06, 0.14]]
    : [[side * (0.12 + rand() * 0.22), 0.72 + rand() * 0.16, 0.25], [-side * (0.34 + rand() * 0.14), 0.36 + rand() * 0.14, 0.2]];
  towers.reverse().forEach(([x, tall, r]) => {
    // Stacked from the top down, each row closer to the eye and a little wider, and every puff well into its neighbours
    const rows = Math.max(1, Math.round(tall / (r * 0.75)));
    for (let k = 0; k < rows; k++) {
      const t = k / rows;
      const y = lerp(tall - r * 0.7, 0.06, t);
      const many = k === 0 ? 1 : k === 1 ? 2 : 3;
      for (let i = 0; i < many; i++) {
        const out = many === 1 ? 0 : (i / (many - 1) - 0.5) * 2;
        put(x + out * r * (0.62 + 0.55 * t) + (rand() - 0.5) * r * 0.35, y - Math.abs(out) * r * 0.32 + (rand() - 0.5) * r * 0.3, r * (0.74 + rand() * 0.3) * (many === 1 ? 0.95 : 0.86));
      }
      // Small ones along its outline
      ([-1, 1] as const).forEach((s) => rand() < 0.75 && put(x + s * r * (0.95 + 0.6 * t), y + r * 0.1, r * (0.3 + rand() * 0.16)));
    }
  });
  // The foot: large and small by turns, and further to the front the lower they are, so that it is no string of beads
  const base = low ? 6 : 7;
  for (let i = 0; i < base; i++) {
    const x = ((i + 0.5 + (rand() - 0.5) * 0.7) / base - 0.5) * 1.72;
    const edge = Math.sqrt(Math.max(0, 1 - x * x));
    const r = (low ? 0.12 : 0.17) * (0.4 + 0.7 * edge) * (i % 2 ? 0.72 : 1.18) * (0.85 + rand() * 0.35);
    put(x, r * (i % 2 ? 0.95 : 0.3), r);
    if (rand() < 0.6) put(x + r * (0.5 + rand() * 0.5), r * 0.12, r * (0.45 + rand() * 0.25));
  }
  // Closes whatever gap is left
  for (let i = 0; i < 4; i++) puffs.unshift([(i - 1.5) * 0.4, 0.05, low ? 0.13 : 0.24, rand() * 90]);
  // A scrap or two torn off beside it
  put(side * 1.02, 0.1 + rand() * 0.1, 0.035);
  put(-side * 1.04, 0.05, 0.028);
  const all = puffs.slice(0, MOST);
  return { puffs: all, top: Math.max(...all.map(([, y, r]) => y + r)) };
}

/** Paints them, once. */
export function paintClouds(renderer: THREE.WebGLRenderer, size: number) {
  const target = new THREE.WebGLRenderTarget(CLOUDS.across * size, CLOUDS.down * Math.round((size * (CELL.under + CELL.tall)) / (CELL.span * 2)), { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const uniforms = { uPuffs: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uSeed: { value: 0 }, uTop: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 vAt;\nvoid main() { vAt = vec2(position.x * ${CELL.span.toFixed(3)}, mix(-${CELL.under.toFixed(3)}, ${CELL.tall.toFixed(3)}, position.y * 0.5 + 0.5)); gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: paint,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(quad);
  const eye = new THREE.Camera();
  const before = renderer.getRenderTarget();
  const cleared = renderer.autoClear;
  renderer.autoClear = false;
  const count = CLOUDS.across * CLOUDS.down;
  const w = target.width / CLOUDS.across;
  const h = target.height / CLOUDS.down;
  for (let i = 0; i < count; i++) {
    const { puffs, top } = heap(5 + i * 31, i >= count - CLOUDS.low, i % 2 === 1);
    uniforms.uPuffs.value.forEach((v, k) => (puffs[k] ? v.set(...puffs[k]) : v.set(0, 0, 0, 0)));
    uniforms.uSeed.value = i * 7.3;
    uniforms.uTop.value = top;
    target.viewport.set((i % CLOUDS.across) * w, Math.floor(i / CLOUDS.across) * h, w, h);
    renderer.setRenderTarget(target);
    renderer.render(stage, eye);
  }
  target.viewport.set(0, 0, target.width, target.height);
  renderer.setRenderTarget(before);
  renderer.autoClear = cleared;
  quad.geometry.dispose();
  material.dispose();
  return target;
}
