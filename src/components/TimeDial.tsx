"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cue } from "@/lib/sound/cues";
import { clockText, dayAt, daylightNow, HOUR_PICKED, hourIsPicked, hourNow, pickHour, timeOfDay, type TimeOfDay } from "@/lib/world/clock";
import type { Daylight } from "@/lib/world/sun";
import { css, drawFalling, LAND, pick, SKY, TREE, type RGB, type Tones } from "@/lib/world/miniature";
import { createTones } from "@/lib/world/palette";
import type { Skies } from "@/lib/world/weather";
import { skiesNow, useWeather } from "@/lib/weather";

/**
 * A small panel with one control: the time of day. The dial is a whole day drawn as a ring, noon
 * at the top and midnight at the bottom, painted in the colours the world really has at each hour, so day and
 * night take up as much of it as they do today where the visitor is. The
 * sun sits on it and can be dragged round. It is drawn on a small canvas and enlarged, like the world.
 */

/** Art pixels across, and screen pixels for each of them. */
const SIZE = 71;
const PX = 3;
const MID = (SIZE - 1) / 2;
/** Radii, from the outside in. */
const RIM = 34;
const RING = 32.5;
const INNER = 23.5;
const VIEW = 19.5;
/** Where the sun travels. */
const TRACK = 28;
/** Dragging moves in steps of five minutes. */
const STEP = 1 / 12;

const NAMES: Record<TimeOfDay, string> = {
  dawn: "Morning",
  midday: "Midday",
  afternoon: "Afternoon",
  dusk: "Dusk",
  night: "Night",
};
const DISC: Record<TimeOfDay, string[]> = {
  dawn: ["#fff3cf", "#ffc94d", "#f29a35"],
  midday: ["#fff3cf", "#ffc94d", "#f29a35"],
  afternoon: ["#fff3cf", "#ffc94d", "#f29a35"],
  dusk: ["#ffe2b0", "#ff9f4a", "#dd5a22"],
  night: ["#fffdf6", "#dcedbe", "#c6d8b4"],
};
/** Figures for the clock, three by five. */
const FIGURES: Record<string, string[]> = {
  "0": ["###", "# #", "# #", "# #", "###"],
  "1": [" # ", "## ", " # ", " # ", "###"],
  "2": ["###", "  #", "###", "#  ", "###"],
  "3": ["###", "  #", " ##", "  #", "###"],
  "4": ["# #", "# #", "###", "  #", "  #"],
  "5": ["###", "#  ", "###", "  #", "###"],
  "6": ["###", "#  ", "###", "# #", "###"],
  "7": ["###", "  #", "  #", " # ", " # "],
  "8": ["###", "# #", "###", "# #", "###"],
  "9": ["###", "# #", "###", "  #", "###"],
  ":": [" ", "#", " ", "#", " "],
};

/** The part of the dial that never changes: the ring with its twenty-four hours, rim and marks. */
function drawRing(tones: Tones): ImageData {
  const img = new ImageData(SIZE, SIZE);
  // One colour set per quarter of an hour
  const quarters = Array.from({ length: 96 }, (_, q) => {
    const day = dayAt((q + 0.5) / 4);
    tones.sample(day);
    return { night: day > 3.6 && day < 4.6, bands: [0, 1, 2].map((k) => pick(tones.air, SKY, k, day)), glow: [3, 4].map((k) => tones.air[k].toArray().map((v) => Math.round(v * 255)) as RGB) };
  });
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x - MID;
      const dy = y - MID;
      const r = Math.hypot(dx, dy);
      if (r > RIM + 0.5) continue;
      const hour = (12 + (Math.atan2(dx, -dy) / Math.PI) * 12 + 24) % 24;
      let c: RGB = [15, 9, 6];
      if (r <= RING && r > INNER) {
        const q = quarters[Math.floor(hour * 4) % 96];
        // Wavy borders between the bands, like the painted sky
        const w = r + Math.sin(hour * 2.1) * 0.6;
        c = q.bands[w > 30 ? 0 : w > 27 ? 1 : 2];
        if (q.night) {
          const wave = Math.sin(hour * 3.4) * 1.2;
          if (w > 28 + wave && w < 30.6 + wave) c = q.glow[w < 29 + wave ? 1 : 0];
          else if ((x * 7 + y * 13) % 41 === 0) c = [220, 237, 190];
        }
      } else if (r <= INNER) c = [28, 18, 12];
      const o = (y * SIZE + x) * 4;
      img.data.set([...c, 255], o);
    }
  }
  // Marks every three hours, larger at midnight, six, noon and eighteen
  for (let h = 0; h < 24; h += 3) {
    const a = ((h - 12) / 12) * Math.PI;
    const main = h % 6 === 0;
    for (let k = 0; k < (main ? 2 : 1); k++) {
      const x = Math.round(MID + Math.sin(a) * (22.4 - k));
      const y = Math.round(MID - Math.cos(a) * (22.4 - k));
      img.data.set(main ? [255, 201, 77, 255] : [138, 114, 90, 255], (y * SIZE + x) * 4);
    }
  }
  return img;
}

