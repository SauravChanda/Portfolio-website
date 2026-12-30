import * as THREE from "three";

/**
 * What water looks like up close: in a glass tank, and pouring into it. Only how light each spot
 * is matters here. The colours come from the air, like those of the lake (see `far` in pixel-renderer.ts), so it always matches.
 */
export interface Wet {
  uTime: { value: number };
  /** Darker by night. */
  uDim: { value: number };
  /** The light in the foot of the tank, 0 to 1. */
  uGlow: { value: number };
}

/** The mark that tells the renderer to paint it in the colours of the air. */
const KIND = "0.16";
const NOISE = /* glsl */ `
#define KIND ${KIND}
float wHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
}
// Lit from below, water is aqua whatever the sky does, and lighter the closer to the light. The renderer leaves these colours as they are
vec4 shown(vec3 c, float high) {
  vec3 plain = c * uDim;
  if (uGlow < 0.02) return vec4(plain, KIND);
  float light = dot(c, vec3(0.30, 0.55, 0.15));
  float near = 1.0 - smoothstep(0.02, 0.95, high);
  float t = clamp(light * 1.9 + near * 0.42 + step(high, 0.05), 0.0, 1.0);
  vec3 lit = t < 0.34 ? vec3(0.016, 0.150, 0.190) : t < 0.52 ? vec3(0.030, 0.270, 0.310) : t < 0.74 ? vec3(0.090, 0.450, 0.470) : t < 0.93 ? vec3(0.300, 0.720, 0.680) : vec3(0.68, 0.94, 0.85);
  return vec4(mix(plain, lit, uGlow), uGlow > 0.5 ? 0.12 : KIND);
}
const vec3 DEEP = vec3(0.022, 0.105, 0.155), BODY = vec3(0.075, 0.27, 0.36), LIGHT = vec3(0.22, 0.50, 0.58), FOAM = vec3(0.72, 0.86, 0.84);
`;

const make = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader: `uniform float uTime, uDim, uGlow;\n${NOISE}\n${fragmentShader}`, uniforms, side: THREE.DoubleSide, ...extra });

const WAVE = /* glsl */ `
uniform float uTime, uHigh, uStir;
// The surface leans to and fro, and is choppy while something is going on
float wave(vec2 p) {
  return (p.x * sin(uTime * 2.3) + p.y * cos(uTime * 1.9)) * (0.035 + 0.075 * uStir)
    + sin(p.x * 13.0 + uTime * 6.0) * sin(p.y * 11.0 - uTime * 5.0) * 0.022 * uStir;
}`;

