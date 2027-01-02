"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PixelIcon } from "@/components/PixelIcon";
import { cue } from "@/lib/sound/cues";
import { audible, levels, PARTS, setMix, turnSound, usualMix, useSound, type Mix, type Part } from "@/lib/sound/sound";
import { skiesNow } from "@/lib/weather";
import { dayNow } from "@/lib/world/clock";
import { drawScene, type Tones } from "@/lib/world/miniature";
import { createTones } from "@/lib/world/palette";

/**
 * The sound's counterpart to the time dial and the weather window: an old wooden radio. Its glass shows the world it is
 * tuned to, and it has three sliders, for the music, for nature and for everything that happens in the scenes. The
 * lights beside each one move with what is to be heard. The buttons underneath switch one off and on again.
 */

/** Art pixels, three screen pixels each. */
const W = 71;
const H = 70;
const PX = 3;
/** The glass, and the slots the sliders run in. */
const GLASS = { x: 6, y: 10, w: 59, h: 19 };
const SLOTS = [12, 35, 58];
const TOP = 36;
const BOTTOM = 60;
const LIGHTS = 7;

const NAMES: Record<Part, string> = { music: "Music", nature: "Nature", scenes: "Effects" };
const ICONS: Record<Part, string[]> = {
  music: ["   wwwwww", "   wwwwww", "   w    w", "   w    w", " yyw  yyw", "yyyw yyyw", "yyy  yyy "],
  nature: ["   ttt     ", "  tkttt    ", "yyttttt  tt", "  otttttttt", "  ooottttt ", "   oooot   ", "    y y    "],
  scenes: ["oo       oo", "o   w w   o", "oo oo oo oo", " ooooooooo ", "  okoooko  ", " ooooooooo ", " o o   o o "],
};
const INK = { w: "#fff6e2", y: "#ffc94d", t: "#8fc0b8", k: "#1c120c", o: "#e8662c" };
const GREY = { w: "#8b7a68", y: "#75655a", t: "#8b7a68", k: "#1c120c", o: "#75655a" };

/** What is to be heard, in a word or two. */
const nameOf = (mix: Mix) => {
  const heard = PARTS.filter((p) => mix[p] > 0);
  if (heard.length === PARTS.length) return "All sounds";
  if (!heard.length) return "Quiet";
  if (heard.length === 1) return `Just ${NAMES[heard[0]].toLowerCase()}`;
  return `No ${NAMES[PARTS.find((p) => !mix[p])!].toLowerCase()}`;
};