function drawDial(ctx: CanvasRenderingContext2D, ring: ImageData, tones: Tones, hour: number, skies: Skies, time: number, focused: boolean) {
  const day = dayAt(hour);
  const step = timeOfDay(day);
  ctx.putImageData(ring, 0, 0);
  tones.sample(day, skies, skies.ground);
  const sky = [0, 1, 2].map((k) => css(pick(tones.air, SKY, k, day)));
  const hill = css(pick(tones.plant, LAND, 0, day));
  const ground = css(pick(tones.land, LAND, 1, day));
  const edge = css(pick(tones.land, LAND, 2, day));
  const leaf = css(pick(tones.plant, LAND, 3, day));
  const dot = (x: number, y: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 1, 1);
  };

  // Reached with the keyboard, the rim lights up instead of getting a smooth outline round it
  if (focused) {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const r = Math.hypot(x - MID, y - MID);
        if (r > RIM - 0.5 && r <= RIM + 0.5) dot(x, y, "#ffc94d");
      }
    }
  }

  // The view in the middle: the first hill of the walk at this hour
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x - MID;
      const dy = y - MID;
      const r = Math.hypot(dx, dy);
      if (r > VIEW + 1) continue;
      if (r > VIEW) {
        dot(x, y, "#0f0906");
        continue;
      }
      const top = Math.round(-1.5 + Math.sin(x * 0.19 + 2) * 2.2 + Math.sin(x * 0.43) * 0.8);
      const land = Math.round(4 + Math.sin(x * 0.27) * 0.7);
      const wave = Math.round(Math.sin(x * 0.21) * 0.9);
      let c = dy > land ? ground : dy === land ? edge : dy >= top ? hill : sky[dy + wave < -12 ? 0 : dy + wave < -6 ? 1 : 2];
      if (step === "night" && skies.clouds < 0.5 && dy < top - 2 && (x * 5 + y * 11) % 47 === 0) c = "#dcedbe";
      dot(x, y, c);
    }
  }
  TREE.forEach((row, j) => [...row].forEach((ch, i) => ch === "#" && dot(MID - 14 + i, MID - 3 + j, j < 3 ? leaf : edge)));

  drawFalling(skies, tones, 39, 39, time, (x, y, c) => {
    if (Math.hypot(x - 19, y - 19) <= VIEW) dot(MID - 19 + x, MID - 19 + y, c);
  });

  // Digital clock, outlined so it reads on any ground
  const text = clockText(hour);
  let x0 = MID - 8;
  const cells: [number, number][] = [];
  [...text].forEach((ch) => {
    const f = FIGURES[ch];
    f.forEach((row, j) => [...row].forEach((c, i) => c === "#" && cells.push([x0 + i, MID + 8 + j])));
    x0 += f[0].length + 1;
  });
  ctx.fillStyle = "#1c120c";
  cells.forEach(([x, y]) => ctx.fillRect(x - 1, y - 1, 3, 3));
  cells.forEach(([x, y]) => dot(x, y, "#fff6e2"));

  // The sun, or the moon at night
  const a = ((hour - 12) / 12) * Math.PI;
  const sx = Math.round(MID + Math.sin(a) * TRACK);
  const sy = Math.round(MID - Math.cos(a) * TRACK);
  const shades = DISC[step];
  for (let j = -6; j <= 6; j++) {
    for (let i = -6; i <= 6; i++) {
      const d = Math.hypot(i, j);
      if (d > 6.2) continue;
      if (d > 5.1) dot(sx + i, sy + j, "#1c120c");
      else if (step === "night") dot(sx + i, sy + j, Math.hypot(i - 2.4, j + 1.4) < 4.3 ? "#22384a" : shades[d < 3.6 ? 1 : 2]);
      else dot(sx + i, sy + j, shades[d < 2.6 ? 0 : d < 4.2 ? 1 : 2]);
    }
  }
}

