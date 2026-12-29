"use client";

import { useEffect, useRef, useState } from "react";
import { SPIDER_H, SPIDER_W, SpiderStampIcon } from "@/components/SpiderStampIcon";

interface WorkbenchPreloaderProps {
  ready: boolean;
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
 * While the 3D world loads, the spider walks through a small flat version of its first scene, at the visitor's own
 * time of day. Then the
 * scene dissolves into the real one, and the sun drops down to the route bar to mark the way.
 */
export function WorkbenchPreloader({ ready, sunTarget, onLanded }: WorkbenchPreloaderProps) {
  const [stage, setStage] = useState<"walking" | "leaving" | "done">("walking");
  const across = useRef<HTMLDivElement | null>(null);
  const down = useRef<HTMLDivElement | null>(null);
  const sunTargetRef = useRef(sunTarget);
  sunTargetRef.current = sunTarget;
  const onLandedRef = useRef(onLanded);
  onLandedRef.current = onLanded;

  useEffect(() => {
    if (!ready) return;
    let stop = false;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const animations: Animation[] = [];

    const leave = async () => {
      await wait(Math.max(0, MIN_SHOWN - performance.now()));
      if (stop) return;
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
    <div className={`fixed inset-0 z-50 overflow-hidden ${leaving ? "pointer-events-none" : ""}`}>
      <div className={`absolute inset-0 bg-(--loader-sky) transition-opacity duration-500 ease-out ${leaving ? "opacity-0" : ""}`}>
        {/* Everything hangs from the horizon, a little below the middle */}
        <div className="absolute inset-x-0 top-[56%]">
          <div
            className="pixel-art absolute inset-x-0 bottom-0 bg-[image:var(--art-sky)]"
            style={{ height: 160 * SCALE, backgroundSize: `${8 * SCALE}px auto` }}
          />
          <Strip art="hills" height={48} top={-44} seconds={90} />
          <div className="absolute inset-x-0 h-[100vh] bg-(--loader-ground)" style={{ top: 38 * SCALE }} />
          <Strip art="ground" height={44} top={-4} seconds={11.2} />
          <div
            className="pixel-art absolute left-1/2 -translate-x-1/2 bg-[image:var(--art-shadow)]"
            style={{ width: 86 * SCALE, height: 16 * SCALE, top: 13 * SCALE }}
          />
          <div className="absolute left-1/2 -translate-x-1/2" style={{ top: (33 - SPIDER_H) * SCALE, width: SPIDER_W * SCALE }}>
            <SpiderStampIcon scale={SCALE} walking className="spider-light" />
          </div>
          <p role="status" className="absolute inset-x-0 text-center font-display text-xl font-semibold text-(--caption)" style={{ top: 52 * SCALE }}>
            Calibrating legs…
          </p>
        </div>
      </div>

      <div className="absolute inset-x-0 top-[56%]">
        <div
          ref={across}
          className="absolute left-[calc(50%+76px)]"
          style={{ width: SUN * SCALE, height: SUN * SCALE, top: -92 * SCALE }}
        >
          <div ref={down} className="pixel-art h-full w-full bg-[image:var(--art-sunrise)] will-change-transform" />
        </div>
      </div>
    </div>
  );
}

/** A repeating band of scenery sliding past. The ground keeps pace with the feet. */
function Strip({ art, height, top, seconds }: { art: "hills" | "ground"; height: number; top: number; seconds: number }) {
  const width = 256 * SCALE;
  return (
    <div
      className="pixel-art scenery absolute left-0"
      style={{
        top: top * SCALE,
        height: height * SCALE,
        width: `calc(100% + ${width}px)`,
        backgroundImage: `var(--art-${art})`,
        backgroundSize: `${width}px auto`,
        animationDuration: `${seconds}s`,
      }}
    />
  );
}
