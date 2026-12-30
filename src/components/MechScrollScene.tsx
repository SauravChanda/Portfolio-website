"use client";

import { STOPS } from "@/lib/world/journey";
import { cue } from "@/lib/sound/cues";
import { useCallback, useEffect, useRef, useState } from "react";
import { dayNow } from "@/lib/world/clock";
import { skiesNow } from "@/lib/weather";
import { SAYS_CHANGED } from "@/components/CursorSays";
import { createWorld, type Room, type World } from "@/lib/world/create-world";

/** What the cursor says where there is nothing to click, until the visitor has tried it or has had this long to read it, in seconds. */
const LOOK_AROUND = { says: "Drag to look around", for: 5 };
/** Looking around: how far the mouse has to go before it is a drag and not a click, in px, and radians for a whole window. */
const DRAG = { from: 6, side: 3.2, up: 1.9 };
/** From so many px on, an arrow beside the cursor lights up. */
const PULL = 24;
/** The side of the hand in pixel-art.css and where its fingertip is, in squares. */
const HAND = { tip: 5, wide: 15 };

interface MechScrollSceneProps {
  scrollProgressRef: React.MutableRefObject<number>;
  /** `live` is false when there is no 3D. */
  onReady: (live: boolean) => void;
  /** Filled in with what sets the current scene off, for a button outside of it. */
  playRef: React.MutableRefObject<(() => void) | null>;
  /** Filled in with how far along the walk the spider is, in stops, which in a hurry is behind the page. */
  alongRef: React.MutableRefObject<(() => number) | null>;
  onPilotClick: () => void;
  /** Looks the pilot in the face while this is true. */
  meeting: boolean;
  /** The part of the window he should fill then. */
  room: (vw: number, vh: number) => Room;
  /** The camera has got to him. False when there is no 3D to show him in. */
  onMeet: (live: boolean) => void;
  /** The visitor has begun or stopped looking around. */
  onLook: (looking: boolean) => void;
}

/** At the start the pilot waves once, after this many seconds and for this long. */
const HELLO = { after: 4, lasts: 2.6 };

