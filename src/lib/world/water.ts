import * as THREE from "three";
import { softEdges } from "@/lib/world/pixel-renderer";
import { elements, elementsGlsl } from "@/lib/world/elements";
import type { Light } from "@/lib/world/journey";

/**
 * The lake, painted the way cel animation paints water: a few flat blues, light ripple lines that
 * slide past each other, foam where it meets the shore, and a path of glints under the sun or moon.
 *
 * In wind and rain the ripples crowd together and small waves break. When snow settles the lake freezes from
 * the shore outwards, and floes drift on what is left open.
 *
 * Marks grow with distance so they are never thinner than a drawn pixel, and fade out where they
 * would only shimmer.
 */
const painting = /* glsl */ `
${elementsGlsl}
float iced = 0.0;
uniform float uTime, uGlint;
uniform vec3 uDeep, uMid, uShallow, uFoam, uSunWay;
varying vec3 vSea;
varying float vDepth;
float seaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float seaNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(seaHash(i), seaHash(i + vec2(1, 0)), f.x), mix(seaHash(i + vec2(0, 1)), seaHash(i + vec2(1, 1)), f.x), f.y);
}
// Line where a drifting pattern crosses a level: long, wavering and broken, like a brushed ripple
float ripple(vec2 p, float level, float wide) {
  float n = seaNoise(p) * 0.7 + seaNoise(p * 2.1 + 7.0) * 0.3;
  float w = max(wide, fwidth(n) * 0.9);
  return 1.0 - smoothstep(w * 0.7, w, abs(n - level));
}
vec3 paintSea() {
  vec2 p = vSea.xz;
  float away = distance(vSea, cameraPosition);
  float near = 1.0 - smoothstep(34.0, 62.0, away);

  // Broad patches of deep and lighter water
  float swell = seaNoise(p * vec2(0.16, 0.34) + vec2(uTime * 0.05, -uTime * 0.03));
  vec3 c = mix(uMid, uDeep, smoothstep(0.52, 0.56, swell + smoothstep(0.6, 2.2, vDepth) * 0.16));
  c = mix(c, mix(uMid, uShallow, 0.4), smoothstep(0.36, 0.32, swell) * 0.8);

  // Shallows follow the shore in two steps
  float edge = vDepth + (seaNoise(p * 0.9 + uTime * 0.12) - 0.5) * 0.22;
  c = mix(c, mix(uMid, uShallow, 0.55), 1.0 - smoothstep(0.66, 0.70, edge));
  c = mix(c, uShallow, 1.0 - smoothstep(0.34, 0.38, edge));

  // Two sets of ripples crossing slowly
  float rough = clamp(uRaining * 0.7 + max(uWind - 0.3, 0.0), 0.0, 1.0);
  float gap = smoothstep(0.42, 0.52, seaNoise(p * vec2(0.3, 0.5) + 31.0 - uTime * 0.06));
  float a = ripple(p * vec2(0.30, 1.05) + vec2(uTime * 0.10, uTime * 0.05), 0.52, 0.018) * gap;
  float b = ripple(p * vec2(0.24, 0.85) + vec2(-uTime * 0.07, 11.0), 0.46, 0.014) * (1.0 - gap);
  c = mix(c, mix(uShallow, uFoam, 0.35), max(a, b) * near * 0.85);
  c = mix(c, uDeep, ripple(p * vec2(0.30, 1.05) + vec2(uTime * 0.10, uTime * 0.05 + 0.13), 0.52, 0.014) * gap * near * 0.6);

  // Rough weather: darker, with short steep waves whose tops break white in a storm
  if (rough > 0.02) {
    c = mix(c, uDeep, 0.35 * rough);
    vec2 q = p * vec2(0.62, 2.1) + vec2(-uTime * 0.34, uTime * 0.12);
    float chop = ripple(q, 0.55, 0.03);
    c = mix(c, mix(uMid, uShallow, 0.6), chop * rough * near * 0.8);
    float crest = seaNoise(q * 0.9 + 5.0) * seaNoise(p * 0.5 - uTime * 0.2);
    c = mix(c, uFoam, step(0.60 - 0.16 * (rough - 0.6), crest) * step(0.6, rough) * near);
  }

  // The flatter one looks at it the more of the sky is in it, and from above one looks down into the deep
  float steep = clamp(normalize(cameraPosition - vSea).y, 0.0, 1.0);
  c = mix(c, mix(c, uShallow, 0.42), smoothstep(0.5, 0.86, pow(1.0 - steep, 4.0)) * (1.0 - rough * 0.6));
  c = mix(c, mix(c, uDeep, 0.5), smoothstep(0.35, 0.75, steep));

  // Foam: a solid lip, and a thinner line washing in and out behind it
  float wash = sin(uTime * 0.7 + seaNoise(p * 0.35) * 6.0) * 0.05;
  float lip = 1.0 - smoothstep(0.10, 0.13, edge + wash);
  float back = 1.0 - smoothstep(0.022, 0.034, abs(edge - 0.27 + wash * 1.6));
  c = mix(c, uFoam, max(lip, back * step(0.35, seaNoise(p * 1.3 + 3.0))) * (1.0 - smoothstep(40.0, 70.0, away)));

  // Glints gather under the light in the sky and break into dashes
  vec3 view = normalize(vSea - cameraPosition);
  vec3 up = reflect(view, vec3(0.0, 1.0, 0.0));
  float way = max(dot(normalize(vec3(up.x, 0.0, up.z)), normalize(vec3(uSunWay.x, 0.0, uSunWay.z))), 0.0);
  float dash = seaNoise(p * vec2(0.8, 2.6) + vec2(uTime * 0.25, -uTime * 0.18));
  c = mix(c, uFoam, smoothstep(0.72, 0.75, dash + pow(way, 26.0) * 0.26 - 0.10) * uGlint * near);

  if (uSettled > 0.02) {
    // Open water looks dark beside snow
    c = mix(c, uDeep, 0.55 * uSettled);
    // Ice from the shore outwards, with a ragged edge, and loose floes beyond it
    float ragged = (seaNoise(p * 0.8 + 50.0) - 0.5) * 0.7 + (seaNoise(p * 3.1) - 0.5) * 0.18;
    float shelf = uSettled * 1.05 - vDepth - ragged;
    vec2 q = p * vec2(0.34, 0.62) + vec2(uTime * 0.02, 0.0);
    // Floes are cells with cracks between them
    vec2 id = floor(q), f = fract(q);
    float first = 9.0, second = 9.0, own = 0.0;
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(x, y);
        vec2 o = g + 0.18 + 0.64 * vec2(seaHash(id + g), seaHash(id + g + 7.7)) - f;
        float m = dot(o, o);
        if (m < first) { second = first; first = m; own = seaHash(id + g + 3.3); }
        else second = min(second, m);
      }
    float crack = sqrt(second) - sqrt(first);
    bool floe = own < uSettled * 0.62 - 0.12 && crack > 0.16 + 0.05 * own && first < 0.30;
    if (shelf > 0.0 || floe) {
      iced = 1.0;
      float rim = shelf > 0.0 ? shelf : crack - 0.16;
      // Snow on top, bare blue ice where the wind has swept it, and a darker edge
      c = rim < 0.07 ? vec3(0.44, 0.56, 0.64) : seaNoise(p * vec2(0.5, 1.5) + 70.0) > 0.66 ? vec3(0.58, 0.68, 0.76) : SNOW;
    }
  }
  return c;
}`;

