"use client";

import { STOPS } from "@/lib/world/journey";
import { cue } from "@/lib/sound/cues";
import { useCallback, useEffect, useRef, useState } from "react";
import { dayNow, tintBars } from "@/lib/world/clock";
import { skiesNow } from "@/lib/weather";
import { SAYS_CHANGED } from "@/components/CursorSays";
import { FlatScene } from "@/components/WorkbenchPreloader";
import { typingIn } from "@/lib/keyboard";
import { framing, isUpright, phoneLayout } from "@/lib/phone";
import { pageTop } from "@/lib/phone-walk";
import { keepTook, painted, takes, tookBefore } from "@/lib/loading";
import { createWorld, type View, type Room, type World } from "@/lib/world/create-world";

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
  /** Something in the scenes has been set off or picked up. */
  onTried: () => void;
  /** The stop where the spider has come to stand, or -1 once it sets off. */
  onStand: (stop: number) => void;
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

/** `h` is the box that the picture fills, which on an iPhone begins `top` above the window and goes on below it. */
/** Puts the middle of the frame in the middle of a picture that covers the window, on whole screen dots. */
function viewOf(w: number, h: number, sure: number, words: DOMRect | null, top = 0): View {
  const f = framing(w, sure, words);
  const [cx, cy] = [f.x + f.w / 2, top + f.y + f.h / 2];
  const dot = (v: number) => Math.round(v * window.devicePixelRatio) / window.devicePixelRatio;
  const [half, tall] = [Math.max(cx, w - cx), Math.max(cy, h - cy)];
  return { w: half * 2, h: tall * 2, frame: f, seen: { x: dot(half - cx), y: dot(tall - cy), w, h }, phone: phoneLayout(w, sure), upright: isUpright(w, sure) };
}

/** However slow the phone, after this long the page opens, in ms. The 3D world comes in when it is ready. */
const OPENS = 12000;

/** At the start the pilot waves once, after this many seconds and for this long. */
const HELLO = { after: 4, lasts: 2.6 };