export function TimeDial({ open, onClose }: { open: boolean; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dialRef = useRef<HTMLDivElement | null>(null);
  const [hour, setHour] = useState(12);
  const [picked, setPicked] = useState(false);
  const [focused, setFocused] = useState(false);
  const weather = useWeather();
  const art = useRef<{ tones: Tones; ring: ImageData; light: Daylight } | null>(null);
  const light = open ? daylightNow() : null;

  // Follows the real clock while nothing has been picked
  useEffect(() => {
    if (!open) return;
    const read = () => {
      setHour(hourNow());
      setPicked(hourIsPicked());
    };
    read();
    dialRef.current?.focus({ preventScroll: true });
    const id = window.setInterval(read, 5000);
    window.addEventListener(HOUR_PICKED, read);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(HOUR_PICKED, read);
    };
  }, [open]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!light || !ctx) return;
    if (art.current?.light !== light) {
      const tones = art.current?.tones ?? createTones();
      art.current = { tones, ring: drawRing(tones), light };
    }
    const { tones, ring } = art.current;
    const skies = skiesNow();
    const draw = () => drawDial(ctx, ring, tones, hour, skies, performance.now() / 1000, focused);
    draw();
    // Only falling rain and snow need more than one picture
    if (skies.rain + skies.snow === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(draw, 83);
    return () => window.clearInterval(id);
  }, [light, hour, focused, weather]);

  const set = useCallback((h: number) => {
    const next = ((Math.round(h / STEP) * STEP) % 24 + 24) % 24;
    if (Math.floor(next * 2) !== Math.floor(hourNow() * 2)) cue("tick");
    pickHour(next);
    setHour(next);
    setPicked(true);
  }, []);

  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    // Too close to the middle, a small move would swing the day right round
    if (Math.hypot(dx, dy) < 12) return;
    set(12 + (Math.atan2(dx, -dy) / Math.PI) * 12);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const by = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25, PageUp: 1, PageDown: -1 }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    set(hour + by);
  };

  if (!light) return null;
  const name = NAMES[timeOfDay(dayAt(hour))];
  return (
    <section
      aria-label="Time of day"
      className="time-panel fixed z-40 p-3 text-stencil flat:flex flat:gap-4"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div
        ref={dialRef}
        role="slider"
        tabIndex={0}
        aria-label="Time of day"
        aria-valuemin={0}
        aria-valuemax={24}
        aria-valuenow={Math.round(hour * 100) / 100}
        aria-valuetext={`${clockText(hour)}, ${name}`}
        className="can-grab touch-none rounded-full outline-none"
        style={{ width: SIZE * PX, height: SIZE * PX }}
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
        <canvas ref={canvasRef} width={SIZE} height={SIZE} className="pixel-art h-full w-full" />
      </div>
      <div className="mt-2 flex h-8 items-center justify-between gap-2 pl-1 flat:mt-0 flat:h-auto flat:w-[104px] flat:flex-col flat:items-start flat:justify-end">
        <span className="pt-0.5 font-title text-xl font-bold leading-none">{name}</span>
        {picked && (
          <button
            type="button"
            onClick={() => {
              pickHour(null);
              setPicked(false);
              setHour(hourNow());
              dialRef.current?.focus({ preventScroll: true });
            }}
            className="px-1.5 py-1.5 text-[13px] font-medium leading-none text-gold hover:underline"
          >
            Back to now
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-1.5 top-1.5 flex h-9 w-9 items-center justify-center text-stencil-dim hover:text-gold"
      >
        <X className="h-4 w-4" />
      </button>
    </section>
  );
}
