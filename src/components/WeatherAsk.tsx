"use client";

import { useEffect, useRef, useState } from "react";
import { declineLocation, shareLocation, useWeather } from "@/lib/weather";
import { dayNow, timeOfDay } from "@/lib/world/clock";
import { drawScene } from "@/lib/world/miniature";
import { createTones } from "@/lib/world/palette";
import { CLEAR, LOOKS, SKY_KEYS, type Weather } from "@/lib/world/weather";

/** Screen pixels for each art pixel in the preview. */
const PX = 3;
/** What sharing unlocks, shown one after the other. */
const SHOWN: Weather[] = ["rain", "snow", "storm", "fog"];
const EACH = 3.4;

/** The first hill of the walk at this hour, going through the kinds of weather it could have. */
function Preview() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    // The picture fills its side of the card, lying down or standing up
    const W = Math.ceil((canvas.parentElement?.clientWidth || 213) / PX);
    const H = Math.ceil((canvas.parentElement?.clientHeight || 102) / PX);
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${W * PX}px`;
    canvas.style.height = `${H * PX}px`;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tones = createTones();
    const skies = { ...CLEAR };
    let settled = 0;
    const start = performance.now();
    const draw = () => {
      const time = still ? 0 : (performance.now() - start) / 1000;
      const kind = SHOWN[Math.floor(time / EACH) % SHOWN.length];
      SKY_KEYS.forEach((k) => (skies[k] += (LOOKS[kind][k] - skies[k]) * (time < 0.2 ? 1 : 0.16)));
      settled += ((kind === "snow" ? 1 : 0) - settled) * 0.12;
      // One bolt in the middle of the storm's turn
      const into = time % EACH;
      const strikes = skies.storm > 0.5 && ((into > 1.5 && into < 1.62) || (into > 1.8 && into < 1.95));
      drawScene(ctx, tones, W, H, { day: dayNow(), skies, settled, time, bolt: strikes ? 0.47 : null });
    };
    draw();
    if (still) return;
    const id = window.setInterval(draw, 83);
    return () => window.clearInterval(id);
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="pixel-art absolute left-0 top-0 block" />;
}

/**
 * Asks for the location in our own words before the browser does, and shows what the visitor gets for it.
 * The browser's question only comes after a click on the button here.
 */
export function WeatherAsk({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { status, report } = useWeather();
  /** The visitor pressed the button, so what follows is an answer to them. */
  const [asked, setAsked] = useState(false);
  const over = asked && (status === "live" || status === "refused" || status === "blocked");

  // Once it is settled, the card says so and leaves by itself
  useEffect(() => {
    if (!over) return;
    const id = window.setTimeout(onClose, 7000);
    return () => window.clearTimeout(id);
  }, [over, onClose]);

  if (!open) return null;
  const waiting = status === "asking";
  const [title, text] = !asked || waiting
    ? ["What's it like outside?", "Share your location and this world takes on your weather and daylight, live. Rain, snow, even a thunderstorm."]
    : status === "live" && report
      ? [`${report.name}, ${report.temperature}`, "That's your sky now. The weather button in the menu has other weather."]
      : status === "failed"
        ? ["No weather yet", "Your location or the weather service didn't answer. Nothing else changes, and you can try again."]
        : ["Fair weather it is", "You can still make it rain or snow yourself, with the weather button in the menu."];
  return (
    <section aria-label="Your weather" className="time-panel ask-card fixed z-30 text-stencil">
      {!over && (
        <div className="ask-view relative overflow-hidden">
          <Preview />
        </div>
      )}
      <div className="p-3.5" aria-live="polite">
        <h2 className="font-title text-xl font-bold leading-tight">{title}</h2>
        <p className="mt-1.5 text-base leading-snug">{text}</p>
        {!over && (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={waiting}
                onClick={() => {
                  setAsked(true);
                  void shareLocation();
                }}
                className="plate plate-orange px-3 py-2.5 text-base font-semibold leading-none"
              >
                {waiting ? "One moment" : asked ? "Try again" : "Use my weather"}
              </button>
              {!waiting && (
                <button
                  type="button"
                  onClick={() => {
                    declineLocation();
                    onClose();
                  }}
                  className="px-1.5 py-2.5 text-base font-medium leading-none hover:text-gold"
                >
                  Not now
                </button>
              )}
            </div>
            <p className="mt-3 text-sm leading-snug text-stencil-dim">
              Only your rough area goes to Open-Meteo, to look up the weather. It&apos;s remembered in your own browser and nowhere else.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
