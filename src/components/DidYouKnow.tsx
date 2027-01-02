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

/** Seconds before it comes up, and how long it stays. */
const AFTER = 3;
const STAYS = 9;
/** Once a visit, and not at all for somebody who has found out by himself. */
let said = false;
export const foundOut = () => (said = true);

/** What there is to do at the start. It comes up once, and only with a mouse: a phone has no room for it. From then on it is up to the visitor to ask. */
export function TipNote({ standing, done }: { standing: boolean; done: number }) {
  const mouse = useMouse();
  const [up, setUp] = useState(false);
  useEffect(() => {
    setUp(false);
    if (!standing || said || !window.matchMedia("(hover: hover)").matches) return;
    let away = 0;
    const id = window.setTimeout(() => {
      said = true;
      setUp(true);
      away = window.setTimeout(() => setUp(false), STAYS * 1000);
    }, AFTER * 1000);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(away);
    };
  }, [standing, done]);
  if (!up) return null;
  return (
    <p role="status" className="tip-note">
      <strong className="flex items-center gap-2 font-title text-xl leading-none">
        <QuestionIcon ink="#c4491d" px={2} />
        Did you know?
      </strong>
      <span className="mt-1.5 block">{words(TIPS[0], mouse)}</span>
    </p>
  );
}

/** One tip after the other: first what can be done at this stop, and then what can be done anywhere, in another order every time. */
function useTips(stop: number) {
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
    const here = TIPS.filter((t) => t.stop === stop && words(t, mouse));
    return [...here, ...all.filter((t) => t.stop === undefined)];
  }, [mixed, mouse, stop]);
  const tip = list[at % list.length];
  const show = tip.stop === undefined ? tip.show : { what: "play" as const, label: "Show me" };
  return { text: words(tip, mouse), show, next: () => setAt((n) => n + 1) };
}

/** One at a time, in a small panel where the ones for the time, the weather and the sound open too. */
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
      <p aria-live="polite" className="mt-3 min-h-[4.2em] text-xl leading-[1.25]">
        {text}
      </p>
      <TipButtons show={show} next={next} onShow={onShow} moreRef={more} />
      <button type="button" onClick={onClose} aria-label="Close" className="absolute right-1.5 top-2 flex h-9 w-9 items-center justify-center text-stencil-dim hover:text-gold">
        <X className="h-4 w-4" />
      </button>
    </section>
  );
}

function TipButtons({ show, next, onShow, moreRef }: Shows & { show?: { what: Show; label: string }; next: () => void; moreRef?: Ref<HTMLButtonElement> }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-base font-semibold leading-none">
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