/** Runs the 3D world behind the page and feeds it scroll, pointer and clicks. */
export function MechScrollScene({ scrollProgressRef, onReady, playRef, alongRef, onPilotClick, meeting, room, onMeet, onLook }: MechScrollSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);
  /** Bumped to rebuild the scene if the graphics card drops it. */
  const [attempt, setAttempt] = useState(0);
  const worldRef = useRef<World | null>(null);
  const spotRef = useRef<HTMLButtonElement | null>(null);
  const tapRef = useRef<HTMLSpanElement | null>(null);
  const lookRef = useRef<HTMLSpanElement | null>(null);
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
  const onLookRef = useRef(onLook);
  onLookRef.current = onLook;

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
      alongRef.current = w.along;
      let over = false;
      // One thing at a time: first what scrolling does, and then what a tap does
      const finger = window.matchMedia("(hover: none)").matches;
      let walked = false;
      // Press and drag to look around, let go and the view goes back. It may start on the pilot as well. On touch screens
      // that is a drag to the side: up and down still scrolls the page
      let press: { id: number; x: number; y: number; far: boolean } | null = null;
      let dragged = false;
      let tried = false;
      let told = 0;
      const root = document.documentElement;
      /** Something in the scene is in the hand, and where it was taken. */
      let held: { id: number; x: number; y: number; moved: boolean } | null = null;
      const putDown = () => {
        if (!held) return;
        w.drop(held.moved);
        held = null;
        root.classList.remove("holding");
      };
      const letGo = () => {
        if (press?.far) {
          w.look(null);
          root.classList.remove("looking");
          onLookRef.current(false);
        }
        press = null;
      };
      const onDown = (e: PointerEvent) => {
        dragged = false;
        if (!e.isPrimary || e.button !== 0 || !w.steady()) return;
        if (e.target !== w.canvas && !spotRef.current?.contains(e.target as Node)) return;
        if (e.target === w.canvas && w.grab(...at(e), e.pointerType !== "mouse")) {
          held = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
          // What follows is no click on the scene
          dragged = true;
          root.classList.add("holding");
          return;
        }
        press = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false };
      };
      const onUp = (e: PointerEvent) => {
        if (held?.id === e.pointerId) putDown();
        if (press?.id === e.pointerId) letGo();
      };
      // A finger that carries something does not scroll the page
      const onTouch = (e: TouchEvent) => held && e.cancelable && e.preventDefault();
      const onMove = (e: PointerEvent) => {
        if (held && e.pointerId === held.id) {
          if (e.pointerType === "mouse" && e.buttons === 0) putDown();
          else {
            held.moved ||= Math.hypot(e.clientX - held.x, e.clientY - held.y) > DRAG.from;
            if (held.moved) w.carry(...at(e));
            return;
          }
        }
        if (press && e.pointerId === press.id) {
          // Let go outside the window, or the walk has begun
          if ((e.pointerType === "mouse" && e.buttons === 0) || !w.steady()) letGo();
          else {
            const dx = e.clientX - press.x;
            const dy = e.clientY - press.y;
            if (!press.far && Math.hypot(dx, dy) > DRAG.from) {
              press.far = dragged = tried = true;
              root.classList.add("looking");
              point(false);
              onLookRef.current(true);
              onAway();
            }
            if (press.far) {
              const [vw, vh] = size();
              // The scene goes along with the hand
              // Round the cursor, arrows for all four ways, and the ways it is being pulled light up
              const arrows = lookRef.current;
              if (arrows) {
                arrows.style.translate = `${e.clientX}px ${e.clientY}px`;
                arrows.dataset.pull = [dy < -PULL && "up", dy > PULL && "down", dx < -PULL && "left", dx > PULL && "right"].filter(Boolean).join(" ");
              }
              w.look({ side: (-dx / Math.max(vw, 520)) * DRAG.side, up: (dy / vh) * DRAG.up });
              return;
            }
          }
        }
        w.pointer(...at(e));
        over = e.pointerType === "mouse" && e.target === w.canvas;
        w.point(over ? at(e) : null);
      };
      const onAway = () => {
        over = false;
        w.point(null);
      };
      // The click that ends a drag is not meant for anything
      const onAnyClick = (e: MouseEvent) => {
        if (!dragged) return;
        dragged = false;
        e.preventDefault();
        e.stopPropagation();
      };
      const onClick = (e: MouseEvent) => w.click(...at(e));
      const onResize = () => w.resize(...size());
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerdown", onDown, { passive: true });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      window.addEventListener("blur", letGo);
      window.addEventListener("blur", putDown);
      w.canvas.addEventListener("touchmove", onTouch, { passive: false });
      root.addEventListener("pointerleave", onAway);
      window.addEventListener("click", onAnyClick, true);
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
        () => window.removeEventListener("pointerdown", onDown),
        () => window.removeEventListener("pointerup", onUp),
        () => window.removeEventListener("pointercancel", onUp),
        () => window.removeEventListener("blur", letGo),
        () => window.removeEventListener("blur", putDown),
        () => w.canvas.removeEventListener("touchmove", onTouch),
        putDown,
        () => root.removeEventListener("pointerleave", onAway),
        () => window.removeEventListener("click", onAnyClick, true),
        letGo,
        () => w.canvas.removeEventListener("click", onClick),
        () => window.removeEventListener("resize", onResize),
        () => w.canvas.removeEventListener("webglcontextlost", onLost)
      );

      // Behind the loading screen, so that scrolling never has to wait for it
      await w.prepare().catch(() => undefined);
      if (cancelled) return;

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
        // On a slow computer each picture stands for several short steps, so that the walk takes as long as anywhere else
        const passed = Math.min(0.2, Math.max(0.001, (now - last) / 1000));
        const steps = Math.ceil(passed / 0.034);
        const dt = passed / steps;
        last = now;
        // Nothing to draw once the footer covers the whole window
        const covered = window.scrollY > document.documentElement.scrollHeight - window.innerHeight - 2 &&
          (document.querySelector("footer")?.getBoundingClientRect().top ?? 1) <= 0;
        for (let i = steps; i > 0; i--) w.frame(dt, scrollProgressRef.current, dayNow(), skiesNow(), !covered && i === 1);
        const f = scrollProgressRef.current * (STOPS.length - 1);
        if (finger && !walked && f > 0.3) {
          walked = true;
          w.touch(true);
        }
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
        // Touch screens have no cursor, so a hand shows where to tap
        const hand = tapRef.current;
        if (hand) {
          const at = covered || meetingRef.current ? null : w.tap();
          hand.classList.toggle("tapping", at !== null);
          if (at) {
            const [vw, vh] = size();
            const x = Math.min(((at.x + 1) / 2) * vw, vw - (HAND.wide - HAND.tip + 1) * 2);
            hand.style.translate = `${Math.round(x - HAND.tip * 2)}px ${Math.round(((1 - at.y) / 2) * vh)}px`;
          }
        }
        // The details come in as the camera settles, and he waves while they do
        if (meetingRef.current) {
          const before = met;
          met = w.focused() > 0.86 ? met + passed : 0;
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
          hello += passed;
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
        // The scroll wheel can end it too
        if (press?.far && !w.steady()) letGo();
        if (now - looked > 90) {
          const since = Math.min(0.2, (now - looked) / 1000);
          looked = now;
          const it = w.pointed() && !meetingRef.current;
          if (it && !w.canvas.classList.contains("can-click")) cue("point");
          const loose = w.loose() && !meetingRef.current;
          if (loose && !w.canvas.classList.contains("can-hold")) cue("point");
          w.canvas.classList.toggle("can-hold", loose);
          const free = !it && !loose && !held && w.steady() && !meetingRef.current;
          w.canvas.classList.toggle("can-click", it);
          w.canvas.classList.toggle("can-grab", free);
          const teach = free && !tried && told < LOOK_AROUND.for;
          if (teach && over) told += since;
          const says = !press?.far && teach ? LOOK_AROUND.says : "";
          if ((w.canvas.dataset.says ?? "") !== says) {
            w.canvas.dataset.says = says;
            window.dispatchEvent(new Event(SAYS_CHANGED));
          }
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
      playRef.current = alongRef.current = null;
    };
  }, [scrollProgressRef, playRef, alongRef, attempt]);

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
        aria-label="A pixel-art walking machine with Saurav at the controls goes from tea hills, past a lake, to a cabin among pines"
        className="fixed inset-0 h-[100svh] w-screen touch-pan-y touch-pinch-zoom overflow-hidden bg-[#b3c8bb]"
      />
      <span ref={lookRef} aria-hidden="true" className="look-arrows">
        <i className="pixel-art" />
        <i className="pixel-art" />
        <i className="pixel-art" />
        <i className="pixel-art" />
      </span>
      <span ref={tapRef} aria-hidden="true" className="tap-here pixel-art" />
      <button
        ref={spotRef}
        type="button"
        aria-label="About me"
        aria-haspopup="dialog"
        className="pilot-spot invisible fixed touch-pan-y touch-pinch-zoom top-0 left-0 z-[5]"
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