/** Water in a round tank: its side, its surface, and what pours in from the lid. `r` and `high` are those of the glass. */
export function tankWater(r: number, high: number, wet: Wet) {
  const u = { ...wet, uHigh: { value: 0.5 }, uStir: { value: 0 } };
  const side = new THREE.CylinderGeometry(r, r, 1, 36, 1, true).translate(0, 0.5, 0);
  const body = make(
    /* glsl */ `${WAVE}
varying vec3 vAt, vN, vEye;
varying float vTop;
void main() {
  vTop = uHigh + wave(position.xz);
  vec3 p = vec3(position.x, position.y * vTop, position.z);
  vAt = p;
  vec4 m = modelViewMatrix * vec4(p, 1.0);
  vN = normalMatrix * normal;
  vEye = -m.xyz;
  gl_Position = projectionMatrix * m;
}`,
    /* glsl */ `
uniform float uStir;
varying vec3 vAt, vN, vEye;
varying float vTop;
void main() {
  float turn = atan(vAt.x, vAt.z);
  float face = abs(dot(normalize(vN), normalize(vEye)));
  float under = vTop - vAt.y;
  // Lighter towards the top and where one looks straight through
  vec3 c = mix(DEEP, BODY * 0.72, smoothstep(0.9, 0.0, under) * 0.8 + 0.2);
  c = mix(c * 0.62, c, smoothstep(0.12, 0.62, face));
  // Nets of light drift down through it
  float net = abs(wNoise(vec2(turn * 3.2 + uTime * 0.25, vAt.y * 5.0 + uTime * 0.35)) - 0.5) + abs(wNoise(vec2(turn * 5.1 - uTime * 0.3, vAt.y * 7.0)) - 0.5) * 0.6;
  c = mix(c, LIGHT * 0.62, (1.0 - smoothstep(0.05, 0.085, net)) * 0.8 * smoothstep(0.75, 0.1, under));
  // Bubbles, few at rest and many while it runs
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 g = vec2(turn * (4.0 + fk * 2.0), vAt.y * (6.0 + fk * 3.0) - uTime * (1.5 + fk * 0.9));
    vec2 cell = floor(g);
    float luck = wHash(cell + 7.0 + fk * 31.0);
    if (luck > 0.93 - 0.36 * uStir) {
      float size = 0.15 + 0.17 * wHash(cell + 3.0);
      float far = length((fract(g) - 0.5 - (wHash(cell + 11.0) - 0.5) * 0.4) * vec2(1.0, 0.9));
      if (far < size) c = far > size * 0.55 ? FOAM * 0.8 : LIGHT;
    }
  }
  // A bright line where it meets the glass
  if (under < 0.035 + 0.03 * uStir * wNoise(vec2(turn * 6.0, uTime * 4.0))) c = FOAM;
  gl_FragColor = shown(c, vAt.y);
}`,
    u
  );
  const disc = new THREE.CircleGeometry(r * 0.985, 36).rotateX(-Math.PI / 2);
  // Rings of points, so that the surface can bend
  const rings = new THREE.RingGeometry(0.001, r * 0.99, 36, 5).rotateX(-Math.PI / 2);
  disc.dispose();
  const top = make(
    /* glsl */ `${WAVE}
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, uHigh + wave(position.xz) - 0.004, position.z, 1.0);
}`,
    /* glsl */ `
uniform float uStir;
varying vec2 vAt;
void main() {
  float d = length(vAt) / ${r.toFixed(3)};
  float n = wNoise(vAt * 7.0 + uTime * 0.7) + 0.5 * wNoise(vAt * 15.0 - uTime);
  vec3 c = LIGHT * 1.1;
  if (n > 0.92) c = mix(LIGHT, FOAM, 0.55);
  if (n < 0.5) c = LIGHT * 0.72;
  // Rings run outwards from where it pours in
  if (uStir > 0.08 && sin(d * 21.0 - uTime * 9.0) > 0.55) c = FOAM;
  if (uStir > 0.08 && d < 0.2 + 0.08 * wNoise(vec2(atan(vAt.x, vAt.y) * 3.0, uTime * 6.0))) c = FOAM * 1.05;
  if (d > 0.9) c = FOAM * 1.1;
  gl_FragColor = shown(c, 0.5);
}`,
    u
  );
  const jetU = { ...wet, uFrom: { value: high }, uTo: { value: 0.3 }, uWide: { value: 0 } };
  const jetShape = new THREE.CylinderGeometry(1, 1, 1, 10, 6, true).translate(0, 0.5, 0);
  const jet = make(
    /* glsl */ `
uniform float uTime, uFrom, uTo, uWide;
varying vec2 vAt;
void main() {
  float y = mix(uTo, uFrom, position.y);
  float w = uWide * (0.8 + 0.35 * (1.0 - position.y) + 0.12 * sin(y * 18.0 + uTime * 20.0));
  vAt = vec2(atan(position.x, position.z), y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * w, y, position.z * w, 1.0);
}`,
    /* glsl */ `
varying vec2 vAt;
void main() {
  float n = wNoise(vec2(vAt.x * 2.6, vAt.y * 4.0 + uTime * 9.0));
  vec3 c = n > 0.62 ? FOAM : n > 0.34 ? LIGHT * 1.25 : BODY * 1.3;
  gl_FragColor = shown(c, vAt.y);
}`,
    jetU
  );
  // Of the glass only its edges are to be seen, and two strips of sky on it. The rest is left open, so that one looks through
  const pane = new THREE.CylinderGeometry(r + 0.03, r + 0.03, high, 40, 1, true).translate(0, high / 2, 0);
  const glass = make(
    /* glsl */ `
varying vec3 vN, vEye;
varying float vUp;
void main() {
  vec4 m = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vEye = -m.xyz;
  vUp = position.y / ${high.toFixed(3)};
  gl_Position = projectionMatrix * m;
}`,
    /* glsl */ `
varying vec3 vN, vEye;
varying float vUp;
void main() {
  vec3 n = normalize(vN), e = normalize(vEye);
  // How far to the side it lies, as one sees it, from -1 to 1
  float x = dot(n, normalize(cross(vec3(0.0, 1.0, 0.0), e)));
  // Glass shows more of the sky the flatter one looks at it: nothing in the middle, all of it at the sides. In dots, so that
  // one still sees through
  ivec2 px = ivec2(mod(floor(gl_FragCoord.xy * 0.5), 4.0));
  int xr = px.x ^ px.y;
  float grain = (float(((xr & 1) << 3) | ((px.y & 1) << 2) | (xr & 2) | ((px.y & 2) >> 1)) + 0.5) / 16.0;
  bool edge = abs(x) > 0.965 || pow(abs(x), 24.0) * 0.8 > grain;
  float lean = x + (vUp - 0.5) * 0.10;
  bool strip = gl_FrontFacing && ((abs(lean + 0.52) < 0.055 && vUp > 0.10 && vUp < 0.86) || (abs(lean + 0.36) < 0.022 && vUp > 0.34 && vUp < 0.92));
  if (!edge && !strip) discard;
  gl_FragColor = vec4(FOAM * (strip ? 1.25 : 0.85) * uDim, ${KIND});
}`,
    { ...wet }
  );
  const group = new THREE.Group();
  const meshes = [new THREE.Mesh(side, body), new THREE.Mesh(rings, top), new THREE.Mesh(jetShape, jet), new THREE.Mesh(pane, glass)];
  meshes.forEach((m) => {
    m.frustumCulled = false;
    m.userData.background = true;
    group.add(m);
  });
  return {
    group,
    /** How full it is, how much it is stirred, and how much pours in, 0 to 1 each. */
    set(level: number, stir: number, pours: number) {
      u.uHigh.value = Math.max(0.05, level * high);
      u.uStir.value = stir;
      jetU.uTo.value = u.uHigh.value;
      jetU.uWide.value = 0.075 * pours;
      meshes[2].visible = pours > 0.05;
    },
    dispose() {
      [side, rings, jetShape, pane, body, top, jet, glass].forEach((d) => d.dispose());
    },
  };
}
