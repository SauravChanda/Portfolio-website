import * as THREE from "three";
import { hash2, smoothstep } from "@/lib/world/kit";

/**
 * The world too far away to walk to, painted once into a cube map when the page opens: three ranges of
 * mountains (modelled, then flattened into the picture) and a plain all the way round, wisps of high cloud, and the Milky Way. No picture files.
 *
 * The cube holds no colours, only what is where, so that one painting serves every hour and all weather.
 * The sky (see sky.ts) colours it in.
 *
 *   alpha 1, land:  red = lit from the left, green = haze in front of it, blue = how high up its slope
 *   alpha 0, sky:   red = wisps, green = Milky Way
 */
const painting = /* glsl */ `
varying vec3 vDir;
float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1137, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 d = normalize(vDir);
  float el = d.y / max(length(d.xz), 0.001);
  vec4 sky = vec4(0.0);

  // Wisps, combed out by the wind high up
  if (d.y > 0.02) {
    vec2 q = d.xz / (d.y + 0.16);
    q = mat2(0.82, 0.57, -0.57, 0.82) * q;
    float bend = n3(vec3(q * 0.7, 2.0)) * 1.6;
    float comb = n3(vec3(q.x * 0.9 + bend, q.y * 5.2 + bend * 2.0, 5.0)) * 0.6 + n3(vec3(q.x * 2.2 + bend, q.y * 13.0, 9.0)) * 0.4;
    sky.r = smoothstep(0.46, 0.86, comb) * smoothstep(0.42, 0.72, n3(vec3(q * 0.62, 14.0)));
  }
  // The Milky Way: a leaning band, brighter in the middle, with dark lanes
  vec3 pole = normalize(vec3(0.72, 0.52, 0.46));
  float off = dot(d, pole) + (n3(d * 3.0) - 0.5) * 0.16;
  float band = exp(-off * off * 26.0);
  float lane = smoothstep(0.35, 0.62, n3(d * 7.0 + 4.0) * 0.6 + n3(d * 17.0) * 0.4 + abs(off) * 1.2);
  sky.g = band * (0.35 + 0.65 * lane) * (0.6 + 0.6 * n3(d * 11.0 + 8.0));
  // The plain below, where nothing nearer is in the way
  if (el < 0.0) sky = vec4(0.5, 0.80 - smoothstep(0.0, -0.35, el) * 0.45, 0.0, 1.0);
  gl_FragColor = sky;
}`;

/** How the mountains are written down. */
const relief = {
  vertex: /* glsl */ `
attribute vec2 aSlope;
uniform float uRise, uHaze;
varying vec3 vNote;
void main() {
  vNote = vec3(aSlope.x, uHaze + 0.22 * (1.0 - smoothstep(0.0, uRise * 0.35, position.y)), aSlope.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  fragment: "varying vec3 vNote;\nvoid main() { gl_FragColor = vec4(clamp(vNote, 0.0, 1.0), 1.0); }",
};

/** Smooth noise round a circle, so that a range closes behind you without a seam. */
function round(turn: number, often: number, z: number, seed: number) {
  const x = Math.cos(turn) * often + 20;
  const y = Math.sin(turn) * often + 20;
  const at = (a: number, b: number, c: number) => {
    const i = Math.floor(a), j = Math.floor(b);
    const u = smoothstep(0, 1, a - i), v = smoothstep(0, 1, b - j);
    const h = (p: number, q: number) => hash2(p + c * 57 + seed * 13, q + c * 31);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
  const k = Math.floor(z);
  const w = smoothstep(0, 1, z - k);
  return at(x, y, k) * (1 - w) + at(x, y, k + 1) * w;
}
const ridge = (n: number) => 1 - Math.abs(n * 2 - 1);

/**
 * One range all the way round, `far` metres off, `deep` metres from front to back. The shape is fine and its light runs
 * smoothly over it, so that where light meets shade, and snow meets rock, the edge follows spurs and gullies. With
 * large flat facets it followed the triangles instead.
 */
function range(far: number, deep: number, rise: number, seed: number, wild: boolean) {
  const around = wild ? 900 : 600;
  const rows = 18;
  const height = (turn: number, row: number) => {
    const t = row / rows;
    // Up from the plain, highest two thirds of the way back
    const across = Math.sin(Math.min(1, t * 0.78) * Math.PI);
    const group = 0.3 + 0.7 * smoothstep(0.3, 0.7, round(turn, 1.6, 0.5, seed + 9));
    const n = wild
      ? 0.58 * ridge(round(turn, 7, t * 2.2, seed)) + 0.26 * ridge(round(turn, 17, t * 4.5, seed + 3)) + 0.12 * ridge(round(turn, 40, t * 9, seed + 5)) + 0.04 * round(turn, 110, t * 20, seed + 7)
      : 0.7 * round(turn, 6, t * 1.6, seed) + 0.27 * round(turn, 15, t * 3, seed + 3) + 0.03 * round(turn, 90, t * 12, seed + 5);
    return rise * across * group * (0.12 + 0.88 * Math.pow(n, wild ? 1.6 : 1));
  };
  const pos: number[] = [];
  const index: number[] = [];
  for (let k = 0; k <= rows; k++)
    for (let i = 0; i < around; i++) {
      const turn = ((i + (k & 1) * 0.5) / around) * Math.PI * 2;
      const off = far + (k / rows) * deep;
      pos.push(Math.sin(turn) * off, height(turn, k) - 0.02 * far * (k === 0 ? 1 : 0), Math.cos(turn) * off);
      if (k === rows) continue;
      const a = k * around + i;
      const b = k * around + ((i + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const normal = g.attributes.normal;
  const slope: number[] = [];
  const n = new THREE.Vector3();
  const left = new THREE.Vector3();
  for (let i = 0; i < normal.count; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    n.fromBufferAttribute(normal, i);
    if (n.y < 0) n.negate();
    // Which side is left, seen from the middle
    left.set(z, 0, -x).normalize();
    // Snow keeps to the gentler slopes, and slides off the steep ones
    slope.push(0.5 + 0.9 * n.dot(left), wild ? y / rise + (n.y - 0.67) * 0.6 : 0);
  }
  g.setAttribute("aSlope", new THREE.Float32BufferAttribute(slope, 2));
  return g;
}

/** Paints the cube. Done once: from then on it costs one look-up per pixel of sky. */
export function paintBackdrop(renderer: THREE.WebGLRenderer, size: number) {
  const target = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const stage = new THREE.Scene();
  const trash: { dispose: () => void }[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    stage.add(mesh);
    trash.push(g, m);
  };
  add(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.ShaderMaterial({
      vertexShader: "varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: painting,
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
    }),
    -1
  );
  // Snow peaks at the back, blue ranges before them, wooded hills in front
  (
    [[820, 420, 215, 2, true, 0.5], [520, 230, 92, 5, true, 0.34], [330, 120, 27, 8, false, 0.18]] as const
  ).forEach(([far, deep, rise, seed, wild, haze], i) =>
    add(
      range(far, deep, rise, seed, wild),
      new THREE.ShaderMaterial({
        vertexShader: relief.vertex,
        fragmentShader: relief.fragment,
        uniforms: { uRise: { value: rise }, uHaze: { value: haze } },
        side: THREE.DoubleSide,
      }),
      i
    )
  );
  const eye = new THREE.CubeCamera(0.1, 3000, target);
  eye.updateMatrixWorld();
  eye.update(renderer, stage);
  trash.forEach((d) => d.dispose());
  return target;
}
