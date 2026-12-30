import * as THREE from "three";
import { MARKS, marking } from "@/lib/world/elements";

/**
 * The light of a lamp in the air, from the glass to where it lands. Without it a pool of light on the ground has nothing to do
 * with the lamp it comes from. It goes over the finished picture like a mark, in a few flat steps.
 */
export function lightShaft(long: number, from: number, to: number) {
  // Along z, narrow at the lamp
  const geo = new THREE.CylinderGeometry(to, from, long, 28, 1, true).rotateX(Math.PI / 2).translate(0, 0, long / 2);
  const u = { ...marking.uniforms, uPower: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `
varying vec3 vN, vEye;
varying float vAlong;
void main() {
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vEye = -at.xyz;
  vAlong = position.z / ${long.toFixed(3)};
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: /* glsl */ `
uniform highp sampler2D tSurface;
uniform float uPower;
varying vec3 vN, vEye;
varying float vAlong;
void main() {
  vec4 s = texelFetch(tSurface, ivec2(gl_FragCoord.xy), 0);
  if (vEye.z > s.z + s.w) discard;
  ivec2 i = ivec2(mod(gl_FragCoord.xy, 4.0));
  int x = i.x ^ i.y;
  float grain = (float(((x & 1) << 3) | ((i.y & 1) << 2) | (x & 2) | ((i.y & 2) >> 1)) + 0.5) / 16.0 - 0.5;
  // Thick in the middle and nothing at its sides, strong at the lamp and gone before it lands
  float deep = pow(abs(dot(normalize(vN), normalize(vEye))), 1.6);
  float a = deep * pow(1.0 - vAlong, 1.0) * uPower;
  a = floor(a * 7.0 + 0.5 + grain * 0.8) / 7.0;
  if (a <= 0.0) discard;
  gl_FragColor = vec4(vec3(1.0, 0.80, 0.50) * a * 0.72, 1.0);
}`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.layers.set(MARKS);
  mesh.userData.background = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  marking.all.add(mesh);
  return {
    mesh,
    power(k: number) {
      u.uPower.value = k;
      mesh.visible = k > 0.03;
    },
    dispose() {
      marking.all.delete(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}
