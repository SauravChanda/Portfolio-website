import * as THREE from "three";
import { MARKS, marking } from "@/lib/world/elements";
import { CODE_FONT as CODE, screenCanvas, SIGN_FONT as SIGN, SIGN_SIZE } from "@/lib/world/kit";
import { groundHeight } from "@/lib/world/terrain";

/**
 * Marks in the world that show what a click would do, at the very place where it would happen. Every scene has one of its
 * own. They are meant to be noticed and not looked at: lines one pixel wide, see-through, laid over the finished picture
 * like light, and hidden by whatever stands in front of them.
 */
const vertexShader = /* glsl */ `
attribute vec2 aPlace;
uniform float uTall, uLeast;
varying vec2 vP;
varying float vDeep;
void main() {
  vP = aPlace;
  // Words are never drawn smaller than they can be read, in pixels for each metre
  float drawn = projectionMatrix[1][1] * uTall * 0.5 / max(0.1, -(modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z);
  vec4 at = modelViewMatrix * vec4(position * clamp(uLeast / drawn, 1.0, 1.8), 1.0);
  vDeep = at.z;
  gl_Position = projectionMatrix * at;
}
`;
/** `shape` declares `paint`, which gives a colour and how solid it is. */
const fragment = (shape: string) => /* glsl */ `
uniform highp sampler2D tSurface;
uniform float uNight, uPale, uOpacity, uLean;
varying vec2 vP;
varying float vDeep;
// Cream is brighter than anything at night, so it needs less there
float by(float day, float night) { return mix(day, night, uNight); }
const vec3 CREAM = vec3(1.0, 0.98, 0.93), GOLD = vec3(1.0, 0.79, 0.30), INK = vec3(0.13, 0.20, 0.25);
vec4 over(vec4 top, vec4 under) {
  float a = top.a + under.a * (1.0 - top.a);
  return a > 0.0 ? vec4((top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / a, a) : vec4(0.0);
}
${shape}
void main() {
  vec4 s = texelFetch(tSurface, ivec2(gl_FragCoord.xy), 0);
  // Lying on the ground, it shows through blades of grass
  if (vDeep < -(s.z + s.w) - uLean) discard;
  gl_FragColor = paint(vP);
  gl_FragColor.a *= uOpacity;
  if (gl_FragColor.a < 0.004) discard;
}
`;

const RING = fragment(/* glsl */ `
uniform float uR, uShare, uRipple;
float line(vec2 p, float r, float wide) { return step(abs(length(p) - r), wide); }
vec4 paint(vec2 p) {
  float d = length(p), wide = max(fwidth(d) * 0.55, 0.008);
  // On snow by day there is nothing brighter to draw with
  vec3 tint = mix(CREAM, INK, uPale);
  vec4 c = vec4(tint, d < uR ? by(0.17, 0.08) : 0.0);
  // A breath of shade under the line, for pale sand
  c = over(vec4(INK, by(0.30, 0.12) * (1.0 - uPale) * line(p + dFdy(p), uR, wide)), c);
  float round = atan(p.x, p.y) / 6.28319 + 0.5;
  vec4 on = vec4(round < uShare ? GOLD : tint, (round < uShare ? 0.95 : by(0.92, 0.55)) * line(p, uR, wide));
  c = over(on, c);
  // One ripple outwards where it was clicked
  return over(vec4(tint, by(0.7, 0.4) * (1.0 - uRipple) * step(0.001, uRipple) * line(p, uR * (1.0 + uRipple * 0.75), wide)), c);
}`);

const FRAME = fragment(/* glsl */ `
uniform vec2 uHalf;
uniform float uArm, uSet;
float corner(vec2 p, vec2 px) {
  vec2 q = uHalf - abs(p);
  if (min(q.x, q.y) < 0.0) return 0.0;
  return float((q.x < px.x * 1.05 && q.y < uArm) || (q.y < px.y * 1.05 && q.x < uArm));
}
vec4 paint(vec2 p) {
  vec2 px = fwidth(p);
  vec3 tint = mix(CREAM, GOLD, uSet);
  vec4 c = vec4(tint, by(0.10, 0.05));
  c = over(vec4(INK, by(0.34, 0.12) * corner(p + dFdy(p), px)), c);
  return over(vec4(tint, by(0.95, 0.62) * corner(p, px)), c);
}`);

const SHEET = fragment(/* glsl */ `
uniform sampler2D tSheet;
vec4 paint(vec2 p) {
  vec4 t = texture2D(tSheet, p);
  return over(vec4(INK, step(0.42, t.r)), vec4(CREAM, by(0.78, 0.58) * step(0.5, t.g)));
}`);

