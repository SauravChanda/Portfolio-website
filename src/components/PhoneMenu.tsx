"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { QuestionIcon } from "@/components/DidYouKnow";
import { PixelIcon } from "@/components/PixelIcon";

const LETTER = ["wwwwwwwwwww", "wowwwwwwwow", "wwowwwwwoww", "wwwowwwowww", "wwwwowowwww", "wwwwwowwwww", "wwwwwwwwwww"];

export interface MenuDial {
  id: "time" | "weather" | "sound";
  name: string;
  now: string;
  icon: ReactNode;
}

interface PhoneMenuProps {
  open: boolean;
  stops: { id: string; label: string }[];
  active: number;
  dials: MenuDial[];
  onClose: () => void;
  onJump: (stop: number) => void;
  onContact: () => void;
  onDial: (which: MenuDial["id"]) => void;
  onTips: () => void;
  onAbout: () => void;
  onMcp: () => void;
  onAgentView: () => void;
  /** Without the browser round it, where the browser can do that. */
  fullScreen: { on: boolean; toggle: () => void } | null;
}

/** Everything there is, on one screen: the stops as pictures, the world's own dials, and the rest. */
export function PhoneMenu({ open, stops, active, dials, onClose, onJump, onContact, onDial, onTips, onAbout, onMcp, onAgentView, fullScreen }: PhoneMenuProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;

  const does = (what: () => void) => () => {
    onClose();
    what();
  };
  const link = "flex h-11 items-center bg-[#2c1d15] px-3.5 text-left text-[15px] font-medium leading-none active:bg-[#4a3628]";
  return (
    <div className="phone-menu fixed inset-0 z-[29]" onClick={onClose}>
      <div
        ref={ref}
        id="phone-menu"
        role="dialog"
        aria-label="Menu"
        tabIndex={-1}
        data-lenis-prevent
        className="menu-sheet absolute inset-x-0 bottom-0 grid overflow-y-auto bg-[#1c120c] text-stencil outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <nav aria-label="Stops" className="grid grid-cols-4 content-start gap-1.5">
          {stops.map((s, i) => (
            <button key={s.id} type="button" onClick={does(() => onJump(i))} aria-current={i === active ? "step" : undefined} className={`menu-stop ${i === active ? "text-gold" : ""}`}>
              <span aria-hidden="true" className="menu-view" style={{ "--stop": i } as CSSProperties}>
                <span className="pixel-art route-view bg-[image:var(--art-strip-sky)]" />
                <span className="pixel-art route-view bg-[image:var(--art-strip-land)] [[data-ground=snow]_&]:bg-[image:var(--art-strip-snow)]" />
              </span>
              {s.label}
            </button>
          ))}
          <button type="button" onClick={does(onContact)} className="menu-stop">
            <span aria-hidden="true" className="menu-view flex items-center justify-center bg-tangerine">
              <PixelIcon art={LETTER} ink={{ w: "#fff6e2", o: "#c94a17" }} px={2} />
            </span>
            Contact
          </button>
        </nav>

        <div className="grid content-between gap-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            {dials.map((d) => (
              <button key={d.id} type="button" data-dial onClick={does(() => onDial(d.id))} className="flex h-[68px] flex-col items-center justify-center gap-2 bg-[#2c1d15] text-[13px] font-medium leading-none active:bg-[#4a3628] flat:h-[60px]">
                {d.icon}
                <span className="max-w-full truncate px-1.5">
                  <span className="sr-only">{d.name}: </span>
                  {d.now}
                </span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" data-dial onClick={does(onTips)} className={`${link} col-span-2 gap-3 text-gold`}>
              <QuestionIcon />
              Did you know?
            </button>
            <button type="button" onClick={does(onAbout)} className={link}>
              About me
            </button>
            <Link href="/resume" className={link}>
              Resume
            </Link>
            <button type="button" onClick={does(onMcp)} className={link}>
              MCP server
            </button>
            {fullScreen ? (
              <button type="button" onClick={does(fullScreen.toggle)} className={link}>
                {fullScreen.on ? "Leave full screen" : "Full screen"}
              </button>
            ) : (
              <button type="button" onClick={does(onAgentView)} className={link}>
                Plain text version
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
