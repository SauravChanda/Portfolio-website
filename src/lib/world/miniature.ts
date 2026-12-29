import type { createTones } from "@/lib/world/palette";
import type { Skies } from "@/lib/world/weather";

/** Pieces for the small pictures of the world in the panels: tones by the hour, and whatever falls. */
export type RGB = [number, number, number];
export type Tones = ReturnType<typeof createTones>;
export const css = (c: RGB) => `rgb(${c.join(" ")})`;

/** For each step of the day, which of the seven sky tones to use from high up down to the horizon. */
export const SKY = [[3, 3.8, 4.8], [2.4, 3.3, 4.2], [3, 4, 5], [1.7, 3, 4.6], [0.4, 1.2, 2.2]];
/** And for the far hill, the near ground with its lit edge, and the tree. */
export const LAND = [[4, 4, 5, 2.6], [4, 4, 5, 2.6], [4, 4, 5, 2.4], [2.6, 3.3, 4, 1.4], [2.2, 3, 3.6, 1]];
export const TREE = ["  ####  ", " ###### ", "########", "   ##   ", "   #    ", "   #    ", "   #    "];

/** A tone between the seven, eased between the two times of day the hour falls between. */
export function pick(row: Tones["air"], table: number[][], k: number, day: number): RGB {
  const i = Math.floor(day) % 5;
  const t = day - Math.floor(day);
  const v = table[i][k] + (table[(i + 1) % 5][k] - table[i][k]) * t;
  const a = row[Math.floor(v)];
  const b = row[Math.min(6, Math.floor(v) + 1)];
  const f = v - Math.floor(v);
  return [0, 1, 2].map((c) => Math.round((a.getComponent(c) * (1 - f) + b.getComponent(c) * f) * 255)) as RGB;
}

const luck = (n: number) => {
  const v = Math.sin(n * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** Paints rain or snow over a small picture, `time` in seconds, one art pixel per drop. */
export function drawFalling(skies: Skies, tones: Tones, width: number, height: number, time: number, dot: (x: number, y: number, c: string) => void) {
  const shade = (k: number) => css(tones.air[k].toArray().map((v) => Math.round(v * 255)) as RGB);
  const wrap = (v: number, n: number) => ((Math.floor(v) % n) + n) % n;
  const drops = Math.round((width * height * skies.rain) / 70);
  for (let i = 0; i < drops; i++) {
    const y = time * (46 + luck(i) * 14) + luck(i + 0.3) * 400;
    for (let k = 0; k < 3; k++) dot(wrap(luck(i + 0.7) * width - (y + k) * skies.wind * 0.4, width), wrap(y + k, height + 3), shade(5));
  }
  const flakes = Math.round((width * height * skies.snow) / 45);
  for (let i = 0; i < flakes; i++) {
    const y = time * (6 + luck(i) * 5) + luck(i + 0.3) * 400;
    dot(wrap(luck(i + 0.7) * width + Math.sin(time * 1.3 + i) * 1.6 - y * skies.wind * 0.5, width), wrap(y, height), "#fff6e2");
  }
}

export interface Scene {
  day: number;
  skies: Skies;
  /** How much snow lies on the ground. */
  settled: number;
  /** Seconds. */
  time: number;
  /** A flash of lightning now, somewhere across the picture from 0 to 1. */
  bolt?: number | null;
  /** Painted after the sky and before the hills. */
  sky?: (dot: (x: number, y: number, c: string) => void, tones: Tones) => void;
}

/** The first hill of the walk under any sky, in as many art pixels as there is room for. */
export function drawScene(ctx: CanvasRenderingContext2D, tones: Tones, W: number, H: number, { day, skies, settled, time, bolt = null, sky: above }: Scene) {
  const low = H - Math.round(Math.max(8, H * 0.2));
  const high = low - Math.round(Math.max(7, H * 0.12));
  tones.sample(day, skies, settled);
  const dot = (x: number, y: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 1, 1);
  };
  const sky = [0, 1, 2].map((k) => css(pick(tones.air, SKY, k, day)));
  const hill = css(pick(tones.plant, LAND, 0, day));
  const ground = css(pick(tones.land, LAND, 1, day));
  const edge = css(pick(tones.land, LAND, 2, day));
  const leaf = css(pick(tones.plant, LAND, 3, day));
  const hillTop = (x: number) => Math.round(high + Math.sin(x * 0.09 + 2) * 2.6 + Math.sin(x * 0.31) * 0.8);
  const wave = (x: number) => Math.round(Math.sin(x * 0.14 + time * 0.5) * 1.3 + Math.sin(x * 0.37) * 0.6);
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) dot(x, y, sky[y + wave(x) < H * 0.18 ? 0 : y + wave(x) < H * 0.38 ? 1 : 2]);
  }
  // The ceiling closes from the top: a row of heaps, lower and darker with more cloud
  if (skies.clouds > 0.4) {
    const deep = (skies.clouds - 0.4) * H * 0.42;
    const heap = css(pick(tones.air, SKY.map(([high]) => [Math.max(0, high - 0.9)]), 0, day));
    // Round undersides, wide and narrow ones over each other
    const round = (v: number) => Math.sqrt(1 - (2 * (v - Math.floor(v)) - 1) ** 2);
    for (let x = 0; x < W; x++) {
      const at = x + time * (0.6 + skies.wind * 2);
      const edge = deep * (0.3 + 0.75 * Math.max(round(at / 19), 0.8 * round(at / 13 + 0.4)));
      for (let y = 0; y < edge; y++) dot(x, y, heap);
    }
  }
  if (day > 3.6 && day < 4.6 && skies.clouds < 0.5) {
    for (let x = 0; x < W; x++) for (let y = 0; y < high - 4; y++) if ((x * 29 + y * 53) % 97 === 0) dot(x, y, "#dcedbe");
  }
  if (bolt !== null) {
    for (let y = 0; y < high; y++) dot(Math.round(W * bolt + Math.sin(y * 0.9) * 1.4 + (y % 16 > 8 ? 3 : 0) - y * 0.15), y, "#f6f0d6");
  }
  above?.(dot, tones);
  for (let x = 0; x < W; x++) {
    const land = Math.round(low + Math.sin(x * 0.13) * 1.2);
    for (let y = hillTop(x); y < H; y++) dot(x, y, y > land ? ground : y === land ? edge : hill);
  }
  for (const [tx, ty] of W > 50 ? [[13, low - 6], [W - 22, low - 8]] : [[5, low - 7], [W - 13, low - 5]]) {
    TREE.forEach((row, j) => [...row].forEach((ch, i) => ch === "#" && dot(tx + i, ty + j, j < 3 ? leaf : edge)));
  }
  // Fog lies over the hills, thicker towards the ground
  if (skies.fog > 0.1) {
    for (let x = 0; x < W; x++) {
      const deep = Math.round(skies.fog * H * 0.12);
      for (let y = low - deep + wave(x); y < low + 1 + wave(x + 20); y++) dot(x, y, sky[2]);
      // A few loose banks drift past in front of the trees
      if ((x + Math.round(time * 1.5)) % 47 < skies.fog * 22) for (const y of [low - deep - 2, low - deep - 3]) dot(x, y, sky[2]);
    }
  }
  drawFalling(skies, tones, W, H, time, dot);
}