export function createWater(scene: THREE.Scene, level: number, ground: (x: number, z: number) => number, time: { value: number }) {
  const at = { x: 63, z: -36 };
  const color = () => ({ value: new THREE.Color() });
  const uniforms = {
    uTime: time,
    uGlint: { value: 1 },
    uDeep: color(),
    uMid: color(),
    uShallow: color(),
    uFoam: color(),
    uSunWay: { value: new THREE.Vector3(0, 1, -1) },
  };

  const geo = new THREE.PlaneGeometry(198, 120, 330, 200);
  geo.rotateX(-Math.PI / 2);
  // How deep the water is at each corner, so the paint knows where the shore runs
  const p = geo.attributes.position;
  const depth = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) depth[i] = level - ground(p.getX(i) + at.x, p.getZ(i) + at.z);
  geo.setAttribute("aDepth", new THREE.BufferAttribute(depth, 1));

  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, elements);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aDepth;\nvarying vec3 vSea;\nvarying float vDepth;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.0)).xyz;\nvDepth = aDepth;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${painting}`)
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = paintSea();")
      // Ice takes the colours of snow, not of water
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (iced > 0.5) gl_FragColor.a = 0.56;");
  };
  softEdges(mat, "water");
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(at.x, level, at.z);
  mesh.receiveShadow = true;
  scene.add(mesh);

  const teal = new THREE.Color(0x3f8fa0);
  const pale = new THREE.Color(0x9fd6cf);
  const white = new THREE.Color(0xf4fbf6);
  return {
    /** `open` is 1 when the sun or moon can shine on it. */
    update(light: Light, open: number) {
      // Quiet from dusk on: in tall windows the headline sits over the water there
      const calm = Math.min(1, Math.max(0, light.lamps - 0.4) / 0.9);
      // The lake takes its colour from the sky above it
      uniforms.uMid.value.copy(teal).lerp(light.top, 0.45);
      uniforms.uDeep.value.copy(uniforms.uMid.value).multiplyScalar(0.62);
      uniforms.uShallow.value.copy(pale).lerp(light.horizon, 0.18).lerp(uniforms.uMid.value, 0.25 + calm * 0.5);
      uniforms.uFoam.value.copy(white).lerp(light.horizon, 0.25).lerp(uniforms.uMid.value, calm * 0.68);
      uniforms.uGlint.value = (1 - light.stars * 0.5) * (0.12 + 0.88 * open);
      // Matches where the glow sits in the sky
      uniforms.uSunWay.value.set(light.sunDir.x, light.sunDir.y * 0.42, -14);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
