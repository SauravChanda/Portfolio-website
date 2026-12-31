/**
 * Phones have a layout of their own: the words and the ways to get around are in a box, the dock, and the scene has the
 * rest. Upright it is at the bottom, under the thumb. On its side the box is on the left. The same two conditions are in
 * globals.css, as the variants `tall:` and `flat:`.
 */
export type Phone = "tall" | "flat" | null;

export const phoneLayout = (w: number, h: number): Phone => (h <= 500 && w > 500 ? "flat" : w <= 639 ? "tall" : null);

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The part of the window that the shots are composed for. In a wide window that is all of it. On a phone it is what the
 * dock leaves free: beside it, or above it, where the shots have the headline over the subject already.
 */
export function framing(w: number, h: number, dock: DOMRect | null): Rect {
  const phone = phoneLayout(w, h);
  if (!dock?.width || !phone) return { x: 0, y: 0, w, h };
  if (phone === "flat") return { x: dock.right, y: 0, w: w - dock.right, h };
  return { x: 0, y: -(dock.height + 10) * 0.42, w, h };
}
