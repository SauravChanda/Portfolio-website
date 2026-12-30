"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Tells the cursor that what it is over has changed while the mouse stayed still. */
export const SAYS_CHANGED = "sayschange";

/** How long the mouse has to stay on something before the cursor speaks, in ms. */
const PAUSE = 160;
/** From the tip of the cursor to the words, in px. */
const BESIDE = { x: 26, y: 14 };
const EDGE = 8;

/**
 * The words beside the mouse. Anything can give the cursor something to say with `data-says`: things that
 * can be clicked but have no words of their own. The cursors themselves are pictures in pixel-art.css, so
 * the browser moves them and they never lag behind the scene.
 */
export function CursorSays() {
  const [says, setSays] = useState("");
  const ref = useRef<HTMLSpanElement | null>(null);
  const placeRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    let x = 0;
    let y = 0;
    let over: Element | null = null;
    /** What has just been clicked. It has been understood, so the cursor keeps quiet until it leaves. */
    let done: Element | null = null;
    let timer = 0;
    let shown = "";

    const show = (text: string) => {
      shown = text;
      setSays(text);
    };
    placeRef.current = () => {
      const el = ref.current;
      if (!el) return;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const left = x + BESIDE.x + w + EDGE > window.innerWidth ? x - w - 10 : x + BESIDE.x;
      const top = Math.min(y + BESIDE.y, window.innerHeight - h - EDGE);
      el.style.transform = `translate(${Math.max(EDGE, Math.round(left))}px, ${Math.round(top)}px)`;
    };
    const look = () => {
      const el = over?.closest<HTMLElement>("[data-says]") ?? null;
      const text = el?.dataset.says ?? "";
      if (done && (el !== done || !text)) done = null;
      window.clearTimeout(timer);
      if (!text || done) {
        if (shown) show("");
      } else if (shown) {
        if (shown !== text) show(text);
      } else {
        timer = window.setTimeout(() => show(text), PAUSE);
      }
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX;
      y = e.clientY;
      over = e.target instanceof Element ? e.target : null;
      look();
      placeRef.current();
    };
    const onDown = () => {
      done = over?.closest("[data-says]") ?? null;
      look();
    };
    const onOut = () => {
      over = null;
      look();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener(SAYS_CHANGED, look);
    document.documentElement.addEventListener("pointerleave", onOut);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener(SAYS_CHANGED, look);
      document.documentElement.removeEventListener("pointerleave", onOut);
    };
  }, []);

  useLayoutEffect(() => placeRef.current(), [says]);

  if (!says) return null;
  return (
    <span ref={ref} aria-hidden="true" className="cursor-says">
      {says}
    </span>
  );
}
