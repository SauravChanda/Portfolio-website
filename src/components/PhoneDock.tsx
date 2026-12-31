"use client";

import type { ReactNode } from "react";
import { PixelIcon } from "@/components/PixelIcon";

const ARROW = ["   k   ", "   kk  ", "kkkkkk ", "kkkkkkk", "kkkkkk ", "   kk  ", "   k   "];

function Arrow({ back = false, ink }: { back?: boolean; ink: string }) {
  return <PixelIcon art={ARROW} ink={{ k: ink }} px={2} className={back ? "-scale-x-100" : ""} />;
}

interface PhoneDockProps {
  stops: { id: string; label: string; text: string; more?: { label: string } }[];
  active: number;
  hidden: boolean;
  /** One stop on or back. After the last one comes the foot of the page. */
  onGo: (by: 1 | -1) => void;
  onMore: () => void;
  /** Offers the visitor's own weather, in a note that can be left alone. */
  onWeather: (() => void) | null;
  /** The route, which stands on its own in wide windows. */
  children: ReactNode;
}

/**
 * On phones the words and the ways to get around are together in one box, like what is said in a game: at the bottom when
 * the phone is upright, and on the left when it lies on its side. Elsewhere this only passes on the route.
 */
export function PhoneDock({ stops, active, hidden, onGo, onMore, onWeather, children }: PhoneDockProps) {
  const more = stops[active].more;
  return (
    <div className={`dock ${hidden ? "pointer-events-none opacity-0 [&_*]:!pointer-events-none" : ""}`} inert={hidden}>
      {onWeather && (
        <button type="button" onClick={onWeather} className="dock-note">
          Use my own weather?
        </button>
      )}
      <div className="dock-box">
        {children}
        <div className="hidden px-3.5 pt-2.5 pb-3.5 text-stencil phone:block">
          {/* All of them lie on top of each other, so that the box is as tall at every stop */}
          <div className="grid text-[15px] leading-[1.35] flat:text-[14px]" aria-live="polite">
            {stops.map((s, i) => (
              <p key={s.id} aria-hidden={i !== active} className={`col-start-1 row-start-1 self-center text-pretty transition-opacity duration-200 ${i === active ? "" : "invisible opacity-0"}`}>
                {s.text}
              </p>
            ))}
          </div>
          <div className="mt-2.5 flex gap-2">
            {active > 0 && (
              <button type="button" onClick={() => onGo(-1)} aria-label={`Back to ${stops[active - 1].label}`} className="plate plate-step flex h-12 w-12 shrink-0 items-center justify-center flat:h-11">
                <Arrow back ink="#fff6e2" />
              </button>
            )}
            <button
              type="button"
              onClick={active > 0 ? onMore : () => onGo(1)}
              className="plate plate-orange flex h-12 min-w-0 flex-1 items-center justify-center gap-3 px-2 text-balance text-[15px] font-semibold leading-[1.1] flat:h-11"
            >
              {active > 0 ? more?.label : "Start walking"}
              {active === 0 && <Arrow ink="#fffdf0" />}
            </button>
            {active > 0 && (
              <button
                type="button"
                onClick={() => onGo(1)}
                aria-label={active < stops.length - 1 ? `On to ${stops[active + 1].label}` : "On to the end, with ways to reach me"}
                className="plate plate-step flex h-12 w-12 shrink-0 items-center justify-center flat:h-11"
              >
                <Arrow ink="#ffc94d" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
