import { onward, THERE, walkTime } from "@/lib/steps";

/**
 * The walk on phones. There the page does not scroll through it: every swipe is one stop, in whichever direction it goes,
 * and everything else on the scene is a tap. So a finger never has to be careful about what it means. Swiping again on the
 * way there does not add another stop, it only makes him hurry.
 */

/** A finger that has gone this far, in px, is swiping and not tapping. */
const FROM = 10;
/** It has to go this far, in px, or this fast at the end, in px per ms, to go on to the next stop. */
const FAR = 28;
const FLICK = 0.3;
/** How far along, in stops, the finger can pull the walk before it lets go. */
const PULL = 0.4;
/** How much quicker he walks after the hardest flick, and when he is told to hurry. */
const BRISK = 0.3;
const HURRY = 1.6;

export interface PhoneWalk {
  /** Where the walk is, in stops, and where it is going. */
  f: number;
  goal: number;
  /** A finger has hold of it. */
  held: boolean;
  /** With a `flick` from 0 to 1 he walks quicker. */
  go: (stop: number, flick?: number) => void;
  /** One stop on (1) or back (-1), from wherever he is. Returns where that is: one past the last is the foot of the page. */
  next: (way: number) => number;
  /** Once per frame. True if it has moved. */
  step: (now: number) => boolean;
  destroy: () => void;
}

interface Options {
  at: number;
  last: number;
  calm: boolean;
  /** Where the spider itself has got to. */
  along: () => number;
  /** Swiped to a stop. One past the last is the foot of the page. */
  onGo: (stop: number, flick: number) => void;
  /** A finger has begun to move it. */
  onHold: () => void;
}

export function createPhoneWalk({ at, last, calm, along, onGo, onHold }: Options): PhoneWalk {
  let from = at;
  let lasts = 0;
  /** How much of the way is done, by time, when that was, and how fast it goes on. */
  let t = 1;
  let then = 0;
  let pace = 1;
  let hurry = 1;
  let told = at;
  let press: { id: number; x: number; y: number; f: number; side: boolean; far: boolean; takes: boolean; most: number; was: { at: number; by: number }[] } | null = null;
  /** The click that ends a swipe is not meant for anything. */
  let swiped = false;

  const walk: PhoneWalk = {
    f: at,
    goal: at,
    held: false,
    go(stop, flick = 0) {
      const to = Math.max(0, Math.min(last, stop));
      if (to === walk.goal && walk.f !== to && t < 1) return void (hurry = HURRY);
      walk.goal = to;
      from = walk.f;
      t = 0;
      then = performance.now();
      pace = hurry = 1;
      lasts = calm ? 0 : walkTime(Math.abs(walk.goal - along())) / (1 + BRISK * flick);
    },
    next: (way) => Math.max(0, Math.min(last + 1, onward(along(), walk.goal, way))),
    step(now) {
      if (!walk.held && walk.f !== walk.goal) {
        const dt = Math.max(0, now - then);
        then = now;
        pace += (hurry - pace) * Math.min(1, dt / 200);
        t = lasts > 0 ? Math.min(1, t + (dt * pace) / lasts) : 1;
        walk.f = t < 1 ? from + (walk.goal - from) * (0.3 * t + 0.7 * t * t * (3 - 2 * t)) : walk.goal;
      }
      const moved = walk.f !== told;
      told = walk.f;
      return moved;
    },
    destroy() {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("click", onClick, true);
    },
  };

  /** Up and to the left is on, down and to the right is back. */
  const pulled = (e: PointerEvent) => (press!.side ? press!.x - e.clientX : press!.y - e.clientY);

  const onDown = (e: PointerEvent) => {
    swiped = false;
    // A second finger is for making the page larger
    if (!e.isPrimary) return letGo(false);
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!(e.target instanceof Element) || !e.target.closest(".scene-box, .pilot-spot, .dock")) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, f: walk.f, side: false, far: false, takes: false, most: 0, was: [] };
  };
  const onMove = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    if (e.pointerType === "mouse" && e.buttons === 0) return letGo(false);
    const [dx, dy] = [Math.abs(e.clientX - press.x), Math.abs(e.clientY - press.y)];
    if (!press.far) {
      if (Math.max(dx, dy) < FROM) return;
      press.far = swiped = true;
      press.side = dx > dy;
      // On his way he goes on walking, whatever the finger does. What it wants is clear once it lets go
      press.takes = walk.f === walk.goal && Math.abs(along() - walk.goal) < THERE;
      if (press.takes) {
        walk.held = true;
        onHold();
      }
    }
    const by = pulled(e);
    if (Math.abs(by) > Math.abs(press.most)) press.most = by;
    press.was.push({ at: e.timeStamp, by });
    if (press.was.length > 6) press.was.shift();
    if (!press.takes) return;
    // It gives a little, the more the finger pulls, and hardly at all where there is nowhere to go
    const wide = press.side ? window.innerWidth : window.innerHeight * 0.7;
    const f = press.f + Math.sign(by) * PULL * (1 - Math.exp((-Math.abs(by) / wide) * 1.8));
    walk.f = f < 0 ? f * 0.15 : f > last ? last + (f - last) * 0.15 : f;
    walk.f = Math.max(0, Math.min(last, walk.f));
  };
  const letGo = (on: boolean, by = 0, at = 0) => {
    if (!press) return;
    const { far, takes, was, most } = press;
    press = null;
    walk.held = false;
    if (!far) return;
    const first = was.find((w) => at - w.at < 120);
    const end = was[was.length - 1];
    const speed = first && end && end.at > first.at ? (end.by - first.by) / (end.at - first.at) : 0;
    const flick = Math.abs(speed) > FLICK && Math.sign(speed) === Math.sign(by);
    // Pulled out and pushed back again means no
    const back = (Math.abs(speed) > FLICK && !flick) || by * most < most * most * 0.6;
    const next = on && !back && (Math.abs(by) > FAR || flick);
    // While he was held he only leaned that way
    if (next) onGo(takes ? walk.goal + Math.sign(by) : walk.next(Math.sign(by)), Math.min(1, Math.max(0, (Math.abs(speed) - 0.5) / 1.5)));
    else if (takes) onGo(walk.goal, 0);
  };
  const onUp = (e: PointerEvent) => press?.id === e.pointerId && letGo(true, pulled(e), e.timeStamp);
  const onCancel = (e: PointerEvent) => press?.id === e.pointerId && letGo(false);
  const onClick = (e: MouseEvent) => {
    if (!swiped) return;
    swiped = false;
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
  window.addEventListener("click", onClick, true);
  return walk;
}

/**
 * On an iPhone the page starts a little way down, see `--run` in globals.css: Safari shows what is above and below the
 * window behind its own bars, as long as it is part of the page.
 */
export const pageTop = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--run")) || 0;
