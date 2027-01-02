/** Small maths and canvas helpers shared by everything in the world. */
import * as THREE from "three";

/** It is a wide one, so on a sign it is set a little smaller than the size asked for. */
export const SIGN_SIZE = 0.9;
export const SIGN_FONT = "'Jersey 25', 'Helvetica Neue', Arial, sans-serif";
export const CODE_FONT = "'JetBrains Mono', ui-monospace, Menlo, monospace";

export function clamp01(x: number) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
export function smoothstep(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Eases towards 1 while something is wanted, and back to 0 after. */
export const ease = (now: number, want: boolean, dt: number, speed = 9) => now + ((want ? 1 : 0) - now) * Math.min(1, dt * speed);

/** Time that moves in steps, about nine a second, the way pixel animation is drawn. */
export const onSteps = (elapsed: number, perSecond = 9) => Math.floor(elapsed * perSecond) / perSecond;

/** Settles past 1 and back, for parts that pop into place. */
export function popIn(t: number) {
  const x = clamp01(t);
  const c = 1.70158;
  return x === 0 ? 0 : 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
}

export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Repeatable random value in 0..1 for a point. */
export function hash2(a: number, b: number) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Smooth 2D value noise in 0..1. */
export function noise2(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return lerp(
    lerp(hash2(xi, yi), hash2(xi + 1, yi), u),
    lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u),
    v
  );
}
export const fbm = (x: number, y: number) =>
  noise2(x, y) * 0.55 + noise2(x * 2.1, y * 2.1) * 0.28 + noise2(x * 4.3, y * 4.3) * 0.17;

/** A drawing surface laid out in small units but painted at `scale` times that, so edges stay sharp. */
export function screenCanvas(w: number, h: number, scale = 4) {
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { canvas, ctx, tex };
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  font: "sign" | "code" = "sign"
) {
  ctx.font = font === "sign" ? `700 ${size * SIGN_SIZE}px ${SIGN_FONT}` : `700 ${size}px ${CODE_FONT}`;
  ctx.fillStyle = color;
  ctx.textBaseline = "top";
  ctx.fillText(text, x, y);
}
