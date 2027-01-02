"use client";

import { useEffect, useRef, useState } from "react";
import { PixelIcon } from "@/components/PixelIcon";
import { onTakes } from "@/lib/loading";

interface WorkbenchPreloaderProps {
  ready: boolean;
  /** The visitor has pressed the button, or did so earlier in this visit. */
  entered: boolean;
  onEnter: (press: Event) => void;
  /** The sun on the route bar, or null while the bar is hidden. */
  sunTarget: () => HTMLElement | null;
  /** Called when the sun has reached the bar. */
  onLanded: () => void;
}

/** Screen pixels per art pixel, about the size the 3D world uses. */
const SCALE = 3;
const SUN = 21;
/** Shortest time on screen, in ms since the page was opened, so it never just flickers past. */
const MIN_SHOWN = 1300;
const FLIGHT = 820;
/**
 * How the bar gets on: at these times, as shares of what loading should take, it has done these shares of the way that was
 * left. It goes at one pace up to the time it should be over. If that was too little it slows down, but never stands still.
 */
const PACE = [[0, 0], [1, 0.84], [1.5, 0.91], [2.3, 0.955], [4, 0.985]] as const;
const SPEAKER = ["   k   k ", "  kk k  k", "kkkk  k k", "kkkk  k k", "kkkk  k k", "  kk k  k", "   k   k "];
const ARROW = ["   k   ", "   kk  ", "kkkkkk ", "kkkkkkk", "kkkkkk ", "   kk  ", "   k   "];

/**
 * While the 3D world loads, the bar from the bottom of the page fills up as a progress bar, at the pace that loading should
 * have on this device, in front of a small flat
 * version of the first scene at the visitor's own time of day. Below it stands how the site is best seen, and once
 * everything is there, a button to go in with: a browser lets no page make a sound before a press. Then the scene
 * dissolves into the real one, and the sun drops down to the route bar to mark the way.
 */