function drawRadio(ctx: CanvasRenderingContext2D, tones: Tones, mix: Mix, lit: Mix, focused: Part | null, time: number) {
  const box = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const [light, wood, grain, shade, line] = ["#a87a4c", "#7d5636", "#6f4a2d", "#55381f", "#0f0906"];
  const [brass, bright, dull] = ["#d99a3a", "#ffd98a", "#8f6126"];
  ctx.clearRect(0, 0, W, H);
  // The handle and the feet
  box(18, 0, 35, 2, light);
  box(18, 2, 35, 1, shade);
  box(18, 1, 3, 5, wood);
  box(50, 1, 3, 5, wood);
  box(7, H - 2, 9, 2, line);
  box(W - 16, H - 2, 9, 2, line);
  // The case, with its corners taken off
  const [y0, y1] = [5, H - 2];
  box(1, y0, W - 2, y1 - y0, wood);
  box(0, y0 + 1, W, y1 - y0 - 2, wood);
  [14, 24, 33, 42, 51, 58, 64].forEach((y, i) => box(1 + ((i * 17) % 31), y, 22 + ((i * 11) % 19), 1, grain));
  box(1, y0, W - 2, 1, light);
  box(0, y0 + 1, 1, y1 - y0 - 2, light);
  box(W - 1, y0 + 1, 1, y1 - y0 - 2, shade);
  box(1, y1 - 1, W - 2, 1, shade);
  // The glass
  const on = PARTS.some((p) => mix[p] > 0);
  const { x, y, w, h } = GLASS;
  box(x - 2, y - 2, w + 4, h + 4, dull);
  box(x - 2, y - 2, w + 4, 1, brass);
  box(x - 1, y - 1, w + 2, h + 2, line);
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  const skies = skiesNow();
  drawScene(ctx, tones, w, h, { day: dayNow(), skies, settled: skies.ground, time });
  if (!on) {
    ctx.fillStyle = "rgb(20 13 9 / 0.72)";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  // The sliders
  PARTS.forEach((part, i) => {
    const cx = SLOTS[i];
    const v = mix[part];
    box(cx - 1, TOP - 1, 3, BOTTOM - TOP + 3, line);
    box(cx + 2, TOP - 1, 1, BOTTOM - TOP + 3, light);
    // Where it usually stands
    const at = (k: number) => Math.round(BOTTOM - k * (BOTTOM - TOP));
    box(cx + 7, at(usualMix[part]), 2, 1, light);
    for (let k = 0; k < LIGHTS; k++) {
      const up = BOTTOM - 1 - k * 4;
      const glows = v > 0 && lit[part] * LIGHTS > k + 0.3;
      box(cx - 9, up, 2, 2, glows ? (k > 4 ? "#ffc94d" : "#b9d88a") : "#3a2516");
    }
    const ky = at(v);
    const knob = v > 0 ? [bright, brass, dull] : ["#a9b6b5", "#7f8c8c", "#566163"];
    box(cx - 5, ky - 3, 11, 7, focused === part ? "#ffc94d" : line);
    box(cx - 4, ky - 2, 9, 5, knob[1]);
    box(cx - 4, ky - 2, 9, 1, knob[0]);
    box(cx - 4, ky + 2, 9, 1, knob[2]);
    box(cx - 3, ky, 7, 1, line);
  });
}

export function SoundRadio({ open, onClose }: { open: boolean; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const firstRef = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState<Part | null>(null);
  const sound = useSound();
  const on = audible(sound);
  /** With everything off, all three stand at the bottom. */
  const shown: Mix = on ? sound.mix : { music: 0, nature: 0, scenes: 0 };
  const mix = useRef(shown);
  mix.current = shown;
  /** Where a slider goes back to when it is switched on again. */
  const before = useRef<Mix>({ ...usualMix });

  useEffect(() => {
    if (!open) return;
    PARTS.forEach((p) => (before.current[p] = mix.current[p] || before.current[p]));
    firstRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!open || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tones = createTones();
    const lit: Mix = { music: 0, nature: 0, scenes: 0 };
    const draw = () => {
      const now = levels();
      // Up at once, and down slowly
      PARTS.forEach((p) => (lit[p] = still ? mix.current[p] : Math.max(now[p], lit[p] - 0.035)));
      drawRadio(ctx, tones, mix.current, lit, focused, still ? 0 : performance.now() / 1000);
    };
    draw();
    const id = window.setInterval(draw, 66);
    return () => window.clearInterval(id);
  }, [open, focused]);

  const move = (part: Part, to: number) => {
    // The last bit at the bottom is off
    const v = to < 0.05 ? 0 : Math.round(Math.min(1, to) * 50) / 50;
    if (v === mix.current[part]) return;
    if (v > 0) before.current[part] = v;
    if (Math.floor(v * 12) !== Math.floor(mix.current[part] * 12)) cue("tick");
    setMix({ [part]: v });
  };
  const point = (part: Part, e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    move(part, (BOTTOM + 0.5 - (e.clientY - r.top) / PX) / (BOTTOM - TOP));
  };
  const onKeyDown = (part: Part, e: React.KeyboardEvent) => {
    const v = shown[part];
    const to = { ArrowRight: v + 0.1, ArrowUp: v + 0.1, ArrowLeft: v - 0.1, ArrowDown: v - 0.1, Home: 0, End: 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    move(part, to);
  };

  if (!open) return null;
  const changed = on && PARTS.some((p) => shown[p] !== usualMix[p]);
  return (
    <section
      aria-label="Sound"
      className="time-panel fixed z-40 p-3 text-stencil flat:grid flat:grid-cols-[213px_213px] flat:content-start flat:gap-x-4"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="mb-2 flex h-8 items-center pl-1 pr-8 flat:col-start-2">
        <span className="whitespace-nowrap pt-0.5 font-title text-xl font-bold leading-none">{nameOf(shown)}</span>
      </div>
      <div className="relative flat:col-start-1 flat:row-span-4 flat:row-start-1" style={{ width: W * PX, height: H * PX }}>
        <canvas ref={canvasRef} width={W} height={H} className="pixel-art h-full w-full" />
        {PARTS.map((part, i) => (
          <div
            key={part}
            ref={i ? undefined : firstRef}
            role="slider"
            tabIndex={0}
            aria-label={NAMES[part]}
            aria-orientation="vertical"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(shown[part] * 100)}
            aria-valuetext={shown[part] ? `${Math.round(shown[part] * 100)} percent` : "Off"}
            className="can-grab absolute bottom-0 touch-none outline-none"
            style={{ left: `${(i * 100) / 3}%`, width: `${100 / 3}%`, top: 0, clipPath: `inset(${(TOP - 5) * PX}px 0 0 0)` }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              point(part, e);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) point(part, e);
            }}
            onKeyDown={(e) => onKeyDown(part, e)}
            onFocus={(e) => setFocused(e.currentTarget.matches(":focus-visible") ? part : null)}
            onBlur={() => setFocused(null)}
          />
        ))}
      </div>
      <div role="group" aria-label="What to hear" className="mt-2 flex gap-1.5 flat:col-start-2">
        {PARTS.map((part) => (
          <button
            key={part}
            type="button"
            onClick={() => setMix({ [part]: shown[part] ? 0 : before.current[part] })}
            aria-pressed={shown[part] > 0}
            className={`flex h-[58px] flex-1 flex-col items-center justify-center gap-2 border-b-[3px] text-[14px] font-medium leading-none hover:-translate-y-[3px] ${
              shown[part] ? "border-gold" : "border-transparent text-stencil-dim"
            }`}
          >
            <PixelIcon art={ICONS[part]} ink={shown[part] ? INK : GREY} />
            {NAMES[part]}
          </button>
        ))}
      </div>
      <div className="mt-2.5 flex justify-between flat:col-start-2 border-t border-[#4a3628] px-1 pt-2.5 text-[14px] font-medium leading-snug">
        <button type="button" onClick={() => turnSound(!on)} className="py-1.5 text-gold hover:underline">
          {on ? "Turn it all off" : "Turn it on"}
        </button>
        {changed && (
          <button
            type="button"
            onClick={() => {
              before.current = { ...usualMix };
              setMix(usualMix);
            }}
            className="py-1.5 hover:text-gold"
          >
            Reset
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-1.5 top-2.5 flex h-9 w-9 items-center justify-center text-stencil-dim hover:text-gold"
      >
        <X className="h-4 w-4" />
      </button>
    </section>
  );
}
