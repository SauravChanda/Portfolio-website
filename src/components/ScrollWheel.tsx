"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { cue } from "@/lib/sound/cues";

/** Art pixels across. How many it is high follows from the route bar beside it. */
const WIDE = 15;
/** How far the wheel turns for each px the page scrolls, and from one ridge to the next, in art pixels. */
const TURN = 0.12;
const RIDGE = 4;
/** One ridge in so many is painted, so that it can be seen to go round. */
const PAINTED = 7;
/** How many px of page go by for each px the wheel is dragged. */
const GEAR = 4;
/** Every so often, in ms, it gives a little turn by itself until somebody has understood. */
const NUDGE = { every: 2600, lasts: 900, far: 7 };

const [CASE, HOLE] = ["#1c120c", "#0d0805"];
const BRASS = ["#ffd98a", "#d99a3a", "#a8712b", "#6d4619", "#3f280f"];
const PAINT = ["#ff9a63", "#e8662c", "#b8481b", "#7a2f12", "#451b0b"];

function draw(ctx: CanvasRenderingContext2D, tall: number, turned: number) {
  const box = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  box(0, 0, WIDE, tall, CASE);
  box(2, 2, WIDE - 4, tall - 4, HOLE);
  const [top, high] = [3, tall - 6];
  const r = high / 2;
  for (let row = 0; row < high; row++) {
    // The front of a drum: rows near the top and the bottom are further round, and darker
    const up = (row + 0.5 - r) / r;
    const round = Math.asin(up) * r - turned;
    const at = ((round % RIDGE) + RIDGE) % RIDGE;
    const paint = ((Math.floor(round / RIDGE) % PAINTED) + PAINTED) % PAINTED === 0 ? PAINT : BRASS;
    const away = Math.abs(up) > 0.93 ? 2 : Math.abs(up) > 0.72 ? 1 : 0;
    const tone = Math.min(4, (at < 1 ? 0 : at < 3 ? 1 : 3) + away);
    box(3, top + row, WIDE - 6, 1, paint[tone]);
    box(3, top + row, 1, 1, paint[Math.min(4, tone + 1)]);
    box(WIDE - 4, top + row, 1, 1, paint[Math.min(4, tone + 1)]);
  }
}

export interface ScrollWheelHandle {
  /** Where the page has been scrolled to, in px. */
  turn: (y: number) => void;
  /** Somebody scrolls the wrong way, where there is nothing: it gives a little and springs back. */
  balk: () => void;
}

/**
 * What moves him along: a wheel beside the route that turns as the page is scrolled, whichever way that is done. It can be
 * taken hold of as well. `onDrag` gets 0 when it is, then px of page to go by, and with a `fling` some more to run out over.
 */
export function ScrollWheel({ ref, hidden, idle, onDrag }: { ref: Ref<ScrollWheelHandle>; hidden: boolean; idle: boolean; onDrag: (by: number, fling?: boolean) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const y = useRef(0);
  const extra = useRef(0);
  const springing = useRef(0);
  /** With a mouse the finger on its wheel goes down, and the ridges with it. On glass the page follows the finger up. */
  const way = useRef(1);
  const hold = useRef<{ y: number; time: number; speed: number; gone: number } | null>(null);

  const paint = () => {
    const el = canvasRef.current;
    const ctx = el?.getContext("2d");
    if (el && ctx) draw(ctx, el.height, Math.round((y.current * TURN + extra.current) * way.current));
  };
  const paintRef = useRef(paint);
  paintRef.current = paint;
  useImperativeHandle(ref, () => ({
    turn(to) {
      y.current = to;
      paintRef.current();
    },
    balk() {
      cancelAnimationFrame(springing.current);
      const from = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - from) / 420);
        extra.current = -5 * Math.sin(Math.min(1, t * 1.6) * Math.PI) * (1 - t);
        paintRef.current();
        if (t < 1) springing.current = requestAnimationFrame(step);
      };
      springing.current = requestAnimationFrame(step);
    },
  }));

  useEffect(() => {
    const touch = window.matchMedia("(hover: none)");
    const fit = () => {
      const el = canvasRef.current;
      if (!el) return;
      way.current = touch.matches ? -1 : 1;
      el.width = WIDE;
      el.height = Math.max(12, Math.round((el.clientHeight / Math.max(1, el.clientWidth)) * WIDE));
      paintRef.current();
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    if (!idle || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const nudge = () => {
      const from = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - from) / NUDGE.lasts);
        extra.current = Math.sin(t * Math.PI) * NUDGE.far;
        paintRef.current();
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const id = window.setInterval(nudge, NUDGE.every);
    return () => {
      window.clearInterval(id);
      cancelAnimationFrame(raf);
      extra.current = 0;
      paintRef.current();
    };
  }, [idle]);

  const letGo = () => {
    const h = hold.current;
    hold.current = null;
    if (h && Math.abs(h.speed) > 0.15 && performance.now() - h.time < 90) onDrag(h.speed * 420 * GEAR, true);
  };
  return (
    <div
      aria-hidden="true"
      data-says="Turn it to move"
      data-lenis-prevent
      className={`scroll-wheel can-grab transition-opacity duration-300 ${hidden ? "pointer-events-none opacity-0" : ""}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        hold.current = { y: e.clientY, time: performance.now(), speed: 0, gone: 0 };
        onDrag(0);
      }}
      onPointerMove={(e) => {
        const h = hold.current;
        if (!h) return;
        const by = (e.clientY - h.y) * way.current;
        const now = performance.now();
        if (by === 0) return;
        h.speed = h.speed * 0.5 + (by / Math.max(8, now - h.time)) * 0.5;
        h.y = e.clientY;
        h.time = now;
        h.gone += Math.abs(by);
        if (h.gone > 12) {
          h.gone = 0;
          cue("tick", { loud: 0.7 });
        }
        onDrag(by * GEAR);
      }}
      onPointerUp={letGo}
      onPointerCancel={() => (hold.current = null)}
    >
      <canvas ref={canvasRef} className="pixel-art h-full w-full" />
    </div>
  );
}
