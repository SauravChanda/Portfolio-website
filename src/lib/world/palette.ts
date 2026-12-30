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
    "0c1118 18212c 283747 41566a 73899a cf9f66 fbe0a8", // Night
  ],
  plant: [
    "14231f 20403a 345c52 55796a 82977f b0b795 dcdab4", // Dawn
    "15261f 23473f 3a6659 5d8573 8ba38a b9c29f e2e1bf", // Midday
    "17231c 2b4036 4a5b45 747551 a59361 d0b47a efd9a3", // Late afternoon
    "0e1412 1a2824 2b3b33 475042 77664a b48a58 eabf80", // Dusk
    "0a1417 12272b 1e3f45 34605f 5a8780 93b39c ffe2a2", // Night
  ],
  // Without a row of its own, snow in daylight takes the colour of sand
  snow: [
    "2a4562 4a6d8a 7a9db4 a5c0cb cbd9da ebeadb fdf3dc", // Dawn
    "28496a 4b7698 7eaac4 a6cad9 c9dfe5 e2edec f7f9f4", // Midday
    "2a4766 4b7090 7ea2b8 abc3ca d3dad2 f0e7cb fdf1d0", // Late afternoon
    "14243c 233d5d 385d84 577fa2 86a8be c3d0cc f3dba6", // Dusk
    "0b1628 172e4a 2b4d70 4a7497 7ba3c0 dcb27a ffe6b0", // Night
  ],
  // Sky, water, distance and fog
  air: [
    "2c5560 477580 6a959a 8eb0ae b3c8bb e2dabb f9ebca", // Dawn
    "1f5a72 3b7d96 5f9db0 82b6c0 a6cbcb d1e0d2 f6f1dc", // Midday
    "24566a 3a7588 5f979f 8bb1aa afc2ac ecd394 fce6b0", // Late afternoon
    "17222c 24394a 3f5964 6c7a78 b98457 e6a24e f9d07c", // Dusk
    "0a1522 11283b 1b4154 2b626c 489083 8cc8a0 e4f2c6", // Night
  ],
};

const steps = (row: string) => row.split(" ").map((h) => new THREE.Vector3(...[0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)));

/** Sky tones under a closed grey sky and in a thunderstorm, as they look at midday. The last one is kept for lightning. */
const GREY_AIR = steps("2b3a42 4a5d66 6b7f86 8b9c9f a9b6b5 c6cdc6 e4e3d6");
const STORM_AIR = steps("141c24 222e38 34434e 495a65 61737c 80908f f6f0d6");
/** The same two after dark. Dimmed daylight would only be grey: what is left of the light at night is blue. */
const GREY_NIGHT = steps("0b1626 12253a 1b3850 2a5068 437186 7ba0aa c4dccf");
const STORM_NIGHT = steps("08101f 0e1b30 162b44 223f5a 355a74 668a9a f6f0d6");
/** The air at dusk over snow. White ground throws the blue of the sky back up, and only the last light stays warm. */
const BLUE_HOUR = steps("131f36 213858 365b80 5f86a6 a9977f e6b070 f9d695");
/** How bright those are at each time of day. */
const GREY_LIGHT = [0.97, 1, 0.92, 0.6, 0.47];
const STORM_LIGHT = [0.95, 1, 0.9, 0.72, 0.68];

/** Background tones for a point in the day, eased from one time to the next. */
export function createTones() {
  const land = DAY_TONES.land.map(steps);
  const plant = DAY_TONES.plant.map(steps);
  const snow = DAY_TONES.snow.map(steps);
  const air = DAY_TONES.air.map(steps);
  const cloudy = new THREE.Vector3();
  const stormy = new THREE.Vector3();
  const dark = new THREE.Vector3();
  const out = { land: steps(DAY_TONES.land[0]), built: steps(DAY_TONES.land[0]), plant: steps(DAY_TONES.plant[0]), snow: steps(DAY_TONES.snow[0]), air: steps(DAY_TONES.air[0]) };
  return {
    ...out,
    /**
     * `settled` is how much snow lies on open ground, which is not the same as how much is falling, and `leaves`
     * how much lies on plants, and `afar` how much on what is far off. The big scene draws most of its snow itself and only needs a little of this.
     */
    sample(f: number, sky?: Skies, settled = 0, leaves = settled, afar = 0) {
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
      const NIGHT = land.length - 1;
      const night = (i === NIGHT ? 1 - t : 0) + (n === NIGHT ? t : 0);
      const dusk = (i === NIGHT - 1 ? 1 - t : 0) + (n === NIGHT - 1 ? t : 0);
      // The green of the night sky is aurora, and goes as soon as cloud covers it
      const covered = lerp(grey * 0.92, Math.min(1, grey * 1.5), night);
      const greyLight = lerp(GREY_LIGHT[i], GREY_LIGHT[n], t);
      const stormLight = lerp(STORM_LIGHT[i], STORM_LIGHT[n], t);
      for (let k = 0; k < TONES; k++) {
        // Lightning is as bright at night as by day
        const own = k === TONES - 1 ? storm : 0;
        cloudy.copy(GREY_AIR[k]).multiplyScalar(greyLight);
        stormy.copy(STORM_AIR[k]).multiplyScalar(lerp(stormLight, 1, own));
        cloudy.lerp(stormy, storm);
        dark.copy(GREY_NIGHT[k]).lerp(STORM_NIGHT[k], storm);
        cloudy.lerp(dark, night);
        out.air[k].lerp(cloudy, covered);
        out.air[k].lerp(BLUE_HOUR[k], afar * dusk * (1 - storm * 0.7) * (k > 3 ? 1 - covered : 0.85));
        // Snow lies on open ground, and on the lit side of plants
        out.land[k].lerp(out.snow[k], settled);
        out.plant[k].lerp(out.snow[k], leaves * [0, 0, 0, 0.12, 0.6, 0.9, 1][k]);
        // Less colour under cloud, and darker when wet
        // After dark only lamplight reaches the two brightest tones, and the weather does not dim it
        const by = k >= TONES - 2 ? 1 - 0.85 * night : 1;
        // Far off, white slopes have the colour of snow as well, or they would be cream
        if (k >= 4) out.air[k].lerp(out.snow[k], afar * 0.75 * (1 - night) * (1 - storm));
        const wet = 1 - (0.08 * grey + 0.14 * rain + 0.2 * storm * (1 - 0.7 * night)) * by;
        for (const row of [out.land, out.built, out.plant, out.snow]) {
          const c = row[k];
          const dull = grey * lerp(row === out.snow ? 0.16 : 0.34, 0.08, night) * by;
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

/**
 * For the dock and the bridge alone: wood, and the grey of the ironwork. With nothing else to choose from, no light can
 * turn the boards green or red.
 */
export const PALETTE_WOOD = [
  "#0d0c0c", "#1a1511", "#271d15", "#36281b", "#483523",
  "#5f4a2d", "#70502f", "#86693f", "#956c40", "#a98a58", "#b98a58", "#c7aa75", "#d4a873", "#dcc48e", "#ead9ae",
  "#1b2027", "#3a3e4a", "#565b68", "#7a7f8c", "#9ea3ae",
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
