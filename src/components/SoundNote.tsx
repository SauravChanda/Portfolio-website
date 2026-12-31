"use client";

import { useEffect, useState } from "react";

/** Seconds it stays. After that the grey waves on the speaker say the same. */
const STAYS = 14;
/** It may only be slow to begin, and that needs no words. In seconds. */
const SLOW = 2;

/**
 * Browsers keep every page silent until the visitor has clicked, tapped or pressed a key. While that is all the sound is
 * waiting for, this says so, next to the speaker. Any click does it, not only one on this.
 */
export function SoundNote({ waiting }: { waiting: boolean }) {
  const [over, setOver] = useState(true);
  useEffect(() => {
    // Taken away and asked for again, it is said again
    setOver(true);
    if (!waiting) return;
    const ids = [window.setTimeout(() => setOver(false), SLOW * 1000), window.setTimeout(() => setOver(true), (SLOW + STAYS) * 1000)];
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [waiting]);

  if (!waiting || over) return null;
  return (
    <button type="button" className="sound-note">
      <span className="pointer-coarse:hidden">Click anywhere for sound</span>
      <span className="hidden pointer-coarse:inline">Tap for sound</span>
    </button>
  );
}
