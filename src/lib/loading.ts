/**
 * How long the 3D world still takes to load, as well as anybody can say. The page that builds it guesses at every step,
 * and the loading screen has its bar go by the last guess.
 */
type Guess = { left: number; at: number };
let guess: Guess | null = null;
let hear: ((left: number) => void) | null = null;

/** In ms from now. */
export function takes(left: number) {
  guess = { left, at: performance.now() };
  hear?.(left);
}

/** Tells the last guess, if there is one, and all that follow. */
export function onTakes(f: (left: number) => void) {
  hear = f;
  if (guess) f(Math.max(200, guess.left - (performance.now() - guess.at)));
  return () => {
    if (hear === f) hear = null;
  };
}

/** What each part took on this device the last time, in ms. */
export interface Took {
  build: number;
  shaders: number;
}
const KEY = "loading-took";
export function tookBefore(): Took | null {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return t && t.build > 0 && t.shaders > 0 ? { build: t.build, shaders: t.shaders } : null;
  } catch {
    return null;
  }
}
export function keepTook(t: Took) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ build: Math.round(t.build), shaders: Math.round(t.shaders) }));
  } catch {}
}

/** Resolves once what the page looks like now has been drawn, so that the bar moves on while the page is busy. */
export const painted = () =>
  new Promise<void>((done) => {
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
    // Nothing is drawn in a tab that nobody looks at
    setTimeout(done, 120);
  });
