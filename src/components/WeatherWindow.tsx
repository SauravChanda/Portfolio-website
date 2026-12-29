"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { WeatherIcon } from "@/components/WeatherIcon";
import { pickWeather, shareLocation, skiesNow, unpickWeather, useWeather, weatherKind, weatherStrength } from "@/lib/weather";
import { dayNow, timeOfDay } from "@/lib/world/clock";
import { drawScene, type Tones } from "@/lib/world/miniature";
import { createTones } from "@/lib/world/palette";
import { SKY_KEYS, WEATHERS, type Weather } from "@/lib/world/weather";

/**
 * The weather's counterpart to the time dial: a window with the weather outside. The cloud in it can be
 * dragged across the sky, from light on the left to heavy on the right, and the marks on the sill
 * light up with it. The buttons underneath choose what kind of weather it is.
 */

/** Art pixels, three screen pixels each. The view sits inside a frame, with the sill below. */
const W = 71;
const H = 54;
const PX = 3;
const FRAME = 3;
const VIEW_W = W - FRAME * 2;
const VIEW_H = 42;
/** Where the middle of the cloud can be, inside the view. */
const FROM = 12;
const TO = VIEW_W - 13;
const CLOUD_Y = 13;
const MARKS = 11;

const NAMES: Record<Weather, string> = { clear: "Clear", cloudy: "Cloudy", fog: "Fog", rain: "Rain", snow: "Snow", storm: "Thunderstorm" };
/** What each kind is called when it is light, usual and heavy. */
const DEGREES: Record<Weather, [string, string, string]> = {
  clear: ["Clear sky", "Clear sky", "Clear sky"],
  cloudy: ["A few clouds", "Cloudy", "Overcast"],
  fog: ["Mist", "Fog", "Thick fog"],
  rain: ["Light rain", "Rain", "Heavy rain"],
  snow: ["Light snow", "Snow", "Heavy snow"],
  storm: ["Thunderstorm", "Thunderstorm", "Wild storm"],
};
const nameOf = (kind: Weather, strength: number) => DEGREES[kind][strength < 0.34 ? 0 : strength < 0.8 ? 1 : 2];

/** The cloud: round puffs on a flat base, growing from a wisp to a thunderhead, outlined like the sun on the dial. */
const PUFFS = [[-7.6, 1.4, 2.9], [-3.1, -2.2, 3.9], [3, -3.4, 4.3], [7.9, 0.9, 3.1]];
function drawCloud(dot: (x: number, y: number, c: string) => void, cx: number, strength: number, dark: number, focused: boolean) {
  const size = 0.66 + strength * 0.44;
  const base = Math.round(3.8 * size);
  const [left, right] = [-7.6 * size, 7.9 * size];
  // How far inside the cloud a pixel is, below nought when it is outside
  const inside = (x: number, y: number) => (y > base ? -1 : y >= 0 && x > left && x < right ? 1 : Math.max(...PUFFS.map(([px, py, r]) => r * size - Math.hypot(x - px * size, y - py * size))));
  const shades = dark > 0.6 ? ["#a9b6b5", "#6b7f86", "#46575f"] : dark > 0.05 ? ["#e4e3d6", "#a9b6b5", "#7f9296"] : ["#fffdf6", "#e4e3d6", "#b4c0bd"];
  for (let y = -11; y <= base + 1; y++) {
    for (let x = -13; x <= 13; x++) {
      if (inside(x, y) >= 0) dot(cx + x, CLOUD_Y + y, inside(x - 1, y - 2) < 0 ? shades[0] : y > base - 2 ? shades[2] : shades[1]);
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => inside(x + i, y + j) >= 0)) dot(cx + x, CLOUD_Y + y, focused ? "#ffc94d" : "#1c120c");
    }
  }
}

