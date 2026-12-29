import * as THREE from "three";
import { lerp, smoothstep } from "@/lib/world/kit";
import type { Skies } from "@/lib/world/weather";

/**
 * Two separate sets of colour, so the picture has a clear front and back.
 *
 * BACKGROUND: land, plants and air each use a short run of quiet tones, seven steps from dark to
 * light, which shifts with the time of day. SUBJECT: the spider and the things people made get the
 * strong colours, and nothing behind them may use those.
 */

export const TONES = 7;

/**
 * One row per time of day, dark to light. Built around a fresco palette, "Tiepolo" from MetBrewer:
 * umber and terracotta earth, grey-green leaves, and a verdigris sky.
 *
 * Ground, plants and air each have a hue of their own, and every row runs from cool shadow to warm
 * light. That is what keeps it from looking like one tint laid over everything.
 */
const DAY_TONES = {
  land: [
    "23180f 47301f 7a5535 a67c4d c8a16d e2c594 f6e7c6", // Dawn
    "241a12 4b3524 82603e b1885a d2ae7a ead0a0 faeed0", // Midday
    "24160e 4e2f1c 86532d b67a40 d59d58 ebc27f fae3b2", // Late afternoon
    "150e0b 2b1a14 4a2c1f 6c3f2a 9a6340 cc9a68 f0d2a0", // Dusk
    "0a0d12 141a22 222e3a 384a58 667882 dea45c ffe2a2", // Night
  ],
  plant: [
    "14231f 20403a 345c52 55796a 82977f b0b795 dcdab4", // Dawn
    "15261f 23473f 3a6659 5d8573 8ba38a b9c29f e2e1bf", // Midday
    "17231c 2b4036 4a5b45 747551 a59361 d0b47a efd9a3", // Late afternoon
    "0e1412 1a2824 2b3b33 475042 77664a b48a58 eabf80", // Dusk
    "080d10 101c20 1a3034 2b4a4d 50706f 8aa294 ffe2a2", // Night
  ],
  // Without a row of its own, snow in daylight takes the colour of sand
  snow: [
    "2c4450 4b6a72 7c9a9c a9bfbb cfd9cf ebe9da fbf5e6", // Dawn
    "28495c 4a7186 7fa5b3 a3c4cc c6dadb dfeae7 f3f6ef", // Midday
    "2b4654 4f7178 86a3a0 b3c4b8 d9dcc6 f1e6c6 fdf1d0", // Late afternoon
    "17222c 2a3b49 465a68 667680 8b9595 b9ae9c e8cb9f", // Dusk
    "0c1219 1a2632 2f4353 536b7c 8298a3 dcb27a ffe6b0", // Night
  ],
  // Sky, water, distance and fog
  air: [
    "2c5560 477580 6a959a 8eb0ae b3c8bb e2dabb f9ebca", // Dawn
    "1f5a72 3b7d96 5f9db0 82b6c0 a6cbcb d1e0d2 f6f1dc", // Midday
    "24566a 3a7588 5f979f 8bb1aa afc2ac ecd394 fce6b0", // Late afternoon
    "17222c 24394a 3f5964 6c7a78 b98457 e6a24e f9d07c", // Dusk
    "070c14 0c1a26 142f3a 1f4c52 347a70 78b893 dcedbe", // Night
  ],
};

const steps = (row: string) => row.split(" ").map((h) => new THREE.Vector3(...[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)));

/** Sky tones under a closed grey sky and in a thunderstorm, as they look at midday. The last one is kept for lightning. */
const GREY_AIR = steps("2b3a42 4a5d66 6b7f86 8b9c9f a9b6b5 c6cdc6 e4e3d6");
const STORM_AIR = steps("141c24 222e38 34434e 495a65 61737c 80908f f6f0d6");
/** How bright those are at each time of day. */
const GREY_LIGHT = [0.97, 1, 0.92, 0.6, 0.32];
const STORM_LIGHT = [0.95, 1, 0.9, 0.72, 0.55];

