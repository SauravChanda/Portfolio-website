import * as THREE from "three";
import { farShadows } from "@/lib/world/far-shadows";

/**
 * Cel shading. Light lands in a few flat tones instead of fading smoothly: full light, half light
 * and shade, with crisp shadow edges and small hard highlights.
 *
 * It is done where three.js works out the light, not as a filter over the picture, so paint colours
 * stay true and the bands stay put on a surface as the camera moves. Every lit material in the scene
 * picks it up.
 */

/** Brightness of half light and of the shade, where full light is 1. */
const HALF = 0.5;
const SHADE = 0.0;
/** How much of the light from the sky still reaches a cast shadow, and a side turned away from the sun. */
const CAST = 0.36;
const TURNED = 0.8;
/** The same two under a closed sky, where light comes from everywhere, and how much of the direct light a shadow still takes. */
const CAST_DULL = 0.84;
const TURNED_DULL = 0.94;
const DIRECT_DULL = 0.35;

const helpers = /* glsl */ `
// Each step is a narrow ramp, not a jump, so a surface eases into its next tone as the sun moves
float celStep(float at, float x) { return smoothstep(at - 0.035, at + 0.035, x); }
float celLight(float x) {
  return mix(${SHADE.toFixed(2)}, ${HALF.toFixed(2)}, celStep(0.16, x)) + ${(1 - HALF).toFixed(2)} * celStep(0.52, x);
}
// How hard shadows are: 1 in sunshine, 0 under cloud. It travels as the light's own shadow intensity
float celHard = 1.0;
float celShadow(float x) { return smoothstep(mix(0.0, 0.38, celHard), mix(1.0, 0.62, celHard), x); }
// What the sun's shadow map says about this spot: 1 in the open
float celSun = 1.0;
// Beyond the edge of the shadow map
${farShadows}
float celFar(vec4 coord, vec3 at, vec3 toSun) {
  vec3 c = abs(coord.xyz / coord.w - 0.5);
  if (max(c.x, max(c.y, c.z)) < 0.5) return 1.0;
  // Seen from the camera, turned back into places in the world
  return farSun(cameraPosition + at * mat3(viewMatrix), toSun * mat3(viewMatrix));
}
// Sky light from above, from the side, and from below
float celSky(float x) { return 0.18 + 0.34 * celStep(0.36, x) + 0.34 * celStep(0.8, x); }
// Lamps fall off in rings, each half as bright as the last
float celFall(float x) {
  float e = log2(max(x, 1e-5));
  float k = floor(e);
  return exp2(k + smoothstep(0.42, 0.58, e - k));
}
`;

type Swap = [chunk: keyof typeof THREE.ShaderChunk, from: string | RegExp, to: string];

const swaps: Swap[] = [
  ["common", /$/, helpers],
  ["lights_physical_pars_fragment", "vec3 irradiance = dotNL * directLight.color;", "vec3 irradiance = celLight( dotNL ) * directLight.color;"],
  // Highlights: one small flat patch rather than a sheen
  [
    "lights_physical_pars_fragment",
    "reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;",
    `float celGlint = pow( saturate( dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) ) ), 60.0 );
	reflectedLight.directSpecular += irradiance * material.diffuseColor * 0.12 * celStep( 0.5, celGlint );`,
  ],
  [
    "lights_fragment_begin",
    /getShadow\( directionalShadowMap\[ i \]([^;]*?)directionalLightShadow\.shadowIntensity([^;]*?)\) : 1\.0;/,
    `mix( 1.0, ( celHard = directionalLightShadow.shadowIntensity, celSun = min( celShadow( getShadow( directionalShadowMap[ i ]$1 1.0$2) ), celFar( vDirectionalShadowCoord[ i ], geometryPosition, directLight.direction ) ) ), mix( ${DIRECT_DULL.toFixed(2)}, 1.0, celHard ) ) : 1.0;`,
  ],
  // The lamps are always there, or every material would have to be made again when they come on. Dark ones cost next to nothing
  ["lights_fragment_begin", /(getPointLightInfo\([\s\S]*?)RE_Direct\(/, "$1if ( directLight.visible ) RE_Direct("],
  // Shadows are a tone of their own, instead of only the absence of sun
  [
    "lights_fragment_end",
    /$/,
    `
#if NUM_DIR_LIGHTS > 0 && defined( USE_SHADOWMAP )
	reflectedLight.indirectDiffuse *= mix( mix( ${TURNED_DULL.toFixed(2)}, ${TURNED.toFixed(2)}, celHard ), mix( mix( ${CAST_DULL.toFixed(2)}, ${CAST.toFixed(2)}, celHard ), 1.0, celSun ), celStep( 0.1, dot( geometryNormal, directionalLights[ 0 ].direction ) ) );
#endif
`,
  ],
  ["lights_pars_begin", "float hemiDiffuseWeight = 0.5 * dotNL + 0.5;", "float hemiDiffuseWeight = celSky( 0.5 * dotNL + 0.5 );"],
  [
    "lights_pars_begin",
    "light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );",
    "light.color *= celFall( getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay ) );",
  ],
  [
    "lights_pars_begin",
    /light\.color = spotLight\.color \* spotAttenuation;\s*light\.color \*= getDistanceAttenuation\( lightDistance, spotLight\.distance, spotLight\.decay \);/,
    "light.color = spotLight.color * celFall( spotAttenuation * getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay ) );",
  ],
  // Painted, not metallic: mirror-like reflections would bring the gradients straight back
  ["metalnessmap_fragment", /$/, "\nmetalnessFactor = 0.0;\n"],
  ["roughnessmap_fragment", /$/, "\nroughnessFactor = 1.0;\n"],
];

let done = false;

/** Call once, before anything is drawn. */
export function applyCelLight() {
  if (done) return;
  done = true;
  const chunks = THREE.ShaderChunk as Record<string, string>;
  for (const [name, from, to] of swaps) {
    const next = chunks[name].replace(from, to);
    // A future three.js may word this differently. The scene still draws, just with softer light.
    if (next === chunks[name]) console.warn(`Cel shading: "${name}" has changed in this version of three.js`);
    chunks[name] = next;
  }
}