/** The sun or moon, further away than the cloud and lost once the sky closes. */
function drawSun(dot: (x: number, y: number, c: string) => void, tones: Tones, clouds: number) {
  if (clouds > 0.8) return;
  const time = timeOfDay(dayNow());
  const [x0, y0] = [VIEW_W - 14, 9];
  const shades = time === "night" ? ["#fffdf6", "#dcedbe", "#c6d8b4"] : time === "dusk" ? ["#ffe2b0", "#ff9f4a", "#dd5a22"] : ["#fff3cf", "#ffc94d", "#f29a35"];
  for (let j = -5; j <= 5; j++) {
    for (let i = -5; i <= 5; i++) {
      const d = Math.hypot(i, j);
      if (d > 5.2 || (time === "night" && Math.hypot(i - 2.4, j + 1.4) < 4.3)) continue;
      // Behind thin cloud only the brightest part is left
      if (clouds > 0.55 && d > 3.4) continue;
      dot(x0 + i, y0 + j, clouds > 0.55 ? `rgb(${tones.air[6].toArray().map((v) => Math.round(v * 255)).join(" ")})` : shades[d < 2.4 ? 0 : d < 3.9 ? 1 : 2]);
    }
  }
}

/** The wooden frame, and on its sill eleven marks that grow from light to heavy. */
function drawFrame(ctx: CanvasRenderingContext2D, strength: number, kind: Weather) {
  const box = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const [lit, wood, shade, line] = ["#a87a4c", "#7d5636", "#55381f", "#0f0906"];
  const bottom = FRAME + VIEW_H;
  box(0, 0, W, bottom, wood);
  box(0, 0, W, 1, lit);
  box(0, 0, 1, bottom, lit);
  box(W - 1, 0, 1, bottom, shade);
  box(FRAME - 1, FRAME - 1, VIEW_W + 2, VIEW_H + 1, line);
  box(0, bottom, W, 1, line);
  box(0, bottom + 1, W, H - bottom - 1, wood);
  box(0, bottom + 1, W, 1, lit);
  box(0, H - 1, W, 1, shade);
  const lights = kind === "clear" ? 0 : 1 + Math.round(strength * (MARKS - 1));
  for (let i = 0; i < MARKS; i++) {
    const tall = 1 + Math.round((i / (MARKS - 1)) * 3);
    box(FRAME + FROM - 1 + Math.round((i / (MARKS - 1)) * (TO - FROM)), H - 2 - tall, 2, tall, i < lights ? "#ffc94d" : shade);
  }
}

