"use client";

import { useEffect, useRef, useState } from "react";
import { dayNow } from "@/lib/world/clock";
import { skiesNow } from "@/lib/weather";
import { createWorld, type World } from "@/lib/world/create-world";

interface MechScrollSceneProps {
  scrollProgressRef: React.MutableRefObject<number>;
  onReady: () => void;
  onMapClick?: () => void;
}

/** Runs the 3D world behind the page and feeds it scroll, pointer and clicks. */
export function MechScrollScene({ scrollProgressRef, onReady, onMapClick }: MechScrollSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);
  /** Bumped to rebuild the scene if the graphics card drops it. */
  const [attempt, setAttempt] = useState(0);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let world: World | null = null;
    let raf = 0;
    let retry = 0;
    let cancelled = false;
    const cleanups: (() => void)[] = [];

    const start = async () => {
      // Signs and screens are drawn onto textures, so their fonts have to be there first.
      await Promise.race([
        Promise.all([document.fonts.load("700 16px 'Anek Latin'"), document.fonts.load("500 16px 'JetBrains Mono'")]),
        new Promise((r) => setTimeout(r, 2500)),
      ]).catch(() => undefined);
      if (cancelled) return;

      const size = () => [
        container.clientWidth || window.innerWidth,
        container.clientHeight || window.innerHeight,
      ] as const;
      try {
        world = createWorld(...size(), window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      } catch {
        setFailed(true);
        onReadyRef.current();
        return;
      }
      const w = world;
      container.replaceChildren(w.canvas);

      const at = (e: MouseEvent) => {
        const r = w.canvas.getBoundingClientRect();
        return [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)] as const;
      };
      const onMove = (e: PointerEvent) => w.pointer(...at(e));
      const onClick = (e: MouseEvent) => {
        if (w.click(...at(e)) === "map") onMapClickRef.current?.();
      };
      const onResize = () => w.resize(...size());
      window.addEventListener("pointermove", onMove, { passive: true });
      w.canvas.addEventListener("click", onClick);
      window.addEventListener("resize", onResize);
      const onLost = (e: Event) => {
        e.preventDefault();
        cancelAnimationFrame(raf);
        if (attempt < 3) retry = window.setTimeout(() => setAttempt((n) => n + 1), 600);
        else setFailed(true);
      };
      w.canvas.addEventListener("webglcontextlost", onLost);
      cleanups.push(
        () => window.removeEventListener("pointermove", onMove),
        () => w.canvas.removeEventListener("click", onClick),
        () => window.removeEventListener("resize", onResize),
        () => w.canvas.removeEventListener("webglcontextlost", onLost)
      );

      let last = performance.now();
      let ready = false;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        // Nothing to draw once the footer covers the whole window
        const covered = window.scrollY > document.documentElement.scrollHeight - window.innerHeight - 2 &&
          (document.querySelector("footer")?.getBoundingClientRect().top ?? 1) <= 0;
        w.frame(dt, scrollProgressRef.current, dayNow(), skiesNow(), !covered);
        const f = scrollProgressRef.current * 4;
        w.canvas.style.cursor = f < 0.2 || Math.abs(f - 3) < 0.2 ? "pointer" : "";
        if (!ready) {
          ready = true;
          onReadyRef.current();
        }
      };
      raf = requestAnimationFrame(loop);
    };
    void start();

    return () => {
      cancelled = true;
      window.clearTimeout(retry);
      cancelAnimationFrame(raf);
      cleanups.forEach((f) => f());
      world?.dispose();
    };
  }, [scrollProgressRef, attempt]);

  if (failed) {
    return (
      <div className="fixed inset-0 bg-gradient-to-b from-[#b3c8bb] to-[#c8a16d]" aria-hidden="true" />
    );
  }

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label="A pixel-art spider mech walks from tea hills, past a fjord, to a snowy cabin under northern lights"
      className="fixed inset-0 h-[100svh] w-screen overflow-hidden bg-[#b3c8bb]"
    />
  );
}
