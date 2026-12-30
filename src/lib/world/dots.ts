import type * as THREE from "three";

/**
 * Something in front of the subject is cut away, so that there is a clear view of it. The edge of the cut is not a line but
 * a band of dots, like the shades in an old comic: from a closed surface, by way of holes, to dots standing alone, and
 * then nothing. They are a couple of art pixels each, in a grid set at a slant.
 */
export const dots = {
  /** How far it has come, 0 to 1. */
  uDots: { value: 0 },
  /** From where to where it is cut, along the thing itself. */
  uCut: { value: [0, 0] as [number, number] },
};
/** What can break up is on a layer of its own, for the pass that notes which way things face. */
export const DOTS = 3;
/** Marks the dots in the picture's spare channel, so that no lines are drawn round each of them. */
export const DOT_ALPHA = 0.986;

/**
 * Whatever is further along to either side stays, by way of dots. A post is cut off level with the kerb: with a band of dots
 * of its own, each one left a little cluster behind that looked like dirt.
 */
const head = /* glsl */ `
uniform float uDots;
uniform vec2 uCut;
float thinned(vec3 at) {
  return uDots * step(0.19, at.y) * clamp((at.x - uCut.x) / 0.9 + 0.5, 0.0, 1.0) * clamp((uCut.y - at.x) / 0.9 + 0.5, 0.0, 1.0);
}
bool dotted(float k) {
  const float CELL = 4.0;
  vec2 q = floor(gl_FragCoord.xy * 0.5);
  q.x += mod(floor(q.y / CELL), 2.0) * CELL * 0.5;
  return length(mod(q, CELL) - (CELL - 1.0) * 0.5) > mix(2.4, 0.5, k);
}
`;

/** Lets a material break up. Its shaders have to pass on the place as `vSpot`, or do so with `own`. */
export function dissolve(m: THREE.Material, own = false) {
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    Object.assign(s.uniforms, dots);
    if (own) {
      s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 vSpot;\nvoid main() {\nvSpot = position;");
      s.fragmentShader = s.fragmentShader.replace("void main() {", "varying vec3 vSpot;\nvoid main() {");
    }
    s.fragmentShader = s.fragmentShader
      .replace("void main() {", `${head}\nvoid main() {\nfloat thin = thinned(vSpot);\nif (dotted(thin)) discard;`)
      .replace(/\}\s*$/, own ? "}" : `if (thin > 0.42) gl_FragColor.a = ${DOT_ALPHA};\n}`);
  };
  m.customProgramCacheKey = () => `dots-${key}`;
}