export function WeatherWindow({ open, onClose }: { open: boolean; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(false);
  const { status, report, picked } = useWeather();
  const kind = weatherKind();
  const strength = weatherStrength();
  const name = picked || !report ? nameOf(kind, strength) : report.name;
  /** The scene fades from one weather to the next, also when the panel redraws. */
  const now = useRef<{ tones: Tones; skies: ReturnType<typeof skiesNow>; settled: number; x: number } | null>(null);

  useEffect(() => {
    if (open) sliderRef.current?.focus({ preventScroll: true });
    else now.current = null;
  }, [open]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!open || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = () => {
      const goal = skiesNow();
      const x = FROM + strength * (TO - FROM);
      const first = !now.current;
      const s = (now.current ??= { tones: createTones(), skies: { ...goal }, settled: goal.snow > 0 ? 1 : 0, x });
      const ease = first || still ? 1 : 0.22;
      SKY_KEYS.forEach((k) => (s.skies[k] += (goal[k] - s.skies[k]) * ease));
      s.settled += ((goal.snow > 0 ? 1 : 0) - s.settled) * (still ? 1 : 0.1);
      s.x += (x - s.x) * (still ? 1 : 0.6);
      const time = still ? 0 : performance.now() / 1000;
      const beat = time % 6;
      const strikes = !still && kind === "storm" && ((beat > 2 && beat < 2.14) || (beat > 2.4 && beat < 2.56));
      drawFrame(ctx, strength, kind);
      ctx.save();
      ctx.translate(FRAME, FRAME);
      ctx.beginPath();
      ctx.rect(0, 0, VIEW_W, VIEW_H);
      ctx.clip();
      drawScene(ctx, s.tones, VIEW_W, VIEW_H, { day: dayNow(), skies: s.skies, settled: s.settled, time, bolt: strikes ? (s.x + 2) / VIEW_W : null, sky: (dot, tones) => drawSun(dot, tones, s.skies.clouds) });
      drawCloud((cx, cy, c) => {
        ctx.fillStyle = c;
        ctx.fillRect(cx, cy, 1, 1);
      }, Math.round(s.x), strength, kind === "storm" ? 1 : kind === "clear" || (kind === "cloudy" && strength < 0.5) ? 0 : 0.3 + strength * 0.25, focused);
      ctx.restore();
    };
    draw();
    if (still) return;
    const id = window.setInterval(draw, 66);
    return () => window.clearInterval(id);
  }, [open, kind, strength, focused, report, picked]);

  /** Moving the cloud under a clear sky brings the first clouds, and pushing the last one out clears it again. */
  const move = (to: number) => {
    const s = Math.round(Math.min(1, Math.max(0, to)) * 50) / 50;
    if (kind === "clear") {
      if (s > 0.04) pickWeather("cloudy", s);
    } else if (kind === "cloudy" && s < 0.02) pickWeather("clear");
    else pickWeather(kind, s);
  };
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    move(((e.clientX - r.left) / PX - FRAME - FROM) / (TO - FROM));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const to = { ArrowRight: strength + 0.1, ArrowUp: strength + 0.1, ArrowLeft: strength - 0.1, ArrowDown: strength - 0.1, Home: 0, End: 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    move(to);
  };

  if (!open) return null;
  return (
    <section
      aria-label="Weather"
      className="time-panel fixed z-40 p-3 text-stencil"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="mb-2 flex h-8 items-center pl-1 pr-8">
        <span className="pt-0.5 font-display text-lg font-bold leading-none">{name}</span>
      </div>
      <div
        ref={sliderRef}
        role="slider"
        tabIndex={0}
        aria-label="How heavy the weather is"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(strength * 100)}
        aria-valuetext={name}
        className="cursor-grab touch-none outline-none active:cursor-grabbing"
        style={{ width: W * PX, height: H * PX }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
        }}
        onKeyDown={onKeyDown}
        onFocus={(e) => setFocused(e.currentTarget.matches(":focus-visible"))}
        onBlur={() => setFocused(false)}
      >
        <canvas ref={canvasRef} width={W} height={H} className="pixel-art h-full w-full" />
      </div>
      <div role="group" aria-label="Kind of weather" className="mt-2 flex justify-between">
        {WEATHERS.map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => pickWeather(w)}
            title={NAMES[w]}
            aria-label={NAMES[w]}
            aria-pressed={kind === w}
            className={`flex h-10 w-[33px] items-center justify-center border-b-[3px] hover:-translate-y-[3px] ${kind === w ? "border-gold" : "border-transparent"}`}
          >
            <WeatherIcon kind={w} />
          </button>
        ))}
      </div>
      <div className="mt-2.5 border-t border-[#4a3628] px-1 pt-2.5 text-[13px] leading-snug">
        {report && (
          <p>
            Where you are: {report.name.toLowerCase()}, {report.temperature}
          </p>
        )}
        {status === "failed" && !report && <p>Couldn&apos;t get your weather just now.</p>}
        {/* Always one line here, so the window doesn't move while the cloud is being dragged */}
        {!picked && <p className="py-1.5 text-stencil-dim">{report ? "The world shows your weather" : "The usual clear sky"}</p>}
        {picked && (
          <button
            type="button"
            onClick={() => {
              unpickWeather();
              sliderRef.current?.focus({ preventScroll: true });
            }}
            className="block py-1.5 font-medium text-gold hover:underline"
          >
            {report ? "Back to my weather" : "Back to clear sky"}
          </button>
        )}
        {!report && status !== "blocked" && (
          <button
            type="button"
            disabled={status === "asking"}
            onClick={() => void shareLocation().then((ok) => ok && unpickWeather())}
            className="block py-1.5 text-left font-medium hover:text-gold"
          >
            {status === "asking" ? "One moment" : "Use the weather where I am"}
          </button>
        )}
        {!report && status === "blocked" && <p className="text-stencil-dim">Allow location in your browser to see your own weather here.</p>}
        {report && (
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="mt-1 inline-block text-[12px] text-stencil-dim hover:text-gold">
            Weather data by Open-Meteo.com
          </a>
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
