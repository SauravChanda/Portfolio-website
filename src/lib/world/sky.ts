import * as THREE from "three";
import { CELL, CLOUDS } from "@/lib/world/clouds";
import type { Light } from "@/lib/world/journey";
import type { Skies } from "@/lib/world/weather";

/** One lightning strike: how bright it is now, its shape, and how far beside the middle of the view it is. */
export interface Strike {
  flash: number;
  shape: number;
  aside: number;
}

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const frag = /* glsl */ `
varying vec3 vDir;
uniform vec3 uTop, uHorizon, uSun, uSunDir;
uniform float uGlow, uStars, uAurora, uTime, uTall, uFacing;
uniform samplerCube uFar;
uniform sampler2D uShapes;
uniform float uSnowy, uMurk, uFromLeft;
uniform float uDusk, uCover, uGrey, uStorm, uFlash, uBolt, uBoltAt, uDrift, uVeiled;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// How light the lowest clouds are against the air round them: top, middle and underside
const vec3 LOWEST = vec3(1.25, 1.05, 0.93);

// Heaped clouds in five depths, the nearest highest up and largest. Their shapes are painted beforehand (see clouds.ts), and
// here they get their light: four flat tones, by which way each puff faces. As the cover grows more of them appear, they
// swell, and in the end they lie over one another in front of a grey sheet
vec3 heaps(vec3 col, float az, float el) {
  // Heights are measured on a flat wall ahead, so nothing bends round the view
  float day = 1.0 - clamp(uDusk * 1.6, 0.0, 1.0);
  vec3 bright = mix(uHorizon, vec3(1.0), 0.62 * (1.0 - uGrey) * day) * (1.12 - 0.10 * uGrey + (0.30 + 1.0 * uGrey) * (1.0 - day));
  vec3 body = mix(uHorizon, uTop, 0.35) * mix(1.02, 0.82, uGrey);
  vec3 base = mix(uHorizon, uTop, 0.75) * mix(0.96, 0.60, uGrey);
  // After sunset the text is light, so the clouds behind it keep their glow for the horizon
  bright = mix(bright, body, 0.45 * (1.0 - day) * (1.0 - uGrey) * smoothstep(0.10, 0.22, el));
  float closed = smoothstep(0.65, 1.0, uCover);
  // The air low down, behind the mountains: pale behind dark slopes, and dark behind white ones. The clouds down there are
  // seen through a lot of it. They are small and flat, and have no dark undersides left, so that they stay lighter than any
  // slope in front of them and its outline is never lost
  vec3 strip = mix(uHorizon * mix(1.10, 1.26, 1.0 - day), mix(uHorizon, uTop, 0.72) * mix(0.78, 0.62, 1.0 - day), uSnowy);
  float covered = smoothstep(0.08, 0.45, uCover);
  col = mix(col, strip, covered * (1.0 - smoothstep(0.10, 0.22, el)) * (1.0 - uVeiled));
  // White stands out only against blue
  col = mix(col, mix(col, uTop, 0.55) * 0.93, covered * (1.0 - closed) * day * smoothstep(0.10, 0.30, el) * (1.0 - uVeiled));
  col = mix(col, mix(strip, body, smoothstep(0.16, 0.34, el)), closed * 0.85 * (1.0 - uVeiled));
  for (int j = 0; j < 5; j++) {
    float n = float(j);
    float often = 5.6 - 1.9 * n + 0.22 * n * n;
    float x = az * often + uDrift * (0.16 + 0.10 * n) + n * 17.3;
    for (int k = -1; k <= 1; k++) {
      float c = floor(x) + float(k);
      vec2 id = vec2(c, n * 7.0);
      float grow = smoothstep(0.0, 0.32, uCover * 1.27 - hash(id) * mix(1.35, 0.95, closed));
      if (grow < 0.04) continue;
      float wide = (0.46 + 0.34 * hash(id + 1.3)) * mix(0.6, 1.15, grow) * (1.0 + 0.3 * closed);
      vec2 at = vec2((x - c - 0.5 - (hash(id + 2.7) - 0.5) * 0.7) / wide, 0.0);
      float foot = 0.07 + 0.060 * n + 0.012 * n * n + (hash(id + 3.9) - 0.5) * (0.055 + 0.025 * n);
      at.y = (el - foot) * often / wide;
      at.y *= 1.12;
      // Most of the sky is nowhere near this cloud
      if (abs(at.x) > ${CELL.span.toFixed(3)} || at.y < -${CELL.under.toFixed(3)} || at.y > ${CELL.tall.toFixed(3)}) continue;
      float turned = hash(id + 6.1) < 0.5 ? -1.0 : 1.0;
      // Far off they are long and low
      float which = hash(id + 8.3);
      which = foot < 0.12 ? ${(CLOUDS.across * CLOUDS.down - CLOUDS.low).toFixed(1)} + floor(which * ${CLOUDS.low.toFixed(1)}) : floor(which * ${(CLOUDS.across * CLOUDS.down).toFixed(1)});
      vec2 cell = vec2(mod(which, ${CLOUDS.across.toFixed(1)}), floor(which / ${CLOUDS.across.toFixed(1)}));
      vec4 there = texture2D(uShapes, (cell + vec2(at.x * turned / ${(CELL.span * 2).toFixed(3)} + 0.5, (at.y + ${CELL.under.toFixed(3)}) / ${(CELL.under + CELL.tall).toFixed(3)})) / vec2(${CLOUDS.across.toFixed(1)}, ${CLOUDS.down.toFixed(1)}));
      if (there.a < 0.5) continue;
      vec2 facing = (there.rg * 2.0 - 1.0) * vec2(turned, 1.0);
      // Under a closed sky there is no side to be lit from. Only the large shapes are left
      facing = mix(facing, vec2(at.x * 0.5, there.b * 1.6 - 0.7), 0.55 * closed);
      // As on a ball, so that the edge between light and shade is a bow on every puff
      float lit = dot(vec3(facing, sqrt(max(0.0, 1.0 - dot(facing, facing)))), normalize(vec3(mix(0.42, -0.42, uFromLeft), 0.86, 0.42)));
      // The lowest part gets no sun at all
      lit -= 0.50 * (1.0 - smoothstep(0.0, 0.26, there.b));
      vec3 shade = mix(body, base, 0.5);
      vec3 paint = lit > 0.50 ? bright : lit > 0.10 ? body : lit > -0.32 ? shade : base;
      float near = smoothstep(0.09, 0.20, foot);
      vec3 low = mix(LOWEST, vec3(1.05, 1.0, 0.96), uSnowy);
      vec3 hazy = strip * (lit > 0.42 ? low.x : lit > -0.10 ? low.y : low.z);
      col = mix(col, mix(hazy, mix(paint, uHorizon, 0.24 - 0.07 * n), near), 1.0 - uVeiled);
    }
  }
  return col;
}

// A jagged line down the sky: how far sideways it has wandered at each height
float jag(float el, float seed) {
  return (noise(vec2(el * 9.0, seed)) - 0.5) * 0.30 + (noise(vec2(el * 31.0, seed + 5.0)) - 0.5) * 0.09;
}

// One hanging curtain. Three things move at once: the sheet sways and folds, fine rays run along it,
// and waves of brightness travel through, the way real northern lights do.
vec3 curtain(float az, float el, float base, float seed, float height, float pace) {
  float t = uTime * pace;
  float sway = sin(az * 3.1 + t * 0.40 + seed) * 0.024 + sin(az * 8.3 - t * 0.75 + seed * 2.0) * 0.013;
  float fold = (noise(vec2(az * 4.6 + t * 0.24 + seed, t * 0.13)) - 0.5) * 0.085;
  float d = el - (base + sway + fold);
  // Rays lean with the folds, so they bunch up and spread out as the sheet moves
  float along = az * 24.0 + fold * 70.0 + sway * 60.0 + seed * 7.0;
  float rays = 0.14 + 0.56 * noise(vec2(along - t * 1.1, t * 0.22)) + 0.38 * noise(vec2(along * 2.3 + t * 1.7, seed));
  rays = rays * rays * 1.9;
  float tall = height * (0.45 + 1.0 * rays * noise(vec2(az * 2.6 - t * 0.35, seed + t * 0.13)) + 0.35 * rays);
  // It thins out downwards. With a clean lower edge the dark below it looked like a hill
  float body = smoothstep(-0.085, 0.035, d) * exp(-max(d, 0.0) / tall);
  float wave = 0.45 + 0.9 * smoothstep(0.25, 0.8, noise(vec2(az * 1.9 - t * 0.5, seed * 3.0 + t * 0.09)));
  return vec3(0.16, 0.95, 0.60) * body * rays * wave;
}

// Mountains and plain from the cube map, coloured for the hour and the weather
vec3 faraway(vec3 col, vec4 land) {
  float lit = smoothstep(0.44, 0.56, mix(1.0 - land.r, land.r, uFromLeft));
  // Flat light under cloud
  lit = mix(lit, 0.5, uGrey * mix(0.7, 0.95, uDusk));
  vec3 rock = mix(uTop * 0.34, mix(uTop, uHorizon, 0.45) * 0.62, lit);
  vec3 white = mix(mix(uTop, uHorizon, 0.55) * 0.74, mix(uHorizon, vec3(1.0), 0.35) * 1.02, lit);
  // Without sun on them they are a good step darker than the sky, snow and all, or a peak could be a cloud
  float dull = smoothstep(0.08, 0.45, uCover) * (1.0 - uSnowy);
  white = mix(white, mix(uTop, uHorizon, 0.72) * mix(0.60, 0.80, lit), dull);
  float line = mix(0.46, -0.05, uSnowy);
  rock = mix(rock, white, step(line, land.b) * (uSnowy > 0.5 ? 1.0 : step(0.01, land.b)));
  float haze = clamp(land.g * (1.0 - 0.30 * dull) + uMurk, 0.0, 1.0);
  vec3 day = mix(rock * mix(1.0, 0.92, dull), mix(uHorizon, col, 0.5) * mix(1.0, 0.76, dull), haze);
  if (uSnowy > 0.5) day = mix(day, uHorizon * 1.12, 0.45 * (1.0 - uMurk));
  float night = smoothstep(0.45, 0.95, uDusk);
  if (night < 0.01) return day;
  // At night they stand dark against the glow behind them, each range a shade darker than the one after it. The moon
  // only picks out the snow, and never makes it brighter than the sky
  float back = clamp(land.g * 1.5 + uMurk * 0.6, 0.0, 1.0);
  vec3 body = uHorizon * mix(0.13, 0.42, back) * mix(0.86, 1.08, lit);
  vec3 snow = uHorizon * mix(mix(0.42, 0.74, lit), 0.40, dull) + uHorizon * 0.85 * uSnowy;
  body *= 1.0 - 0.18 * dull;
  vec3 dark = mix(body, snow, step(line, land.b) * (uSnowy > 0.5 ? 1.0 : step(0.01, land.b)));
  return mix(day, mix(dark, col, uMurk * 0.8), night);
}

void main() {
  vec3 d = normalize(vDir);
  vec4 there = textureCube(uFar, d);
  bool land = there.a > 0.5;
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uTop, 1.0 - exp(-h * 4.6));
  // The last light along the horizon at night, for the mountains to stand against
  col = mix(col, uHorizon, 0.72 * uDusk * uDusk * exp(-h * 7.0));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  // At dusk the glow stays down on the horizon, so the sky behind the headline is dark enough to read on
  float low = mix(1.0, exp(-max(d.y - 0.07, 0.0) * 9.0), clamp(uDusk * 3.0, 0.0, 1.0));
  col += uSun * uGlow * (pow(s, 6.0) * 0.22 + pow(s, 90.0) * 0.5) * low;

  float az = atan(d.x, -d.z);
  if (uAurora > 0.01) {
    vec3 a = curtain(az, d.y, mix(0.150, 0.125, uTall), 1.7, 0.15, 1.0) + curtain(az + 0.5, d.y, mix(0.235, 0.20, uTall), 4.2, 0.16, 0.7) * 0.5;
    float side = az - uFacing;
    // Wide windows: dim on the left, under the headline. Tall ones have text right across, so it is
    // spread over the whole sky and held back a little instead
    float room = mix(0.10 + 0.55 * smoothstep(-0.05, 0.5, side), 0.11 + 0.09 * smoothstep(-0.2, 0.3, side), uTall);
    vec3 glow = a * 4.4 * room;
    // Bright spots level off instead of merging into one flat patch, so the rays always read
    col += glow / (1.0 + glow.g * 1.15) * uAurora * 1.25;
  }
  if (!land) {
    // High wisps in fair weather, and the Milky Way on a clear night
    float fair = (1.0 - smoothstep(0.1, 0.6, uCover)) * smoothstep(0.05, 0.22, d.y);
    col = mix(col, mix(uHorizon, vec3(1.0), 0.4), there.r * 0.42 * fair * (1.0 - clamp(uDusk * 1.4, 0.0, 1.0)));
    col += vec3(0.10, 0.17, 0.22) * there.g * uStars * smoothstep(0.08, 0.4, d.y) * mix(1.0, 0.35, uAurora);
  }
  if (uStars > 0.01) {
    vec2 g = vec2(az * 80.0, d.y * 84.0);
    vec2 id = floor(g);
    float r = hash(id);
    vec2 o = abs(fract(g) - 0.5 - (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.6);
    float tw = 0.7 + 0.3 * sin(uTime * 1.4 + r * 40.0);
    // Small four-sided glints
    float star = step(0.965 - 0.05 * (land ? 0.0 : there.g), r) * smoothstep(0.13, 0.05, o.x + o.y) * tw * (0.4 + 0.6 * hash(id + 9.0));
    col += vec3(0.85, 0.92, 1.0) * star * uStars * smoothstep(0.06, 0.24, d.y);
  }
  if (uCover > 0.01 && uVeiled < 0.99) {
    col = heaps(col, az, d.y / max(dot(d.xz, vec2(sin(uFacing), -cos(uFacing))), 0.2)) * (1.0 - 0.30 * uStorm);
  }
  if (land && uVeiled < 0.99) col = faraway(col, there);
  if (uFlash > 0.0) {
    col += vec3(0.30, 0.33, 0.36) * uFlash * (0.4 + 0.6 * exp(-abs(az - uBoltAt) * 2.0));
    float reach = abs(az - uBoltAt - jag(d.y, uBolt));
    float fork = abs(az - uBoltAt - jag(0.30, uBolt) - (0.30 - d.y) * 0.55 - jag(d.y + 2.0, uBolt) * 0.6);
    if (!land && (reach < 0.0035 || (d.y < 0.30 && d.y > 0.12 && fork < 0.002))) col = vec3(4.0);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createSky(scene: THREE.Scene, far: THREE.CubeTexture, shapes: THREE.Texture) {
  const uniforms = {
    uFar: { value: far },
    uShapes: { value: shapes },
    uSnowy: { value: 0 },
    uMurk: { value: 0 },
    uFromLeft: { value: 0 },
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uGlow: { value: 0 },
    uStars: { value: 0 },
    uAurora: { value: 0 },
    uTall: { value: 0 },
    uFacing: { value: 0 },
    uTime: { value: 0 },
    uDusk: { value: 0 },
    uCover: { value: 0 },
    uGrey: { value: 0 },
    uStorm: { value: 0 },
    uFlash: { value: 0 },
    uBolt: { value: 0 },
    uBoltAt: { value: 0 },
    uDrift: { value: 0 },
    uVeiled: { value: 0 },
  };
  const geo = new THREE.SphereGeometry(1, 48, 32);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vert,
    fragmentShader: frag,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.setScalar(150);
  mesh.frustumCulled = false;
  // After everything solid, so no time goes into sky that is hidden behind it
  mesh.renderOrder = 10;
  scene.add(mesh);

  // The visible glow sits behind the hills even though the key light comes from the front.
  const backSun = new THREE.Vector3();
  const facing = new THREE.Vector3();

  return {
    update(light: Light, camera: THREE.Camera, time: number, tall: boolean, skies: Skies, strike: Strike, drift: number, settled: number) {
      uniforms.uTall.value = tall ? 1 : 0;
      camera.getWorldDirection(facing);
      uniforms.uFacing.value = Math.atan2(facing.x, -facing.z);
      mesh.position.copy(camera.position);
      uniforms.uTop.value.copy(light.top);
      uniforms.uHorizon.value.copy(light.horizon);
      uniforms.uSun.value.copy(light.sun);
      backSun.set(light.sunDir.x, light.sunDir.y * 0.42, -14);
      uniforms.uSunDir.value.copy(backSun);
      uniforms.uGlow.value = light.glow;
      const open = Math.max(0, 1 - skies.clouds * 1.15);
      uniforms.uStars.value = light.stars * open;
      uniforms.uAurora.value = light.aurora * open;
      uniforms.uDusk.value = light.stars;
      uniforms.uCover.value = skies.clouds;
      uniforms.uGrey.value = skies.grey;
      uniforms.uStorm.value = skies.storm;
      uniforms.uFlash.value = strike.flash;
      uniforms.uBolt.value = strike.shape;
      uniforms.uBoltAt.value = uniforms.uFacing.value + strike.aside;
      uniforms.uDrift.value = drift;
      uniforms.uSnowy.value = settled;
      // Rain and falling snow hide what is far off
      uniforms.uMurk.value = Math.min(1, skies.rain * 0.42 + skies.snow * 0.5 + skies.grey * 0.12);
      uniforms.uFromLeft.value = THREE.MathUtils.smoothstep(light.sunDir.x, -3, 3) < 0.5 ? 1 : 0;
      uniforms.uVeiled.value = Math.min(1, skies.fog * 1.4);
      uniforms.uTime.value = time;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
