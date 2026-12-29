"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { dayNow } from "@/lib/world/clock";
import { skiesNow } from "@/lib/weather";
import { createWorld, type Room, type World } from "@/lib/world/create-world";

interface MechScrollSceneProps {
  scrollProgressRef: React.MutableRefObject<number>;
  /** `live` is false when there is no 3D. */
  onReady: (live: boolean) => void;
  /** Filled in with what sets the current scene off, for a button outside of it. */
  playRef: React.MutableRefObject<(() => void) | null>;
  onPilotClick: () => void;
  /** Looks the pilot in the face while this is true. */
  meeting: boolean;
  /** The part of the window he should fill then. */
  room: (vw: number, vh: number) => Room;
  /** The camera has got to him. False when there is no 3D to show him in. */
  onMeet: (live: boolean) => void;
}

/** At the start the pilot waves once, after this many seconds and for this long. */
const HELLO = { after: 4, lasts: 2.6 };

/** Runs the 3D world behind the page and feeds it scroll, pointer and clicks. */
export function MechScrollScene({ scrollProgressRef, onReady, playRef, onPilotClick, meeting, room, onMeet }: MechScrollSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);
  /** Bumped to rebuild the scene if the graphics card drops it. */
  const [attempt, setAttempt] = useState(0);
  const worldRef = useRef<World | null>(null);
  const spotRef = useRef<HTMLButtonElement | null>(null);
  /** What a click on the pilot opens, shown while he is pointed at. */
  const [says, setSays] = useState(false);
  const pointed = useRef(false);
  /** Nobody needs to be told twice. */
  const known = useRef(false);
  const meetingRef = useRef(meeting);
  const roomRef = useRef(room);
  roomRef.current = room;
  const onMeetRef = useRef(onMeet);
  onMeetRef.current = onMeet;

  useEffect(() => {
    meetingRef.current = meeting;
    const world = worldRef.current;
    if (!meeting) {
      world?.focus(null);
      return;
    }
    if (!world) {
      onMeetRef.current(false);
      return;
    }
    const aim = () => world.focus(roomRef.current(window.innerWidth, window.innerHeight));
    aim();
    window.addEventListener("resize", aim);
    return () => window.removeEventListener("resize", aim);
  }, [meeting]);
  const point = useCallback((on: boolean) => {
    pointed.current = on;
    worldRef.current?.greet(on);
    setSays(on);
  }, []);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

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
        onReadyRef.current(false);
        return;
      }
      const w = world;
      worldRef.current = w;
      container.replaceChildren(w.canvas);

      const at = (e: MouseEvent) => {
        const r = w.canvas.getBoundingClientRect();
        return [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)] as const;
      };
      playRef.current = w.play;
      let mouse: readonly [number, number] | null = null;
      const onMove = (e: PointerEvent) => {
        w.pointer(...at(e));
        mouse = e.pointerType === "mouse" ? at(e) : null;
      };
      const onClick = (e: MouseEvent) => w.click(...at(e));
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
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let hello = 0;
      let greeting = false;
      let wide = 0;
      let met = 0;
      let looked = 0;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        // Nothing to draw once the footer covers the whole window
        const covered = window.scrollY > document.documentElement.scrollHeight - window.innerHeight - 2 &&
          (document.querySelector("footer")?.getBoundingClientRect().top ?? 1) <= 0;
        w.frame(dt, scrollProgressRef.current, dayNow(), skiesNow(), !covered);
        const f = scrollProgressRef.current * 4;
        // The button lies over the cab, wherever that is in the picture
        const spot = spotRef.current;
        if (spot) {
          const [vw, vh] = size();
          const at = w.pilot();
          const s = Math.max(44, Math.round(at.size * vh));
          if (Math.abs(s - wide) > 1) {
            wide = s;
            spot.style.width = spot.style.height = `${s}px`;
          }
          spot.style.transform = `translate(${(((at.x + 1) / 2) * vw - s / 2).toFixed(1)}px, ${(((1 - at.y) / 2) * vh - s * 0.5).toFixed(1)}px)`;
          spot.style.visibility = covered || meetingRef.current ? "hidden" : "visible";
        }
        // The details come in as the camera settles, and he waves while they do
        if (meetingRef.current) {
          const before = met;
          met = w.focused() > 0.86 ? met + dt : 0;
          if (before === 0 && met > 0) {
            onMeetRef.current(true);
            w.greet(true);
          }
          if (before < 3 && met >= 3) w.greet(false);
        } else if (met > 0) {
          met = 0;
          w.greet(false);
        }
        // He introduces himself while somebody is still standing at the start
        if (!calm && !known.current && !meetingRef.current && f < 0.08 && !document.hidden) {
          hello += dt;
          const wave = hello > HELLO.after && hello < HELLO.after + HELLO.lasts;
          if (wave !== greeting && !pointed.current) {
            greeting = wave;
            w.greet(wave);
          }
        } else if (greeting && !pointed.current) {
          greeting = false;
          w.greet(false);
        }
        // A few times a second is enough to see what the mouse is over
        if (now - looked > 90) {
          looked = now;
          w.canvas.style.cursor = mouse && !meetingRef.current && w.over(...mouse) ? "pointer" : "";
        }
        if (!ready) {
          ready = true;
          onReadyRef.current(true);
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
      worldRef.current = null;
      playRef.current = null;
    };
  }, [scrollProgressRef, playRef, attempt]);

  if (failed) {
    return (
      <div className="fixed inset-0 bg-gradient-to-b from-[#b3c8bb] to-[#c8a16d]" aria-hidden="true" />
    );
  }

  return (
    <>
      <div
        ref={containerRef}
        role="img"
        aria-label="A pixel-art spider mech with Saurav at the controls walks from tea hills, past a lake, to a cabin among pines"
        className="fixed inset-0 h-[100svh] w-screen overflow-hidden bg-[#b3c8bb]"
      />
      <button
        ref={spotRef}
        type="button"
        aria-label="About me"
        aria-haspopup="dialog"
        className="pilot-spot invisible fixed top-0 left-0 z-[5]"
        onClick={() => {
          known.current = true;
          point(false);
          onPilotClick();
        }}
        onPointerEnter={(e) => e.pointerType === "mouse" && point(true)}
        onPointerLeave={() => pointed.current && point(false)}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && point(true)}
        onBlur={() => pointed.current && point(false)}
      >
        {says && (
          <span aria-hidden="true" className="pilot-bubble">
            About me
          </span>
        )}
      </button>
    </>
  );
}
