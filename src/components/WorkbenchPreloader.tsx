"use client";

import { useEffect, useRef, useState } from "react";
import { PixelIcon } from "@/components/PixelIcon";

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
const SPEAKER = ["   k   k ", "  kk k  k", "kkkk  k k", "kkkk  k k", "kkkk  k k", "  kk k  k", "   k   k "];
const ARROW = ["   k   ", "   kk  ", "kkkkkk ", "kkkkkkk", "kkkkkk ", "   kk  ", "   k   "];

/**
 * While the 3D world loads, the bar from the bottom of the page fills up as a progress bar, in front of a small flat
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
      // The bar has only been creeping up to here. Now that everything is there, it runs to the end
      const [f, p] = [filled.current, picture.current];
      if (f && p) {
        const left = new DOMMatrix(getComputedStyle(f).transform).m41;
        const run = [f, p].map((el, i) => {
          const an = el.animate([{ transform: `translateX(${i ? -left : left}px)` }, { transform: "none" }], { fill: "forwards", duration: 320, easing: "steps(12)" });
          animations.push(an);
          return an.finished.catch(() => undefined);
        });
        await Promise.all(run);
        await wait(140);
        if (stop) return;
      }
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
                  <p className="phone:hidden">You're about to walk through my work. It's made for a big screen like this one.</p>
                  <p className="hidden phone:block">You're about to walk through my work. It's even better on a laptop or desktop.</p>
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