/** Background tones for a point in the day, eased from one time to the next. */
export function createTones() {
  const land = DAY_TONES.land.map(steps);
  const plant = DAY_TONES.plant.map(steps);
  const snow = DAY_TONES.snow.map(steps);
  const air = DAY_TONES.air.map(steps);
  const cloudy = new THREE.Vector3();
  const stormy = new THREE.Vector3();
  const out = { land: steps(DAY_TONES.land[0]), built: steps(DAY_TONES.land[0]), plant: steps(DAY_TONES.plant[0]), snow: steps(DAY_TONES.snow[0]), air: steps(DAY_TONES.air[0]) };
  return {
    ...out,
    /**
     * `settled` is how much snow lies on open ground, which is not the same as how much is falling, and `leaves`
     * how much lies on plants. The big scene draws most of its snow itself and only needs a little of this.
     */
    sample(f: number, sky?: Skies, settled = 0, leaves = settled) {
      const i = Math.floor(f) % land.length;
      const n = (i + 1) % land.length;
      const t = smoothstep(0.1, 0.9, f - Math.floor(f));
      for (let k = 0; k < TONES; k++) {
        out.land[k].lerpVectors(land[i][k], land[n][k], t);
        out.plant[k].lerpVectors(plant[i][k], plant[n][k], t);
        out.snow[k].lerpVectors(snow[i][k], snow[n][k], t);
        out.air[k].lerpVectors(air[i][k], air[n][k], t);
      }
      out.built.forEach((c, k) => c.copy(out.land[k]));
      if (!sky) return;
      const { grey, rain, storm } = sky;
      const greyLight = lerp(GREY_LIGHT[i], GREY_LIGHT[n], t);
      const stormLight = lerp(STORM_LIGHT[i], STORM_LIGHT[n], t);
      for (let k = 0; k < TONES; k++) {
        // Lightning is as bright at night as by day
        const own = k === TONES - 1 ? storm : 0;
        cloudy.copy(GREY_AIR[k]).multiplyScalar(greyLight);
        stormy.copy(STORM_AIR[k]).multiplyScalar(lerp(stormLight, 1, own));
        out.air[k].lerp(cloudy.lerp(stormy, storm), grey * 0.92);
        // Snow lies on open ground, and on the lit side of plants
        out.land[k].lerp(out.snow[k], settled);
        out.plant[k].lerp(out.snow[k], leaves * [0, 0, 0, 0.12, 0.6, 0.9, 1][k]);
        // Less colour under cloud, and darker when wet
        const dull = grey * 0.34;
        const wet = 1 - 0.08 * grey - 0.14 * rain - 0.2 * storm;
        for (const row of [out.land, out.built, out.plant, out.snow]) {
          const c = row[k];
          const l = c.x * 0.3 + c.y * 0.59 + c.z * 0.11;
          c.set(lerp(c.x, l * 0.94, dull) * wet, lerp(c.y, l, dull) * wet, lerp(c.z, l * 1.08, dull) * wet);
        }
      }
    },
  };
}

/** Subject colours: olive armour, steel, leather, cream, one orange and one gold. */
export const PALETTE = [
  "#090e12", "#101b21", "#16262d", "#24414b",
  "#24250f", "#3a391d", "#545229", "#6f6c3a", "#8b8850", "#aba868", "#cbc88c",
  "#3a3e4a", "#565b68", "#7a7f8c", "#9ea3ae", "#c6cad2",
  "#4a1f12", "#7d3319", "#a8472a", "#cf6a42",
  "#b23c12", "#e2521c", "#ff7a3a", "#ffa76b",
  "#86681a", "#d99a2b", "#ffc94d", "#ffe6a0",
  // The pilot's T-shirt, and his skin
  "#0e5a47", "#1f7c66", "#43a58a",
  "#5a3522", "#7f4e31", "#94593a", "#a86a47", "#c98a63", "#e0ae84",
  "#8d8676", "#bdb5a0", "#e0d8c2", "#f7f1df", "#fffdf6",
];

export const PALETTE_SIZE = 48;
const SIZE = PALETTE_SIZE;

function toLab(r: number, g: number, b: number): [number, number, number] {
  const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function buildLookup(palette: string[]) {
  const rgb = palette.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  const lab = rgb.map(([r, g, b]) => toLab(r / 255, g / 255, b / 255));
  const data = new Uint8Array(SIZE * SIZE * SIZE * 4);
  let o = 0;
  for (let b = 0; b < SIZE; b++)
    for (let g = 0; g < SIZE; g++)
      for (let r = 0; r < SIZE; r++) {
        const [L, A, B] = toLab(r / (SIZE - 1), g / (SIZE - 1), b / (SIZE - 1));
        let best = 0;
        let min = Infinity;
        for (let i = 0; i < lab.length; i++) {
          const dl = L - lab[i][0], da = A - lab[i][1], db = B - lab[i][2];
          // Hue counts for more than lightness, so greens never fall into the greys
          const d = dl * dl + 2.6 * (da * da + db * db);
          if (d < min) {
            min = d;
            best = i;
          }
        }
        data[o++] = rgb[best][0];
        data[o++] = rgb[best][1];
        data[o++] = rgb[best][2];
        data[o++] = 255;
      }
  const t = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}
