"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

/**
 * The route: the whole walk as one small landscape, at the visitor's own time of day. The sun, or the
 * moon at night, crosses it as you scroll, and the land behind it takes on its colours. A stop still
 * ahead is only a shape in the dark. The pictures and the height of the sun come from pixel-art.css.
 */

/** The picture in art pixels, and where the first and last stops sit in it. */
const WIDTH = 210;
const FIRST = 15;
const LAST = 195;
/** Half the sun. */
const R = 3.5;

export interface RouteBarHandle {
  /** 0 at the first stop, 1 at the last. */
  setProgress: (p: number) => void;
  /** The sun or moon, for the loading screen to aim at. */
  sun: () => HTMLElement | null;
}

interface RouteBarProps {
  ref: Ref<RouteBarHandle>;
  stops: { id: string; label: string }[];
  active: number;
  hidden: boolean;
  /** False until the sun from the loading screen has arrived. */
  sunUp: boolean;
  onJump: (stop: number) => void;
  /** Clicking the sun opens the dial that sets the time of day. */
  onSun: () => void;
  /** On phones a finger can slide along it, from 0 to 1. */
  onScrub: (p: number) => void;
}

export function RouteBar({ ref, stops, active, hidden, sunUp, onJump, onSun, onScrub }: RouteBarProps) {
  const litRef = useRef<HTMLDivElement | null>(null);
  const sunRef = useRef<HTMLSpanElement | null>(null);
  const sunButtonRef = useRef<HTMLButtonElement | null>(null);

  const setProgress = (p: number) => {
    const x = FIRST + (LAST - FIRST) * p;
    // Whole art pixels only, so nothing sits between the squares of the picture
    if (litRef.current) {
      const ahead = Math.max(0, WIDTH - Math.round(x + FIRST));
      litRef.current.style.clipPath = `inset(0 calc(var(--px) * ${ahead}) 0 0)`;
    }
    if (sunRef.current) {
      sunRef.current.style.transform = `translate(calc(var(--px) * ${Math.round(x - R)}), calc(var(--px) * var(--sun-y)))`;
    }
    if (sunButtonRef.current) sunButtonRef.current.style.left = `calc(var(--px) * ${Math.round(x)})`;
  };
  useImperativeHandle(ref, () => ({ setProgress, sun: () => sunRef.current }));
  useEffect(() => setProgress(0), []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Where the finger came down, and whether it has moved since. */
  const slide = useRef<{ id: number; x: number; far: boolean } | null>(null);
  const layer = "pixel-art absolute inset-0";
  return (
    <nav
      aria-label="Stops on the walk"
      className={`route fixed bottom-3 z-30 -translate-x-1/2 transition-opacity duration-300 sm:bottom-4 ${
        hidden ? "pointer-events-none opacity-0" : ""
      }`}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse") slide.current = { id: e.pointerId, x: e.clientX, far: false };
      }}
      onPointerMove={(e) => {
        const s = slide.current;
        if (s?.id !== e.pointerId) return;
        if (!s.far && Math.abs(e.clientX - s.x) < 8) return;
        if (!s.far) e.currentTarget.setPointerCapture(e.pointerId);
        s.far = true;
        const r = e.currentTarget.getBoundingClientRect();
        onScrub(Math.min(1, Math.max(0, ((e.clientX - r.left) / r.width - FIRST / WIDTH) / ((LAST - FIRST) / WIDTH))));
      }}
      onPointerUp={() => (slide.current = null)}
      onPointerCancel={() => (slide.current = null)}
    >
      <div aria-hidden="true" className="relative h-[calc(var(--px)*18)] overflow-hidden">
        <div className={`${layer} bg-[image:var(--art-ahead)]`} />
        <div ref={litRef} className="absolute inset-0">
          <div className={`${layer} route-view bg-[image:var(--art-strip-sky)]`} />
          <span ref={sunRef} className={`pixel-art absolute left-0 top-0 bg-[image:var(--art-sun)] h-[calc(var(--px)*7)] w-[calc(var(--px)*7)] ${sunUp ? "" : "invisible"}`} />
          <div className={`${layer} route-view bg-[image:var(--art-strip-land)] [[data-ground=snow]_&]:bg-[image:var(--art-strip-snow)]`} />
        </div>
      </div>
      <div className="absolute inset-0 grid phone:-bottom-2" style={{ gridTemplateColumns: `repeat(${stops.length}, 1fr)` }}>
        {stops.map((stop, i) => (
          <button
            key={stop.id}
            type="button"
            onClick={(e) => {
              onJump(i);
              // After a mouse click, don't leave the keyboard focus box behind
              if (e.detail > 0) e.currentTarget.blur();
            }}
            aria-current={i === active ? "step" : undefined}
            className={`flex items-end justify-center pb-[6px] text-[13px] font-medium leading-none hover:text-gold focus-visible:-outline-offset-4 ${
              i === active ? "text-gold" : "text-stencil"
            }`}
          >
            {/* On a phone there is only room for the name of the stop you are at */}
            <span className={`whitespace-nowrap phone:sr-only ${i === active ? "" : "max-[719px]:opacity-0"}`}>{stop.label}</span>
          </button>
        ))}
      </div>
      <button
        ref={sunButtonRef}
        type="button"
        onClick={onSun}
        data-says="Change the time of day"
        aria-label="Change the time of day"
        className="absolute top-0 h-[calc(var(--px)*12)] w-9 -translate-x-1/2 focus-visible:-outline-offset-4 phone:hidden"
      />
    </nav>
  );
}
