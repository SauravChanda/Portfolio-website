/** What the weather does to the world. Every value runs from 0 to 1. */
export interface Skies {
  /** How much of the sky is covered. */
  clouds: number;
  /** How far the colours go towards a grey, flat light. */
  grey: number;
  rain: number;
  snow: number;
  fog: number;
  /** Dark clouds. Above about a half there is lightning too. */
  storm: number;
  wind: number;
  /** How much snow lies on the ground, whether or not any is falling. */
  ground: number;
}

export const WEATHERS = ["clear", "cloudy", "fog", "rain", "snow", "storm"] as const;
export type Weather = (typeof WEATHERS)[number];

export const CLEAR: Skies = { clouds: 0, grey: 0, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.2, ground: 0 };

/** Each kind of weather from its lightest, at 0, to its heaviest, at 1. */
export function lookAt(kind: Weather, strength: number): Skies {
  const s = Math.min(1, Math.max(0, strength));
  switch (kind) {
    case "clear":
      return CLEAR;
    case "cloudy":
      return { ...CLEAR, clouds: 0.3 + 0.7 * s, grey: 0.75 * s * s, wind: 0.15 + 0.25 * s };
    case "fog":
      return { ...CLEAR, clouds: 0.7 + 0.3 * s, grey: 0.5 + 0.4 * s, fog: 0.36 + 0.64 * s, wind: 0.05 };
    case "rain":
      return { ...CLEAR, clouds: 0.85 + 0.15 * s, grey: 0.72 + 0.22 * s, rain: 0.25 + 0.75 * s, storm: 0.06 + 0.24 * s, wind: 0.15 + 0.3 * s };
    case "snow":
      return { ...CLEAR, clouds: 0.8 + 0.2 * s, grey: 0.45 + 0.25 * s, snow: 0.25 + 0.75 * s, wind: 0.1 + 0.4 * s, ground: Math.min(1, 0.45 + s) };
    case "storm":
      return { ...CLEAR, clouds: 1, grey: 1, rain: 0.65 + 0.35 * s, storm: 0.8 + 0.2 * s, wind: 0.5 + 0.5 * s };
  }
}

/** Where the strength starts when a kind is picked. */
export const USUAL = 0.6;
export const LOOKS = Object.fromEntries(WEATHERS.map((w) => [w, lookAt(w, USUAL)])) as Record<Weather, Skies>;

export const SKY_KEYS = Object.keys(CLEAR) as (keyof Skies)[];