/** Runs the 3D world behind the page and feeds it scroll, pointer and clicks. */
export function MechScrollScene({ scrollProgressRef, onReady, onTried, onStand, playRef, alongRef, onPilotClick, meeting, room, onMeet, onLook }: MechScrollSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  /** As tall as the window is with the browser's own bars in view. */
  const seenRef = useRef<HTMLSpanElement | null>(null);
  /** The size of the picture now, and where the window is in it. */
  const layout = useRef<() => View>(() => viewOf(1, 1, 1, null));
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
    const aim = () => {
      const { w, h, frame, seen } = layout.current();
      const [vw, vh] = [window.innerWidth, seenRef.current?.clientHeight || window.innerHeight];
      const free = roomRef.current(vw, vh);
      // From the window to the frame that the camera goes by
      const [x, y] = [((free.x + 1) / 2) * vw + seen.x - w / 2, ((1 - free.y) / 2) * vh + pageTop() + seen.y - h / 2];
      world.focus({ x: (x / frame.w) * 2, y: (-y / frame.h) * 2, w: (free.w * vw) / frame.w, h: (free.h * vh) / frame.h });
    };
    aim();
    window.addEventListener("resize", aim);
    return () => window.removeEventListener("resize", aim);
  }, [meeting]);
  const point = useCallback((on: boolean) => {
    pointed.current = on;
    worldRef.current?.greet(on);
    setSays(on);
  }, []);
  const onTriedRef = useRef(onTried);
  onTriedRef.current = onTried;
  const onStandRef = useRef(onStand);
  onStandRef.current = onStand;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  /** There is something to see. */
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => !shows.current && onReadyRef.current(false), OPENS);
    return () => window.clearTimeout(id);
  }, []);
  const shows = useRef(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let world: World | null = null;
    let raf = 0;
    let retry = 0;
    let cancelled = false;
    const cleanups: (() => void)[] = [];

    const giveUp = () => {
      setFailed(true);
      onReadyRef.current(false);
    };
    const start = async () => {
      // A first guess for a device we know nothing about. What building takes says more about the rest
      const before = tookBefore();
      takes(before ? before.build + before.shaders : 5000);
      // Signs and screens are drawn onto textures, so their fonts have to be there first.
      await Promise.race([
        Promise.all([document.fonts.load("700 16px 'Jersey 25'"), document.fonts.load("500 16px 'JetBrains Mono'")]),
        new Promise((r) => setTimeout(r, 2500)),
      ]).catch(() => undefined);
      if (cancelled) return;

      const size = () => [
        container.clientWidth || window.innerWidth,
        container.clientHeight || window.innerHeight,
      ] as const;
      const words = document.querySelector(".words");
      let view: View;
      const measure = () => {
        const [cw, ch] = size();
        fits = sizes();
        return (view = viewOf(cw, ch, Math.min(ch, seenRef.current?.clientHeight || ch), words?.getBoundingClientRect() ?? null, pageTop()));
      };
      /** What the view goes by. */
      const sizes = () => `${container.clientWidth} ${container.clientHeight} ${seenRef.current?.clientHeight} ${words?.clientWidth} ${words?.clientHeight}`;
      let fits = "";
      layout.current = measure;
      await painted();
      if (cancelled) return;
      const began = performance.now();
      try {
        world = createWorld(measure(), window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      } catch {
        giveUp();
        return;
      }
      const w = world;
      container.replaceChildren(w.canvas);
      const hang = () => {
        w.canvas.style.position = "absolute";
        w.canvas.style.left = `${-view.seen.x}px`;
        w.canvas.style.top = `${-view.seen.y}px`;
      };
      hang();
      /** From a place in the picture, -1 to 1, to one in the window. */
      const inWindow = (p: { x: number; y: number }) => [((p.x + 1) / 2) * view.w - view.seen.x, ((1 - p.y) / 2) * view.h - view.seen.y - pageTop()] as const;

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
        // On phones a finger that moves is walking, see phone-walk.ts. There is nothing to drag, and the camera looks after itself
        if (view.phone) return;
        if (e.target !== w.canvas && !spotRef.current?.contains(e.target as Node)) return;
        if (e.target === w.canvas && w.grab(...at(e), e.pointerType !== "mouse")) {
          held = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
          // What follows is no click on the scene
          dragged = true;
          root.classList.add("holding");
          onPlayed();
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
            if (!press.far && e.pointerType !== "mouse" && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > DRAG.from) return letGo();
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
        if (e.pointerType === "mouse") w.pointer(...at(e));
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
      let stood = -1;
      const onPlayed = () => {
        onTriedRef.current();
        // Somebody who has found out with a mouse that scenes can be clicked needs no hand to show it any more
        if (!finger) w.touch(false);
      };
      const onClick = (e: MouseEvent) => {
        if (w.click(...at(e), view.phone !== null)) onPlayed();
      };
      const onResize = () => {
        // Some browsers make the page smaller for the keyboard. The scene does not have to follow that
        if (typingIn() && container.clientWidth === view.seen.w) return;
        w.resize(measure());
        hang();
      };
      // They are as tall as the fonts and the width make them
      const grown = new ResizeObserver(onResize);
      if (words) grown.observe(words);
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
        shows.current = false;
        setDrawn(false);
        if (attempt < 3) retry = window.setTimeout(() => setAttempt((n) => n + 1), 600);
        else giveUp();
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
        () => grown.disconnect(),
        () => w.canvas.removeEventListener("webglcontextlost", onLost)
      );

      // Behind the loading screen, so that scrolling never has to wait for it
      const built = performance.now();
      const guess = before?.shaders ?? Math.min(9000, Math.max(1500, (built - began) * 2.5));
      takes(guess);
      await painted();
      if (cancelled) return;
      await w
        .prepare((share) => {
          // Once a good part is done, that says best how long the rest will take
          const gone = performance.now() - built;
          takes(Math.max(250, (gone / share) * (1 - share) + guess * 0.15));
        })
        .catch(() => undefined);
      if (cancelled) return;
      worldRef.current = w;

      let last = performance.now();
      let ready = false;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let hello = 0;
      let greeting = false;
      let wide = 0;
      let met = 0;
      let looked = 0;
      let tinted = 0;
      let checked = 0;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        // On a slow computer each picture stands for several short steps, so that the walk takes as long as anywhere else
        const passed = Math.min(0.2, Math.max(0.001, (now - last) / 1000));
        const steps = Math.ceil(passed / 0.034);
        const dt = passed / steps;
        last = now;
        // Nothing to draw once the footer covers the whole window
        const deep = view.phone ? window.scrollY > view.seen.h / 2 : window.scrollY > document.documentElement.scrollHeight - window.innerHeight - 2;
        const covered = deep && (document.querySelector("footer")?.getBoundingClientRect().top ?? 1) <= 0;
        for (let i = steps; i > 0; i--) w.frame(dt, scrollProgressRef.current, dayNow(), skiesNow(), !covered && i === 1);
        // An iPhone tells that it has been turned before it is done with it, and nothing after that. So look for oneself
        if (now - checked > 150) {
          checked = now;
          if (sizes() !== fits && !typingIn()) window.dispatchEvent(new Event("resize"));
        }
        // The bars of a phone's browser take the colour that the sky has up there
        if (view.phone && !covered && now - tinted > 1500) {
          tinted = now;
          tintBars(w.topColour());
        }
        const f = scrollProgressRef.current * (STOPS.length - 1);
        if (!walked && f > 0.3) {
          walked = true;
          w.touch(true);
        }
        // The button lies over the cab, wherever that is in the picture
        const spot = spotRef.current;
        if (spot) {
          const at = w.pilot();
          const [x, y] = inWindow(at);
          const s = Math.max(44, Math.round(at.size * view.h));
          if (Math.abs(s - wide) > 1) {
            wide = s;
            spot.style.width = spot.style.height = `${s}px`;
          }
          spot.style.transform = `translate(${(x - s / 2).toFixed(1)}px, ${(y - s / 2).toFixed(1)}px)`;
          spot.style.visibility = covered || meetingRef.current ? "hidden" : "visible";
        }
        // A hand shows where to tap or click
        const hand = tapRef.current;
        if (hand) {
          const stop = w.stands();
          if (stop !== stood) onStandRef.current((stood = stop));
          const at = covered || meetingRef.current || (over && w.pointed()) ? null : w.tap();
          hand.classList.toggle("tapping", at !== null);
          if (at) {
            const [x, y] = inWindow(at);
            hand.style.translate = `${Math.round(Math.min(x, view.seen.w - (HAND.wide - HAND.tip + 1) * 2) - HAND.tip * 2)}px ${Math.round(y)}px`;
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
        if (!ready && !w.canvas.getContext("webgl2")?.isContextLost()) {
          ready = shows.current = true;
          setDrawn(true);
          onReadyRef.current(true);
          keepTook({ build: built - began, shaders: performance.now() - built });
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
      <div className="scene-box bg-(--loader-sky)">
        <FlatScene />
      </div>
    );
  }

  return (
    <>
      {!drawn && (
        <div className="scene-box bg-(--loader-sky)">
          <FlatScene />
        </div>
      )}
      <span ref={seenRef} aria-hidden="true" className="invisible fixed top-0 left-0 h-[100svh] w-0" />
      <div
        ref={containerRef}
        role="img"
        aria-label="A pixel-art walking machine with Saurav at the controls goes from tea hills, past a lake, to a cabin among pines"
        className={`scene-box touch-pan-y touch-pinch-zoom phone:[touch-action:pinch-zoom] ${drawn ? "" : "opacity-0"}`}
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
        className="pilot-spot invisible fixed touch-pan-y touch-pinch-zoom phone:[touch-action:pinch-zoom] top-0 left-0 z-[5]"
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
