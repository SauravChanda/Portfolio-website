"use client";

import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type Ref } from "react";
import { PixelIcon } from "@/components/PixelIcon";
import { TIPS, type Show, type Tip } from "@/data/tips";

const MARK = ["  ooo  ", " oo oo ", "    oo ", "   oo  ", "   o   ", "       ", "   o   "];
export function QuestionIcon({ ink = "#ffc94d", px, className = "" }: { ink?: string; px?: number; className?: string }) {
  return <PixelIcon art={MARK} ink={{ o: ink }} px={px} className={className} />;
}

/** Whether there is a mouse. Known once the page runs. */
function useMouse() {
  const [mouse, setMouse] = useState(true);
  useEffect(() => setMouse(window.matchMedia("(hover: hover)").matches), []);
  return mouse;
}
const words = (t: Tip, mouse: boolean) => (mouse ? t.text : t.tap);

interface Shows {
  onShow: (what: Show) => void;
}

/** Seconds at a stop before its tip comes up, and how long it stays. */
const AFTER = 3;
const STAYS = 10;
/** The stops where it has been up, or was not needed. It is said once. */
const said = new Set<number>();
/** The visitor has found out by himself. */
export const foundOut = (stop: number) => said.add(stop);

/** What there is to do at this stop, for whoever has stood there for a little while. It goes away by itself, or once it has been done. */
export function TipNote({ stop, standing, done }: { stop: number; standing: boolean; done: number }) {
  const mouse = useMouse();
  const [up, setUp] = useState(false);
  useEffect(() => {
    setUp(false);
    if (!standing || said.has(stop)) return;
    let away = 0;
    const id = window.setTimeout(() => {
      if (said.has(stop)) return;
      said.add(stop);
      setUp(true);
      away = window.setTimeout(() => setUp(false), STAYS * 1000);
    }, AFTER * 1000);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(away);
    };
  }, [stop, standing, done]);
  const tip = TIPS.find((t) => t.stop === stop && words(t, mouse));
  if (!up || !tip) return null;
  return (
    <p role="status" className="tip-note">
      <strong className="flex items-center gap-2 font-title text-lg font-bold leading-none">
        <QuestionIcon ink="#c4491d" px={2} />
        Did you know?
      </strong>
      <span className="mt-1.5 block">{words(tip, mouse)}</span>
    </p>
  );
}

/** One tip after the other: first what can be done at this stop, if there is one, and then the rest in another order every time. */
function useTips(stop: number | null) {
  const mouse = useMouse();
  const [at, setAt] = useState(0);
  const [mixed, setMixed] = useState(TIPS);
  useEffect(() => {
    const all = [...TIPS];
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    setMixed(all);
  }, []);
  useEffect(() => setAt(0), [stop]);
  const list = useMemo(() => {
    const all = mixed.filter((t) => words(t, mouse));
    if (stop === null) return all;
    const here = TIPS.filter((t) => t.stop === stop && words(t, mouse));
    const anywhere = all.filter((t) => t.stop === undefined);
    return [...here, ...anywhere, ...all.filter((t) => t.stop !== undefined && t.stop !== stop)];
  }, [mixed, mouse, stop]);
  const tip = list[at % list.length];
  // What belongs to another stop can only be done there
  const show = tip.stop === undefined ? tip.show : tip.stop === stop ? { what: "play" as const, label: "Show me" } : { what: { stop: tip.stop }, label: "Take me there" };
  return { text: words(tip, mouse), show, next: () => setAt((n) => n + 1) };
}

/** All of them, one at a time, in a small panel where the ones for the time, the weather and the sound open too. */
export function TipPanel({ open, stop, onClose, onShow }: Shows & { open: boolean; stop: number; onClose: () => void }) {
  if (!open) return null;
  return <OpenPanel key={stop} stop={stop} onClose={onClose} onShow={onShow} />;
}
function OpenPanel({ stop, onClose, onShow }: Shows & { stop: number; onClose: () => void }) {
  const { text, show, next } = useTips(stop);
  const more = useRef<HTMLButtonElement | null>(null);
  useEffect(() => more.current?.focus({ preventScroll: true }), []);
  return (
    <section aria-label="Did you know?" className="time-panel tip-panel fixed z-40 p-4 text-stencil" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <h2 className="pt-0.5 pr-8 font-title text-xl font-bold leading-none">Did you know?</h2>
      <p aria-live="polite" className="mt-3 min-h-[4.2em] text-[17px] leading-[1.4]">
        {text}
      </p>
      <TipButtons show={show} next={next} onShow={onShow} moreRef={more} />
      <button type="button" onClick={onClose} aria-label="Close" className="absolute right-1.5 top-2 flex h-9 w-9 items-center justify-center text-stencil-dim hover:text-gold">
        <X className="h-4 w-4" />
      </button>
    </section>
  );
}

/** At the end of the walk, for what has been missed on the way. */
export function TipCorner({ onShow }: Shows) {
  const { text, show, next } = useTips(null);
  return (
    <section aria-label="Did you know?" className="tip-corner">
      <h3 className="flex items-center gap-3 font-title text-xl font-bold leading-none text-gold">
        <QuestionIcon />
        Did you know?
      </h3>
      <p aria-live="polite" className="tip-text">
        {text}
      </p>
      <TipButtons show={show} next={next} onShow={onShow} />
    </section>
  );
}

function TipButtons({ show, next, onShow, moreRef }: Shows & { show?: { what: Show; label: string }; next: () => void; moreRef?: Ref<HTMLButtonElement> }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] font-semibold leading-none">
      {show && (
        <button type="button" onClick={() => onShow(show.what)} className="plate plate-orange px-4 py-3">
          {show.label}
        </button>
      )}
      <button ref={moreRef} type="button" onClick={next} className="py-3 text-gold underline-offset-4 hover:underline">
        Another one
      </button>
    </div>
  );
}
