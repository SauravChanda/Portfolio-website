/**
 * Phones have a layout of their own: under the words are buttons to get around with, and there is no route bar. The same
 * two conditions are in globals.css, as the variants `tall:` and `flat:`.
 */
export type Phone = "tall" | "flat" | null;

export const phoneLayout = (w: number, h: number): Phone => (h <= 500 && w > 500 ? "flat" : w <= 639 ? "tall" : null);

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Less wide than this, the words are above the route bar and not beside it. The same as in globals.css, at `.words`. */
const STACKED = 1180;

/**
 * The part of the window that the shots are composed for. The words lie on the open ground below the subject, so the
 * picture is moved up by as much as they need. In a wide window it moves over to the right as well.
 */
export function framing(w: number, h: number, words: DOMRect | null): Rect {
  const high = words?.height ?? h * 0.35;
  if (phoneLayout(w, h) === "tall") return { x: 0, y: -Math.min(high * 0.74, h * 0.3), w, h };
  if (isUpright(w, h)) return { x: 0, y: -Math.min((high + 134) * 0.9, h * 0.34), w, h };
  if (phoneLayout(w, h) === "flat") return { x: w * 0.22, y: -h * 0.27, w: w * 0.76, h };
  return { x: w * 0.25, y: -h * (w < STACKED ? 0.26 : 0.16), w: w * 0.78, h };
}

/** Upright windows have shots of their own. */
export const isUpright = (w: number, h: number) => phoneLayout(w, h) === "tall" || w / h < 1.05;