function mark<U extends Record<string, THREE.IUniform>>(geo: THREE.BufferGeometry, fragmentShader: string, uniforms: U, lean = 0.03) {
  const u = { ...marking.uniforms, uOpacity: { value: 0 }, uLean: { value: lean }, uLeast: { value: 0 }, ...uniforms };
  const mat = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.layers.set(MARKS);
  // Not one of the built things, which get outlines
  mesh.userData.background = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  marking.all.add(mesh);
  return {
    mesh,
    u,
    /** How far it has faded in, 0 to 1. */
    show(k: number) {
      u.uOpacity.value = k;
      mesh.visible = k > 0.02;
    },
    dispose() {
      marking.all.delete(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}

const AROUND = 40;
/** From its middle outwards, as shares of its radius, with room for the ripple. */
const STEPS = [0, 0.6, 1, 1.4, 1.8];

export interface RingLook {
  x: number;
  z: number;
  r: number;
  /** How far it has faded in, 0 to 1. */
  shown: number;
  /** How much of it is gold, 0 to 1. */
  share?: number;
  /** How far the ripple of a click has got, 0 to 1. */
  ripple?: number;
}

/** A circle that lies on the ground, whatever the ground does. */
export function groundRing(parent: THREE.Object3D) {
  const n = STEPS.length * AROUND;
  const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
  const place = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
  const index: number[] = [];
  for (let k = 0; k < STEPS.length - 1; k++)
    for (let i = 0; i < AROUND; i++) {
      const a = k * AROUND + i;
      const b = k * AROUND + ((i + 1) % AROUND);
      index.push(a, a + AROUND, b, b, a + AROUND, b + AROUND);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", pos);
  geo.setAttribute("aPlace", place);
  geo.setIndex(index);
  const m = mark(geo, RING, { uR: { value: 1 }, uShare: { value: 0 }, uRipple: { value: 0 } }, 0.22);
  parent.add(m.mesh);
  let was = "";
  return {
    draw({ x, z, r, shown, share = 0, ripple = 0 }: RingLook) {
      m.show(shown);
      if (!m.mesh.visible) return;
      m.u.uR.value = r;
      m.u.uShare.value = share;
      m.u.uRipple.value = ripple < 1 ? ripple : 0;
      const now = `${x.toFixed(3)} ${z.toFixed(3)} ${r}`;
      if (now === was) return;
      was = now;
      STEPS.forEach((s, k) => {
        for (let i = 0; i < AROUND; i++) {
          const a = (i / AROUND) * Math.PI * 2;
          const dx = Math.sin(a) * s * r;
          const dz = Math.cos(a) * s * r;
          pos.setXYZ(k * AROUND + i, x + dx, groundHeight(x + dx, z + dz) + 0.03, z + dz);
          place.setXY(k * AROUND + i, dx, dz);
        }
      });
      pos.needsUpdate = place.needsUpdate = true;
    },
    dispose: m.dispose,
  };
}

function plane(w: number, h: number, place: (x: number, y: number) => [number, number]) {
  const geo = new THREE.PlaneGeometry(w, h);
  const p = geo.attributes.position;
  geo.setAttribute("aPlace", new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => place(p.getX(i), p.getY(i))).flat(), 2));
  return geo;
}

/** The four corners of an upright frame. */
export function cornerFrame(w: number, h: number, arm: number) {
  return mark(plane(w, h, (x, y) => [x, y]), FRAME, { uHalf: { value: new THREE.Vector2(w / 2, h / 2) }, uArm: { value: arm }, uSet: { value: 0 } });
}

/** A small sheet with a word on it, that floats. With a tail it is something said. */
export function wordSheet(w: number, h: number, size: number, font: "sign" | "code", tail = 0) {
  const PX = 80;
  const W = Math.round(w * PX);
  const H = Math.round((h + tail) * PX);
  const { ctx, tex } = screenCanvas(W, H, 3);
  tex.colorSpace = THREE.NoColorSpace;
  const m = mark(plane(w, h + tail, (x, y) => [x / w + 0.5, y / (h + tail) + 0.5]), SHEET, { tSheet: { value: tex }, uLeast: { value: 11.5 / size } });
  return {
    ...m,
    write(word: string) {
      const c = ctx;
      // Green is paper, and red is ink
      c.globalCompositeOperation = "source-over";
      c.fillStyle = "#000";
      c.fillRect(0, 0, W, H);
      c.fillStyle = "#0f0";
      c.fillRect(0, 0, W, h * PX);
      if (tail) [0.7, 0.35].forEach((k, i) => c.fillRect(W / 2 - tail * PX * k, h * PX + (i * tail * PX) / 2, tail * PX * k * 2, (tail * PX) / 2));
      c.globalCompositeOperation = "lighter";
      c.fillStyle = "#f00";
      c.font = `700 ${size * PX * (font === "sign" ? SIGN_SIZE : 1)}px ${font === "sign" ? SIGN : CODE}`;
      c.textAlign = "center";
      c.letterSpacing = font === "sign" ? "1px" : "0px";
      c.textBaseline = "middle";
      c.fillText(word, W / 2, (h * PX) / 2 + size * PX * (font === "sign" ? 0 : 0.02));
      tex.needsUpdate = true;
    },
    dispose() {
      tex.dispose();
      m.dispose();
    },
  };
}
