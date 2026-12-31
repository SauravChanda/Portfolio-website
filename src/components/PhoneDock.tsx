"use client";

import { PixelIcon } from "@/components/PixelIcon";
import { VoiceButton } from "@/components/VoiceButton";
import type { LineId } from "@/lib/sound/lines";

const ARROW = ["   k   ", "   kk  ", "kkkkkk ", "kkkkkkk", "kkkkkk ", "   kk  ", "   k   "];

function Arrow({ back = false, ink }: { back?: boolean; ink: string }) {
  return <PixelIcon art={ARROW} ink={{ k: ink }} px={2} className={back ? "-scale-x-100" : ""} />;
}

interface PhoneDockProps {
  stops: { id: string; label: string; more?: { label: string }; line?: LineId }[];
  active: number;
  /** One stop on or back. After the last one comes the foot of the page. */
  onGo: (by: 1 | -1) => void;
  onMore: () => void;
  /** Offers the visitor's own weather, in a note that can be left alone. */
  onWeather: (() => void) | null;
}

/** On phones, under the words: back, more about what is here, the same in his own voice, and on. */
export function PhoneDock({ stops, active, onGo, onMore, onWeather }: PhoneDockProps) {
  const { more, line } = stops[active];
  const step = "plate plate-dark flex h-[50px] w-[50px] shrink-0 items-center justify-center flat:h-11";
  return (
    <div className="dock">
      {onWeather && (
        <button type="button" onClick={onWeather} className="dock-note">
          Use my own weather?
        </button>
      )}
      {active > 0 && (
        <button type="button" onClick={() => onGo(-1)} aria-label={`Back to ${stops[active - 1].label}`} className={step}>
          <Arrow back ink="#fff6e2" />
        </button>
      )}
      <button
        type="button"
        onClick={active > 0 ? onMore : () => onGo(1)}
        className="plate plate-orange flex h-[50px] min-w-0 flex-1 items-center justify-center gap-3 px-2 text-balance text-base font-semibold leading-[1.1] flat:h-11"
      >
        {active > 0 ? more?.label : "Start walking"}
        {active === 0 && <Arrow ink="#fffdf0" />}
      </button>
      {line && <VoiceButton line={line} className="h-[50px] w-[50px] flat:h-11" />}
      {active > 0 && (
        <button
          type="button"
          onClick={() => onGo(1)}
          aria-label={active < stops.length - 1 ? `On to ${stops[active + 1].label}` : "On to the end, with ways to reach me"}
          className={step}
        >
          <Arrow ink="#ffc94d" />
        </button>
      )}
    </div>
  );
}
