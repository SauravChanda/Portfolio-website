"use client";

import { useEffect, useState } from "react";

/** Seconds it stays. After that the grey waves on the speaker say the same. */
const STAYS = 14;

/**
 * Browsers keep every page silent until the visitor has clicked, tapped or pressed a key. While that is all the sound is
 * waiting for, this says so, next to the speaker. Any click does it, not only one on this.
 */
export function SoundNote({ waiting }: { waiting: boolean }) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    // Taken away and asked for again, it is said again
    setOver(false);
    if (!waiting) return;
    const id = window.setTimeout(() => setOver(true), STAYS * 1000);
    return () => window.clearTimeout(id);
  }, [waiting]);

  if (!waiting || over) return null;
  return (
    <button type="button" className="sound-note">
      <span className="pointer-coarse:hidden">Click anywhere for sound</span>
      <span className="hidden pointer-coarse:inline">Tap for sound</span>
    </button>
  );
}