export function WorkbenchPreloader({ ready, entered, onEnter, sunTarget, onLanded }: WorkbenchPreloaderProps) {
  const [stage, setStage] = useState<"loading" | "waiting" | "leaving" | "done">("loading");
  /** Back from another page of the site: it opens by itself then. */
  const [wasIn] = useState(entered);
  const across = useRef<HTMLDivElement | null>(null);
  const down = useRef<HTMLDivElement | null>(null);
  const filled = useRef<HTMLDivElement | null>(null);
  const picture = useRef<HTMLDivElement | null>(null);
  const sunTargetRef = useRef(sunTarget);
  sunTargetRef.current = sunTarget;
  const onLandedRef = useRef(onLanded);
  onLandedRef.current = onLanded;

  /**
   * Has the bar go on from where it is. The window on the full bar slides to the right and the picture in it to the left by
   * as much, in one go: these are movements that a browser keeps up while the page itself is too busy to do anything.
   */
  const moving = useRef<Animation[]>([]);
  /** How far off the end the bar is at a time, in pixels, once it has been set going. */
  const off = useRef<((now: number) => number) | null>(null);
  const fill = useRef((takes: (share: number) => number, pace: readonly (readonly [number, number])[]) => {
    const [f, p] = [filled.current, picture.current];
    if (!f || !p) return null;
    // Worked out from the clock: after a long while of being busy the page itself doesn't know yet how far its bar has come
    const left = off.current?.(performance.now()) ?? -new DOMMatrix(getComputedStyle(f).transform).m41;
    const ms = takes(left / (f.offsetWidth || 1));
    const all = pace[pace.length - 1][0];
    const before = moving.current;
    moving.current = [f, p].map((el, i) =>
      el.animate(
        pace.map(([t, done]) => ({ offset: t / all, transform: `translateX(${(i ? 1 : -1) * left * (1 - done)}px)` })),
        { fill: "both", duration: ms * all }
      )
    );
    before.forEach((an) => an.cancel());
    const bar = moving.current[0];
    off.current = (now) => {
      const t = typeof bar.startTime === "number" ? Math.min(all, Math.max(0, (now - bar.startTime) / ms)) : 0;
      const i = Math.max(1, pace.findIndex(([at]) => at >= t));
      const [[t0, d0], [t1, d1]] = [pace[i - 1], pace[i]];
      return left * (1 - d0 - ((d1 - d0) * (t - t0)) / (t1 - t0));
    };
    return moving.current[0].finished.catch(() => undefined);
  });
  useEffect(() => {
    if (ready) return;
    return onTakes((left) => void fill.current(() => left, PACE));
  }, [ready]);

  const letIn = useRef<(() => void) | null>(null);
  const enteredRef = useRef(entered);
  useEffect(() => {
    enteredRef.current = entered;
    if (entered) letIn.current?.();
  }, [entered]);

  useEffect(() => {
    if (!ready) return;
    let stop = false;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const animations: Animation[] = [];

    const leave = async () => {
      await wait(Math.max(0, MIN_SHOWN - performance.now()));
      if (stop) return;
      // Now that everything is there it runs to the end, for longer the further that is
      await fill.current((share) => 260 + 620 * Math.min(1, share), [[0, 0], [1, 1]]);
      await wait(140);
      if (stop) return;
      if (!enteredRef.current) {
        setStage("waiting");
        await new Promise<void>((r) => (letIn.current = r));
        if (stop) return;
      }
      setStage("leaving");
      const a = across.current;
      const b = down.current;
      const to = sunTargetRef.current()?.getBoundingClientRect();
      const from = a?.getBoundingClientRect();
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!calm && a && b && to && from) {
        const dx = to.left + to.width / 2 - (from.left + from.width / 2);
        const dy = to.top + to.height / 2 - (from.top + from.height / 2);
        const small = to.width / from.width;
        const play = (el: Element, frames: Keyframe[], easing: string) => {
          const an = el.animate(frames, { fill: "forwards", duration: FLIGHT, easing });
          animations.push(an);
          return an.finished.catch(() => undefined);
        };
        // Sideways steadily, down with gathering speed: together they make an arc
        void play(a, [{ transform: "none" }, { transform: `translateX(${dx}px)` }], "cubic-bezier(0.3, 0.2, 0.6, 1)");
        await play(b, [{ transform: "none" }, { transform: `translateY(${dy}px) scale(${small})` }], "cubic-bezier(0.55, 0, 0.75, 0.75)");
      } else {
        onLandedRef.current();
        await wait(500);
      }
      if (stop) return;
      onLandedRef.current();
      setStage("done");
    };
    void leave();
    return () => {
      stop = true;
      animations.forEach((an) => an.cancel());
    };
  }, [ready]);

  if (stage === "done") return null;
  const leaving = stage === "leaving";

  return (
    <div className={`loader-box z-50 overflow-hidden ${leaving ? "pointer-events-none" : ""}`}>
      <div className={`absolute inset-0 bg-(--loader-sky) transition-opacity duration-500 ease-out ${leaving ? "opacity-0" : ""}`}>
        <FlatScene />
        <div className="scene-window">
          <div className="absolute inset-x-0 top-(--horizon)">
            <div role="status" className="route absolute left-1/2 -translate-x-1/2" style={{ top: 11 * SCALE, paddingBottom: "calc(var(--px) * 2)" }}>
              <div aria-hidden="true" className="relative h-[calc(var(--px)*18)] overflow-hidden">
                <div className="pixel-art absolute inset-0 bg-[image:var(--art-ahead)]" />
                {/* The window slides to the right and the picture in it to the left by as much, so it stays put and only
                    more of it shows. Moving is something the browser can go on doing while the page is busy */}
                <div ref={filled} className="loader-filled absolute inset-0 overflow-hidden">
                  <div ref={picture} className="loader-picture absolute inset-0">
                    <div className="pixel-art absolute inset-0 bg-[image:var(--art-strip-sky)]" />
                    <div className="pixel-art absolute inset-0 bg-[image:var(--art-strip-land)] [[data-ground=snow]_&]:bg-[image:var(--art-strip-snow)]" />
                  </div>
                </div>
              </div>
              {/* Only for people who have the page read to them */}
              <span className="sr-only">{stage === "loading" ? "Loading" : "Ready"}</span>
            </div>
            {!wasIn && (
              <div className="welcome">
                <div>
                  <h2>
                    <PixelIcon art={SPEAKER} ink={{ k: "currentColor" }} />
                    Best with the sound on
                  </h2>
                  <p className="phone:hidden">You're about to walk through my work.</p>
                  <p className="hidden phone:block">You can walk through my work here, but it's better on a laptop or desktop.</p>
                </div>
                <button type="button" onClick={(e) => onEnter(e.nativeEvent)} disabled={stage !== "waiting"} className="plate plate-orange">
                  Let's go
                  <PixelIcon art={ARROW} ink={{ k: "#fffdf0" }} px={2} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="scene-window pointer-events-none">
        <div className="absolute inset-x-0 top-(--horizon)">
          <div
            ref={across}
            className="absolute left-[calc(50%+76px)]"
            style={{ width: SUN * SCALE, height: SUN * SCALE, top: "var(--sun-up)" }}
          >
            <div ref={down} className="pixel-art h-full w-full bg-[image:var(--art-sunrise)] will-change-transform" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The first scene as a flat picture: behind the bar while the 3D world loads, and in its place where there is none. */
export function FlatScene() {
  return (
    // Everything hangs from the horizon, a little below the middle
    <div aria-hidden="true" className="scene-window">
      <div className="absolute inset-x-0 top-(--horizon)">
        <div className="pixel-art absolute inset-x-0 bottom-0 bg-[image:var(--art-sky)]" style={{ height: 160 * SCALE, backgroundSize: `${8 * SCALE}px auto` }} />
        <Strip art="hills" height={48} top={-44} />
        <div className="absolute inset-x-0 h-[100vh] bg-(--loader-ground)" style={{ top: 38 * SCALE }} />
        <Strip art="ground" height={44} top={-4} />
      </div>
    </div>
  );
}

/** A repeating band of scenery. */
function Strip({ art, height, top }: { art: "hills" | "ground"; height: number; top: number }) {
  return (
    <div
      className="pixel-art absolute inset-x-0 bg-repeat-x"
      style={{ top: top * SCALE, height: height * SCALE, backgroundImage: `var(--art-${art})`, backgroundSize: `${256 * SCALE}px auto`, backgroundPositionX: "50%" }}
    />
  );
}
