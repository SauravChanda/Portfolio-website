import type Lenis from "lenis";

/** How far from a stop, in stops, its text is still fully solid. The text fade starts here. */
export const SOLID = 0.24;
/** A scroll that has got this far from a stop is meant to go on to the next. */
const ONWARD = 0.12;
/** How long the scroll has to be left alone before the page starts to glide, in ms. */
const WAIT = 160;
/** Glide time in seconds: a base, plus this much for each whole stop still to go. */
const GLIDE_BASE = 0.7;
const GLIDE_PER_STOP = 3;
/** The glide may take over once the scroll has slowed to this, in px per ms. */
const TAKE_OVER_SPEED = 0.6;

/**
 * Which stop to glide to when scrolling that began at `from` comes to rest at `at` (both counted in
 * stops), or null to leave the page where it is. It only ever finishes the move that was started:
 * coming up to a stop it goes the rest of the way, and once a stop is clearly behind you it carries
 * on to the next one, never back.
 */
export function settleStop(from: number, at: number): number | null {
  const near = Math.round(at);
  const off = at - near;
  if (Math.abs(off) < 0.002) return null;
  const move = at - from;
  if (Math.abs(move) < 0.002) return Math.abs(off) > ONWARD ? near : null;

  const dir = Math.sign(move);
  const past = off * dir;
  if (past > ONWARD) return near + dir;
  // A small move away from a stop you were already at: stay
  if (past > 0 && (from - near) * dir > -0.02) return null;
  return near;
}

/** Starts at the speed the page is already moving at and comes to a soft stop. */
const glide = (v: number) => (t: number) => v * t * (1 - t) * (1 - t) + t * t * (3 - 2 * t);

/**
 * Watches the scroll and, when it is left near a stop, glides the rest of the way. Any new scroll,
 * key or touch takes over at once. `room` is the scroll distance of the whole walk in px.
 */
export function createScrollSettle(lenis: Lenis, room: () => number, last: number) {
  let waiting = true; // there is a scroll whose resting place has not been looked at yet
  let from = lenis.scroll;
  let rest = lenis.scroll;
  let goal: number | null = null; // the stop being glided to
  let held = false; // a finger on the screen, or the scrollbar
  let inputAt = performance.now();
  let glideAt = 0; // where the glide last put the page
  let y = lenis.scroll;
  let time = inputAt;

  const input = () => {
    inputAt = performance.now();
    goal = null;
    if (waiting) return;
    waiting = true;
    from = rest;
  };
  const onNativeScroll = () => {
    if (lenis.isScrolling === "smooth") return;
    // The last event of a glide that was paused, not a new scroll
    if (goal !== null && Math.abs(window.scrollY - glideAt) < 2) return;
    input();
  };
  const onVirtual = ({ deltaY }: { deltaY: number }) => {
    if (deltaY !== 0) input();
  };

  const pause = () => {
    // Stops the glide where it is. `goal` is kept, so a plain tap lets it carry on afterwards
    if (goal === null || lenis.isStopped) return;
    lenis.stop();
    lenis.start();
  };
  const hold = () => {
    held = true;
    pause();
  };
  const release = () => {
    if (!held) return;
    held = false;
    inputAt = performance.now();
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (e.touches.length === 0) release();
  };
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.clientX >= window.innerWidth - 16) hold();
  };
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.buttons === 0) release();
  };

  const offVirtual = lenis.on("virtual-scroll", onVirtual);
  const passive = { passive: true } as const;
  window.addEventListener("scroll", onNativeScroll, passive);
  window.addEventListener("resize", input);
  window.addEventListener("touchstart", hold, passive);
  window.addEventListener("touchend", onTouchEnd, passive);
  window.addEventListener("touchcancel", onTouchEnd, passive);
  window.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove, passive);
  window.addEventListener("pointerup", release);

  const glideTo = (stop: number, speed: number) => {
    const target = (stop / last) * room();
    const distance = target - lenis.scroll;
    goal = stop;
    if (Math.abs(distance) < 1) {
      goal = null;
      return;
    }
    const duration = GLIDE_BASE + GLIDE_PER_STOP * Math.abs((distance / room()) * last);
    const v = Math.max(-1, Math.min(3, (speed * duration * 1000) / distance));
    lenis.scrollTo(target, { duration, easing: glide(v), onComplete: () => (goal = null) });
  };

  return {
    /** Call once per frame, after lenis.raf. */
    update(now: number) {
      const speed = now > time ? (lenis.scroll - y) / (now - time) : 0;
      y = lenis.scroll;
      time = now;
      if (!waiting) rest = y;
      if (goal !== null && lenis.isScrolling === "smooth") glideAt = y;
      if (held || lenis.isStopped || performance.now() - inputAt < WAIT) return;

      // A glide that a tap or an open panel interrupted
      if (goal !== null) {
        if (!lenis.isScrolling) glideTo(goal, 0);
        return;
      }
      if (!waiting || Math.abs(speed) > TAKE_OVER_SPEED) return;
      waiting = false;
      rest = y;
      const length = room();
      // Where the scroll is heading, which is a little ahead of where it is now
      const end = lenis.targetScroll;
      if (end >= length) return; // on the last stop, or on the way down to the footer
      const stop = settleStop((from / length) * last, (end / length) * last);
      if (stop !== null) glideTo(stop, speed);
    },
    /** For jumps that already end on a stop. */
    skip() {
      waiting = false;
      goal = null;
    },
    destroy() {
      offVirtual();
      window.removeEventListener("scroll", onNativeScroll);
      window.removeEventListener("resize", input);
      window.removeEventListener("touchstart", hold);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", release);
    },
  };
}
