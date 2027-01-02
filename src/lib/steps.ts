/**
 * The walk goes one stop at a time, however hard somebody scrolls or swipes: to the next one or to the one before, and there
 * it stands still until they ask again. All places here are counted in stops. One past the last is the foot of the page.
 */

/** This close to a stop, he has got there. */
export const THERE = 0.1;

/**
 * Where to go when somebody asks for the next stop (1) or the one before (-1). `at` is where he is, and `goal` where he is on
 * his way to, if he is. Asked for the same way again he just goes on to where he was going, and the other way turns him round.
 */
export function onward(at: number, goal: number | null, way: number): number {
  const near = Math.round(at);
  const there = Math.abs(at - near) < THERE;
  if (goal === null || Math.abs(goal - at) < THERE) return there ? near + way : way > 0 ? Math.ceil(at) : Math.floor(at);
  if (Math.sign(goal - at) === way) return goal;
  // Back to the stop he has just left
  return way < 0 ? Math.min(goal - 1, there ? near : Math.floor(at)) : Math.max(goal + 1, there ? near : Math.ceil(at));
}

/** In ms: how long it takes to walk `far` stops, or to leap there if it is many. */
export const walkTime = (far: number) => 950 + 900 * Math.max(0.2, far);

/** It takes this much scrolling, in px, to set off. */
const PUSH = 24;
/** What is smaller than this is a hand that rests on the wheel or comes off it. */
const TREMBLE = 4;
/** After this long without scrolling, in ms, the next bit of it is a new push. */
const QUIET = 140;
/** Who keeps on scrolling goes on from a stop after this long, in ms, and only with pushes that are at least this big, in px. */
const STAY = 500;
const KEEPS_ON = 50;
/** A finger on a large screen has to go this far, in px. */
const SWIPE = 36;

interface Options {
  /** Where the page is and where it is going, or null while it does not listen, as behind an open panel. */
  where: () => { at: number; goal: number | null } | null;
  last: number;
  go: (stop: number) => void;
  /** Scrolls up within the foot of the page by so many px, and no further than where it begins. */
  rise: (by: number) => void;
}

/**
 * Turns the wheel, the keys and, on large touch screens, the finger into steps. A trackpad goes on scrolling by itself long
 * after the hand has left it, and none of that may count as asking again. Phones have phone-walk.ts.
 */
export function createSteps({ where, last, go, rise }: Options) {
  let sum = 0;
  let way = 0;
  let size = 0;
  let lastAt = -1e9;
  let walkedAt = -1e9;
  /** This push has had its step. */
  let spent = false;

  /** Whether scrolling this way from here is a step. Inside the foot of the page, and above the start, it is just scrolling. */
  const mine = (at: number, dir: number) => (dir > 0 ? at < last + 0.98 : at > 0.01 && at < last + 1.02);
  const step = (w: { at: number; goal: number | null }, dir: number) => {
    const to = Math.max(0, Math.min(last + 1, onward(w.at, w.goal, dir)));
    if (to !== w.goal) go(to);
  };
  const elsewhere = (e: Event) => !(e.target instanceof Element) || e.target.closest("[data-lenis-prevent]:not(.scroll-wheel), input, textarea, select, [contenteditable]") !== null;

  const onWheel = (e: WheelEvent) => {
    // With Ctrl it makes the page larger, and sideways it is for the browser
    if (e.ctrlKey || e.defaultPrevented || elsewhere(e) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const w = where();
    const by = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? window.innerHeight : 1);
    if (!w || by === 0) return;
    const deep = by < 0 && w.goal === null && w.at >= last + 1.02;
    if (!deep && w.goal === null && !mine(w.at, Math.sign(by))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // When the hand did it, and not when a busy page got round to it
    const now = e.timeStamp;
    if (w.goal !== null || deep) walkedAt = now;
    const quiet = now - lastAt > QUIET;
    lastAt = now;
    if (deep) {
      rise(by);
      // The same push does not take him out of there as well
      [way, size, spent] = [-1, Math.abs(by), true];
      return;
    }
    if (Math.abs(by) < TREMBLE && size >= TREMBLE && !quiet) return;
    const dir = Math.sign(by);
    const big = Math.abs(by);
    const fresh = quiet || dir !== way || big > size * 1.6 + 12 || (big >= KEEPS_ON && now - walkedAt > STAY);
    if (fresh) {
      if (quiet || dir !== way || spent) sum = 0;
      spent = false;
    }
    way = dir;
    size = fresh ? big : size * 0.7 + big * 0.3;
    sum += big;
    if (spent || sum < PUSH) return;
    spent = true;
    step(w, dir);
  };

  const KEYS: Record<string, number> = { ArrowDown: 1, PageDown: 1, " ": 1, ArrowUp: -1, PageUp: -1 };
  const onKey = (e: KeyboardEvent) => {
    const dir = (KEYS[e.key] ?? 0) * (e.key === " " && e.shiftKey ? -1 : 1);
    if (!dir || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || elsewhere(e)) return;
    if (e.key === " " && (e.target as Element).closest("button, a, summary, [role]")) return;
    const w = where();
    if (!w || !(mine(w.at, dir) || w.goal !== null)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) step(w, dir);
  };

  let finger: { x: number; y: number; done: boolean } | null = null;
  const onTouchStart = (e: TouchEvent) => {
    finger = e.touches.length === 1 && !elsewhere(e) ? { x: e.touches[0].clientX, y: e.touches[0].clientY, done: false } : null;
  };
  const onTouchMove = (e: TouchEvent) => {
    // Something in the scene may be in the hand
    if (!finger || e.touches.length !== 1 || document.documentElement.classList.contains("holding")) return;
    const [dx, dy] = [e.touches[0].clientX - finger.x, finger.y - e.touches[0].clientY];
    const w = where();
    if (!w || dy === 0 || (!finger.done && (Math.abs(dx) > Math.abs(dy) || !(mine(w.at, Math.sign(dy)) || w.goal !== null)))) return;
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
    if (finger.done || Math.abs(dy) < SWIPE) return;
    finger.done = true;
    step(w, Math.sign(dy));
  };

  // Before anybody else hears of it
  const first = { passive: false, capture: true } as const;
  window.addEventListener("wheel", onWheel, first);
  window.addEventListener("keydown", onKey);
  window.addEventListener("touchstart", onTouchStart, { passive: true });
  window.addEventListener("touchmove", onTouchMove, first);
  return {
    destroy() {
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove, { capture: true });
    },
  };
}
