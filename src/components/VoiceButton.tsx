"use client";

import { useEffect, useRef } from "react";
import { voice } from "@/lib/sound/cues";
import type { LineId } from "@/lib/sound/lines";
import { tell, useTelling } from "@/lib/sound/voice";

/** How high its bars stand at rest, in squares either side of the middle, and how much each goes along with his voice. */
const BARS = [[1, 2], [3, 3], [2, 4], [4, 3], [1, 4], [2, 2]] as const;
const MOST = 5;

/** Has him say something. The bars move with his voice, and another press stops it. */
export function VoiceButton({ line, label, className = "" }: { line: LineId; label?: string; className?: string }) {
  const speaks = useTelling()?.id === line;
  const bars = useRef<(SVGRectElement | null)[]>([]);
  useEffect(() => {
    if (!speaks) return;
    const all = bars.current;
    const id = window.setInterval(() => {
      const loud = voice.level() ?? 0;
      all.forEach((bar, i) => {
        const h = Math.max(1, Math.min(MOST, Math.round(loud * BARS[i][1] * (0.7 + Math.random() * 0.7))));
        bar?.setAttribute("y", String(MOST - h));
        bar?.setAttribute("height", String(h * 2));
      });
    }, 84);
    return () => {
      window.clearInterval(id);
      all.forEach((bar, i) => {
        bar?.setAttribute("y", String(MOST - BARS[i][0]));
        bar?.setAttribute("height", String(BARS[i][0] * 2));
      });
    };
  }, [speaks]);
  return (
    <button
      type="button"
      onClick={() => tell(line)}
      aria-label={speaks ? "Stop" : "Hear it in Saurav's voice"}
      data-says={label ? undefined : speaks ? "Stop" : "Hear it in my voice"}
      className={`plate plate-dark pointer-events-auto flex shrink-0 items-center justify-center ${speaks ? "text-gold" : ""} ${className}`}
    >
      <svg aria-hidden="true" viewBox={`0 0 ${BARS.length * 2 - 1} ${MOST * 2}`} width={BARS.length * 4 - 2} height={MOST * 4} shapeRendering="crispEdges" fill="currentColor">
        {BARS.map(([h], i) => (
          <rect key={i} ref={(el) => void (bars.current[i] = el)} x={i * 2} y={MOST - h} width={1} height={h * 2} />
        ))}
      </svg>
      {label && <span className="ml-3 text-base font-semibold leading-none">{speaks ? "Stop" : label}</span>}
    </button>
  );
}
